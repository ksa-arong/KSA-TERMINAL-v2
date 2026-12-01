const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const repositoryRoot = path.resolve(__dirname, "..");

test("CSS lint 기준선 스크립트를 제공한다", () => {
    assert.equal(fs.existsSync(path.join(repositoryRoot, "scripts", "lint-css.js")), true);
});

test("index 화면 캡처 스크립트를 제공한다", () => {
    assert.equal(fs.existsSync(path.join(repositoryRoot, "scripts", "capture-baseline.js")), true);
});

test("기준선 비교 스크립트를 제공한다", () => {
    assert.equal(fs.existsSync(path.join(repositoryRoot, "scripts", "compare-baseline.js")), true);
});

test("홈 상호작용 상태 캡처 스크립트를 제공한다", () => {
    assert.equal(fs.existsSync(path.join(repositoryRoot, "scripts", "capture-home-states.js")), true);
});

test("영어 항로 카드 검증은 전국 현황 카드가 아닌 터미널 항로 카드만 측정한다", () => {
    const script = fs.readFileSync(path.join(repositoryRoot, "scripts", "capture-home-states.js"), "utf8");

    assert.match(
        script,
        /querySelectorAll\("\[data-v2-terminal-routes\] \.portal-v2-route-destination-card"\)/,
    );
});

test("홈 상태 기준선은 기존 10장과 영어 제주 항로 카드 5장을 계획한다", () => {
    const { createHomeStatePlans } = require("../scripts/capture-home-states");
    const outputDirectory = "tmp/baseline/home-states";

    const koreanPlans = [
        [1440, "region-selected"],
        [1440, "terminal-marker-selected"],
        [1440, "region-hover"],
        [1440, "region-focus"],
        [1440, "national-reset"],
        [390, "region-selected"],
        [390, "terminal-marker-selected"],
        [390, "region-focus"],
        [390, "mobile-menu-open"],
        [390, "national-reset"],
    ].map(([width, stateId]) => ({
        width,
        stateId,
        outputPath: path.join(outputDirectory, String(width), `${stateId}.png`),
    }));
    const englishPlans = [1440, 1024, 841, 840, 700].map((width) => ({
        width,
        stateId: "english-jeju-route-cards",
        locale: "en",
        outputPath: path.join(outputDirectory, "en", String(width), "jeju-route-cards.png"),
    }));

    assert.deepEqual(createHomeStatePlans(outputDirectory), [...koreanPlans, ...englishPlans]);
});

test("영어 홈 상태는 URL locale을 위한 가상 en 문서와 공통 자산 base를 준비한다", async () => {
    const { prepareHomeStateDocument } = require("../scripts/capture-home-states");
    let routePattern;
    let routeHandler;
    const page = {
        route: async (pattern, handler) => {
            routePattern = pattern;
            routeHandler = handler;
        },
    };

    const url = await prepareHomeStateDocument(
        page,
        "D:/repo",
        { locale: "en" },
        async () => "<!doctype html><html><head><title>Portal</title></head><body></body></html>",
    );
    let fulfillment;
    await routeHandler({ fulfill: async (options) => { fulfillment = options; } });

    assert.equal(routePattern, url);
    assert.match(url, /\/en\/index\.html$/);
    assert.equal(fulfillment.contentType, "text/html; charset=utf-8");
    assert.match(fulfillment.body, /<base href="\.\.\/">/);
});

test("focus-visible 상태는 Tab 키로 첫 제주 터미널 버튼까지 이동한다", async () => {
    const { tabToSelector } = require("../scripts/capture-home-states");
    let tabCount = 0;
    const page = {
        keyboard: {
            press: async (key) => {
                assert.equal(key, "Tab");
                tabCount += 1;
            },
        },
        evaluate: async (_callback, selector) => {
            assert.equal(selector, '.portal-v2-region-list .region-quick-btn[data-terminal-id="jeju-coastal"]');
            return tabCount === 3;
        },
    };

    await tabToSelector(page, '.portal-v2-region-list .region-quick-btn[data-terminal-id="jeju-coastal"]', 5);

    assert.equal(tabCount, 3);
});

