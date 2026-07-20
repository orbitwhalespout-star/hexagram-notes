import { addLine, buildReading, LINE_TYPES, lineLabel, removeLastLine } from './oracle.js';

const STORAGE_KEY = 'hexagram-notes-draft-v1';
const SCROLL_BEHAVIOR = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
const POSITION_LABELS = ['初爻', '二爻', '三爻', '四爻', '五爻', '上爻'];
const POSITION_HINTS = [
  '第一爻在最下方。选择后会自动进入下一爻。',
  '第二爻置于初爻之上。',
  '第三爻完成下卦。',
  '第四爻开始上卦。',
  '第五爻居上卦之中。',
  '最后设置上爻，完成全卦。',
];

const questionInput = document.querySelector('#questionInput');
const lineStack = document.querySelector('#lineStack');
const progressText = document.querySelector('#progressText');
const stepCounter = document.querySelector('#stepCounter');
const stepTitle = document.querySelector('#stepTitle');
const stepHint = document.querySelector('#stepHint');
const lineButtons = [...document.querySelectorAll('[data-line-type]')];
const undoButton = document.querySelector('#undoButton');
const clearButton = document.querySelector('#clearButton');
const resultView = document.querySelector('#resultView');
const resultQuestion = document.querySelector('#resultQuestion');
const summaryGrid = document.querySelector('#summaryGrid');
const primaryTab = document.querySelector('#primaryTab');
const changedTab = document.querySelector('#changedTab');
const readingText = document.querySelector('#readingText');
const copyButton = document.querySelector('#copyButton');
const copyStatus = document.querySelector('#copyStatus');
const newReadingButton = document.querySelector('#newReadingButton');
const helpDialog = document.querySelector('#helpDialog');

let lines = [];
let reading = null;
let activeText = 'primary';

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function loadDraft() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!stored || !Array.isArray(stored.lines)) return;
    const validLines = stored.lines.filter(type => Object.hasOwn(LINE_TYPES, type)).slice(0, 6);
    if (validLines.length !== stored.lines.length) return;
    lines = validLines;
    questionInput.value = typeof stored.question === 'string' ? stored.question.slice(0, 240) : '';
  } catch {
    // A malformed or blocked local draft must never prevent manual entry.
  }
}

function saveDraft() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ lines, question: questionInput.value }));
  } catch {
    // The app remains fully usable when storage is unavailable.
  }
}

function createLineBar(type, empty = false) {
  const descriptor = type ? LINE_TYPES[type] : null;
  const bar = make('span', `line-bar ${descriptor?.value === 1 ? 'yang' : 'yin'}`);
  bar.setAttribute('aria-hidden', 'true');
  bar.append(make('i'));
  if (!descriptor || descriptor.value === 0) bar.append(make('i'));
  if (descriptor?.moving) bar.append(make('b', '', descriptor.value === 1 ? '○' : '×'));
  if (empty) bar.classList.add('placeholder');
  return bar;
}

function renderDraft() {
  const slots = [];
  for (let position = 6; position >= 1; position -= 1) {
    const index = position - 1;
    const type = lines[index];
    const current = lines.length === index && lines.length < 6;
    const item = make('li', `line-slot ${type ? 'filled' : 'empty'}${current ? ' current' : ''}`);
    if (current) item.setAttribute('aria-current', 'step');
    item.append(
      make('span', 'position-label', POSITION_LABELS[index]),
      createLineBar(type, !type),
      make('span', 'line-name', type ? lineLabel(type) : current ? '待设置' : '待定'),
    );
    slots.push(item);
  }
  lineStack.replaceChildren(...slots);

  progressText.textContent = `${lines.length} / 6`;
  const complete = lines.length === 6;
  const nextIndex = Math.min(lines.length, 5);
  stepCounter.textContent = complete ? '六爻已齐' : `第 ${lines.length + 1} 步 · 共 6 步`;
  stepTitle.textContent = complete ? '全卦已完成' : `设置${POSITION_LABELS[nextIndex]}`;
  stepHint.textContent = complete ? '卦辞、爻辞、彖与象已列于下方。' : POSITION_HINTS[nextIndex];
  lineButtons.forEach(button => { button.disabled = complete; });
  undoButton.disabled = lines.length === 0;
  clearButton.disabled = lines.length === 0;
}

function createMiniDiagram(bits, lineTypes = null) {
  const diagram = make('div', 'mini-diagram');
  diagram.setAttribute('aria-label', '六爻卦画，从上爻到初爻');
  for (let index = 5; index >= 0; index -= 1) {
    const row = make('div', `mini-line ${bits[index] ? 'yang' : 'yin'}`);
    row.append(make('i'));
    if (!bits[index]) row.append(make('i'));
    const descriptor = lineTypes ? LINE_TYPES[lineTypes[index]] : null;
    if (descriptor?.moving) row.append(make('b', '', descriptor.value === 1 ? '○' : '×'));
    diagram.append(row);
  }
  return diagram;
}

