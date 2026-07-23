import { addLine, buildReading, canonicalLineName, coinFaceFromUint32, LINE_TYPES, lineLabel, lineTypesFromCoinTosses, removeLastLine } from './oracle.js';
import { HEXAGRAMS_EN } from './hexagrams-en.js';
import { renderStructureContent } from './structure-view.js';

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
const TRIGRAM_DETAILS = Object.freeze({
  乾: { symbol: '☰', image: '天', nameEn: 'Qian', imageEn: 'Heaven' },
  兌: { symbol: '☱', image: '泽', nameEn: 'Dui', imageEn: 'Lake' },
  離: { symbol: '☲', image: '火', nameEn: 'Li', imageEn: 'Fire' },
  震: { symbol: '☳', image: '雷', nameEn: 'Zhen', imageEn: 'Thunder' },
  巽: { symbol: '☴', image: '风', nameEn: 'Xun', imageEn: 'Wind' },
  坎: { symbol: '☵', image: '水', nameEn: 'Kan', imageEn: 'Water' },
  艮: { symbol: '☶', image: '山', nameEn: 'Gen', imageEn: 'Mountain' },
  坤: { symbol: '☷', image: '地', nameEn: 'Kun', imageEn: 'Earth' },
});

const lineStack = document.querySelector('#lineStack');
const completedLineStack = document.querySelector('#completedLineStack');
const progressText = document.querySelector('#progressText');
const stepCounter = document.querySelector('#stepCounter');
const stepTitle = document.querySelector('#stepTitle');
const stepHint = document.querySelector('#stepHint');
const lineButtons = [...document.querySelectorAll('[data-line-type]')];
const undoButton = document.querySelector('#undoButton');
const clearButton = document.querySelector('#clearButton');
const manualEntryPanel = document.querySelector('#manualEntryPanel');
const coinEntryPanel = document.querySelector('#coinEntryPanel');
const coinModeButton = document.querySelector('#coinModeButton');
const manualModeButton = document.querySelector('#manualModeButton');
const castSixLinesButton = document.querySelector('#castSixLinesButton');
const castingGrid = document.querySelector('#castingGrid');
const completedSummary = document.querySelector('#completedSummary');
const completedIdentity = document.querySelector('#completedIdentity');
const inspectionToggle = document.querySelector('#inspectionToggle');
const completedInspection = document.querySelector('#completedInspection');
const completedUndoButton = document.querySelector('#completedUndoButton');
const completedClearButton = document.querySelector('#completedClearButton');
const resultView = document.querySelector('#resultView');
const resultTitle = document.querySelector('#resultTitle');
const summaryGrid = document.querySelector('#summaryGrid');
const resultSectionTabs = document.querySelector('#resultSectionTabs');
const readingSectionTab = document.querySelector('#readingSectionTab');
const structureSectionTab = document.querySelector('#structureSectionTab');
const readingSectionPanel = document.querySelector('#readingSectionPanel');
const structureSectionPanel = document.querySelector('#structureSectionPanel');
const structureContent = document.querySelector('#structureContent');
const primaryTab = document.querySelector('#primaryTab');
const changedTab = document.querySelector('#changedTab');
const chineseButton = document.querySelector('#chineseButton');
const englishButton = document.querySelector('#englishButton');
const readingText = document.querySelector('#readingText');
const copyButton = document.querySelector('#copyButton');
const copyStatus = document.querySelector('#copyStatus');
const newReadingButton = document.querySelector('#newReadingButton');


let lines = [];
let reading = null;
let activeText = 'primary';
let activeResultSection = 'reading';
let textLanguage = 'zh';
let entryMode = 'manual';
let inspectionExpanded = false;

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
    if (stored.language === 'en' || stored.language === 'zh') textLanguage = stored.language;
  } catch {
    // A malformed or blocked local draft must never prevent manual entry.
  }
}

function saveDraft() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ lines, language: textLanguage }));
  } catch {
    // The app remains fully usable when storage is unavailable.
  }
}

