import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { createReadStream } from 'node:fs';
import { access, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = new URL('../', import.meta.url).pathname;
const MIME_TYPES = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};

let browser;
let server;
let origin;

async function chromiumPath() {
  const candidates = [
    process.env.PUPPETEER_EXECUTABLE_PATH,
    '/snap/bin/chromium',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      // Try the next standard Chromium location.
    }
  }
  throw new Error('Chromium not found. Set PUPPETEER_EXECUTABLE_PATH to run browser tests.');
}

async function openPage(storedDraft = null) {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(draft => {
    window.__scrollCalls = [];
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function scrollIntoView(options) {
      window.__scrollCalls.push({ id: this.id, options });
      return originalScrollIntoView?.call(this, options);
    };
    if (draft) localStorage.setItem('hexagram-notes-draft-v1', JSON.stringify(draft));
    else localStorage.removeItem('hexagram-notes-draft-v1');
  }, storedDraft);
  await page.goto(origin, { waitUntil: 'networkidle0' });
  return page;
}

async function completeReading(page, lineTypes) {
  for (const type of lineTypes) {
    await page.click(`[data-line-type="${type}"]`);
  }
}

before(async () => {
  server = createServer(async (request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    const relativePath = pathname === '/' ? 'index.html' : pathname.slice(1);
    const filePath = normalize(join(ROOT, relativePath));
    if (!filePath.startsWith(ROOT)) {
      response.writeHead(403).end();
      return;
    }
    try {
      const file = await stat(filePath);
      if (!file.isFile()) throw new Error('Not a file');
      response.writeHead(200, { 'Content-Type': MIME_TYPES[extname(filePath)] ?? 'application/octet-stream' });
      createReadStream(filePath).pipe(response);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}/`;
  browser = await puppeteer.launch({
    executablePath: await chromiumPath(),
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
});

after(async () => {
  await browser?.close();
  await new Promise(resolve => server?.close(resolve));
});

describe('completed reading experience', { concurrency: false }, () => {
  test('fresh completion names the reading, keeps inspection expanded, and focuses one concise result heading', async () => {
    const page = await openPage();
    await completeReading(page, ['old-yang', 'yang', 'yang', 'yang', 'yang', 'yang']);

    const state = await page.evaluate(() => ({
      primary: document.querySelector('#completedPrimary').textContent,
      changed: document.querySelector('#completedChanged')?.textContent,
      toggleText: document.querySelector('#inspectionToggle').textContent,
      toggleExpanded: document.querySelector('#inspectionToggle').getAttribute('aria-expanded'),
      inspectionHidden: document.querySelector('#completedInspection').hidden,
      enteredLines: document.querySelectorAll('#completedLineStack > li').length,
      pickerHidden: document.querySelector('#castingGrid').hidden,
      choicesInCompletedPresentation: document.querySelectorAll('#completedInspection [data-line-type]').length,
      resultFollowsInspection: document.querySelector('#completedInspection').nextElementSibling?.id === 'resultView',
      activeId: document.activeElement.id,
      resultLabel: document.querySelector('#resultTitle').getAttribute('aria-label'),
      readingLive: document.querySelector('#readingText').getAttribute('aria-live'),
      resultSection: document.querySelector('#readingSectionTab').getAttribute('aria-selected'),
      scrollCalls: window.__scrollCalls,
    }));

    assert.equal(state.primary, '本卦 · 第 1 卦 · 乾');
    assert.equal(state.changed, '之卦 · 第 44 卦 · 姤');
    assert.equal(state.toggleText, '收起已录六爻');
    assert.equal(state.toggleExpanded, 'true');
    assert.equal(state.inspectionHidden, false);
    assert.equal(state.enteredLines, 6);
    assert.equal(state.pickerHidden, true);
    assert.equal(state.choicesInCompletedPresentation, 0);
    assert.equal(state.resultFollowsInspection, true);
    assert.equal(state.activeId, 'resultTitle');
    assert.equal(state.resultLabel, '今日卦记。卦成：本卦第 1 卦乾；之卦第 44 卦姤。');
    assert.equal(state.readingLive, null);
    assert.equal(state.resultSection, 'true');
    assert.deepEqual(state.scrollCalls.map(call => call.id), ['resultTitle']);
    await page.close();
  });

  test('one-click coin casting enters the same named, expanded, focused completion state', async () => {
    const page = await openPage();
    await page.evaluate(values => {
      const queue = [...values];
      window.__coinRandomCalls = 0;
      Object.defineProperty(Crypto.prototype, 'getRandomValues', {
        configurable: true,
        value(array) {
          window.__coinRandomCalls += 1;
          array[0] = queue.shift();
          return array;
        },
      });
    }, [
      0xffffffff, 0xffffffff, 0xffffffff,
      0xffffffff, 0, 0,
      0xffffffff, 0xffffffff, 0,
      0, 0, 0,
      0xffffffff, 0, 0,
      0xffffffff, 0xffffffff, 0,
    ]);
    await page.click('#coinModeButton');
    await page.click('#castSixLinesButton');

    const state = await page.evaluate(() => ({
      calls: window.__coinRandomCalls,
      lines: JSON.parse(localStorage.getItem('hexagram-notes-draft-v1')).lines,
      primary: document.querySelector('#completedPrimary').textContent,
      changed: document.querySelector('#completedChanged').textContent,
      expanded: document.querySelector('#inspectionToggle').getAttribute('aria-expanded'),
      inspectionHidden: document.querySelector('#completedInspection').hidden,
      castingHidden: document.querySelector('#castingGrid').hidden,
      resultSection: document.querySelector('#readingSectionTab').getAttribute('aria-selected'),
      activeId: document.activeElement.id,
      scrollCalls: window.__scrollCalls.map(call => call.id),
    }));

    assert.deepEqual(state, {
      calls: 18,
      lines: ['old-yang', 'yang', 'yin', 'old-yin', 'yang', 'yin'],
      primary: '本卦 · 第 60 卦 · 節',
      changed: '之卦 · 第 47 卦 · 困',
      expanded: 'true',
      inspectionHidden: false,
      castingHidden: true,
      resultSection: 'true',
      activeId: 'resultTitle',
      scrollCalls: ['resultTitle'],
    });
    await page.close();
  });

  test('six valid restored lines render completed and collapsed without focus or scroll side effects', async () => {
    const page = await openPage({ lines: Array(6).fill('yang'), language: 'zh' });
    const state = await page.evaluate(() => ({
      primary: document.querySelector('#completedPrimary').textContent,
      hasChanged: Boolean(document.querySelector('#completedChanged')),
      toggleText: document.querySelector('#inspectionToggle').textContent,
      toggleExpanded: document.querySelector('#inspectionToggle').getAttribute('aria-expanded'),
      toggleControls: document.querySelector('#inspectionToggle').getAttribute('aria-controls'),
      inspectionHidden: document.querySelector('#completedInspection').hidden,
      activeTag: document.activeElement.tagName,
      scrollCalls: window.__scrollCalls,
      resultVisible: !document.querySelector('#resultView').hidden,
    }));

    assert.equal(state.primary, '本卦 · 第 1 卦 · 乾');
    assert.equal(state.hasChanged, false);
    assert.equal(state.toggleText, '查看已录六爻');
    assert.equal(state.toggleExpanded, 'false');
    assert.equal(state.toggleControls, 'completedInspection');
    assert.equal(state.inspectionHidden, true);
    assert.equal(state.activeTag, 'BODY');
    assert.deepEqual(state.scrollCalls, []);
    assert.equal(state.resultVisible, true);
    await page.close();
  });

  test('structural analysis is isolated in a separate result tab and leaves canonical reading as default', async () => {
    const page = await openPage({
      lines: ['old-yang', 'yin', 'yang', 'yin', 'yang', 'yin'],
      language: 'zh',
    });
    let state = await page.evaluate(() => ({
      readingSelected: document.querySelector('#readingSectionTab')?.getAttribute('aria-selected'),
      structureSelected: document.querySelector('#structureSectionTab')?.getAttribute('aria-selected'),
      readingHidden: document.querySelector('#readingSectionPanel')?.hidden,
      structureHidden: document.querySelector('#structureSectionPanel')?.hidden,
      canonicalInsideReading: Boolean(document.querySelector('#readingSectionPanel #readingText')),
      canonicalInsideStructure: Boolean(document.querySelector('#structureSectionPanel #readingText')),
    }));
    assert.deepEqual(state, {
      readingSelected: 'true',
      structureSelected: 'false',
      readingHidden: false,
      structureHidden: true,
      canonicalInsideReading: true,
      canonicalInsideStructure: false,
    });

    await page.click('#structureSectionTab');
    state = await page.evaluate(() => ({
      readingSelected: document.querySelector('#readingSectionTab').getAttribute('aria-selected'),
      structureSelected: document.querySelector('#structureSectionTab').getAttribute('aria-selected'),
      readingHidden: document.querySelector('#readingSectionPanel').hidden,
      structureHidden: document.querySelector('#structureSectionPanel').hidden,
      activeId: document.activeElement.id,
      lineNames: [...document.querySelectorAll('.structure-line .structure-line-name')].map(node => node.textContent),
      correctCount: document.querySelectorAll('.structure-line .is-correct').length,
      trigramCards: document.querySelectorAll('.trigram-structure-card').length,
      trigramText: [...document.querySelectorAll('.trigram-structure-card')].map(card => card.textContent).join(' '),
      correspondences: document.querySelectorAll('.correspondence-item').length,
      adjacencies: document.querySelectorAll('.adjacency-item').length,
      derivedCards: document.querySelectorAll('.derived-card').length,
      nuclear: document.querySelector('#nuclearHexagram')?.textContent,
      governingNote: document.querySelector('#governingNote')?.textContent,
      structureLanguage: document.querySelector('#structureSectionPanel').lang,
    }));
    assert.equal(state.readingSelected, 'false');
    assert.equal(state.structureSelected, 'true');
    assert.equal(state.readingHidden, true);
    assert.equal(state.structureHidden, false);
    assert.equal(state.activeId, 'structureSectionTab');
    assert.deepEqual(state.lineNames, ['上六', '九五', '六四', '九三', '六二', '初九']);
    assert.equal(state.correctCount, 6);
    assert.equal(state.trigramCards, 4);
    assert.match(state.trigramText, /中男/);
    assert.match(state.trigramText, /中女/);
    assert.match(state.trigramText, /外部、客體、事情後期/);
    assert.match(state.trigramText, /內在、主體、事情初期/);
    assert.equal(state.correspondences, 3);
    assert.equal(state.adjacencies, 5);
    assert.ok(state.derivedCards >= 5);
    assert.match(state.nuclear, /互卦/);
    assert.match(state.governingNote, /主爻.*不自動判定/);
    assert.equal(state.structureLanguage, 'zh-Hant');

    await page.keyboard.press('ArrowLeft');
    state = await page.evaluate(() => ({
      activeId: document.activeElement.id,
      readingHidden: document.querySelector('#readingSectionPanel').hidden,
      structureHidden: document.querySelector('#structureSectionPanel').hidden,
    }));
    assert.deepEqual(state, { activeId: 'readingSectionTab', readingHidden: false, structureHidden: true });
    await page.close();
  });

  test('pure trigrams display the canonical father and mother family roles', async () => {
    const page = await openPage({ lines: Array(6).fill('yang'), language: 'zh' });
    await page.click('#structureSectionTab');
    assert.match(await page.$eval('.trigram-structure-grid', node => node.textContent), /乾 · 天.*父/s);
    await page.close();

    const motherPage = await openPage({ lines: Array(6).fill('yin'), language: 'zh' });
    await motherPage.click('#structureSectionTab');
    assert.match(await motherPage.$eval('.trigram-structure-grid', node => node.textContent), /坤 · 地.*母/s);
    await motherPage.close();
  });

  test('native Enter and Space toggle the inspection while focus remains on the disclosure', async () => {
    const page = await openPage({ lines: Array(6).fill('yang'), language: 'zh' });
    await page.focus('#inspectionToggle');
    await page.keyboard.press('Enter');
    let state = await page.evaluate(() => ({
      expanded: document.querySelector('#inspectionToggle').getAttribute('aria-expanded'),
      hidden: document.querySelector('#completedInspection').hidden,
      activeId: document.activeElement.id,
    }));
    assert.deepEqual(state, { expanded: 'true', hidden: false, activeId: 'inspectionToggle' });

    await page.keyboard.press('Space');
    state = await page.evaluate(() => ({
      expanded: document.querySelector('#inspectionToggle').getAttribute('aria-expanded'),
      hidden: document.querySelector('#completedInspection').hidden,
      activeId: document.activeElement.id,
    }));
    assert.deepEqual(state, { expanded: 'false', hidden: true, activeId: 'inspectionToggle' });
    await page.close();
  });

  test('language changes update both completed and result identities without changing disclosure state', async () => {
    const page = await openPage({ lines: ['old-yang', 'yang', 'yang', 'yang', 'yang', 'yang'], language: 'zh' });
    await page.click('#englishButton');
    const state = await page.evaluate(() => ({
      primary: document.querySelector('#completedPrimary').textContent,
      changed: document.querySelector('#completedChanged').textContent,
      identityLanguage: document.querySelector('#completedIdentity').lang,
      resultTitleLanguage: document.querySelector('#resultTitle').lang,
      resultPrimary: document.querySelector('#summaryGrid .summary-card h3').textContent,
      expanded: document.querySelector('#inspectionToggle').getAttribute('aria-expanded'),
      stored: JSON.parse(localStorage.getItem('hexagram-notes-draft-v1')),
    }));

    assert.equal(state.primary, 'Primary · Hexagram 1 · Khien');
    assert.equal(state.changed, 'Changed · Hexagram 44 · Kâu');
    assert.equal(state.identityLanguage, 'en');
    assert.equal(state.resultTitleLanguage, 'en');
    assert.equal(state.resultPrimary, 'Hexagram 1 · Khien');
    assert.equal(state.expanded, 'false');
    assert.deepEqual(state.stored, { lines: ['old-yang', 'yang', 'yang', 'yang', 'yang', 'yang'], language: 'en' });
    await page.close();
  });

  test('undo from completed inspection restores incomplete entry and focuses the removed line type', async () => {
    const page = await openPage();
    await completeReading(page, ['yin', 'yang', 'yin', 'yang', 'yin', 'old-yang']);
    await page.click('#completedUndoButton');
    const state = await page.evaluate(() => ({
      castingVisible: !document.querySelector('#castingGrid').hidden,
      completedHidden: document.querySelector('#completedSummary').hidden,
      resultHidden: document.querySelector('#resultView').hidden,
      progress: document.querySelector('#progressText').textContent,
      activeType: document.activeElement.dataset.lineType,
    }));

    assert.deepEqual(state, {
      castingVisible: true,
      completedHidden: true,
      resultHidden: true,
      progress: '5 / 6',
      activeType: 'old-yang',
    });
    await page.close();
  });

  test('Clear and New Reading both restore blank manual entry with focus on Yin', async () => {
    const clearPage = await openPage({ lines: Array(6).fill('yang'), language: 'zh' });
    await clearPage.click('#inspectionToggle');
    clearPage.once('dialog', dialog => dialog.accept());
    await clearPage.click('#completedClearButton');
    let state = await clearPage.evaluate(() => ({
      castingVisible: !document.querySelector('#castingGrid').hidden,
      completedHidden: document.querySelector('#completedSummary').hidden,
      resultHidden: document.querySelector('#resultView').hidden,
      progress: document.querySelector('#progressText').textContent,
      activeType: document.activeElement.dataset.lineType,
      storedLines: JSON.parse(localStorage.getItem('hexagram-notes-draft-v1')).lines,
    }));
    assert.deepEqual(state, {
      castingVisible: true,
      completedHidden: true,
      resultHidden: true,
      progress: '0 / 6',
      activeType: 'yin',
      storedLines: [],
    });
    await clearPage.close();

    const newPage = await openPage({ lines: Array(6).fill('yang'), language: 'zh' });
    await newPage.click('#newReadingButton');
    state = await newPage.evaluate(() => ({
      castingVisible: !document.querySelector('#castingGrid').hidden,
      completedHidden: document.querySelector('#completedSummary').hidden,
      resultHidden: document.querySelector('#resultView').hidden,
      progress: document.querySelector('#progressText').textContent,
      activeType: document.activeElement.dataset.lineType,
      storedLines: JSON.parse(localStorage.getItem('hexagram-notes-draft-v1')).lines,
    }));
    assert.deepEqual(state, {
      castingVisible: true,
      completedHidden: true,
      resultHidden: true,
      progress: '0 / 6',
      activeType: 'yin',
      storedLines: [],
    });
    await newPage.close();
  });

  test('one-to-five stored lines preserve the existing incomplete entry flow', async () => {
    const page = await openPage({ lines: ['yin', 'yang', 'old-yin'], language: 'zh' });
    const state = await page.evaluate(() => ({
      castingVisible: !document.querySelector('#castingGrid').hidden,
      completedHidden: document.querySelector('#completedSummary').hidden,
      resultHidden: document.querySelector('#resultView').hidden,
      progress: document.querySelector('#progressText').textContent,
      choicesEnabled: [...document.querySelectorAll('[data-line-type]')].every(button => !button.disabled),
    }));
    assert.deepEqual(state, {
      castingVisible: true,
      completedHidden: true,
      resultHidden: true,
      progress: '3 / 6',
      choicesEnabled: true,
    });
    await page.close();
  });

  test('restored summary fits narrow viewports with a 44px disclosure and visible result start', async () => {
    const page = await openPage({
      lines: ['old-yang', 'yang', 'yang', 'yang', 'yang', 'yang'],
      language: 'en',
    });

    for (const width of [320, 360, 390]) {
      await page.setViewport({ width, height: 844, deviceScaleFactor: 1 });
      const metrics = await page.evaluate(() => ({
        viewportWidth: document.documentElement.clientWidth,
        contentWidth: document.documentElement.scrollWidth,
        toggleHeight: document.querySelector('#inspectionToggle').getBoundingClientRect().height,
        summaryBottom: document.querySelector('#completedSummary').getBoundingClientRect().bottom,
        resultTitleTop: document.querySelector('#resultTitle').getBoundingClientRect().top,
        primarySummaryTop: document.querySelector('#summaryGrid .summary-card').getBoundingClientRect().top,
      }));
      assert.equal(metrics.contentWidth, metrics.viewportWidth);
      assert.ok(metrics.toggleHeight >= 44, `toggle is ${metrics.toggleHeight}px at ${width}px`);
      assert.ok(metrics.summaryBottom < 844);
      assert.ok(metrics.resultTitleTop < 844);
      assert.ok(metrics.primarySummaryTop < 844);
    }
    await page.close();
  });
});
