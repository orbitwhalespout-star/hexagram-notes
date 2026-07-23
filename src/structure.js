import { buildReading, canonicalLineName, LINE_TYPES } from './oracle.js';
import { HEXAGRAMS } from './hexagrams.js';

const TRIGRAMS = Object.freeze({
  '111': Object.freeze({ name: '乾', symbol: '☰', image: '天', quality: '健、創造、主動', family: '父', constitutingLocalPosition: null }),
  '110': Object.freeze({ name: '兌', symbol: '☱', image: '澤', quality: '悅、說、交流', family: '少女', constitutingLocalPosition: 3 }),
  '101': Object.freeze({ name: '離', symbol: '☲', image: '火', quality: '明、麗、附著', family: '中女', constitutingLocalPosition: 2 }),
  '100': Object.freeze({ name: '震', symbol: '☳', image: '雷', quality: '動、驚、發起', family: '長男', constitutingLocalPosition: 1 }),
  '011': Object.freeze({ name: '巽', symbol: '☴', image: '風、木', quality: '入、滲透、漸進', family: '長女', constitutingLocalPosition: 1 }),
  '010': Object.freeze({ name: '坎', symbol: '☵', image: '水', quality: '險、陷、流動', family: '中男', constitutingLocalPosition: 2 }),
  '001': Object.freeze({ name: '艮', symbol: '☶', image: '山', quality: '止、靜、界限', family: '少男', constitutingLocalPosition: 3 }),
  '000': Object.freeze({ name: '坤', symbol: '☷', image: '地', quality: '順、承載、包容', family: '母', constitutingLocalPosition: null }),
});

const DEVELOPMENT = Object.freeze([
  '萌芽、潛藏、事情初始',
  '內部穩定、基礎形成、守中',
  '內卦將盡、進退壓力',
  '初入外卦、接近外部環境',
  '居中主導、成熟決策',
  '極點、終局、退場或反轉',
]);

function assertBits(bits, length) {
  if (!Array.isArray(bits) || bits.length !== length || bits.some(bit => bit !== 0 && bit !== 1)) {
    throw new TypeError(`Expected exactly ${length} binary lines in bottom-up order.`);
  }
}

function sameBits(left, right) {
  return left.length === right.length && left.every((bit, index) => bit === right[index]);
}

function hexagramForBits(bits) {
  const key = bits.join('');
  const hexagram = HEXAGRAMS.find(item => item.bits.join('') === key);
  if (!hexagram) throw new RangeError(`No hexagram for pattern ${key}.`);
  return hexagram;
}

export function trigramFromBits(bits) {
  assertBits(bits, 3);
  const trigram = TRIGRAMS[bits.join('')];
  return { ...trigram, bits: [...bits] };
}

export function nuclearBits(bits) {
  assertBits(bits, 6);
  return [bits[1], bits[2], bits[3], bits[2], bits[3], bits[4]];
}

export function reverseBits(bits) {
  assertBits(bits, 6);
  return [...bits].reverse();
}

export function oppositeBits(bits) {
  assertBits(bits, 6);
  return bits.map(bit => 1 - bit);
}

export function swapTrigramBits(bits) {
  assertBits(bits, 6);
  return [...bits.slice(3), ...bits.slice(0, 3)];
}

function trigramRole(bits, sourcePositions, globalOffset = null) {
  const trigram = trigramFromBits(bits);
  const constitutingPosition = trigram.constitutingLocalPosition === null
    ? null
    : globalOffset === null
      ? sourcePositions[trigram.constitutingLocalPosition - 1]
      : globalOffset + trigram.constitutingLocalPosition;
  return { ...trigram, sourcePositions: [...sourcePositions], constitutingPosition };
}

export function analyzeHexagramStructure(lineTypes) {
  const reading = buildReading(lineTypes);
  const bits = [...reading.primary.bits];
  const lower = trigramRole(bits.slice(0, 3), [1, 2, 3], 0);
  const upper = trigramRole(bits.slice(3, 6), [4, 5, 6], 3);
  const lowerNuclearBits = [bits[1], bits[2], bits[3]];
  const upperNuclearBits = [bits[2], bits[3], bits[4]];
  const completeNuclearBits = nuclearBits(bits);
  const nuclearHexagram = hexagramForBits(completeNuclearBits);
  const reversed = hexagramForBits(reverseBits(bits));
  const opposite = hexagramForBits(oppositeBits(bits));
  const swapped = hexagramForBits(swapTrigramBits(bits));
  const sequencePair = HEXAGRAMS[reading.primary.id % 2 ? reading.primary.id : reading.primary.id - 2];
  const sequenceRelations = [];
  if (sameBits(sequencePair.bits, reversed.bits)) sequenceRelations.push('綜卦');
  if (sameBits(sequencePair.bits, opposite.bits)) sequenceRelations.push('錯卦');
  if (!sequenceRelations.length) sequenceRelations.push('卦序之對');

  const lines = bits.map((value, index) => {
    const position = index + 1;
    const expectedValue = position % 2 === 1 ? 1 : 0;
    const central = position === 2 || position === 5;
    const correct = value === expectedValue;
    return {
      position,
      name: canonicalLineName(position, lineTypes[index]),
      value,
      polarity: value ? '陽' : '陰',
      moving: LINE_TYPES[lineTypes[index]].moving,
      expectedPolarity: expectedValue ? '陽' : '陰',
      correct,
      central,
      centralCorrect: central && correct,
      trigram: position <= 3 ? '下卦' : '上卦',
      overallTalent: position <= 2 ? '地' : position <= 4 ? '人' : '天',
      trigramTalent: ['地', '人', '天'][index % 3],
      development: DEVELOPMENT[index],
    };
  });

  const correspondences = [[1, 4], [2, 5], [3, 6]].map(([lowerPosition, upperPosition]) => ({
    lower: lowerPosition,
    upper: upperPosition,
    responsive: bits[lowerPosition - 1] !== bits[upperPosition - 1],
  }));

  const adjacencies = Array.from({ length: 5 }, (_, index) => {
    const lowerValue = bits[index];
    const upperValue = bits[index + 1];
    return {
      lower: index + 1,
      upper: index + 2,
      pattern: lowerValue === 0 && upperValue === 1
        ? '柔承剛'
        : lowerValue === 1 && upperValue === 0
          ? '柔乘剛'
          : null,
    };
  });

  return {
    primary: reading.primary,
    changed: reading.changed,
    movingPositions: [...reading.movingPositions],
    bits,
    lines,
    trigrams: { lower, upper },
    nuclear: {
      lower: trigramRole(lowerNuclearBits, [2, 3, 4]),
      upper: trigramRole(upperNuclearBits, [3, 4, 5]),
      hexagram: nuclearHexagram,
    },
    correspondences,
    adjacencies,
    derived: {
      changed: reading.changed,
      nuclear: nuclearHexagram,
      reversed,
      opposite,
      swapped,
      sequencePair,
      sequenceRelations,
    },
  };
}
