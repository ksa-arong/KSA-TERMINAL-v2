
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const {
    DEFAULT_FIXED_TIME,
    createPageOptions,
    installFixedClock,
    launchInstalledBrowser,
    preparePageForCapture,
    waitForVisualStability,
} = require("./capture-baseline");
const { comparePngBuffers } = require("./compare-baseline");

const statesByWidth = new Map([
    [1440, ["region-selected", "terminal-marker-selected", "region-hover", "region-focus", "national-reset"]],
    [390, ["region-selected", "terminal-marker-selected", "region-focus", "mobile-menu-open", "national-reset"]],
]);
const englishJejuRouteWidths = [1440, 1024, 841, 840, 700];
const westCoastTabSelector = '.terminal-directory-tabs [data-coast-tab="west"]';
const primaryTerminalButtonSelector = '.portal-v2-region-list .region-quick-btn[data-terminal-id="mokpo-coastal"]';
const jejuCoastalButtonSelector = '.portal-v2-region-list .region-quick-btn[data-terminal-id="jeju-coastal"]';
const firstRegionButtonSelector = '.portal-v2-region-list .region-quick-btn[data-terminal-id="gunsan-coastal"]';
const finderSelector = ".portal-v2-finder__body";

function rectIntersectionArea(first, second) {
    const width = Math.max(0, Math.min(first.right, second.right) - Math.max(first.left, second.left));
    const height = Math.max(0, Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top));
    return width * height;
}

function validateEnglishRouteCardLayout(measurement, width) {
    if (measurement.lang !== "en") {
        throw new Error(`English route layout failed at ${width}px: expected document lang "en", received "${measurement.lang}".`);
    }
    if (measurement.cards.length !== 3) {
        throw new Error(`English route layout failed at ${width}px: expected 3 cards, received ${measurement.cards.length}.`);
    }

    measurement.cards.forEach((card, index) => {
        if (rectIntersectionArea(card.labelTextRect, card.valueTextRect) > 0) {
            throw new Error(`English route layout failed at ${width}px, card index ${index}: label/value text overlap.`);
        }

        const outside = card.visibleChildRects.some((child) => (
            child.left <= card.cardRect.left - 0.5
            || child.right >= card.cardRect.right + 0.5
            || child.top <= card.cardRect.top - 0.5
            || child.bottom >= card.cardRect.bottom + 0.5
        ));
        if (outside) {
            throw new Error(`English route layout failed at ${width}px, card index ${index}: visible child outside card.`);
        }
    });

    if (measurement.weatherBottom > measurement.finderBottom) {
        throw new Error(`English route layout failed at ${width}px, card index n/a: weather bottom clipping.`);
    }
    if (measurement.finderScrollHeight > measurement.finderClientHeight) {
        throw new Error(`English route layout failed at ${width}px, card index n/a: finder scrollHeight exceeds clientHeight.`);
    }
}

async function assertEnglishRouteCardLayout(page, width) {
    const measurement = await page.evaluate(() => {
        const toRect = (value) => ({
            left: value.left,
            top: value.top,
            right: value.right,
            bottom: value.bottom,
        });
        const textRect = (element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            return toRect(range.getBoundingClientRect());
        };
        const finder = document.querySelector(".portal-v2-finder__body");
        const weather = document.querySelector(".portal-v2-weather");
        const finderRect = finder.getBoundingClientRect();
        const weatherRect = weather.getBoundingClientRect();
        const cards = [...document.querySelectorAll("[data-v2-terminal-routes] .portal-v2-route-destination-card")].map((card) => ({
            cardRect: toRect(card.getBoundingClientRect()),
            labelTextRect: textRect(card.querySelector(".portal-v2-route-card__duration-label")),
            valueTextRect: textRect(card.querySelector(".portal-v2-route-card__duration-value")),
            visibleChildRects: [...card.querySelectorAll("*")]
                .filter((element) => {
                    const style = getComputedStyle(element);
                    return style.display !== "none"
                        && style.visibility !== "hidden"
                        && element.getClientRects().length > 0;
                })
                .map((element) => toRect(element.getBoundingClientRect())),
        }));

        return {
            cards,
            finderBottom: finderRect.bottom,
            finderScrollHeight: finder.scrollHeight,
            finderClientHeight: finder.clientHeight,
            lang: document.documentElement.lang,
            weatherBottom: weatherRect.bottom,
        };
    });

    validateEnglishRouteCardLayout(measurement, width);
}

function createHomeStatePlans(outputDirectory) {
    const koreanPlans = [...statesByWidth].flatMap(([width, stateIds]) => stateIds.map((stateId) => ({
        width,
        stateId,
        outputPath: path.join(outputDirectory, String(width), `${stateId}.png`),
    })));
    const englishPlans = englishJejuRouteWidths.map((width) => ({
        width,
        stateId: "english-jeju-route-cards",
        locale: "en",
        outputPath: path.join(outputDirectory, "en", String(width), "jeju-route-cards.png"),
    }));

    return [...koreanPlans, ...englishPlans];
}

