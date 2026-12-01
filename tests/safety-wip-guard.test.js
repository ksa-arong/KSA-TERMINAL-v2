const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const postcss = require('postcss');

const root = path.resolve(__dirname, '..');
const files = {
  css: path.join(root, 'common', 'style.css'),
  html: path.join(root, 'index.html'),
  ko: path.join(root, 'common', 'locales', 'ko.js'),
  en: path.join(root, 'common', 'locales', 'en.js')
};
const markers = {
  css: {
    start: '/* WIP SAFETY SECTION — CSS 병합/분리/정리 대상에서 제외. AGENTS.md 와 aca9554 참조 */',
    end: '/* END WIP SAFETY SECTION */'
  },
  html: {
    start: '<!-- WIP SAFETY SECTION — 병합/분리/정리 대상에서 제외. AGENTS.md 와 aca9554 참조 -->',
    end: '<!-- END WIP SAFETY SECTION -->'
  },
  locale: {
    start: '// WIP SAFETY SECTION — 병합/분리/정리 대상에서 제외. AGENTS.md 와 aca9554 참조',
    end: '// END WIP SAFETY SECTION'
  }
};
const usedSafetyKeys = [
  'safetyEyebrow',
  'safetyTitle',
  'safetyVideoStatus',
  'safetyVideoTitle',
  'safetyVideoDescription',
  'safetyVideoAction',
  'safetyRulesTitle',
  'safetyReportTitle',
  'safetyReportDescription'
];

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

function occurrences(source, marker) {
  return source.split(marker).length - 1;
}

function assertMarkerPair(source, marker, label) {
  assert.equal(occurrences(source, marker.start), 1, `${label} 시작 마커는 한 번이어야 한다`);
  assert.equal(occurrences(source, marker.end), 1, `${label} 끝 마커는 한 번이어야 한다`);
  assert.ok(source.indexOf(marker.start) < source.indexOf(marker.end), `${label} 마커 순서가 올바르지 않다`);
}

function loadSafetyKeys(locale) {
  const context = { window: { I18N: {} } };
  vm.runInNewContext(read(files[locale]), context, { filename: `common/locales/${locale}.js` });
  return Object.keys(context.window.I18N[locale].portalV2).filter((key) => key.startsWith('safety')).sort();
}

test('안전 섹션 WIP 경계 마커가 보호 대상 파일마다 한 쌍씩 있다', () => {
  assertMarkerPair(read(files.css), markers.css, 'style.css');
  assertMarkerPair(read(files.html), markers.html, 'index.html');
  assertMarkerPair(read(files.ko), markers.locale, 'ko.js');
  assertMarkerPair(read(files.en), markers.locale, 'en.js');
});

test('index.html이 사용하는 안전 locale 키 9개가 한국어와 영어에 모두 있다', () => {
  const htmlKeys = [...read(files.html).matchAll(/data-i18n="portalV2\.(safety[^"]+)"/g)]
    .map((match) => match[1]);
  assert.deepEqual(htmlKeys.sort(), [...usedSafetyKeys].sort());

  for (const locale of ['ko', 'en']) {
    const localeKeys = new Set(loadSafetyKeys(locale));
    for (const key of usedSafetyKeys) assert.ok(localeKeys.has(key), `${locale}.js에 ${key}가 없다`);
  }
});

test('한국어와 영어의 안전 locale 키 집합 37개가 서로 같다', () => {
  const koKeys = loadSafetyKeys('ko');
  const enKeys = loadSafetyKeys('en');
  assert.equal(koKeys.length, 37);
  assert.equal(enKeys.length, 37);
  assert.deepEqual(koKeys, enKeys);
});

test('보호된 CSS 블록에는 안전 섹션 선택자만 있다', () => {
  const source = read(files.css);
  const start = source.indexOf(markers.css.start) + markers.css.start.length;
  const end = source.indexOf(markers.css.end);
  const block = source.slice(start, end);
  const selectors = [];

  postcss.parse(block).walkRules((rule) => {
    let parent = rule.parent;
    while (parent) {
      if (parent.type === 'atrule' && /keyframes$/i.test(parent.name)) return;
      parent = parent.parent;
    }
    selectors.push(rule.selector);
  });
  assert.ok(selectors.length > 0);
  for (const selector of selectors) {
    for (const part of selector.split(',')) {
      assert.match(part.trim(), /^\.portal-v2-safety(?:$|[-_:.#\[\s>+~])/, `보호 대상이 아닌 선택자: ${part.trim()}`);
    }
  }
});
