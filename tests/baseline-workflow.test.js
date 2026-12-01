const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const repositoryRoot = path.resolve(__dirname, "..");

test("npm 기준선 명령을 캡처·비교·갱신·안정성 검사로 분리한다", () => {
    const packageJson = require("../package.json");

    assert.deepEqual(
        Object.fromEntries(Object.entries(packageJson.scripts).filter(([name]) => name.startsWith("baseline:"))),
        {
            "baseline:capture": "node scripts/baseline-workflow.js capture",
            "baseline:compare": "node scripts/baseline-workflow.js compare",
            "baseline:update": "node scripts/baseline-workflow.js update",
            "baseline:verify": "node scripts/baseline-workflow.js verify",
        },
    );
});

test("시간 옵션이 없으면 다른 플래그와 무관하게 기본 고정 시각을 사용한다", () => {
    const { parseFixedTime } = require("../scripts/baseline-workflow");
    const { DEFAULT_FIXED_TIME } = require("../scripts/capture-baseline");

    assert.equal(parseFixedTime(["--yes"]), DEFAULT_FIXED_TIME);
});

test("캡처 페이지는 한국 시간대와 한국어 locale을 사용한다", () => {
    const { createPageOptions } = require("../scripts/capture-baseline");

    assert.deepEqual(createPageOptions(1440), {
        viewport: { width: 1440, height: 1200 },
        deviceScaleFactor: 1,
        timezoneId: "Asia/Seoul",
        locale: "ko-KR",
    });
});

test("한 캡처 세트는 locale과 timezone이 고정된 BrowserContext 하나를 재사용한다", async () => {
    const { captureAllScreenshots } = require("../scripts/baseline-workflow");
    const calls = [];
    const context = {
        newPage: async () => ({ setViewportSize: async () => {} }),
        close: async () => calls.push(["context-close"]),
    };
    const browser = {
        newContext: async (options) => {
            calls.push(["new-context", options]);
            return context;
        },
    };

    await captureAllScreenshots({
        browser,
        repositoryRoot: "repo",
        outputDirectory: "tmp/current",
        capturePages: async ({ browser: surface }) => calls.push(["pages", surface]),
        captureStates: async ({ browser: surface }) => calls.push(["states", surface]),
    });

    assert.deepEqual(calls[0], ["new-context", { timezoneId: "Asia/Seoul", locale: "ko-KR" }]);
    assert.equal(calls[1][0], "pages");
    assert.equal(calls[2][0], "states");
    assert.equal(calls[1][1], calls[2][1]);
    assert.deepEqual(calls[3], ["context-close"]);
});

test("안정성 검사는 같은 캡처 surface를 두 세트에 재사용할 수 있다", async () => {
    const { captureAllScreenshots } = require("../scripts/baseline-workflow");
    const surface = { newPage: async () => ({}) };
    const calls = [];
    const options = {
        captureSurface: surface,
        repositoryRoot: "repo",
        capturePages: async ({ browser, outputDirectory }) => calls.push(["pages", browser, outputDirectory]),
        captureStates: async ({ browser, outputDirectory }) => calls.push(["states", browser, outputDirectory]),
    };

    await captureAllScreenshots({ ...options, outputDirectory: "tmp/verify/first" });
    await captureAllScreenshots({ ...options, outputDirectory: "tmp/verify/second" });

    assert.equal(calls.length, 4);
    assert.ok(calls.every(([, browser]) => browser === surface));
});

test("Playwright clock으로 캡처 시간을 고정한다", async () => {
    const { installFixedClock } = require("../scripts/capture-baseline");
    const calls = [];
    const page = {
        clock: { setFixedTime: async (time) => calls.push(time) },
        addInitScript: async () => assert.fail("fallback should not be used"),
    };

    await installFixedClock(page, "2026-11-18T12:00:00+09:00");

    assert.deepEqual(calls, ["2026-11-18T12:00:00+09:00"]);
});