function randomCoinFace() {
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return coinFaceFromUint32(value[0]);
}

function renderEntryMode() {
  const showCoins = entryMode === 'coin' && lines.length < 6;
  manualEntryPanel.hidden = showCoins;
  coinEntryPanel.hidden = !showCoins;
  coinModeButton.setAttribute('aria-expanded', String(showCoins));
}

function setEntryMode(mode) {
  entryMode = mode === 'coin' && lines.length < 6 ? 'coin' : 'manual';
  renderEntryMode();
  const target = entryMode === 'coin' ? castSixLinesButton : document.querySelector('[data-line-type="yin"]');
  target.focus({ preventScroll: true });
}

function createLineBar(type, empty = false) {
  const descriptor = type ? LINE_TYPES[type] : null;
  const bar = make('span', `line-bar ${descriptor?.value === 1 ? 'yang' : 'yin'}${descriptor?.moving ? ' moving' : ''}`);
  bar.setAttribute('aria-hidden', 'true');
  bar.append(make('i'));
  if (!descriptor || descriptor.value === 0) bar.append(make('i'));
  if (descriptor?.moving) bar.append(make('b', '', '○'));
  if (empty) bar.classList.add('placeholder');
  return bar;
}

function createLineSlots() {
  const slots = [];
  for (let position = 6; position >= 1; position -= 1) {
    const index = position - 1;
    const type = lines[index];
    const current = lines.length === index && lines.length < 6;
    const item = make('li', `line-slot ${type ? 'filled' : 'empty'}${current ? ' current' : ''}`);
    if (current) item.setAttribute('aria-current', 'step');
    const designation = type ? canonicalLineName(position, type) : POSITION_LABELS[index];
    item.setAttribute('aria-label', type ? `${designation}${LINE_TYPES[type].moving ? '，动爻' : ''}` : designation);
    item.append(make('span', 'line-designation', designation), createLineBar(type, !type));
    slots.push(item);
  }
  return slots;
}

function renderDraft() {
  const slots = createLineSlots();
  lineStack.replaceChildren(...slots);

  progressText.textContent = `${lines.length} / 6`;
  const complete = lines.length === 6;
  const nextIndex = Math.min(lines.length, 5);
  stepCounter.textContent = complete ? '六爻已齐' : `第 ${lines.length + 1} 步 · 共 6 步`;
  stepTitle.textContent = complete ? '全卦已完成' : `设置${POSITION_LABELS[nextIndex]}`;
  stepHint.textContent = complete ? '卦辞、爻辞、彖与象已列于下方。' : POSITION_HINTS[nextIndex];
  lineButtons.forEach(button => { button.disabled = complete; });
  coinModeButton.disabled = complete;
  undoButton.disabled = lines.length === 0;
  clearButton.disabled = lines.length === 0;
}

function completedIdentityText(hexagram, kind) {
  const changed = kind === 'changed';
  if (textLanguage === 'en') {
    return `${changed ? 'Changed' : 'Primary'} · Hexagram ${hexagram.id} · ${HEXAGRAMS_EN[hexagram.id - 1].title}`;
  }
  return `${changed ? '之卦' : '本卦'} · 第 ${hexagram.id} 卦 · ${hexagram.name}`;
}

function completionAnnouncement() {
  if (textLanguage === 'en') {
    const primary = `Primary, Hexagram ${reading.primary.id}, ${HEXAGRAMS_EN[reading.primary.id - 1].title}`;
    const changed = reading.changed
      ? `; Changed, Hexagram ${reading.changed.id}, ${HEXAGRAMS_EN[reading.changed.id - 1].title}`
      : '';
    return `Today's reading. Complete: ${primary}${changed}.`;
  }
  const changed = reading.changed ? `；之卦第 ${reading.changed.id} 卦${reading.changed.name}` : '';
  return `今日卦记。卦成：本卦第 ${reading.primary.id} 卦${reading.primary.name}${changed}。`;
}

