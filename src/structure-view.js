import { analyzeHexagramStructure } from './structure.js';

const POSITION_SHORT = Object.freeze({ 1: '初', 2: '二', 3: '三', 4: '四', 5: '五', 6: '上' });

function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function createStroke(value, moving = false, compact = false) {
  const stroke = make('span', `${compact ? 'structure-mini-line' : 'structure-stroke'} ${value ? 'yang' : 'yin'}${moving ? ' moving' : ''}`);
  stroke.setAttribute('aria-hidden', 'true');
  stroke.append(make('i'));
  if (!value) stroke.append(make('i'));
  if (moving) stroke.append(make('b', '', '○'));
  return stroke;
}

function createHexagramDiagram(bits, label) {
  const diagram = make('div', 'structure-mini-diagram');
  diagram.setAttribute('role', 'img');
  diagram.setAttribute('aria-label', `${label}，六爻由上而下顯示`);
  for (let index = 5; index >= 0; index -= 1) diagram.append(createStroke(bits[index], false, true));
  return diagram;
}

function chip(text, className = '') {
  return make('span', `structure-chip ${className}`.trim(), text);
}

function createLineMap(analysis) {
  const section = make('section', 'structure-section line-structure-section');
  const heading = make('div', 'structure-section-heading');
  heading.append(make('p', 'eyebrow', '六爻位置'), make('h3', '', '爻位與三才'));
  section.append(
    heading,
    make('p', 'structure-help', '爻位由下而上計算；圖中依閱讀順序由上爻向初爻排列。結構標記不直接等同吉凶。'),
  );

  const map = make('div', 'structure-line-map');
  [...analysis.lines].reverse().forEach(line => {
    const row = make('article', `structure-line ${line.trigram === '上卦' ? 'upper-trigram-line' : 'lower-trigram-line'}`);
    row.dataset.position = String(line.position);
    const identity = make('div', 'structure-line-identity');
    identity.append(make('strong', 'structure-line-name', line.name), make('span', '', `${line.trigram} · ${line.overallTalent}道`));
    const metadata = make('div', 'structure-line-metadata');
    metadata.append(chip(line.correct ? '得位' : '失位', line.correct ? 'is-correct' : 'is-incorrect'));
    if (line.central) metadata.append(chip('得中', 'is-central'));
    if (line.centralCorrect) metadata.append(chip('中正', 'is-central-correct'));
    if (line.moving) metadata.append(chip('○ 動爻', 'is-moving'));
    const meaning = make('p', 'structure-line-development', line.development);
    row.append(identity, createStroke(line.value, line.moving), metadata, meaning);
    map.append(row);
  });
  section.append(map);

  const legend = make('div', 'talent-legend');
  legend.append(
    make('span', '', '五、上 · 天道'),
    make('span', '', '三、四 · 人道'),
    make('span', '', '初、二 · 地道'),
  );
  section.append(legend);
  return section;
}

function positionList(positions) {
  return positions.map(position => POSITION_SHORT[position]).join('、');
}

function createTrigramCard(trigram, label, orientation) {
  const card = make('article', 'trigram-structure-card');
  const title = make('div', 'trigram-structure-title');
  title.append(make('span', 'trigram-symbol', trigram.symbol), make('div'));
  title.lastElementChild.append(make('p', 'eyebrow', label), make('h4', '', `${trigram.name} · ${trigram.image}`));
  const middlePosition = trigram.sourcePositions[1];
  const constituting = trigram.constitutingPosition === null
    ? '純卦，無少數成卦之爻'
    : `成卦之爻：${POSITION_SHORT[trigram.constitutingPosition]}爻`;
  card.append(
    title,
    make('p', 'trigram-quality', `${trigram.quality}${trigram.family ? ` · ${trigram.family}` : ''}`),
    make('p', 'trigram-orientation', orientation),
    make('p', 'trigram-source', `取爻：${positionList(trigram.sourcePositions)} · 中爻：${POSITION_SHORT[middlePosition]}爻`),
    make('p', 'trigram-constituting', constituting),
  );
  return card;
}

function createTrigramSection(analysis) {
  const section = make('section', 'structure-section');
  const heading = make('div', 'structure-section-heading');
  heading.append(make('p', 'eyebrow', '卦體結構'), make('h3', '', '上下卦與互體'));
  section.append(
    heading,
    make('p', 'structure-help', '下卦取初、二、三；上卦取四、五、上。下互取二、三、四；上互取三、四、五。'),
  );
  const cards = make('div', 'trigram-structure-grid');
  cards.append(
    createTrigramCard(analysis.trigrams.upper, '上卦／外卦／悔卦', '外部、客體、事情後期'),
    createTrigramCard(analysis.trigrams.lower, '下卦／內卦／貞卦', '內在、主體、事情初期'),
    createTrigramCard(analysis.nuclear.upper, '上互卦 · 三四五', '表象之下的上層內在機制'),
    createTrigramCard(analysis.nuclear.lower, '下互卦 · 二三四', '表象之下的下層內在機制'),
  );
  section.append(cards);

  const nuclear = make('article', 'nuclear-result');
  nuclear.id = 'nuclearHexagram';
  nuclear.append(
    createHexagramDiagram(analysis.nuclear.hexagram.bits, `互卦第 ${analysis.nuclear.hexagram.id} 卦${analysis.nuclear.hexagram.name}`),
    make('div'),
  );
  nuclear.lastElementChild.append(
    make('p', 'eyebrow', '互卦／核卦'),
    make('h4', '', `第 ${analysis.nuclear.hexagram.id} 卦 · ${analysis.nuclear.hexagram.name}`),
    make('p', '', `${analysis.nuclear.lower.symbol} ${analysis.nuclear.lower.name}下 · ${analysis.nuclear.upper.symbol} ${analysis.nuclear.upper.name}上`),
  );
  section.append(nuclear);
  return section;
}

