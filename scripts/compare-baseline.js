
const fs = require("node:fs/promises");
const path = require("node:path");
const { PNG } = require("pngjs");
const { createCapturePlans } = require("./capture-baseline");

function comparePngBuffers(beforeBuffer, afterBuffer) {
    const before = PNG.sync.read(beforeBuffer);
    const after = PNG.sync.read(afterBuffer);

    if (before.width !== after.width || before.height !== after.height) {
        return {
            match: false,
            differentPixels: Math.max(before.width * before.height, after.width * after.height),
            bounds: {
                left: 0,
                top: 0,
                right: Math.max(before.width, after.width) - 1,
                bottom: Math.max(before.height, after.height) - 1,
            },
        };
    }

    let differentPixels = 0;
    let left = before.width;
    let top = before.height;
    let right = -1;
    let bottom = -1;

    for (let y = 0; y < before.height; y += 1) {
        for (let x = 0; x < before.width; x += 1) {
            const offset = (y * before.width + x) * 4;
            const matches = [0, 1, 2, 3].every((channel) => (
                before.data[offset + channel] === after.data[offset + channel]
            ));

            if (!matches) {
                differentPixels += 1;
                left = Math.min(left, x);
                top = Math.min(top, y);
                right = Math.max(right, x);
                bottom = Math.max(bottom, y);
            }
        }
    }

    return {
        match: differentPixels === 0,
        differentPixels,
        bounds: differentPixels === 0 ? null : { left, top, right, bottom },
    };
}

async function compareBaselineDirectories(
    beforeDirectory,
    afterDirectory,
    readFile = (filePath) => fs.readFile(filePath),
) {
    const beforePlans = createCapturePlans(beforeDirectory);

    return Promise.all(beforePlans.map(async ({ pageId, width, outputPath }) => {
        const afterPath = path.join(afterDirectory, pageId, `${width}.png`);
        const [beforeBuffer, afterBuffer] = await Promise.all([
            readFile(outputPath),
            readFile(afterPath),
        ]);

        return { pageId, width, ...comparePngBuffers(beforeBuffer, afterBuffer) };
    }));
}

function formatComparison(results) {
    const differences = results.filter((result) => !result.match);
    if (differences.length === 0) return `match: ${results.length}/${results.length}`;

    const details = differences.map(({ pageId, width, differentPixels, bounds }) => (
        `${pageId} ${width}px: ${differentPixels} pixels; bounds `
        + `${bounds.left},${bounds.top}-${bounds.right},${bounds.bottom}`
    ));
    return [`different: ${differences.length}/${results.length}`, ...details].join("\n");
}

async function compareAllDirectories(beforeDirectory, afterDirectory, dependencies = {}) {
    const comparePages = dependencies.comparePages || compareBaselineDirectories;
    const compareStates = dependencies.compareStates
        || require("./capture-home-states").compareHomeStateDirectories;
    const [pageResults, stateResults] = await Promise.all([
        comparePages(beforeDirectory, afterDirectory),
        compareStates(
            path.join(beforeDirectory, "home-states"),
            path.join(afterDirectory, "home-states"),
        ),
    ]);
    return [
        ...pageResults,
        ...stateResults.map((result) => ({ pageId: "home-states", ...result })),
    ];
}

function formatAllComparison(results) {
    const differences = results.filter((result) => !result.match);
    if (differences.length === 0) return `match: ${results.length}/${results.length}`;

    const details = differences.map(({ pageId, width, stateId, differentPixels, bounds }) => {
        const state = stateId ? ` ${stateId}` : "";
        const boundary = bounds
            ? `; bounds ${bounds.left},${bounds.top}-${bounds.right},${bounds.bottom}`
            : "";
        return `${pageId} ${width}px${state}: ${differentPixels} pixels${boundary}`;
    });
    return [`different: ${differences.length}/${results.length}`, ...details].join("\n");
}

async function main() {
    const repositoryRoot = path.resolve(__dirname, "..");
    const beforeDirectory = path.resolve(process.argv[2] || path.join(repositoryRoot, "tmp", "baseline"));
    const afterDirectory = path.resolve(process.argv[3] || path.join(repositoryRoot, "tmp", "current"));
    const results = await compareBaselineDirectories(beforeDirectory, afterDirectory);

    process.stdout.write(`${formatComparison(results)}\n`);
    if (results.some((result) => !result.match)) process.exitCode = 1;
}

if (require.main === module) {
    main().catch((error) => {
        process.stderr.write(`${error.message}\n`);
        process.exitCode = 1;
    });
}

module.exports = {
    compareAllDirectories,
    compareBaselineDirectories,
    comparePngBuffers,
    formatAllComparison,
    formatComparison,
};