function renderCompletedState() {
  const complete = Boolean(reading);
  castingGrid.hidden = complete;
  completedSummary.hidden = !complete;
  if (!complete) {
    completedInspection.hidden = true;
    resultTitle.removeAttribute('lang');
    return;
  }

  completedIdentity.lang = textLanguage === 'en' ? 'en' : 'zh-Hant';
  const primary = make('h2', '', completedIdentityText(reading.primary, 'primary'));
  primary.id = 'completedPrimary';
  const identities = [primary];
  if (reading.changed) {
    const changed = make('p', 'completed-changed', completedIdentityText(reading.changed, 'changed'));
    changed.id = 'completedChanged';
    identities.push(changed);
  }
  completedIdentity.replaceChildren(...identities);
  inspectionToggle.textContent = inspectionExpanded ? '收起已录六爻' : '查看已录六爻';
  inspectionToggle.setAttribute('aria-expanded', String(inspectionExpanded));
  completedInspection.hidden = !inspectionExpanded;
  completedLineStack.replaceChildren(...createLineSlots());
  resultTitle.lang = textLanguage === 'en' ? 'en' : 'zh-Hant';
  resultTitle.setAttribute('aria-label', completionAnnouncement());
}

function createMiniDiagram(bits, lineTypes = null) {
  const diagram = make('div', 'mini-diagram');
  diagram.setAttribute('aria-label', '六爻卦画，从上爻到初爻');
  for (let index = 5; index >= 0; index -= 1) {
    const row = make('div', `mini-line ${bits[index] ? 'yang' : 'yin'}`);
    row.append(make('i'));
    if (!bits[index]) row.append(make('i'));
    const descriptor = lineTypes ? LINE_TYPES[lineTypes[index]] : null;
    if (descriptor?.moving) {
      row.classList.add('moving');
      row.append(make('b', '', '○'));
    }
    diagram.append(row);
  }
  return diagram;
}

function createTrigramNotes(hexagram) {
  const notes = make('div', 'trigram-notes');
  const positions = textLanguage === 'en' ? [['Upper', hexagram.upper], ['Lower', hexagram.lower]] : [['上卦', hexagram.upper], ['下卦', hexagram.lower]];
  for (const [label, name] of positions) {
    const detail = TRIGRAM_DETAILS[name];
    const note = make('div', 'trigram-note');
    const value = textLanguage === 'en' ? `${detail.symbol} ${detail.nameEn} · ${detail.imageEn}` : `${detail.symbol} ${name} · ${detail.image}`;
    note.append(make('span', '', label), make('strong', '', value));
    notes.append(note);
  }
  return notes;
}