function createSummaryCard(hexagram, kind, lineTypes = null) {
  const changed = kind === 'changed';
  const card = make('article', `summary-card${changed ? ' changed' : ''}`);
  const top = make('div', 'summary-top');
  const title = make('div');
  title.append(
    make('p', 'summary-label', changed ? '之卦 · CHANGED' : '本卦 · PRIMARY'),
    make('h3', '', `第 ${hexagram.id} 卦 · ${hexagram.name}`),
    make('p', 'trigrams', `${hexagram.lower}下 ${hexagram.upper}上`),
  );
  top.append(title, make('span', 'hex-symbol', hexagram.symbol));
  card.append(top, createMiniDiagram(hexagram.bits, lineTypes));

  let note = '六爻皆静，本卦无变。';
  if (changed) note = '老阴变阳，老阳变阴。';
  else if (reading.movingPositions.length) note = `${reading.movingPositions.map(position => POSITION_LABELS[position - 1]).join('、')}动。`;
  card.append(make('p', 'movement-note', note));
  return card;
}

function renderSummaries() {
  const cards = [createSummaryCard(reading.primary, 'primary', reading.lineTypes)];
  if (reading.changed) cards.push(createSummaryCard(reading.changed, 'changed'));
  summaryGrid.classList.toggle('single', !reading.changed);
  summaryGrid.replaceChildren(...cards);
}

function appendCanonSection(parent, label, text) {
  const section = make('section', 'canon-section');
  section.append(make('h4', '', label), make('p', '', text));
  parent.append(section);
}

function createLineText(hexagram, line, isPrimary) {
  const moving = isPrimary && reading.movingPositions.includes(line.position);
  const card = make('article', `canon-line${moving ? ' moving' : ''}`);
  const heading = make('h5', '', line.name);
  if (moving) heading.append(make('span', 'move-badge', `${lineLabel(reading.lineTypes[line.position - 1])} · 动爻`));
  card.append(
    heading,
    make('p', '', line.text),
    make('p', 'small-image', `象曰：${line.xiang}`),
  );
  return card;
}

function renderReadingText(kind) {
  activeText = kind === 'changed' && reading.changed ? 'changed' : 'primary';
  const hexagram = activeText === 'changed' ? reading.changed : reading.primary;
  const isPrimary = activeText === 'primary';
  primaryTab.setAttribute('aria-selected', String(isPrimary));
  changedTab.setAttribute('aria-selected', String(!isPrimary));
  primaryTab.tabIndex = isPrimary ? 0 : -1;
  changedTab.tabIndex = isPrimary ? -1 : 0;

  const header = make('header', 'text-title');
  header.append(
    make('h3', '', `${hexagram.symbol} ${hexagram.name}`),
    make('span', '', `第 ${hexagram.id} 卦 · ${hexagram.lower}下 ${hexagram.upper}上`),
  );
  const guaci = make('section', 'canon-section');
  guaci.append(make('h4', '', '卦辞'), make('p', '', `${hexagram.name}：${hexagram.guaci}`));

  const tuan = make('section', 'canon-section');
  tuan.append(make('h4', '', '彖'), make('p', '', `彖曰：${hexagram.tuan}`));

  const xiang = make('section', 'canon-section');
  xiang.append(make('h4', '', '大象'), make('p', '', `象曰：${hexagram.xiang}`));

  const lineSection = make('section', 'canon-section');
  lineSection.append(make('h4', '', '爻辞 · 小象'));
  const lineList = make('div', 'canon-lines');
  hexagram.lines.forEach(line => lineList.append(createLineText(hexagram, line, isPrimary)));
  if (hexagram.special) {
    const special = make('article', 'canon-line special-line');
    special.append(
      make('h5', '', hexagram.special.name),
      make('p', '', hexagram.special.text),
      make('p', 'small-image', `象曰：${hexagram.special.xiang}`),
    );
    lineList.append(special);
  }
  lineSection.append(lineList);

  const source = make('a', 'source-link', '查看此卦的公有领域原文来源 ↗');
  source.href = hexagram.source;
  source.target = '_blank';
  source.rel = 'noreferrer';

  readingText.replaceChildren(header, guaci, tuan, xiang, lineSection, source);
}

