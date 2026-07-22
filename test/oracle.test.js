import test from 'node:test';
import assert from 'node:assert/strict';
import { HEXAGRAMS } from '../src/hexagrams.js';
import { HEXAGRAMS_EN } from '../src/hexagrams-en.js';
import {
  LINE_TYPES,
  addLine,
  buildReading,
  canonicalLineName,
  changedBits,
  coinFaceFromUint32,
  findHexagram,
  lineTypeFromCoins,
  lineTypesFromCoinTosses,
  primaryBits,
  removeLastLine,
} from '../src/oracle.js';

test('embedded corpus contains 64 complete and unique hexagrams', () => {
  assert.equal(HEXAGRAMS.length, 64);
  assert.equal(new Set(HEXAGRAMS.map(item => item.bits.join(''))).size, 64);
  for (const item of HEXAGRAMS) {
    assert.equal(item.lines.length, 6);
    assert.ok(item.guaci);
    assert.ok(item.tuan);
    assert.ok(item.xiang);
    assert.ok(item.lines.every(line => line.text && line.xiang));
  }
  assert.deepEqual(HEXAGRAMS.filter(item => item.special).map(item => item.name), ['乾', '坤']);
});

test('lines are added and removed strictly from the bottom upward', () => {
  let lines = [];
  lines = addLine(lines, 'yin');
  lines = addLine(lines, 'old-yang');
  assert.deepEqual(lines, ['yin', 'old-yang']);
  assert.deepEqual(removeLastLine(lines), ['yin']);
  assert.deepEqual(lines, ['yin', 'old-yang']);
  assert.throws(() => addLine(Array(6).fill('yang'), 'yin'));
  assert.throws(() => addLine([], 'unknown'));
});

test('line types map young and old yin/yang into primary and changed bits', () => {
  assert.deepEqual(LINE_TYPES.yin, { label: '阴', value: 0, moving: false });
  assert.deepEqual(LINE_TYPES.yang, { label: '阳', value: 1, moving: false });
  assert.deepEqual(LINE_TYPES['old-yin'], { label: '老阴', value: 0, moving: true });
  assert.deepEqual(LINE_TYPES['old-yang'], { label: '老阳', value: 1, moving: true });
  const lines = ['yin', 'yang', 'old-yin', 'old-yang', 'yin', 'yang'];
  assert.deepEqual(primaryBits(lines), [0, 1, 0, 1, 0, 1]);
  assert.deepEqual(changedBits(lines), [0, 1, 1, 0, 0, 1]);
});

test('a 32-bit random value divides into equal yin and yang ranges', () => {
  assert.equal(coinFaceFromUint32(0), 'yin');
  assert.equal(coinFaceFromUint32(0x7fffffff), 'yin');
  assert.equal(coinFaceFromUint32(0x80000000), 'yang');
  assert.equal(coinFaceFromUint32(0xffffffff), 'yang');
  assert.throws(() => coinFaceFromUint32(-1));
  assert.throws(() => coinFaceFromUint32(0x100000000));
  assert.throws(() => coinFaceFromUint32(1.5));
});

test('three coin faces resolve to the traditional four line types', () => {
  assert.equal(lineTypeFromCoins(['yang', 'yang', 'yang']), 'old-yang');
  assert.equal(lineTypeFromCoins(['yang', 'yin', 'yin']), 'yang');
  assert.equal(lineTypeFromCoins(['yin', 'yang', 'yin']), 'yang');
  assert.equal(lineTypeFromCoins(['yin', 'yin', 'yang']), 'yang');
  assert.equal(lineTypeFromCoins(['yin', 'yang', 'yang']), 'yin');
  assert.equal(lineTypeFromCoins(['yang', 'yin', 'yang']), 'yin');
  assert.equal(lineTypeFromCoins(['yang', 'yang', 'yin']), 'yin');
  assert.equal(lineTypeFromCoins(['yin', 'yin', 'yin']), 'old-yin');
  assert.throws(() => lineTypeFromCoins(['yang', 'yin']));
  assert.throws(() => lineTypeFromCoins(['yang', 'yin', 'heads']));
});

test('eighteen coin faces resolve into six bottom-up lines', () => {
  assert.deepEqual(lineTypesFromCoinTosses([
    'yang', 'yang', 'yang',
    'yang', 'yin', 'yin',
    'yang', 'yang', 'yin',
    'yin', 'yin', 'yin',
    'yin', 'yang', 'yin',
    'yin', 'yang', 'yang',
  ]), ['old-yang', 'yang', 'yin', 'old-yin', 'yang', 'yin']);
  assert.throws(() => lineTypesFromCoinTosses(Array(17).fill('yin')));
  assert.throws(() => lineTypesFromCoinTosses([...Array(17).fill('yin'), 'heads']));
});