function createSummaryCard(hexagram, kind, lineTypes = null) {
  const changed = kind === 'changed';
  const english = HEXAGRAMS_EN[hexagram.id - 1];
  const card = make('article', `summary-card${changed ? ' changed' : ''}`);
  card.lang = textLanguage === 'en' ? 'en' : 'zh-Hant';
  const top = make('div', 'summary-top');
  const title = make('div');
  title.append(
    make('p', 'summary-label', textLanguage === 'en' ? (changed ? 'CHANGED' : 'PRIMARY') : (changed ? '之卦' : '本卦')),
    make('h3', '', textLanguage === 'en' ? `Hexagram ${hexagram.id} · ${english.title}` : `第 ${hexagram.id} 卦 · ${hexagram.name}`),
  );
  top.append(title);
  const body = make('div', 'summary-body');
  body.append(createMiniDiagram(hexagram.bits, lineTypes), createTrigramNotes(hexagram));
  card.append(top, body);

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

function createLineText(line, isPrimary, englishLine = null) {
  const moving = isPrimary && reading.movingPositions.includes(line.position);
  const card = make('article', `canon-line${moving ? ' moving' : ''}`);
  const headingText = englishLine ? (line.position === 6 ? 'Top line' : `Line ${line.position}`) : line.name;
  const heading = make('h5', '', headingText);
  if (moving) heading.append(make('span', 'move-badge', textLanguage === 'en' ? '○ Moving line' : '○ 动爻'));
  card.append(
    heading,
    make('p', '', englishLine ? englishLine.text : line.text),
    make('p', 'small-image', englishLine ? `Line Image: ${englishLine.xiang}` : `象曰：${line.xiang}`),
  );
  return card;
}

function renderReadingText(kind) {
  activeText = kind === 'changed' && reading.changed ? 'changed' : 'primary';
  const hexagram = activeText === 'changed' ? reading.changed : reading.primary;
  const english = HEXAGRAMS_EN[hexagram.id - 1];
  const isPrimary = activeText === 'primary';
  const showEnglish = textLanguage === 'en';
  primaryTab.setAttribute('aria-selected', String(isPrimary));
  changedTab.setAttribute('aria-selected', String(!isPrimary));
  primaryTab.tabIndex = isPrimary ? 0 : -1;
  changedTab.tabIndex = isPrimary ? -1 : 0;
  primaryTab.textContent = showEnglish ? 'Primary' : '本卦原文';
  changedTab.textContent = showEnglish ? 'Changed' : '之卦原文';
  chineseButton.setAttribute('aria-pressed', String(!showEnglish));
  englishButton.setAttribute('aria-pressed', String(showEnglish));
  readingText.lang = showEnglish ? 'en' : 'zh-Hant';

  const header = make('header', 'text-title');
  header.append(
    make('h3', '', showEnglish ? `${hexagram.symbol} ${english.title}` : `${hexagram.symbol} ${hexagram.name}`),
    make('span', '', showEnglish ? `Hexagram ${hexagram.id}` : `第 ${hexagram.id} 卦 · ${hexagram.lower}下 ${hexagram.upper}上`),
  );
  const guaci = make('section', 'canon-section');
  guaci.append(
    make('h4', '', showEnglish ? 'Judgment' : '卦辞'),
    make('p', '', showEnglish ? english.guaci : `${hexagram.name}：${hexagram.guaci}`),
  );

  const tuan = make('section', 'canon-section');
  tuan.append(
    make('h4', '', showEnglish ? 'Commentary on the Judgment' : '彖'),
    make('p', '', showEnglish ? english.tuan : `彖曰：${hexagram.tuan}`),
  );

  const xiang = make('section', 'canon-section');
  xiang.append(
    make('h4', '', showEnglish ? 'The Image' : '大象'),
    make('p', '', showEnglish ? english.xiang : `象曰：${hexagram.xiang}`),
  );

  const lineSection = make('section', 'canon-section');
  lineSection.append(make('h4', '', showEnglish ? 'Line Texts · Line Images' : '爻辞 · 小象'));
  const lineList = make('div', 'canon-lines');
  [...hexagram.lines].reverse().forEach(line => {
    lineList.append(createLineText(line, isPrimary, showEnglish ? english.lines[line.position - 1] : null));
  });
  if (hexagram.special) {
    const special = make('article', 'canon-line special-line');
    special.append(
      make('h5', '', showEnglish ? (hexagram.id === 1 ? 'Use of Nine' : 'Use of Six') : hexagram.special.name),
      make('p', '', showEnglish ? english.special.text : hexagram.special.text),
      make('p', 'small-image', showEnglish ? `Line Image: ${english.special.xiang}` : `象曰：${hexagram.special.xiang}`),
    );
    lineList.append(special);
  }
  lineSection.append(lineList);

  const source = make('a', 'source-link', showEnglish ? 'View James Legge’s public-domain source ↗' : '查看此卦的公有领域原文来源 ↗');
  source.href = showEnglish ? english.source : hexagram.source;
  source.target = '_blank';
  source.rel = 'noreferrer';

  readingText.replaceChildren(header, guaci, tuan, xiang, lineSection, source);
}

function renderResultSection(section) {
  activeResultSection = section === 'structure' ? 'structure' : 'reading';
  const showReading = activeResultSection === 'reading';
  readingSectionTab.setAttribute('aria-selected', String(showReading));
  structureSectionTab.setAttribute('aria-selected', String(!showReading));
  readingSectionTab.tabIndex = showReading ? 0 : -1;
  structureSectionTab.tabIndex = showReading ? -1 : 0;
  readingSectionPanel.hidden = !showReading;
  structureSectionPanel.hidden = showReading;
}

function renderResult({ scroll = false } = {}) {
  if (!reading) {
    resultView.hidden = true;
    resultTitle.removeAttribute('aria-label');
    structureContent.replaceChildren();
    return;
  }
  changedTab.hidden = !reading.changed;
  renderSummaries();
  renderReadingText(reading.changed && activeText === 'changed' ? 'changed' : 'primary');
  renderStructureContent(structureContent, reading.lineTypes);
  renderResultSection(activeResultSection);
  resultView.hidden = false;
  if (scroll) {
    resultTitle.focus({ preventScroll: true });
    resultTitle.scrollIntoView({ behavior: SCROLL_BEHAVIOR, block: 'start' });
  }
}

function renderAll({ scroll = false, persist = true } = {}) {
  renderDraft();
  reading = lines.length === 6 ? buildReading(lines) : null;
  renderCompletedState();
  renderEntryMode();
  renderResult({ scroll });
  if (persist) saveDraft();
}

function addSelectedLine(type) {
  lines = addLine(lines, type);
  activeText = 'primary';
  activeResultSection = 'reading';
  if (lines.length === 6) inspectionExpanded = true;
  renderAll({ scroll: lines.length === 6 });
  if (lines.length < 6) document.querySelector(`[data-line-type="${type}"]`).focus({ preventScroll: true });
}

function resetReading() {
  lines = [];
  reading = null;
  activeText = 'primary';
  activeResultSection = 'reading';
  entryMode = 'manual';
  inspectionExpanded = false;
  copyStatus.textContent = '';
  renderAll();
  document.querySelector('[data-line-type="yin"]').focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: SCROLL_BEHAVIOR });
}