test("지역 선택 상태는 터미널이 여러 개인 목포 연안 버튼을 클릭한다", async () => {
    const { applyHomeState } = require("../scripts/capture-home-states");
    const calls = [];
    const page = createHomeStatePage(calls);

    const result = await applyHomeState(page, "region-selected");

    assert.deepEqual(calls, ["west-tab-click", "mokpo-click"]);
    assert.deepEqual(result, {
        captureSelector: ".portal-v2-finder__body",
        selectedRegion: "mokpo",
    });
});

test("영어 제주 항로 카드 상태는 제주를 선택하고 finder body를 캡처한다", async () => {
    const { applyHomeState } = require("../scripts/capture-home-states");
    const calls = [];

    const result = await applyHomeState(createHomeStatePage(calls), "english-jeju-route-cards");

    assert.deepEqual(calls, ["jeju-click"]);
    assert.deepEqual(result, {
        captureSelector: ".portal-v2-finder__body",
        selectedRegion: "jeju",
        locale: "en",
        scrollIntoView: true,
    });
});

test("영어 항로 카드 layout guard는 겹침·이탈·하단 잘림이 없으면 통과한다", () => {
    const { validateEnglishRouteCardLayout } = require("../scripts/capture-home-states");

    assert.doesNotThrow(() => validateEnglishRouteCardLayout(createEnglishLayoutMeasurement(), 1024));
});

test("영어 항로 카드 layout guard는 카드가 0개이면 실제 개수와 폭을 보고한다", () => {
    const { validateEnglishRouteCardLayout } = require("../scripts/capture-home-states");
    const measurement = createEnglishLayoutMeasurement();
    measurement.cards = [];

    assert.throws(
        () => validateEnglishRouteCardLayout(measurement, 1440),
        /1440px.*expected 3 cards.*received 0/,
    );
});

test("영어 항로 카드 layout guard는 카드가 2개이면 실제 개수와 폭을 보고한다", () => {
    const { validateEnglishRouteCardLayout } = require("../scripts/capture-home-states");
    const measurement = createEnglishLayoutMeasurement();
    measurement.cards = measurement.cards.slice(0, 2);

    assert.throws(
        () => validateEnglishRouteCardLayout(measurement, 1024),
        /1024px.*expected 3 cards.*received 2/,
    );
});

test("영어 항로 카드 layout guard는 실제 문서 언어가 en이 아니면 중단한다", () => {
    const { validateEnglishRouteCardLayout } = require("../scripts/capture-home-states");
    const measurement = createEnglishLayoutMeasurement();
    measurement.lang = "ko";

    assert.throws(
        () => validateEnglishRouteCardLayout(measurement, 841),
        /841px.*expected document lang "en".*received "ko"/,
    );
});

test("영어 항로 카드 layout guard는 라벨과 값 텍스트 교차를 폭과 카드 인덱스로 보고한다", () => {
    const { validateEnglishRouteCardLayout } = require("../scripts/capture-home-states");
    const measurement = createEnglishLayoutMeasurement();
    measurement.cards[0].valueTextRect.left = 30;

    assert.throws(
        () => validateEnglishRouteCardLayout(measurement, 841),
        /841px.*card index 0.*overlap/,
    );
});

test("영어 항로 카드 layout guard는 표시 자식의 카드 밖 이탈을 폭과 카드 인덱스로 보고한다", () => {
    const { validateEnglishRouteCardLayout } = require("../scripts/capture-home-states");
    const measurement = createEnglishLayoutMeasurement();
    measurement.cards[0].visibleChildRects[0].right = 200.5;

    assert.throws(
        () => validateEnglishRouteCardLayout(measurement, 840),
        /840px.*card index 0.*outside/,
    );
});

test("영어 항로 카드 layout guard는 날씨 하단 잘림을 폭과 n\/a 카드 인덱스로 보고한다", () => {
    const { validateEnglishRouteCardLayout } = require("../scripts/capture-home-states");
    const measurement = createEnglishLayoutMeasurement();
    measurement.weatherBottom = 561;

    assert.throws(
        () => validateEnglishRouteCardLayout(measurement, 700),
        /700px.*card index n\/a.*weather bottom clipping/,
    );
});

test("영어 항로 카드 layout guard는 finder 내부 스크롤 초과를 중단한다", () => {
    const { validateEnglishRouteCardLayout } = require("../scripts/capture-home-states");
    const measurement = createEnglishLayoutMeasurement();
    measurement.finderScrollHeight = 561;

    assert.throws(
        () => validateEnglishRouteCardLayout(measurement, 1440),
        /1440px.*card index n\/a.*scrollHeight/,
    );
});

