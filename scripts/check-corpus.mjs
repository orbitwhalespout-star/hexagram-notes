import { readFileSync } from 'node:fs';
import { HEXAGRAMS } from '../src/hexagrams.js';
import { HEXAGRAMS_EN } from '../src/hexagrams-en.js';

const failures = [];
const jsonCorpus = JSON.parse(readFileSync(new URL('../data/hexagrams.json', import.meta.url), 'utf8'));
const englishJsonCorpus = JSON.parse(readFileSync(new URL('../data/hexagrams-en.json', import.meta.url), 'utf8'));
if (JSON.stringify(jsonCorpus) !== JSON.stringify(HEXAGRAMS)) failures.push('data/hexagrams.json and src/hexagrams.js differ');
if (JSON.stringify(englishJsonCorpus) !== JSON.stringify(HEXAGRAMS_EN)) failures.push('data/hexagrams-en.json and src/hexagrams-en.js differ');
if (HEXAGRAMS.length !== 64) failures.push(`Expected 64 hexagrams; found ${HEXAGRAMS.length}`);
if (new Set(HEXAGRAMS.map(item => item.bits.join(''))).size !== 64) failures.push('Bit patterns are not unique');
for (const item of HEXAGRAMS) {
  if (item.lines.length !== 6) failures.push(`${item.id} ${item.name}: expected six lines`);
  for (const key of ['guaci', 'tuan', 'xiang']) if (!item[key]) failures.push(`${item.id} ${item.name}: empty ${key}`);
  item.lines.forEach((line, index) => {
    if (!line.text || !line.xiang) failures.push(`${item.id} ${item.name} line ${index + 1}: incomplete`);
  });
}
if (HEXAGRAMS_EN.length !== 64) failures.push(`Expected 64 English hexagrams; found ${HEXAGRAMS_EN.length}`);
for (const [index, item] of HEXAGRAMS_EN.entries()) {
  if (item.id !== index + 1) failures.push(`English record ${index + 1}: King Wen ID mismatch`);
  if (/^[IVXLCDM]+\s*[.:]/i.test(item.title) || /hexagram/i.test(item.title)) failures.push(`English ${item.id}: source heading leaked into title`);
  if (item.lines.length !== 6) failures.push(`English ${item.id} ${item.title}: expected six lines`);
  for (const key of ['title', 'guaci', 'tuan', 'xiang', 'source']) if (!item[key]) failures.push(`English ${item.id}: empty ${key}`);
  item.lines.forEach((line, lineIndex) => {
    if (line.position !== lineIndex + 1 || !line.text || !line.xiang) failures.push(`English ${item.id} line ${lineIndex + 1}: incomplete`);
  });
  const textFields = [item.guaci, item.tuan, item.xiang, ...item.lines.flatMap(line => [line.text, line.xiang]), ...(item.special ? [item.special.text, item.special.xiang] : [])];
  if (textFields.some(value => /[{}]|paragraph continues|Footnotes/.test(value))) failures.push(`English ${item.id}: source parser artifact leaked into corpus`);
  if (item.tuan.length >= 1500 || item.lines.some(line => line.text.length >= 1000 || line.xiang.length >= 1000)) failures.push(`English ${item.id}: implausibly long field may contain editorial material`);
}
if (JSON.stringify(HEXAGRAMS_EN.filter(item => item.special).map(item => item.id)) !== '[1,2]') failures.push('English use-of-nine/use-of-six placement is invalid');
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`Corpora OK: Chinese ${HEXAGRAMS.length}/384; English ${HEXAGRAMS_EN.length}/384.`);