function readingAsEnglishText() {
  const typeNames = { yin: 'yin', yang: 'yang', 'old-yin': 'moving yin', 'old-yang': 'moving yang' };
  const blocks = [];
  blocks.push(`Six lines (bottom to top): ${reading.lineTypes.map(type => typeNames[type]).join(', ')}`);
  blocks.push(`Primary: Hexagram ${reading.primary.id} ${HEXAGRAMS_EN[reading.primary.id - 1].title}`);
  blocks.push(reading.movingPositions.length ? `Moving lines: ${reading.movingPositions.join(', ')}` : 'Moving lines: none');

  const appendHexagram = (label, hexagram, includeMoving) => {
    const english = HEXAGRAMS_EN[hexagram.id - 1];
    blocks.push(`\n[${label} · ${english.title}]`);
    blocks.push(`Judgment: ${english.guaci}`);
    blocks.push(`Commentary on the Judgment: ${english.tuan}`);
    blocks.push(`The Image: ${english.xiang}`);
    [...english.lines].reverse().forEach(line => {
      const marker = includeMoving && reading.movingPositions.includes(line.position) ? ' [moving]' : '';
      blocks.push(`${line.position === 6 ? 'Top line' : `Line ${line.position}`}${marker}: ${line.text}`);
      blocks.push(`Line Image: ${line.xiang}`);
    });
    if (english.special) {
      blocks.push(`${hexagram.id === 1 ? 'Use of Nine' : 'Use of Six'}: ${english.special.text}`);
      blocks.push(`Line Image: ${english.special.xiang}`);
    }
    blocks.push(`Source: ${english.source}`);
  };

  appendHexagram('Primary', reading.primary, true);
  if (reading.changed) appendHexagram('Changed', reading.changed, false);
  return blocks.join('\n');
}