test("지도 마커 상태는 목포의 두 번째 터미널 마커를 클릭한다", async () => {
    const { applyHomeState } = require("../scripts/capture-home-states");
    const calls = [];
    const page = createHomeStatePage(calls);

    const result = await applyHomeState(page, "terminal-marker-selected");

    assert.deepEqual(calls, ["west-tab-click", "mokpo-click", "marker-wait", "marker-1-click"]);
    assert.deepEqual(result, {
        captureSelector: ".portal-v2-finder__body",
        selectedRegion: "mokpo",
        selectedTerminal: "목포항 국제여객터미널",
    });
});

test("모바일 지도 마커 상태는 지도를 펼친 뒤 마커를 선택한다", async () => {
    const { applyHomeState } = require("../scripts/capture-home-states");
    const calls = [];
    const page = createHomeStatePage(calls);
    page.viewportSize = () => ({ width: 390, height: 844 });

    await applyHomeState(page, "terminal-marker-selected");

    assert.deepEqual(calls, ["west-tab-click", "mokpo-click", "mobile-map-click", "marker-wait", "marker-1-click"]);
});

test("지역 hover 상태는 목포 버튼 위에 포인터를 둔다", async () => {
    const { applyHomeState } = require("../scripts/capture-home-states");
    const calls = [];

    const result = await applyHomeState(createHomeStatePage(calls), "region-hover");

    assert.deepEqual(calls, ["west-tab-click", "mokpo-hover"]);
    assert.deepEqual(result, { captureSelector: ".portal-v2-region-list", selectedRegion: "mokpo" });
});

test("모바일 메뉴 상태는 메뉴 버튼으로 패널을 연다", async () => {
    const { applyHomeState } = require("../scripts/capture-home-states");
    const calls = [];
    const page = {
        locator: (selector) => {
            if (selector.includes('data-terminal-id="mokpo-coastal"')) return {};
            if (selector === ".menu-button") return { click: async () => calls.push("menu-click") };
            if (selector === "#mobile-menu-panel") return { waitFor: async () => calls.push("menu-wait") };
            throw new Error(`Unexpected locator: ${selector}`);
        },
        waitForTimeout: async () => {},
    };

    const result = await applyHomeState(page, "mobile-menu-open");

    assert.deepEqual(calls, ["menu-click", "menu-wait"]);
    assert.deepEqual(result, { captureSelector: "#mobile-menu-panel" });
});

test("전국 보기 상태는 목포 연안 선택 뒤 지도 리셋 버튼을 누른다", async () => {
    const { applyHomeState } = require("../scripts/capture-home-states");
    const calls = [];
    const page = {
        locator: (selector) => {
            if (selector.includes('data-coast-tab="west"')) return { click: async () => calls.push("west-tab-click") };
            if (selector.includes('data-terminal-id="mokpo-coastal"')) return { click: async () => calls.push("mokpo-click") };
            if (selector === "[data-v2-map-reset]") return { click: async () => calls.push("reset-click") };
            throw new Error(`Unexpected locator: ${selector}`);
        },
        waitForTimeout: async () => {},
    };

    const result = await applyHomeState(page, "national-reset");

    assert.deepEqual(calls, ["west-tab-click", "mokpo-click", "reset-click"]);
    assert.deepEqual(result, { captureSelector: ".portal-v2-finder__body", selectedRegion: "mokpo" });
});

test("모바일 전국 보기 상태는 지도를 펼친 뒤 리셋한다", async () => {
    const { applyHomeState } = require("../scripts/capture-home-states");
    const calls = [];
    const page = createHomeStatePage(calls);
    page.viewportSize = () => ({ width: 390, height: 844 });
    const originalLocator = page.locator;
    page.locator = (selector) => selector === "[data-v2-map-reset]"
        ? { click: async () => calls.push("reset-click") }
        : originalLocator(selector);

    await applyHomeState(page, "national-reset");

    assert.deepEqual(calls, ["west-tab-click", "mokpo-click", "mobile-map-click", "reset-click"]);
});