test('canonical line names combine position and yin-yang polarity', () => {
  assert.equal(canonicalLineName(1, 'yang'), '初九');
  assert.equal(canonicalLineName(1, 'old-yin'), '初六');
  assert.equal(canonicalLineName(2, 'yin'), '六二');
  assert.equal(canonicalLineName(3, 'old-yang'), '九三');
  assert.equal(canonicalLineName(4, 'old-yin'), '六四');
  assert.equal(canonicalLineName(5, 'yang'), '九五');
  assert.equal(canonicalLineName(6, 'yin'), '上六');
  assert.throws(() => canonicalLineName(0, 'yang'));
  assert.throws(() => canonicalLineName(7, 'yin'));
});

test('known bit patterns resolve to canonical King Wen hexagrams', () => {
  assert.equal(findHexagram([1, 1, 1, 1, 1, 1]).name, '乾');
  assert.equal(findHexagram([0, 0, 0, 0, 0, 0]).name, '坤');
  assert.equal(findHexagram([0, 1, 1, 1, 1, 1]).name, '姤');
  assert.throws(() => findHexagram([1, 0]));
});

test('a completed six-line record produces primary, moving lines, and changed hexagram', () => {
  const reading = buildReading(['old-yang', 'yang', 'yang', 'yang', 'yang', 'yang']);
  assert.equal(reading.primary.name, '乾');
  assert.equal(reading.changed.name, '姤');
  assert.deepEqual(reading.movingPositions, [1]);
  assert.equal(reading.primary.lines[0].name, '初九');
  assert.match(reading.primary.guaci, /元亨/);
});

test('six old yang lines transform 乾 into 坤 while unchanged lines have no changed hexagram', () => {
  const allMoving = buildReading(Array(6).fill('old-yang'));
  assert.equal(allMoving.primary.name, '乾');
  assert.equal(allMoving.changed.name, '坤');
  assert.deepEqual(allMoving.movingPositions, [1, 2, 3, 4, 5, 6]);
  const stable = buildReading(Array(6).fill('yang'));
  assert.equal(stable.primary.name, '乾');
  assert.equal(stable.changed, null);
  assert.deepEqual(stable.movingPositions, []);
  assert.throws(() => buildReading(Array(5).fill('yang')));
});

test('English Legge corpus is complete and aligned to all 64 King Wen records', () => {
  const expectedTitles = 'Khien|Khwän|Kun|Mäng|Hsü|Sung|Sze|Pî|Hsiâo Khû|Lî|Thâi|Phî|Thung Zän|Tâ Yû|Khien|Yü|Sui|Kû|Lin|Kwân|Shih Ho|Pî|Po|Fû|Wû Wang|Tâ Khû|Î|Tâ Kwo|Khan|Lî|Hsien|Häng|Thun|Tâ Kwang|Žin|Ming Î|Kiâ Zän|Khwei|Kien|Kieh|Sun|Yî|Kwâi|Kâu|Žhui|Shäng|Khwän|Žing|Ko|Ting|Kän|Kän|Kien|Kwei Mei|Fäng|Lü|Sun|Tui|Hwân|Kieh|Kung Fû|Hsiâo Kwo|Kî Žî|Wei Žî'.split('|');
  assert.equal(HEXAGRAMS_EN.length, 64);
  assert.deepEqual(HEXAGRAMS_EN.map(hexagram => hexagram.title), expectedTitles);
  for (const [index, hexagram] of HEXAGRAMS_EN.entries()) {
    assert.equal(hexagram.id, index + 1);
    assert.equal(hexagram.lines.length, 6);
    assert.ok(hexagram.title && hexagram.guaci && hexagram.tuan && hexagram.xiang && hexagram.source);
    assert.deepEqual(hexagram.lines.map(line => line.position), [1, 2, 3, 4, 5, 6]);
    const textFields = [hexagram.guaci, hexagram.tuan, hexagram.xiang,
      ...hexagram.lines.flatMap(line => [line.text, line.xiang]),
      ...(hexagram.special ? [hexagram.special.text, hexagram.special.xiang] : [])];
    assert.ok(textFields.every(value => value && !/[{}]|paragraph continues|Footnotes/.test(value)));
    assert.ok(hexagram.tuan.length < 1500);
    assert.ok(hexagram.lines.every(line => line.text.length < 1000 && line.xiang.length < 1000));
  }
  assert.deepEqual(HEXAGRAMS_EN.filter(hexagram => hexagram.special).map(hexagram => hexagram.id), [1, 2]);
});