function readingAsText() {
  if (textLanguage === 'en') return readingAsEnglishText();
  const blocks = [];
  blocks.push(`六爻（自下而上）：${reading.lineTypes.map(lineLabel).join('、')}`);
  blocks.push(`本卦：第${reading.primary.id}卦 ${reading.primary.symbol} ${reading.primary.name}（${reading.primary.lower}下${reading.primary.upper}上）`);
  blocks.push(reading.movingPositions.length ? `动爻：${reading.movingPositions.map(position => POSITION_LABELS[position - 1]).join('、')}` : '动爻：无');

  const appendHexagram = (label, hexagram, includeMoving) => {
    blocks.push(`\n【${label} · ${hexagram.name}】`);
    blocks.push(`卦辞：${hexagram.guaci}`);
    blocks.push(`彖：${hexagram.tuan}`);
    blocks.push(`大象：${hexagram.xiang}`);
    [...hexagram.lines].reverse().forEach(line => {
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
      copyStatus.textContent = textLanguage === 'en' ? 'Unable to copy automatically. Please try again.' : '无法自动复制，请重试。';
      return;
    }
  }
  copyStatus.textContent = textLanguage === 'en' ? 'Reading copied.' : '卦记已复制。';
}

function setTextLanguage(language) {
  textLanguage = language;
  chineseButton.setAttribute('aria-pressed', String(language === 'zh'));
  englishButton.setAttribute('aria-pressed', String(language === 'en'));
  copyStatus.textContent = '';
  if (reading) {
    renderCompletedState();
    renderSummaries();
    renderReadingText(activeText);
  }
  saveDraft();
}

function castSixLines() {
  const coinFaces = Array.from({ length: 18 }, randomCoinFace);
  lines = lineTypesFromCoinTosses(coinFaces);
  activeText = 'primary';
  activeResultSection = 'reading';
  entryMode = 'manual';
  inspectionExpanded = true;
  copyStatus.textContent = '';
  renderAll({ scroll: true });
}

lineButtons.forEach(button => button.addEventListener('click', () => addSelectedLine(button.dataset.lineType)));
coinModeButton.addEventListener('click', () => setEntryMode('coin'));
manualModeButton.addEventListener('click', () => setEntryMode('manual'));
castSixLinesButton.addEventListener('click', castSixLines);
function undoLine() {
  const removedType = lines.at(-1);
  lines = removeLastLine(lines);
  activeText = 'primary';
  activeResultSection = 'reading';
  inspectionExpanded = false;
  copyStatus.textContent = '';
  renderAll();
  if (removedType) document.querySelector(`[data-line-type="${removedType}"]`).focus({ preventScroll: true });
}

function clearLines() {
  if (!window.confirm('清空当前六爻记录？')) return;
  lines = [];
  activeText = 'primary';
  activeResultSection = 'reading';
  inspectionExpanded = false;
  copyStatus.textContent = '';
  renderAll();
  document.querySelector('[data-line-type="yin"]').focus({ preventScroll: true });
}

undoButton.addEventListener('click', undoLine);
completedUndoButton.addEventListener('click', undoLine);
clearButton.addEventListener('click', clearLines);
completedClearButton.addEventListener('click', clearLines);
inspectionToggle.addEventListener('click', () => {
  inspectionExpanded = !inspectionExpanded;
  renderCompletedState();
});
readingSectionTab.addEventListener('click', () => renderResultSection('reading'));
structureSectionTab.addEventListener('click', () => renderResultSection('structure'));
resultSectionTabs.addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const showStructure = event.key === 'End'
    || ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && activeResultSection === 'reading');
  renderResultSection(showStructure ? 'structure' : 'reading');
  (showStructure ? structureSectionTab : readingSectionTab).focus();
});
primaryTab.addEventListener('click', () => renderReadingText('primary'));
changedTab.addEventListener('click', () => renderReadingText('changed'));
chineseButton.addEventListener('click', () => setTextLanguage('zh'));
englishButton.addEventListener('click', () => setTextLanguage('en'));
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

loadDraft();
chineseButton.setAttribute('aria-pressed', String(textLanguage === 'zh'));
englishButton.setAttribute('aria-pressed', String(textLanguage === 'en'));
renderAll({ persist: false });