test("홈 상호작용 기준선은 전체 페이지가 아닌 상태 요소만 캡처한다", async () => {
    const { captureHomeStates } = require("../scripts/capture-home-states");
    const screenshots = [];
    const elementScreenshots = [];
    let scrollCount = 0;
    let guardCount = 0;
    const page = {
        goto: async () => {},
        locator: () => ({
            boundingBox: async () => ({ x: 10, y: 20, width: 300, height: 200 }),
            scrollIntoViewIfNeeded: async () => { scrollCount += 1; },
            screenshot: async (options) => elementScreenshots.push(options),
        }),
        screenshot: async (options) => screenshots.push(options),
        close: async () => {},
    };

    await captureHomeStates({
        browser: { newPage: async () => page },
        repositoryRoot: path.parse(repositoryRoot).root,
        outputDirectory: "tmp/baseline/home-states",
        ensureDirectory: async () => {},
        installClock: async () => {},
        prepare: async () => {},
        prepareDocument: async () => "file:///repo/index.html",
        applyState: async (_page, stateId) => ({
            captureSelector: "#capture-target",
            locale: stateId === "english-jeju-route-cards" ? "en" : undefined,
            scrollIntoView: stateId === "english-jeju-route-cards",
        }),
        waitForStability: async () => {},
        guardEnglishLayout: async () => { guardCount += 1; },
    });

    assert.equal(screenshots.length, 10);
    assert.equal(elementScreenshots.length, 5);
    assert.equal(scrollCount, 5);
    assert.equal(guardCount, 5);
    assert.ok(screenshots.every((options) => (
        !Object.hasOwn(options, "fullPage")
        && !Object.hasOwn(options, "animations")
        && options.clip.x === 10
        && options.clip.y === 20
        && options.clip.width === 300
        && options.clip.height === 200
        && options.caret === "hide"
    )));
    assert.ok(elementScreenshots.every((options) => (
        !Object.hasOwn(options, "clip")
        && options.caret === "hide"
    )));
});

test("홈 상태 디렉터리 비교는 차이가 나는 폭과 상태를 식별한다", async () => {
    const { compareHomeStateDirectories } = require("../scripts/capture-home-states");
    const same = createPngBuffer(2, 2, []);
    const changed = createPngBuffer(2, 2, [{ x: 1, y: 1, rgba: [0, 0, 0, 255] }]);
    const readFile = async (filePath) => (
        filePath.includes(`${path.sep}after${path.sep}`)
        && filePath.endsWith(path.join("1440", "region-hover.png"))
            ? changed
            : same
    );

    const results = await compareHomeStateDirectories("tmp/before", "tmp/after", readFile);

    assert.equal(results.length, 15);
    assert.deepEqual(results.filter((result) => !result.match), [{
        width: 1440,
        stateId: "region-hover",
        match: false,
        differentPixels: 1,
        bounds: { left: 1, top: 1, right: 1, bottom: 1 },
    }]);
});

test("홈 상태 안정성 확인은 같은 브라우저로 두 번 캡처하고 비교한다", async () => {
    const { captureStableHomeStates } = require("../scripts/capture-home-states");
    const calls = [];
    const metadata = [{ selectedRegion: "mokpo", selectedTerminal: "목포항 국제여객터미널" }];
    const comparison = [{ width: 1440, stateId: "region-selected", match: true }];
    const capture = async (options) => {
        calls.push(["capture", options.outputDirectory]);
        return metadata;
    };
    const compare = async (before, after) => {
        calls.push(["compare", before, after]);
        return comparison;
    };

    const result = await captureStableHomeStates({
        browser: {},
        repositoryRoot: "repo",
        outputDirectory: "tmp/baseline/home-states",
        verificationDirectory: "tmp/verification/home-states",
        capture,
        compare,
    });

    assert.deepEqual(result, { metadata, comparison });
    assert.deepEqual(calls, [
        ["capture", "tmp/baseline/home-states"],
        ["capture", "tmp/verification/home-states"],
        ["compare", "tmp/baseline/home-states", "tmp/verification/home-states"],
    ]);
});