function renderResult({ scroll = false } = {}) {
  if (lines.length !== 6) {
    reading = null;
    resultView.hidden = true;
    return;
  }
  reading = buildReading(lines);
  const question = questionInput.value.trim();
  resultQuestion.hidden = !question;
  resultQuestion.textContent = question ? `“${question}”` : '';
  changedTab.hidden = !reading.changed;
  renderSummaries();
  renderReadingText(reading.changed && activeText === 'changed' ? 'changed' : 'primary');
  resultView.hidden = false;
  if (scroll) resultView.scrollIntoView({ behavior: SCROLL_BEHAVIOR, block: 'start' });
}

function renderAll(options) {
  renderDraft();
  renderResult(options);
  saveDraft();
}

function addSelectedLine(type) {
  lines = addLine(lines, type);
  activeText = 'primary';
  renderAll({ scroll: lines.length === 6 });
  if (lines.length < 6) document.querySelector(`[data-line-type="${type}"]`).focus({ preventScroll: true });
}

function resetReading() {
  lines = [];
  reading = null;
  activeText = 'primary';
  questionInput.value = '';
  copyStatus.textContent = '';
  renderAll();
  document.querySelector('[data-line-type="yin"]').focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: SCROLL_BEHAVIOR });
}

function readingAsText() {
  const blocks = [];
  const question = questionInput.value.trim();
  if (question) blocks.push(`今日所问：${question}`);
  blocks.push(`六爻（自下而上）：${reading.lineTypes.map(lineLabel).join('、')}`);
  blocks.push(`本卦：第${reading.primary.id}卦 ${reading.primary.symbol} ${reading.primary.name}（${reading.primary.lower}下${reading.primary.upper}上）`);
  blocks.push(reading.movingPositions.length ? `动爻：${reading.movingPositions.map(position => POSITION_LABELS[position - 1]).join('、')}` : '动爻：无');

  const appendHexagram = (label, hexagram, includeMoving) => {
    blocks.push(`\n【${label} · ${hexagram.name}】`);
    blocks.push(`卦辞：${hexagram.guaci}`);
    blocks.push(`彖：${hexagram.tuan}`);
    blocks.push(`大象：${hexagram.xiang}`);
    hexagram.lines.forEach(line => {
      const marker = includeMoving && reading.movingPositions.includes(line.position) ? '〔动〕' : '';
      blocks.push(`${line.name}${marker}：${line.text}`);
      blocks.push(`小象：${line.xiang}`);
    });
    if (hexagram.special) {
      blocks.push(`${hexagram.special.name}：${hexagram.special.text}`);
      blocks.push(`小象：${hexagram.special.xiang}`);
    }
  };

  appendHexagram('本卦', reading.primary, true);
  if (reading.changed) {
    blocks.push(`\n之卦：第${reading.changed.id}卦 ${reading.changed.symbol} ${reading.changed.name}`);
    appendHexagram('之卦', reading.changed, false);
  }
  return blocks.join('\n');
}

async function copyReading() {
  const text = readingAsText();
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
    await navigator.clipboard.writeText(text);
  } catch {
    const textarea = make('textarea', 'clipboard-proxy');
    textarea.value = text;
    document.body.append(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    textarea.remove();
    if (!copied) {
      copyStatus.textContent = '无法自动复制，请重试。';
      return;
    }
  }
  copyStatus.textContent = '卦记已复制。';
}

lineButtons.forEach(button => button.addEventListener('click', () => addSelectedLine(button.dataset.lineType)));
undoButton.addEventListener('click', () => {
  lines = removeLastLine(lines);
  activeText = 'primary';
  copyStatus.textContent = '';
  renderAll();
});
clearButton.addEventListener('click', () => {
  if (!window.confirm('清空当前六爻记录？')) return;
  lines = [];
  activeText = 'primary';
  copyStatus.textContent = '';
  renderAll();
});
questionInput.addEventListener('input', () => {
  saveDraft();
  if (reading) {
    const question = questionInput.value.trim();
    resultQuestion.hidden = !question;
    resultQuestion.textContent = question ? `“${question}”` : '';
  }
});
primaryTab.addEventListener('click', () => renderReadingText('primary'));
changedTab.addEventListener('click', () => renderReadingText('changed'));
document.querySelector('#readingSwitch').addEventListener('keydown', event => {
  if (changedTab.hidden || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const showChanged = event.key === 'End'
    || ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && activeText === 'primary');
  renderReadingText(showChanged ? 'changed' : 'primary');
  (showChanged ? changedTab : primaryTab).focus();
});
copyButton.addEventListener('click', copyReading);
newReadingButton.addEventListener('click', resetReading);
document.querySelector('#helpButton').addEventListener('click', () => helpDialog.showModal());
document.querySelector('[data-close-dialog]').addEventListener('click', () => helpDialog.close());
helpDialog.addEventListener('click', event => {
  if (event.target === helpDialog) helpDialog.close();
});

loadDraft();
renderDraft();
renderResult();
