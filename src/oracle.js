import { HEXAGRAMS } from './hexagrams.js';

export const LINE_TYPES = Object.freeze({
  yin: Object.freeze({ label: '阴', value: 0, moving: false }),
  yang: Object.freeze({ label: '阳', value: 1, moving: false }),
  'old-yin': Object.freeze({ label: '老阴', value: 0, moving: true }),
  'old-yang': Object.freeze({ label: '老阳', value: 1, moving: true }),
});

const BY_BITS = new Map(HEXAGRAMS.map(hexagram => [hexagram.bits.join(''), hexagram]));

function assertLineType(type) {
  if (!Object.hasOwn(LINE_TYPES, type)) throw new TypeError(`Unknown line type: ${type}`);
}

function assertBits(bits) {
  if (!Array.isArray(bits) || bits.length !== 6 || bits.some(bit => bit !== 0 && bit !== 1)) {
    throw new TypeError('A hexagram requires exactly six binary lines in bottom-up order.');
  }
}

export function addLine(lines, type) {
  if (!Array.isArray(lines)) throw new TypeError('Lines must be an array.');
  assertLineType(type);
  if (lines.length >= 6) throw new RangeError('The hexagram already has six lines.');
  return [...lines, type];
}

export function removeLastLine(lines) {
  if (!Array.isArray(lines)) throw new TypeError('Lines must be an array.');
  return lines.slice(0, -1);
}

export function primaryBits(lines) {
  if (!Array.isArray(lines)) throw new TypeError('Lines must be an array.');
  return lines.map(type => {
    assertLineType(type);
    return LINE_TYPES[type].value;
  });
}

export function changedBits(lines) {
  if (!Array.isArray(lines)) throw new TypeError('Lines must be an array.');
  return lines.map(type => {
    assertLineType(type);
    const line = LINE_TYPES[type];
    return line.moving ? 1 - line.value : line.value;
  });
}

export function findHexagram(bits) {
  assertBits(bits);
  const hexagram = BY_BITS.get(bits.join(''));
  if (!hexagram) throw new RangeError(`No hexagram for pattern ${bits.join('')}.`);
  return hexagram;
}

export function buildReading(lines) {
  if (!Array.isArray(lines) || lines.length !== 6) {
    throw new RangeError('Complete all six lines before building the reading.');
  }
  const primary = findHexagram(primaryBits(lines));
  const movingPositions = lines.flatMap((type, index) => {
    assertLineType(type);
    return LINE_TYPES[type].moving ? [index + 1] : [];
  });
  return {
    lineTypes: [...lines],
    primary,
    changed: movingPositions.length ? findHexagram(changedBits(lines)) : null,
    movingPositions,
  };
}

export function coinFaceFromUint32(value) {
  if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
    throw new RangeError('Coin randomness must be an unsigned 32-bit integer.');
  }
  return value < 0x80000000 ? 'yin' : 'yang';
}

export function lineTypeFromCoins(coins) {
  if (!Array.isArray(coins) || coins.length !== 3 || coins.some(coin => coin !== 'yin' && coin !== 'yang')) {
    throw new TypeError('A line requires exactly three coin faces: yin or yang.');
  }
  const yangCount = coins.filter(coin => coin === 'yang').length;
  return ['old-yin', 'yang', 'yin', 'old-yang'][yangCount];
}

export function lineTypesFromCoinTosses(coins) {
  if (!Array.isArray(coins) || coins.length !== 18 || coins.some(coin => coin !== 'yin' && coin !== 'yang')) {
    throw new TypeError('A six-line casting requires exactly eighteen coin faces: yin or yang.');
  }
  return Array.from({ length: 6 }, (_, index) => lineTypeFromCoins(coins.slice(index * 3, index * 3 + 3)));
}

export function canonicalLineName(position, type) {
  if (!Number.isInteger(position) || position < 1 || position > 6) {
    throw new RangeError('Line position must be an integer from 1 through 6.');
  }
  assertLineType(type);
  const polarity = LINE_TYPES[type].value === 1 ? '九' : '六';
  if (position === 1) return `初${polarity}`;
  if (position === 6) return `上${polarity}`;
  return `${polarity}${['', '', '二', '三', '四', '五'][position]}`;
}

export function lineLabel(type) {
  assertLineType(type);
  return LINE_TYPES[type].label;
}