function createHomeStatePage(calls) {
    const westTab = { click: async () => calls.push("west-tab-click") };
    const mokpoButton = { click: async () => calls.push("mokpo-click"), hover: async () => calls.push("mokpo-hover") };
    const jejuButton = { click: async () => calls.push("jeju-click") };
    const mobileMapButton = { click: async () => calls.push("mobile-map-click") };
    const marker = {
        click: async () => calls.push("marker-1-click"),
        getAttribute: async () => "목포항 국제여객터미널",
    };
    const markers = {
        waitFor: async () => {
            throw new Error("strict locator");
        },
        first: () => ({ waitFor: async () => calls.push("marker-wait") }),
        nth: (index) => {
            assert.equal(index, 1);
            return marker;
        },
    };

    return {
        locator: (selector) => {
            if (selector.includes('data-coast-tab="west"')) return westTab;
            if (selector.includes('data-terminal-id="mokpo-coastal"')) return mokpoButton;
            if (selector.includes('data-terminal-id="jeju-coastal"')) return jejuButton;
            if (selector === '[data-v2-mobile-map-toggle]') return mobileMapButton;
            if (selector === ".portal-terminal-map-pin") return markers;
            throw new Error(`Unexpected locator: ${selector}`);
        },
        waitForTimeout: async () => {},
    };
}

function createEnglishLayoutMeasurement() {
    const createCard = () => ({
        cardRect: { left: 0, top: 0, right: 200, bottom: 120 },
        labelTextRect: { left: 10, top: 20, right: 50, bottom: 40 },
        valueTextRect: { left: 60, top: 20, right: 180, bottom: 40 },
        visibleChildRects: [{ left: 10, top: 10, right: 190, bottom: 110 }],
    });

    return {
        lang: "en",
        cards: Array.from({ length: 3 }, createCard),
        finderBottom: 560,
        finderScrollHeight: 560,
        finderClientHeight: 560,
        weatherBottom: 540,
    };
}

test("Stylelint 결과의 전체 위반 개수를 계산한다", () => {
    const { countViolations } = require("../scripts/lint-css");

    assert.equal(countViolations([
        { warnings: [{}, {}] },
        { warnings: [{}] },
    ]), 3);
});

test("CSS lint 기준선은 위반 개수만 출력한다", async () => {
    const { runStylelint } = require("../scripts/lint-css");
    const output = [];
    const stylelint = {
        lint: async () => ({ results: [{ warnings: [{}, {}] }] }),
    };

    const violationCount = await runStylelint(stylelint, (message) => output.push(message));

    assert.equal(violationCount, 2);
    assert.deepEqual(output, ["2\n"]);
});

test("두 대상 페이지에 네 viewport 폭의 기준선 파일명을 만든다", () => {
    const { createCapturePlans } = require("../scripts/capture-baseline");
    const expectedPlans = [];

    for (const [pageId, sourceFile] of [["home", "index.html"], ["legacy", "legacy-portal-index.html"]]) {
        for (const width of [1440, 1024, 700, 390]) {
            expectedPlans.push({
                pageId,
                sourceFile,
                width,
                outputPath: path.join("tmp/baseline", pageId, `${width}.png`),
            });
        }
    }

    assert.deepEqual(createCapturePlans("tmp/baseline"), expectedPlans);
});

test("설치 브라우저는 Edge 실패 시 Chrome channel로 대체한다", async () => {
    const { launchInstalledBrowser } = require("../scripts/capture-baseline");
    const calls = [];
    const chromeBrowser = {};
    const chromium = {
        launch: async (options) => {
            calls.push(options);
            if (options.channel === "msedge") throw new Error("Edge failed");
            return chromeBrowser;
        },
    };

    const result = await launchInstalledBrowser(chromium);

    assert.equal(result.browser, chromeBrowser);
    assert.equal(result.channel, "chrome");
    const deterministicArgs = [
        "--disable-gpu",
        "--disable-lcd-text",
        "--disable-font-subpixel-positioning",
        "--force-color-profile=srgb",
        "--force-device-scale-factor=1",
        "--disable-partial-raster",
        "--disable-zero-copy",
    ];
    assert.deepEqual(calls, [
        { channel: "msedge", headless: true, args: deterministicArgs },
        { channel: "chrome", headless: true, args: deterministicArgs },
    ]);
});

test("Edge와 Chrome이 모두 실패하면 두 원인을 그대로 제공한다", async () => {
    const { launchInstalledBrowser } = require("../scripts/capture-baseline");
    const chromium = {
        launch: async ({ channel }) => {
            throw new Error(`${channel} executable missing`);
        },
    };

    await assert.rejects(
        launchInstalledBrowser(chromium),
        /msedge: msedge executable missing[\s\S]*chrome: chrome executable missing/,
    );
});

