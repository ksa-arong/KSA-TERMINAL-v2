const fs = require("node:fs/promises");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const {
    CAPTURE_LOCALE,
    CAPTURE_TIMEZONE,
    DEFAULT_FIXED_TIME,
    captureScreenshots,
    launchInstalledBrowser,
} = require("./capture-baseline");
const { captureHomeStates } = require("./capture-home-states");
const { compareAllDirectories, formatAllComparison } = require("./compare-baseline");

const execFileAsync = promisify(execFile);

function workflowPaths(repositoryRoot) {
    const temporaryRoot = path.join(repositoryRoot, "tmp");
    return {
        current: path.join(temporaryRoot, "current"),
        baseline: path.join(temporaryRoot, "baseline"),
        baselineNext: path.join(temporaryRoot, "baseline-next"),
        baselinePrevious: path.join(temporaryRoot, "baseline-prev"),
        verifyFirst: path.join(temporaryRoot, "verify", "first"),
        verifySecond: path.join(temporaryRoot, "verify", "second"),
    };
}

function parseFixedTime(args) {
    const inline = args.find((argument) => argument.startsWith("--time="));
    const timeIndex = args.indexOf("--time");
    let fixedTime = DEFAULT_FIXED_TIME;
    if (inline) fixedTime = inline.slice("--time=".length);
    if (timeIndex !== -1) {
        if (!args[timeIndex + 1]) throw new Error("--time requires an ISO-8601 value.");
        fixedTime = args[timeIndex + 1];
    }
    if (!Number.isFinite(Date.parse(fixedTime))) throw new Error(`Invalid --time value: ${fixedTime}`);
    return fixedTime;
}

async function createCaptureSurface(browser) {
    const context = await browser.newContext({
        timezoneId: CAPTURE_TIMEZONE,
        locale: CAPTURE_LOCALE,
    });
    return {
        surface: {
            newPage: async (options) => {
                const page = await context.newPage();
                await page.setViewportSize(options.viewport);
                return page;
            },
        },
        close: () => context.close(),
    };
}

async function captureAllScreenshots({
    browser,
    captureSurface,
    repositoryRoot,
    outputDirectory,
    fixedTime = DEFAULT_FIXED_TIME,
    capturePages = captureScreenshots,
    captureStates = captureHomeStates,
}) {
    const ownedSurface = captureSurface ? null : await createCaptureSurface(browser);
    const surface = captureSurface || ownedSurface.surface;

    try {
        await capturePages({ browser: surface, repositoryRoot, outputDirectory, fixedTime });
        return await captureStates({
            browser: surface,
            repositoryRoot,
            outputDirectory: path.join(outputDirectory, "home-states"),
            fixedTime,
        });
    } finally {
        if (ownedSurface) await ownedSurface.close();
    }
}

async function ensureCurrentCapture(currentDirectory, access = (directory) => fs.access(directory)) {
    try {
        await access(currentDirectory);
    } catch (error) {
        if (error.code === "ENOENT") {
            throw new Error("tmp/current is missing. Run npm run baseline:capture first.");
        }
        throw error;
    }
}

async function pathExists(target, access = (filePath) => fs.access(filePath)) {
    try {
        await access(target);
        return true;
    } catch (error) {
        if (error.code === "ENOENT") return false;
        throw error;
    }
}

function formatBaselineMetadata({
    generatedAt,
    gitHead,
    gitClean,
    fixedTime,
    playwrightVersion,
    browserChannel,
    counts,
}) {
    const total = counts.home + counts.legacy + counts.homeStates;
    return [
        `date: ${generatedAt}`,
        `git HEAD: ${gitHead}`,
        `git status clean: ${gitClean ? "yes" : "no"}`,
        `fixed time: ${fixedTime}`,
        `Playwright: ${playwrightVersion}`,
        `browser channel: ${browserChannel}`,
        `home: ${counts.home}`,
        `legacy: ${counts.legacy}`,
        `home-states: ${counts.homeStates}`,
        `total: ${total}`,
        "",
    ].join("\n");
}

async function countPngFiles(directory) {
    let count = 0;
    const entries = await fs.readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
        const entryPath = path.join(directory, entry.name);
        if (entry.isDirectory()) count += await countPngFiles(entryPath);
        if (entry.isFile() && path.extname(entry.name).toLowerCase() === ".png") count += 1;
    }
    return count;
}

async function writeBaselineMetadata({ repositoryRoot, baselineDirectory, fixedTime, browserChannel }) {
    const [{ stdout: head }, { stdout: status }] = await Promise.all([
        execFileAsync("git", ["rev-parse", "HEAD"], { cwd: repositoryRoot }),
        execFileAsync("git", ["status", "--porcelain"], { cwd: repositoryRoot }),
    ]);
    const counts = {
        home: await countPngFiles(path.join(baselineDirectory, "home")),
        legacy: await countPngFiles(path.join(baselineDirectory, "legacy")),
        homeStates: await countPngFiles(path.join(baselineDirectory, "home-states")),
    };
    const content = formatBaselineMetadata({
        generatedAt: new Date().toISOString(),
        gitHead: head.trim(),
        gitClean: status.trim() === "",
        fixedTime,
        playwrightVersion: require("playwright-core/package.json").version,
        browserChannel,
        counts,
    });
    await fs.writeFile(path.join(baselineDirectory, "BASELINE.txt"), content, "utf8");
}