function createRelationshipSection(analysis) {
  const section = make('section', 'structure-section');
  const heading = make('div', 'structure-section-heading');
  heading.append(make('p', 'eyebrow', '爻間關係'), make('h3', '', '應、比、承、乘'));
  section.append(heading, make('p', 'structure-help', '有應只表示對位爻一陰一陽；承、乘只標示相鄰結構，仍須配合卦時與爻辭。'));

  const correspondenceHeading = make('h4', 'relationship-subheading', '三組應爻');
  const correspondenceGrid = make('div', 'correspondence-grid');
  analysis.correspondences.forEach(pair => {
    const item = make('article', `correspondence-item ${pair.responsive ? 'responsive' : 'not-responsive'}`);
    item.append(
      make('strong', '', `${POSITION_SHORT[pair.lower]} ↔ ${POSITION_SHORT[pair.upper]}`),
      make('span', '', pair.responsive ? '有應' : '無應'),
    );
    correspondenceGrid.append(item);
  });

  const adjacencyHeading = make('h4', 'relationship-subheading', '相鄰五組 · 比');
  const adjacencyList = make('div', 'adjacency-list');
  [...analysis.adjacencies].reverse().forEach(pair => {
    const item = make('article', 'adjacency-item');
    item.append(
      make('strong', '', `${POSITION_SHORT[pair.lower]}、${POSITION_SHORT[pair.upper]} · 比`),
      make('span', '', pair.pattern ?? '無柔承剛／柔乘剛結構'),
    );
    adjacencyList.append(item);
  });
  section.append(correspondenceHeading, correspondenceGrid, adjacencyHeading, adjacencyList);
  return section;
}

function createDerivedCard(label, hexagram, description) {
  const card = make('article', 'derived-card');
  card.append(createHexagramDiagram(hexagram.bits, `${label}第 ${hexagram.id} 卦${hexagram.name}`));
  const body = make('div');
  body.append(
    make('p', 'eyebrow', label),
    make('h4', '', `第 ${hexagram.id} 卦 · ${hexagram.name}`),
    make('p', '', description),
  );
  card.append(body);
  return card;
}

function createChangedCard(analysis) {
  if (analysis.changed) {
    return createDerivedCard('之卦／變卦', analysis.changed, `動爻：${analysis.movingPositions.map(position => `${POSITION_SHORT[position]}爻`).join('、')}`);
  }
  const card = make('article', 'derived-card derived-card-empty');
  card.append(make('div', 'derived-empty-symbol', '—'), make('div'));
  card.lastElementChild.append(make('p', 'eyebrow', '之卦／變卦'), make('h4', '', '無動爻'), make('p', '', '本次卦畫沒有老陰或老陽，不另成之卦。'));
  return card;
}

function createDerivedSection(analysis) {
  const section = make('section', 'structure-section');
  const heading = make('div', 'structure-section-heading');
  heading.append(make('p', 'eyebrow', '變化與衍生'), make('h3', '', '由本卦計算的卦象'));
  section.append(heading, make('p', 'structure-help', '衍生卦用於換角度觀察，不推翻本卦、卦辭與動爻的明確判斷。'));
  const grid = make('div', 'derived-grid');
  grid.append(
    createChangedCard(analysis),
    createDerivedCard('互卦／核卦', analysis.derived.nuclear, '二三四為下互，三四五為上互。'),
    createDerivedCard('綜卦／覆卦', analysis.derived.reversed, '將六爻上下倒轉。'),
    createDerivedCard('錯卦', analysis.derived.opposite, '六爻陰陽全部互換。'),
    createDerivedCard('上下卦互換', analysis.derived.swapped, '交換內卦與外卦的位置。'),
    createDerivedCard('卦序之對', analysis.derived.sequencePair, `周易次序中的相鄰配對 · ${analysis.derived.sequenceRelations.join('、')}`),
  );
  section.append(grid);
  return section;
}

export function renderStructureContent(container, lineTypes) {
  const analysis = analyzeHexagramStructure(lineTypes);
  const intro = make('header', 'structure-intro');
  intro.append(
    make('p', 'eyebrow', `本卦 · 第 ${analysis.primary.id} 卦`),
    make('h2', '', `${analysis.primary.symbol} ${analysis.primary.name} · 卦象結構`),
    make('p', '', '以下只呈現可由六爻直接計算的結構。得位、有應或柔承剛均不是單獨的吉凶結論。'),
  );
  const governingNote = make('aside', 'structure-method-note');
  governingNote.id = 'governingNote';
  governingNote.textContent = '主爻、上下卦相生相制及其吉凶會因取法與注家而異，本頁不自動判定。';
  container.replaceChildren(
    intro,
    createLineMap(analysis),
    createTrigramSection(analysis),
    createRelationshipSection(analysis),
    createDerivedSection(analysis),
    governingNote,
  );
}