test("기준선 캡처는 폰트를 기다리고 동작 효과 없이 전체 페이지 PNG를 저장한다", async () => {
    const { captureScreenshots } = require("../scripts/capture-baseline");
    const calls = [];
    const page = {
        goto: async (url, options) => calls.push(["goto", url, options]),
        addStyleTag: async (options) => calls.push(["style", options]),
        evaluate: async () => calls.push(["fonts-ready"]),
        waitForTimeout: async (milliseconds) => calls.push(["settle", milliseconds]),
        screenshot: async (options) => calls.push(["screenshot", options]),
        close: async () => calls.push(["page-close"]),
    };
    const browser = {
        newPage: async (options) => {
            calls.push(["newPage", options]);
            return page;
        },
    };

    await captureScreenshots({
        browser,
        repositoryRoot: path.parse(repositoryRoot).root,
        outputDirectory: "tmp/baseline",
        ensureDirectory: async (directory) => calls.push(["mkdir", directory]),
        installClock: async () => {},
        primeFullPage: async () => calls.push(["prime"]),
        waitForStability: async () => calls.push(["stable"]),
    });

    assert.equal(calls.filter(([name]) => name === "newPage").length, 8);
    assert.equal(calls.filter(([name]) => name === "fonts-ready").length, 8);
    assert.equal(calls.filter(([name]) => name === "style").length, 8);
    assert.ok(calls.filter(([name]) => name === "style").every(([, options]) => (
        options.content.includes("animation: none !important")
        && options.content.includes("transition: none !important")
    )));
    assert.deepEqual(calls.filter(([name]) => name === "settle"), Array(8).fill(["settle", 500]));
    assert.equal(calls.filter(([name]) => name === "prime").length, 8);
    assert.equal(calls.filter(([name]) => name === "stable").length, 8);
    assert.ok(calls.filter(([name]) => name === "screenshot").every(([, options]) => (
        options.fullPage === true
        && !Object.hasOwn(options, "animations")
        && options.caret === "hide"
    )));
});

test("기준선 캡처는 지연 로딩 이미지를 eager로 전환하고 decode를 기다린다", async () => {
    const { captureScreenshots } = require("../scripts/capture-baseline");
    let decodeCount = 0;
    const lazyImage = {
        loading: "lazy",
        decode: async () => {
            decodeCount += 1;
        },
    };
    const page = {
        goto: async () => {},
        addStyleTag: async () => {},
        evaluate: async (callback) => {
            const previousDocument = global.document;
            global.document = {
                fonts: { ready: Promise.resolve() },
                querySelectorAll: () => [lazyImage],
            };
            try {
                await callback();
            } finally {
                global.document = previousDocument;
            }
        },
        waitForTimeout: async () => {},
        screenshot: async () => {},
        close: async () => {},
    };

    await captureScreenshots({
        browser: { newPage: async () => page },
        repositoryRoot: path.parse(repositoryRoot).root,
        outputDirectory: "tmp/baseline",
        ensureDirectory: async () => {},
        installClock: async () => {},
        primeFullPage: async () => {},
        waitForStability: async () => {},
    });

    assert.equal(lazyImage.loading, "eager");
    assert.equal(decodeCount, 8);
});

test("기준선 캡처는 이미지 decode 실패를 숨기지 않는다", async () => {
    const { preparePageForCapture } = require("../scripts/capture-baseline");
    const page = {
        addStyleTag: async () => {},
        evaluate: async (callback) => {
            const previousDocument = global.document;
            global.document = {
                fonts: { ready: Promise.resolve() },
                querySelectorAll: () => [{ loading: "lazy", decode: async () => { throw new Error("decode failed"); } }],
            };
            try {
                await callback();
            } finally {
                global.document = previousDocument;
            }
        },
        waitForTimeout: async () => {},
    };

    await assert.rejects(preparePageForCapture(page), /decode failed/);
});

