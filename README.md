# 卦笺 · Hexagram Notes

A manual-first, browser-local notebook for recording six I Ching lines from bottom to top, with an optional three-coin casting flow.

## What it does

- Records each line as `阴`, `阳`, `老阴`, or `老阳`.
- Enforces bottom-up entry from 初爻 through 上爻.
- Keeps manual entry as the default and offers a secondary one-button panel that simulates all six lines at once.
- Gives each of the 18 simulated coin outcomes an independent 50% yin / 50% yang result using browser cryptographic randomness. For each line, three yang become 老阳, one yang becomes 少阳, one yin becomes 少阴, and three yin become 老阴.
- Resolves the completed primary hexagram in King Wen order.
- Changes 老阴 to 阳 and 老阳 to 阴 to derive the changed hexagram.
- Presents 卦辞, 彖, 大象, all six 爻辞, and their 小象 in Chinese or English.
- Keeps that canonical reading as the default result tab and places deterministic structural analysis in a separate `卦象結構` tab: line position, correctness and centrality, Three Talents, correspondence and adjacency, primary and nuclear trigrams, constituting trigram lines, changed/nuclear/reversed/opposite/swapped hexagrams, and the King Wen sequence pair.
- Labels structural facts as reference rather than fortune verdicts. Governing lines, trigram interaction judgments, and auspiciousness are not inferred automatically because their treatment varies by school and commentator.
- Preserves 用九 and 用六 for 乾 and 坤.
- Keeps the current six-line draft in this browser only.
- Names completed primary and changed hexagrams immediately; fresh completions keep the six recorded lines open, while restored completions collapse them behind an accessible disclosure so the reading stays near the top.
- Copies a complete plain-text record to the clipboard.

There is no account, backend, analytics, or runtime API.

## Classical corpora

The embedded corpus was generated from the 64 public-domain 《周易》 pages on [Chinese Wikisource](https://zh.wikisource.org/wiki/周易). The build script validates:

- 64 unique six-line patterns.
- 64 卦辞, 彖, and 大象 passages.
- 384 爻辞 and 384 matching 小象 passages.
- 用九 and 用六 only on 乾 and 坤.

The original classical text is public domain. The app keeps it in traditional characters to avoid destructive conversion of canonical names such as 乾.

The English toggle uses James Legge's public-domain 1882 translation, *The Yî King*, digitized by the [Internet Sacred Text Archive](https://sacred-texts.com/ich/ic.htm). Its digital transcription is used under the archive's notice permitting non-commercial use with attribution retained. A compressed, SHA-256-verified source snapshot is pinned under `scripts/sources/` so rebuilding is deterministic and offline. The English builder joins Legge's main Text with Appendix I (Commentary on the Judgment) and Appendix II (Great Image and line Images), excludes editorial footnotes, and fails unless all 64/384 records align by King Wen number. Source attribution and per-hexagram links are retained.

To rebuild the corpus:

```bash
python3 -m venv .venv
.venv/bin/pip install -r scripts/requirements.txt
.venv/bin/python scripts/build_corpus.py
.venv/bin/python scripts/build_english_corpus.py
npm run check:corpus
```

## Development

```bash
npm test
npx serve .
```

This is a static HTML/CSS/JavaScript app with no runtime dependencies.

## Privacy and security

- Draft data uses `localStorage` only and remains usable when storage is blocked.
- Coin outcomes are generated locally with `crypto.getRandomValues`; no toss or reading data is transmitted.
- No data leaves the browser.
- Vercel headers enforce a restrictive Content Security Policy, disable unnecessary browser permissions, and block framing.

## License

Application code is available under the MIT License. The embedded classical 《周易》 text and Legge's 1882 translation are public domain. The pinned Sacred Texts snapshot and generated English corpus files are not covered by the code's MIT license; they retain the Internet Sacred Text Archive's non-commercial-use and attribution notice.
