
const path = require("node:path");

function countViolations(results) {
    return results.reduce((total, result) => total + result.warnings.length, 0);
}

async function runStylelint(stylelint, write = (message) => process.stdout.write(message)) {
    const repositoryRoot = path.resolve(__dirname, "..");
    const report = await stylelint.lint({
        files: path.join(repositoryRoot, "common", "style.css"),
        configFile: path.join(repositoryRoot, ".stylelintrc.json"),
    });
    const violationCount = countViolations(report.results);

    write(`${violationCount}\n`);
    return violationCount;
}

async function main() {
    const { default: stylelint } = await import("stylelint");
    await runStylelint(stylelint);
}

if (require.main === module) {
    main().catch((error) => {
        process.stderr.write(`${error.message}\n`);
        process.exitCode = 1;
    });
}

module.exports = { countViolations, runStylelint };