async function updateBaseline({
    confirmed,
    baselineDirectory,
    nextDirectory,
    previousDirectory,
    capture,
    writeMetadata = async () => {},
    move = (source, destination) => fs.rename(source, destination),
    remove = (target) => fs.rm(target, { recursive: true, force: true }),
    exists = pathExists,
}) {
    if (!confirmed) {
        return {
            updated: false,
            message: "Baseline was not changed. Re-run with --yes to replace it intentionally.",
        };
    }

    await remove(nextDirectory);
    const captureResult = await capture(nextDirectory);
    await writeMetadata(nextDirectory, captureResult);
    await remove(previousDirectory);
    if (await exists(baselineDirectory)) await move(baselineDirectory, previousDirectory);
    await move(nextDirectory, baselineDirectory);
    return { updated: true, message: `Baseline updated: ${baselineDirectory}` };
}

async function verifyCaptureStability({ firstDirectory, secondDirectory, capture, compare }) {
    await capture(firstDirectory);
    await capture(secondDirectory);
    return compare(firstDirectory, secondDirectory);
}

async function withInstalledBrowser(callback) {
    const { chromium } = await import("playwright-core");
    const launched = await launchInstalledBrowser(chromium);
    try {
        const result = await callback(launched.browser);
        return { ...result, channel: launched.channel };
    } finally {
        await launched.browser.close();
    }
}

async function runCapture(repositoryRoot, outputDirectory, fixedTime) {
    return withInstalledBrowser(async (browser) => ({
        metadata: await captureAllScreenshots({ browser, repositoryRoot, outputDirectory, fixedTime }),
    }));
}

async function main(args = process.argv.slice(2)) {
    const command = args[0];
    const repositoryRoot = path.resolve(__dirname, "..");
    const paths = workflowPaths(repositoryRoot);
    const fixedTime = parseFixedTime(args.slice(1));

    if (command === "capture") {
        const result = await runCapture(repositoryRoot, paths.current, fixedTime);
        process.stdout.write(`browser: ${result.channel}\noutput: ${paths.current}\ntime: ${fixedTime}\n`);
        return;
    }

    if (command === "compare") {
        await ensureCurrentCapture(paths.current);
        const results = await compareAllDirectories(paths.baseline, paths.current);
        process.stdout.write(`${formatAllComparison(results)}\n`);
        if (results.some((result) => !result.match)) process.exitCode = 1;
        return;
    }

    if (command === "update") {
        const confirmed = args.includes("--yes");
        if (!confirmed) {
            process.stdout.write("Baseline was not changed. Re-run with --yes to replace it intentionally.\n");
            return;
        }
        let browserChannel = "";
        const result = await updateBaseline({
            confirmed,
            baselineDirectory: paths.baseline,
            nextDirectory: paths.baselineNext,
            previousDirectory: paths.baselinePrevious,
            capture: async (directory) => {
                const captureResult = await runCapture(repositoryRoot, directory, fixedTime);
                browserChannel = captureResult.channel;
                return captureResult;
            },
            writeMetadata: (directory, captureResult) => writeBaselineMetadata({
                repositoryRoot,
                baselineDirectory: directory,
                fixedTime,
                browserChannel: captureResult.channel,
            }),
        });
        process.stdout.write(`browser: ${browserChannel}\n${result.message}\nprevious: ${paths.baselinePrevious}\ntime: ${fixedTime}\n`);
        return;
    }

    if (command === "verify") {
        await fs.rm(path.dirname(paths.verifyFirst), { recursive: true, force: true });
        const verification = await withInstalledBrowser(async (browser) => {
            const sharedSurface = await createCaptureSurface(browser);
            try {
                const capture = (directory) => captureAllScreenshots({
                    captureSurface: sharedSurface.surface,
                    repositoryRoot,
                    outputDirectory: directory,
                    fixedTime,
                });
                const results = await verifyCaptureStability({
                    firstDirectory: paths.verifyFirst,
                    secondDirectory: paths.verifySecond,
                    capture,
                    compare: compareAllDirectories,
                });
                return { results };
            } finally {
                await sharedSurface.close();
            }
        });
        process.stdout.write(`browser: ${verification.channel}\n${formatAllComparison(verification.results)}\ntime: ${fixedTime}\n`);
        if (verification.results.some((result) => !result.match)) process.exitCode = 1;
        return;
    }

    throw new Error("Usage: node scripts/baseline-workflow.js <capture|compare|update|verify> [--yes] [--time ISO-8601]");
}

if (require.main === module) {
    main().catch((error) => {
        process.stderr.write(`${error.message}\n`);
        process.exitCode = 1;
    });
}

module.exports = {
    captureAllScreenshots,
    createCaptureSurface,
    ensureCurrentCapture,
    formatBaselineMetadata,
    main,
    parseFixedTime,
    updateBaseline,
    verifyCaptureStability,
    writeBaselineMetadata,
    workflowPaths,
};
