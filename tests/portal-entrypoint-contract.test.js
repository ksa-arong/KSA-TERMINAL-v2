const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

function read(file) {
  return fs.readFileSync(path.join(root, file), 'utf8');
}

test('루트 index.html은 portal-v2 화면과 공통 경로 Resolver를 정식 메인으로 로드한다', () => {
  const html = read('index.html');

  assert.match(html, /<html[^>]+class="portal-v2-scroll"/);
  assert.match(html, /<body[^>]+portal-v2-page/);
  assert.match(html, /<main[^>]+data-portal-v2/);
  assert.match(html, /data-v2-region-search/);
  assert.match(html, /data-v2-region-link/);
  assert.match(html, /src="common\/path-resolver\.js"/);
  assert.match(html, /src="common\/portal-v2\.js/);
});

test('통합 홈페이지는 터미널 탐색기에 필요한 글꼴을 스타일시트보다 먼저 준비한다', () => {
  const html = read('index.html');
  const mediumPreload = html.indexOf('href="common/fonts/Pretendard-Medium.woff2"');
  const boldPreload = html.indexOf('href="common/fonts/Pretendard-Bold.woff2"');
  const stylesheet = html.indexOf('rel="stylesheet"');

  assert.ok(mediumPreload >= 0 && mediumPreload < stylesheet);
  assert.ok(boldPreload >= 0 && boldPreload < stylesheet);
  assert.match(html, /rel="preload"[^>]+as="font"[^>]+type="font\/woff2"[^>]+crossorigin/);
});

test('Pretendard는 대체 글꼴을 먼저 표시해 글자 크기를 바꾸지 않는다', () => {
  const styles = read('common/style.css');
  const pretendardFaces = [...styles.matchAll(/@font-face\s*\{[^}]*font-family:\s*"Pretendard"[^}]*\}/gs)]
    .map((match) => match[0]);

  assert.ok(pretendardFaces.length >= 5);
  assert.ok(pretendardFaces.every((face) => /font-display:\s*block/.test(face)));
});

test('통합 홈페이지는 첫 진입 시 전체 탭과 터미널 미선택 상태를 사용한다', () => {
  const html = read('index.html');

  assert.doesNotMatch(html, /data-initial-region-id/);
  assert.match(html, /data-coast-tab="" aria-selected="true"/);
  assert.doesNotMatch(html, /data-terminal-id="[^"]+"[^>]+aria-pressed="true"/);
});

test('legacy-portal-index.html은 기존 포털 디자인과 기능 진입점을 보존한다', () => {
  const html = read('legacy-portal-index.html');

  assert.match(html, /<section class="portal-hero"/);
  assert.match(html, /data-portal-map-root/);
  assert.match(html, /id="portal-guide"/);
  assert.match(html, /src="common\/path-resolver\.js"/);
  assert.match(html, /src="common\/portal\.js/);
  assert.doesNotMatch(html, /<body[^>]+portal-v2-page/);
});

test('기존 portal-v2.html URL은 쿼리나 fragment 없이 새 index.html로 호환 이동한다', () => {
  const html = read('portal-v2.html');

  assert.match(html, /<meta[^>]+http-equiv="refresh"[^>]+content="0; url=index\.html"/i);
  assert.match(html, /<link[^>]+rel="canonical"[^>]+href="index\.html"/i);
  assert.match(html, /<a[^>]+href="index\.html"[^>]*>[^<]*통합 홈페이지/);
  assert.doesNotMatch(html, /data-portal-v2/);
});