test("전체 페이지 캡처 전에 화면 밖 영역을 끝까지 paint하고 맨 위로 돌아온다", async () => {
    const { primeFullPageRendering } = require("../scripts/capture-baseline");
    const scrolls = [];
    const page = {
        evaluate: async (callback) => {
            const previousWindow = global.window;
            const previousDocument = global.document;
            const previousAnimationFrame = global.requestAnimationFrame;
            global.window = {
                innerHeight: 600,
                scrollTo: (x, y) => scrolls.push([x, y]),
            };
            global.document = { documentElement: { scrollHeight: 1500 } };
            global.requestAnimationFrame = (handler) => handler();
            try {
                await callback();
            } finally {
                global.window = previousWindow;
                global.document = previousDocument;
                global.requestAnimationFrame = previousAnimationFrame;
            }
        },
    };

    await primeFullPageRendering(page);

    assert.deepEqual(scrolls, [[0, 0], [0, 600], [0, 1200], [0, 0]]);
});

test("안정성 확인은 같은 브라우저로 두 번 캡처한 뒤 픽셀 비교한다", async () => {
    const { captureStableBaseline } = require("../scripts/capture-baseline");
    const calls = [];
    const expectedResults = [{ pageId: "home", width: 1440, match: true }];
    const capture = async (options) => calls.push(["capture", options.outputDirectory]);
    const compare = async (before, after) => {
        calls.push(["compare", before, after]);
        return expectedResults;
    };

    const results = await captureStableBaseline({
        browser: {},
        repositoryRoot: "repo",
        outputDirectory: "tmp/baseline",
        verificationDirectory: "tmp/verification",
        capture,
        compare,
    });

    assert.equal(results, expectedResults);
    assert.deepEqual(calls, [
        ["capture", "tmp/baseline"],
        ["capture", "tmp/verification"],
        ["compare", "tmp/baseline", "tmp/verification"],
    ]);
});

test("PNG 픽셀이 모두 같으면 일치로 판정한다", () => {
    const { comparePngBuffers } = require("../scripts/compare-baseline");
    const png = createPngBuffer(2, 2, []);

    assert.deepEqual(comparePngBuffers(png, png), {
        match: true,
        differentPixels: 0,
        bounds: null,
    });
});

test("PNG 픽셀이 다르면 픽셀 수와 흔들리는 경계를 계산한다", () => {
    const { comparePngBuffers } = require("../scripts/compare-baseline");
    const before = createPngBuffer(3, 2, []);
    const after = createPngBuffer(3, 2, [
        { x: 1, y: 0, rgba: [255, 0, 0, 255] },
        { x: 2, y: 1, rgba: [0, 0, 255, 255] },
    ]);

    assert.deepEqual(comparePngBuffers(before, after), {
        match: false,
        differentPixels: 2,
        bounds: { left: 1, top: 0, right: 2, bottom: 1 },
    });
});

test("기준선 디렉터리 비교는 차이가 나는 페이지와 폭을 식별한다", async () => {
    const { compareBaselineDirectories } = require("../scripts/compare-baseline");
    const same = createPngBuffer(2, 2, []);
    const changed = createPngBuffer(2, 2, [{ x: 0, y: 1, rgba: [0, 0, 0, 255] }]);
    const readFile = async (filePath) => (
        filePath.includes(`${path.sep}after${path.sep}`)
        && filePath.endsWith(path.join("legacy", "700.png"))
            ? changed
            : same
    );

    const results = await compareBaselineDirectories("tmp/before", "tmp/after", readFile);

    assert.equal(results.length, 8);
    assert.deepEqual(results.filter((result) => !result.match), [{
        pageId: "legacy",
        width: 700,
        match: false,
        differentPixels: 1,
        bounds: { left: 0, top: 1, right: 0, bottom: 1 },
    }]);
});

function createPngBuffer(width, height, pixels) {
    const { PNG } = require("pngjs");
    const png = new PNG({ width, height });

    png.data.fill(255);
    for (const { x, y, rgba } of pixels) {
        const offset = (y * width + x) * 4;
        png.data.set(rgba, offset);
    }
    return PNG.sync.write(png);
}

test("Stylelint 기준선 설정을 제공한다", () => {
    assert.equal(fs.existsSync(path.join(repositoryRoot, ".stylelintrc.json")), true);
});

test("Stylelint 기준선은 요청한 네 규칙을 활성화한다", () => {
    const config = require("../.stylelintrc.json");

    assert.deepEqual(config.rules, {
        "no-duplicate-selectors": true,
        "declaration-block-no-duplicate-properties": true,
        "declaration-no-important": true,
        "no-descending-specificity": true,
    });
});
