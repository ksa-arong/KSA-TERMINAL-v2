
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const viewportWidths = [1440, 1024, 700, 390];
const DEFAULT_FIXED_TIME = "2026-11-18T12:00:00+09:00";
const CAPTURE_TIMEZONE = "Asia/Seoul";
const CAPTURE_LOCALE = "ko-KR";
const capturePages = [
    { pageId: "home", sourceFile: "index.html" },
    { pageId: "legacy", sourceFile: "legacy-portal-index.html" },
];
const deterministicBrowserArgs = [
    "--disable-gpu",
    "--disable-lcd-text",
    "--disable-font-subpixel-positioning",
    "--force-color-profile=srgb",
    "--force-device-scale-factor=1",
    "--disable-partial-raster",
    "--disable-zero-copy",
];
const motionOverride = `
*, *::before, *::after {
    animation: none !important;
    caret-color: transparent !important;
    scroll-behavior: auto !important;
    transition: none !important;
}
`;

function createCapturePlans(outputDirectory) {
    return capturePages.flatMap(({ pageId, sourceFile }) => viewportWidths.map((width) => ({
        pageId,
        sourceFile,
        width,
        outputPath: path.join(outputDirectory, pageId, `${width}.png`),
    })));
}

function createPageOptions(width) {
    return {
        viewport: { width, height: 1200 },
        deviceScaleFactor: 1,
        timezoneId: CAPTURE_TIMEZONE,
        locale: CAPTURE_LOCALE,
    };
}

async function installFixedClock(page, fixedTime = DEFAULT_FIXED_TIME) {
    if (page.clock && typeof page.clock.setFixedTime === "function") {
        await page.clock.setFixedTime(fixedTime);
        return "page.clock";
    }

    const timestamp = Date.parse(fixedTime);
    if (!Number.isFinite(timestamp)) throw new Error(`Invalid fixed capture time: ${fixedTime}`);
    await page.addInitScript(({ timestamp: fixedTimestamp }) => {
        const NativeDate = Date;
        function FixedDate(...args) {
            if (!new.target) return new NativeDate(fixedTimestamp).toString();
            return args.length === 0 ? new NativeDate(fixedTimestamp) : new NativeDate(...args);
        }
        Object.setPrototypeOf(FixedDate, NativeDate);
        FixedDate.prototype = NativeDate.prototype;
        FixedDate.now = () => fixedTimestamp;
        globalThis.Date = FixedDate;
    }, { timestamp });
    return "addInitScript";
}

async function launchInstalledBrowser(chromium) {
    const failures = [];

    for (const channel of ["msedge", "chrome"]) {
        try {
            const browser = await chromium.launch({
                channel,
                headless: true,
                args: deterministicBrowserArgs,
            });
            return { browser, channel };
        } catch (error) {
            failures.push(`${channel}: ${error.message}`);
        }
    }

    throw new Error(`Installed browser launch failed.\n${failures.join("\n")}`);
}

async function preparePageForCapture(page) {
    await page.addStyleTag({ content: motionOverride });
    await page.evaluate(async () => {
        const images = [...document.querySelectorAll("img")];
        images.forEach((image) => {
            image.loading = "eager";
        });
        await document.fonts.ready;
        await Promise.all(images.map((image) => (
            typeof image.decode === "function" ? image.decode() : undefined
        )));
    });
    await page.waitForTimeout(500);
}

async function waitForVisualStability(page) {
    await page.evaluate(async () => {
        const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
        for (let attempt = 0; attempt < 20; attempt += 1) {
            const activeAnimations = document.getAnimations().filter((animation) => (
                animation.playState !== "finished" && animation.playState !== "idle"
            ));
            if (activeAnimations.length === 0) break;
            await Promise.race([
                Promise.all(activeAnimations.map((animation) => animation.finished.catch(() => {}))),
                nextFrame(),
            ]);
        }
        await nextFrame();
        await nextFrame();
    });
}

async function primeFullPageRendering(page) {
    await page.evaluate(async () => {
        const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
        const viewportHeight = Math.max(window.innerHeight, 1);
        const documentHeight = document.documentElement.scrollHeight;
        for (let offset = 0; offset < documentHeight; offset += viewportHeight) {
            window.scrollTo(0, offset);
            await nextFrame();
        }
        window.scrollTo(0, 0);
        await nextFrame();
        await nextFrame();
    });
}

async function captureScreenshots({
    browser,
    repositoryRoot,
    outputDirectory,
    fixedTime = DEFAULT_FIXED_TIME,
    ensureDirectory = (directory) => fs.mkdir(directory, { recursive: true }),
    installClock = installFixedClock,
    primeFullPage = primeFullPageRendering,
    waitForStability = waitForVisualStability,
}) {
    const plans = createCapturePlans(outputDirectory);
    const directories = new Set(plans.map((plan) => path.dirname(plan.outputPath)));
    await Promise.all([...directories].map((directory) => ensureDirectory(directory)));

    for (const plan of plans) {
        const page = await browser.newPage(createPageOptions(plan.width));

        try {
            await installClock(page, fixedTime);
            await page.goto(pathToFileURL(path.join(repositoryRoot, plan.sourceFile)).href, {
                waitUntil: "domcontentloaded",
            });
            await preparePageForCapture(page);
            await primeFullPage(page);
            await waitForStability(page);
            await page.screenshot({
                path: plan.outputPath,
                fullPage: true,
                caret: "hide",
            });
        } finally {
            await page.close();
        }
    }
}

async function captureStableBaseline({
    browser,
    repositoryRoot,
    outputDirectory,
    verificationDirectory,
    capture = captureScreenshots,
    compare,
}) {
    const compareImages = compare || require("./compare-baseline").compareBaselineDirectories;

    await capture({ browser, repositoryRoot, outputDirectory });
    await capture({ browser, repositoryRoot, outputDirectory: verificationDirectory });
    return compareImages(outputDirectory, verificationDirectory);
}

async function main() {
    let playwright;

    try {
        playwright = await import("playwright-core");
    } catch (error) {
        if (error.code === "ERR_MODULE_NOT_FOUND") {
            throw new Error("playwright-core is not installed; baseline screenshots were not captured.");
        }
        throw error;
    }

    const repositoryRoot = path.resolve(__dirname, "..");
    const { browser, channel } = await launchInstalledBrowser(playwright.chromium);
    const outputDirectory = path.join(repositoryRoot, "tmp", "baseline");
    const verificationDirectory = path.join(repositoryRoot, "tmp", "baseline-verification");

    try {
        const results = await captureStableBaseline({
            browser,
            repositoryRoot,
            outputDirectory,
            verificationDirectory,
        });
        const { formatComparison } = require("./compare-baseline");
        process.stdout.write(`browser: ${channel}\n`);
        process.stdout.write(`stability: ${formatComparison(results)}\n`);
        if (results.some((result) => !result.match)) process.exitCode = 1;
    } finally {
        await browser.close();
    }
}

if (require.main === module) {
    main().catch((error) => {
        process.stderr.write(`${error.message}\n`);
        process.exitCode = 1;
    });
}

module.exports = {
    CAPTURE_LOCALE,
    CAPTURE_TIMEZONE,
    DEFAULT_FIXED_TIME,
    captureScreenshots,
    captureStableBaseline,
    createCapturePlans,
    createPageOptions,
    installFixedClock,
    launchInstalledBrowser,
    primeFullPageRendering,
    preparePageForCapture,
    waitForVisualStability,
};