async function prepareHomeStateDocument(
    page,
    repositoryRoot,
    plan,
    readFile = (filePath, encoding) => fs.readFile(filePath, encoding),
) {
    const indexPath = path.join(repositoryRoot, "index.html");
    if (plan.locale !== "en") return pathToFileURL(indexPath).href;

    const source = await readFile(indexPath, "utf8");
    const body = source.replace("<head>", '<head>\n    <base href="../">');
    if (body === source) throw new Error("index.html is missing its head element.");
    const url = pathToFileURL(path.join(repositoryRoot, "en", "index.html")).href;
    await page.route(url, (route) => route.fulfill({
        body,
        contentType: "text/html; charset=utf-8",
    }));
    return url;
}

async function tabToSelector(page, selector, maximumTabs = 40) {
    for (let index = 0; index < maximumTabs; index += 1) {
        await page.keyboard.press("Tab");
        const matched = await page.evaluate(
            (targetSelector) => document.activeElement?.matches(targetSelector) || false,
            selector,
        );
        if (matched) return;
    }

    throw new Error(`Keyboard focus did not reach ${selector} after ${maximumTabs} Tab presses.`);
}

async function applyHomeState(page, stateId) {
    const selectPrimaryTerminal = async () => {
        await page.locator(westCoastTabSelector).click();
        await page.locator(primaryTerminalButtonSelector).click();
    };

    if (stateId === "english-jeju-route-cards") {
        await page.locator(jejuCoastalButtonSelector).click();
        await page.waitForTimeout(250);
        return {
            captureSelector: finderSelector,
            selectedRegion: "jeju",
            locale: "en",
            scrollIntoView: true,
        };
    }

    if (stateId === "region-selected") {
        await selectPrimaryTerminal();
        await page.waitForTimeout(250);
        return { captureSelector: finderSelector, selectedRegion: "mokpo" };
    }

    if (stateId === "terminal-marker-selected") {
        await selectPrimaryTerminal();
        if (page.viewportSize?.()?.width <= 700) {
            await page.locator('[data-v2-mobile-map-toggle]').click();
        }
        const markers = page.locator(".portal-terminal-map-pin");
        await markers.first().waitFor({ state: "visible" });
        const marker = markers.nth(1);
        const selectedTerminal = await marker.getAttribute("aria-label");
        await marker.click();
        await page.waitForTimeout(250);
        return { captureSelector: finderSelector, selectedRegion: "mokpo", selectedTerminal };
    }

    if (stateId === "region-hover") {
        await page.locator(westCoastTabSelector).click();
        await page.locator(primaryTerminalButtonSelector).hover();
        await page.waitForTimeout(100);
        return { captureSelector: ".portal-v2-region-list", selectedRegion: "mokpo" };
    }

    if (stateId === "region-focus") {
        await page.mouse.move(0, 0);
        await tabToSelector(page, firstRegionButtonSelector);
        const focusState = await page.evaluate(({ selector }) => ({
            focused: document.activeElement?.matches(selector) || false,
            hovered: document.activeElement?.matches(":hover") || false,
        }), { selector: firstRegionButtonSelector });
        if (!focusState.focused) throw new Error("The first region button did not retain keyboard focus.");
        if (focusState.hovered) throw new Error("The focused region button is also affected by pointer hover.");
        await page.waitForTimeout(100);
        return { captureSelector: ".portal-v2-region-list" };
    }

    if (stateId === "mobile-menu-open") {
        await page.locator(".menu-button").click();
        await page.locator("#mobile-menu-panel").waitFor({ state: "visible" });
        await page.waitForTimeout(100);
        return { captureSelector: "#mobile-menu-panel" };
    }

    if (stateId === "national-reset") {
        await selectPrimaryTerminal();
        if (page.viewportSize?.()?.width <= 700) {
            await page.locator('[data-v2-mobile-map-toggle]').click();
        }
        await page.locator("[data-v2-map-reset]").click();
        await page.waitForTimeout(250);
        return { captureSelector: finderSelector, selectedRegion: "mokpo" };
    }

    throw new Error(`Unknown home state: ${stateId}`);
}