test("Playwright clock이 없으면 초기화 스크립트로 Date를 고정한다", async () => {
    const { installFixedClock } = require("../scripts/capture-baseline");
    const calls = [];
    const page = { addInitScript: async (...args) => calls.push(args) };

    await installFixedClock(page, "2026-11-18T12:00:00+09:00");

    assert.equal(calls.length, 1);
    assert.equal(typeof calls[0][0], "function");
    assert.deepEqual(calls[0][1], { timestamp: Date.parse("2026-11-18T12:00:00+09:00") });
});

test("푸터 연도는 캡처 고정 시계의 Date 연도를 사용한다", () => {
    const layoutSource = fs.readFileSync(path.join(repositoryRoot, "common", "layout.js"), "utf8");
    const { DEFAULT_FIXED_TIME } = require("../scripts/capture-baseline");

    assert.match(layoutSource, /const currentYear = new Date\(\)\.getFullYear\(\);/);
    assert.match(layoutSource, /COPYRIGHT\(C\)\$\{currentYear\}/);
    assert.equal(new Date(DEFAULT_FIXED_TIME).getFullYear(), 2026);
});

test("포커스 상태는 마우스를 치우고 전체 목록의 첫 터미널 버튼 focus와 non-hover를 확인한다", async () => {
    const { applyHomeState } = require("../scripts/capture-home-states");
    const calls = [];
    let tabCount = 0;
    const page = {
        locator: () => ({}),
        mouse: { move: async (x, y) => calls.push(["mouse", x, y]) },
        keyboard: { press: async () => { tabCount += 1; } },
        evaluate: async (_callback, argument) => {
            if (typeof argument === "string") return tabCount === 1;
            calls.push(["verify", argument.selector]);
            return { focused: true, hovered: false };
        },
        waitForTimeout: async () => {},
    };

    const state = await applyHomeState(page, "region-focus");

    assert.deepEqual(state, { captureSelector: ".portal-v2-region-list" });
    assert.deepEqual(calls, [
        ["mouse", 0, 0],
        ["verify", '.portal-v2-region-list .region-quick-btn[data-terminal-id="gunsan-coastal"]'],
    ]);
});

test("상태 캡처 전에 animation 종료와 두 프레임을 기다린다", async () => {
    const { captureHomeStates } = require("../scripts/capture-home-states");
    const calls = [];
    const page = {
        goto: async () => {},
        locator: () => ({ boundingBox: async () => ({ x: 0, y: 0, width: 100, height: 100 }) }),
        screenshot: async () => calls.push("screenshot"),
        close: async () => {},
    };

    await captureHomeStates({
        browser: { newPage: async () => page },
        repositoryRoot: path.parse(repositoryRoot).root,
        outputDirectory: "tmp/current/home-states",
        ensureDirectory: async () => {},
        installClock: async () => {},
        prepare: async () => {},
        prepareDocument: async () => "file:///repo/index.html",
        applyState: async () => ({ captureSelector: "#capture-target" }),
        waitForStability: async () => calls.push("stable"),
    });

    assert.deepEqual(calls, Array(15).fill(["stable", "screenshot"]).flat());
});

test("전체 비교는 home·legacy·home-states 23장을 포함한다", async () => {
    const { compareAllDirectories } = require("../scripts/compare-baseline");
    const pageResults = Array.from({ length: 8 }, (_, index) => ({ pageId: index < 4 ? "home" : "legacy", width: 390, match: true }));
    const stateResults = Array.from({ length: 15 }, (_, index) => ({ width: 390, stateId: `state-${index}`, match: true }));

    const results = await compareAllDirectories("tmp/baseline", "tmp/current", {
        comparePages: async () => pageResults,
        compareStates: async () => stateResults,
    });

    assert.equal(results.length, 23);
    assert.deepEqual(results.slice(8), stateResults.map((result) => ({ pageId: "home-states", ...result })));
});

test("전체 비교 결과는 상태명과 픽셀 수를 출력한다", () => {
    const { formatAllComparison } = require("../scripts/compare-baseline");
    const output = formatAllComparison([{
        pageId: "home-states",
        width: 1440,
        stateId: "region-focus",
        match: false,
        differentPixels: 1,
        bounds: { left: 276, top: 214, right: 276, bottom: 214 },
    }]);

    assert.match(output, /home-states 1440px region-focus: 1 pixels/);
});

