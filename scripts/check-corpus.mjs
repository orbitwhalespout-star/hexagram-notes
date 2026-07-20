import { readFileSync } from 'node:fs';
import { HEXAGRAMS } from '../src/hexagrams.js';

const failures = [];
const jsonCorpus = JSON.parse(readFileSync(new URL('../data/hexagrams.json', import.meta.url), 'utf8'));
if (JSON.stringify(jsonCorpus) !== JSON.stringify(HEXAGRAMS)) failures.push('data/hexagrams.json and src/hexagrams.js differ');
if (HEXAGRAMS.length !== 64) failures.push(`Expected 64 hexagrams; found ${HEXAGRAMS.length}`);
if (new Set(HEXAGRAMS.map(item => item.bits.join(''))).size !== 64) failures.push('Bit patterns are not unique');
for (const item of HEXAGRAMS) {
  if (item.lines.length !== 6) failures.push(`${item.id} ${item.name}: expected six lines`);
  for (const key of ['guaci', 'tuan', 'xiang']) if (!item[key]) failures.push(`${item.id} ${item.name}: empty ${key}`);
  item.lines.forEach((line, index) => {
    if (!line.text || !line.xiang) failures.push(`${item.id} ${item.name} line ${index + 1}: incomplete`);
  });
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`Corpus OK: ${HEXAGRAMS.length} hexagrams, ${HEXAGRAMS.reduce((sum, item) => sum + item.lines.length, 0)} lines.`);