async function captureHomeStates({
    browser,
    repositoryRoot,
    outputDirectory,
    fixedTime = DEFAULT_FIXED_TIME,
    ensureDirectory = (directory) => fs.mkdir(directory, { recursive: true }),
    installClock = installFixedClock,
    prepare = preparePageForCapture,
    prepareDocument = prepareHomeStateDocument,
    applyState = applyHomeState,
    waitForStability = waitForVisualStability,
    guardEnglishLayout = assertEnglishRouteCardLayout,
}) {
    const plans = createHomeStatePlans(outputDirectory);
    const directories = new Set(plans.map((plan) => path.dirname(plan.outputPath)));
    await Promise.all([...directories].map((directory) => ensureDirectory(directory)));
    const metadata = [];

    for (const plan of plans) {
        const page = await browser.newPage(createPageOptions(plan.width));

        try {
            await installClock(page, fixedTime);
            const pageUrl = await prepareDocument(page, repositoryRoot, plan);
            await page.goto(pageUrl, {
                waitUntil: "domcontentloaded",
            });
            await prepare(page);
            const state = await applyState(page, plan.stateId);
            await waitForStability(page);
            const captureTarget = page.locator(state.captureSelector);
            if (state.scrollIntoView) await captureTarget.scrollIntoViewIfNeeded();
            if (state.locale === "en") await guardEnglishLayout(page, plan.width);
            if (state.locale === "en") {
                await captureTarget.screenshot({
                    path: plan.outputPath,
                    caret: "hide",
                });
                metadata.push({ ...plan, ...state });
                continue;
            }
            const captureBox = await captureTarget.boundingBox();
            if (!captureBox) throw new Error(`Capture target is not visible: ${state.captureSelector}`);
            await page.screenshot({
                path: plan.outputPath,
                clip: captureBox,
                caret: "hide",
            });
            metadata.push({ ...plan, ...state });
        } finally {
            await page.close();
        }
    }

    return metadata;
}

async function compareHomeStateDirectories(
    beforeDirectory,
    afterDirectory,
    readFile = (filePath) => fs.readFile(filePath),
) {
    const plans = createHomeStatePlans(beforeDirectory);

    return Promise.all(plans.map(async ({ width, stateId, locale, outputPath }) => {
        const afterPath = path.join(afterDirectory, path.relative(beforeDirectory, outputPath));
        const [beforeBuffer, afterBuffer] = await Promise.all([
            readFile(outputPath),
            readFile(afterPath),
        ]);
        return { width, stateId, ...(locale ? { locale } : {}), ...comparePngBuffers(beforeBuffer, afterBuffer) };
    }));
}

async function captureStableHomeStates({
    browser,
    repositoryRoot,
    outputDirectory,
    verificationDirectory,
    capture = captureHomeStates,
    compare = compareHomeStateDirectories,
}) {
    const metadata = await capture({ browser, repositoryRoot, outputDirectory });
    await capture({ browser, repositoryRoot, outputDirectory: verificationDirectory });
    const comparison = await compare(outputDirectory, verificationDirectory);
    return { metadata, comparison };
}

function formatHomeStateComparison(results) {
    const differences = results.filter((result) => !result.match);
    if (differences.length === 0) return `match: ${results.length}/${results.length}`;

    const details = differences.map(({ width, stateId, differentPixels, bounds }) => (
        `${width}px ${stateId}: ${differentPixels} pixels; bounds `
        + `${bounds.left},${bounds.top}-${bounds.right},${bounds.bottom}`
    ));
    return [`different: ${differences.length}/${results.length}`, ...details].join("\n");
}

async function main() {
    const { chromium } = await import("playwright-core");
    const repositoryRoot = path.resolve(__dirname, "..");
    const outputDirectory = path.join(repositoryRoot, "tmp", "baseline", "home-states");
    const verificationDirectory = path.join(repositoryRoot, "tmp", "baseline-verification", "home-states");
    const { browser, channel } = await launchInstalledBrowser(chromium);

    try {
        const { metadata, comparison } = await captureStableHomeStates({
            browser,
            repositoryRoot,
            outputDirectory,
            verificationDirectory,
        });
        const selectedRegions = [...new Set(metadata.map((item) => item.selectedRegion).filter(Boolean))];
        const selectedTerminals = [...new Set(metadata.map((item) => item.selectedTerminal).filter(Boolean))];
        process.stdout.write(`browser: ${channel}\n`);
        process.stdout.write(`selected regions: ${selectedRegions.join(", ")}\n`);
        process.stdout.write(`selected terminals: ${selectedTerminals.join(", ")}\n`);
        process.stdout.write(`stability: ${formatHomeStateComparison(comparison)}\n`);
        if (comparison.some((result) => !result.match)) process.exitCode = 1;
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
    applyHomeState,
    assertEnglishRouteCardLayout,
    captureHomeStates,
    captureStableHomeStates,
    compareHomeStateDirectories,
    createHomeStatePlans,
    formatHomeStateComparison,
    prepareHomeStateDocument,
    tabToSelector,
    validateEnglishRouteCardLayout,
};