test("현재 캡처가 없으면 baseline:capture 안내를 제공한다", async () => {
    const { ensureCurrentCapture } = require("../scripts/baseline-workflow");

    await assert.rejects(
        ensureCurrentCapture("tmp/current", async () => { throw Object.assign(new Error("missing"), { code: "ENOENT" }); }),
        /npm run baseline:capture/,
    );
});

test("baseline:update는 --yes 확인 없이는 캡처하거나 이동하지 않는다", async () => {
    const { updateBaseline } = require("../scripts/baseline-workflow");
    const calls = [];

    const result = await updateBaseline({
        confirmed: false,
        capture: async () => calls.push("capture"),
        move: async () => calls.push("move"),
    });

    assert.equal(result.updated, false);
    assert.match(result.message, /--yes/);
    assert.deepEqual(calls, []);
});

test("baseline:update는 새 기준선에 캡처 메타데이터를 기록한 뒤 교체한다", async () => {
    const { updateBaseline } = require("../scripts/baseline-workflow");
    const calls = [];

    await updateBaseline({
        confirmed: true,
        baselineDirectory: "tmp/baseline",
        nextDirectory: "tmp/baseline-next",
        previousDirectory: "tmp/baseline-prev",
        capture: async (directory) => {
            calls.push(["capture", directory]);
            return { channel: "msedge" };
        },
        writeMetadata: async (directory, captureResult) => calls.push(["metadata", directory, captureResult.channel]),
        remove: async (directory) => calls.push(["remove", directory]),
        exists: async () => true,
        move: async (source, destination) => calls.push(["move", source, destination]),
    });

    assert.deepEqual(calls, [
        ["remove", "tmp/baseline-next"],
        ["capture", "tmp/baseline-next"],
        ["metadata", "tmp/baseline-next", "msedge"],
        ["remove", "tmp/baseline-prev"],
        ["move", "tmp/baseline", "tmp/baseline-prev"],
        ["move", "tmp/baseline-next", "tmp/baseline"],
    ]);
});

test("BASELINE.txt는 기준선 코드 상태와 23장 구성을 기록한다", () => {
    const { formatBaselineMetadata } = require("../scripts/baseline-workflow");
    const output = formatBaselineMetadata({
        generatedAt: "2026-11-18T03:00:00.000Z",
        gitHead: "abc123",
        gitClean: false,
        fixedTime: "2026-11-18T12:00:00+09:00",
        playwrightVersion: "1.65.1",
        browserChannel: "msedge",
        counts: { home: 4, legacy: 4, homeStates: 15 },
    });

    assert.match(output, /date: 2026-11-18T03:00:00\.000Z/);
    assert.match(output, /git HEAD: abc123/);
    assert.match(output, /git status clean: no/);
    assert.match(output, /fixed time: 2026-11-18T12:00:00\+09:00/);
    assert.match(output, /Playwright: 1\.65\.1/);
    assert.match(output, /browser channel: msedge/);
    assert.match(output, /home: 4/);
    assert.match(output, /legacy: 4/);
    assert.match(output, /home-states: 15/);
    assert.match(output, /total: 23/);
});

test("baseline:verify는 기준선 밖에 두 번 캡처하고 23장을 비교한다", async () => {
    const { verifyCaptureStability } = require("../scripts/baseline-workflow");
    const calls = [];
    const results = Array.from({ length: 23 }, () => ({ match: true }));

    const actual = await verifyCaptureStability({
        firstDirectory: "tmp/verify/first",
        secondDirectory: "tmp/verify/second",
        capture: async (directory) => calls.push(["capture", directory]),
        compare: async (before, after) => {
            calls.push(["compare", before, after]);
            return results;
        },
    });

    assert.equal(actual, results);
    assert.deepEqual(calls, [
        ["capture", "tmp/verify/first"],
        ["capture", "tmp/verify/second"],
        ["compare", "tmp/verify/first", "tmp/verify/second"],
    ]);
});
