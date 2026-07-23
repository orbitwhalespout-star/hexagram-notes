import test from 'node:test';
import assert from 'node:assert/strict';
import { HEXAGRAMS } from '../src/hexagrams.js';
import {
  analyzeHexagramStructure,
  nuclearBits,
  oppositeBits,
  reverseBits,
  swapTrigramBits,
  trigramFromBits,
} from '../src/structure.js';

const lineTypesForBits = bits => bits.map(bit => bit ? 'yang' : 'yin');

test('all eight trigrams expose natural image and constituting minority line', () => {
  const cases = [
    [[1, 1, 1], '乾', '☰', null, '父'],
    [[1, 1, 0], '兌', '☱', 3, '少女'],
    [[1, 0, 1], '離', '☲', 2, '中女'],
    [[1, 0, 0], '震', '☳', 1, '長男'],
    [[0, 1, 1], '巽', '☴', 1, '長女'],
    [[0, 1, 0], '坎', '☵', 2, '中男'],
    [[0, 0, 1], '艮', '☶', 3, '少男'],
    [[0, 0, 0], '坤', '☷', null, '母'],
  ];
  for (const [bits, name, symbol, constitutingLocalPosition, family] of cases) {
    const trigram = trigramFromBits(bits);
    assert.equal(trigram.name, name);
    assert.equal(trigram.symbol, symbol);
    assert.ok(trigram.image && trigram.quality);
    assert.equal(trigram.constitutingLocalPosition, constitutingLocalPosition);
    assert.equal(trigram.family, family);
  }
  assert.throws(() => trigramFromBits([1, 0]));
});

test('line analysis separates position, centrality, correctness, three talents, and movement', () => {
  const analysis = analyzeHexagramStructure(['old-yang', 'yin', 'yang', 'yin', 'yang', 'yin']);
  assert.deepEqual(analysis.lines.map(line => ({
    position: line.position,
    correct: line.correct,
    central: line.central,
    centralCorrect: line.centralCorrect,
    overallTalent: line.overallTalent,
    trigramTalent: line.trigramTalent,
    moving: line.moving,
  })), [
    { position: 1, correct: true, central: false, centralCorrect: false, overallTalent: '地', trigramTalent: '地', moving: true },
    { position: 2, correct: true, central: true, centralCorrect: true, overallTalent: '地', trigramTalent: '人', moving: false },
    { position: 3, correct: true, central: false, centralCorrect: false, overallTalent: '人', trigramTalent: '天', moving: false },
    { position: 4, correct: true, central: false, centralCorrect: false, overallTalent: '人', trigramTalent: '地', moving: false },
    { position: 5, correct: true, central: true, centralCorrect: true, overallTalent: '天', trigramTalent: '人', moving: false },
    { position: 6, correct: true, central: false, centralCorrect: false, overallTalent: '天', trigramTalent: '天', moving: false },
  ]);
  assert.deepEqual(analysis.lines.map(line => line.development), [
    '萌芽、潛藏、事情初始',
    '內部穩定、基礎形成、守中',
    '內卦將盡、進退壓力',
    '初入外卦、接近外部環境',
    '居中主導、成熟決策',
    '極點、終局、退場或反轉',
  ]);
});

test('correspondence and adjacent relationships are structural rather than verdicts', () => {
  const analysis = analyzeHexagramStructure(lineTypesForBits([1, 0, 1, 0, 1, 0]));
  assert.deepEqual(analysis.correspondences, [
    { lower: 1, upper: 4, responsive: true },
    { lower: 2, upper: 5, responsive: true },
    { lower: 3, upper: 6, responsive: true },
  ]);
  assert.deepEqual(analysis.adjacencies.map(item => [item.lower, item.upper, item.pattern]), [
    [1, 2, '柔乘剛'],
    [2, 3, '柔承剛'],
    [3, 4, '柔乘剛'],
    [4, 5, '柔承剛'],
    [5, 6, '柔乘剛'],
  ]);
  const noResponses = analyzeHexagramStructure(Array(6).fill('yang'));
  assert.ok(noResponses.correspondences.every(pair => !pair.responsive));
  assert.ok(noResponses.adjacencies.every(pair => pair.pattern === null));
});

test('nuclear, reversed, opposite, and trigram-swapped patterns use bottom-up line order', () => {
  const bits = [1, 0, 1, 1, 0, 0];
  assert.deepEqual(nuclearBits(bits), [0, 1, 1, 1, 1, 0]);
  assert.deepEqual(reverseBits(bits), [0, 0, 1, 1, 0, 1]);
  assert.deepEqual(oppositeBits(bits), [0, 1, 0, 0, 1, 1]);
  assert.deepEqual(swapTrigramBits(bits), [1, 0, 0, 1, 0, 1]);
});

test('derived structures are valid and involutive for all 64 hexagrams', () => {
  for (const hexagram of HEXAGRAMS) {
    const analysis = analyzeHexagramStructure(lineTypesForBits(hexagram.bits));
    assert.equal(analysis.primary.id, hexagram.id);
    assert.deepEqual(reverseBits(analysis.derived.reversed.bits), hexagram.bits);
    assert.deepEqual(oppositeBits(analysis.derived.opposite.bits), hexagram.bits);
    assert.deepEqual(swapTrigramBits(analysis.derived.swapped.bits), hexagram.bits);
    assert.deepEqual(analysis.derived.nuclear.bits, nuclearBits(hexagram.bits));
    assert.equal(analysis.derived.sequencePair.id, hexagram.id % 2 ? hexagram.id + 1 : hexagram.id - 1);
    assert.ok(analysis.derived.sequenceRelations.length >= 1);
    assert.ok(analysis.derived.sequenceRelations.every(relation => ['綜卦', '錯卦', '卦序之對'].includes(relation)));
    assert.deepEqual(analysis.nuclear.lower.sourcePositions, [2, 3, 4]);
    assert.deepEqual(analysis.nuclear.upper.sourcePositions, [3, 4, 5]);
  }
});

test('a King Wen sequence pair can carry more than one structural relation', () => {
  const alreadyCompleted = analyzeHexagramStructure(lineTypesForBits(HEXAGRAMS[62].bits));
  assert.equal(alreadyCompleted.primary.name, '既濟');
  assert.equal(alreadyCompleted.derived.sequencePair.name, '未濟');
  assert.deepEqual(alreadyCompleted.derived.sequenceRelations, ['綜卦', '錯卦']);
});

test('moving lines affect only the changed derivation, not primary structural calculations', () => {
  const stable = analyzeHexagramStructure(['yang', 'yin', 'yang', 'yin', 'yang', 'yin']);
  const moving = analyzeHexagramStructure(['old-yang', 'yin', 'yang', 'old-yin', 'yang', 'yin']);
  assert.equal(stable.primary.id, moving.primary.id);
  assert.equal(stable.changed, null);
  assert.ok(moving.changed);
  assert.deepEqual(moving.movingPositions, [1, 4]);
  assert.deepEqual(stable.lines.map(line => line.correct), moving.lines.map(line => line.correct));
});
