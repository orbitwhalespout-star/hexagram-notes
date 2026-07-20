# 卦笺 · Hexagram Notes

A manual, browser-local notebook for recording six I Ching lines from bottom to top.

## What it does

- Records each line as `阴`, `阳`, `老阴`, or `老阳`.
- Enforces bottom-up entry from 初爻 through 上爻.
- Resolves the completed primary hexagram in King Wen order.
- Changes 老阴 to 阳 and 老阳 to 阴 to derive the changed hexagram.
- Presents 卦辞, 彖, 大象, all six 爻辞, and their 小象.
- Preserves 用九 and 用六 for 乾 and 坤.
- Keeps the current draft and optional question in this browser only.
- Copies a complete plain-text record to the clipboard.

There is no random casting, account, backend, analytics, or runtime API.

## Classical corpus

The embedded corpus was generated from the 64 public-domain 《周易》 pages on [Chinese Wikisource](https://zh.wikisource.org/wiki/周易). The build script validates:

- 64 unique six-line patterns.
- 64 卦辞, 彖, and 大象 passages.
- 384 爻辞 and 384 matching 小象 passages.
- 用九 and 用六 only on 乾 and 坤.

The original classical text is public domain. The app keeps it in traditional characters to avoid destructive conversion of canonical names such as 乾.

To rebuild the corpus:

```bash
python3 -m venv .venv
.venv/bin/pip install -r scripts/requirements.txt
.venv/bin/python scripts/build_corpus.py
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
- No data leaves the browser.
- Vercel headers enforce a restrictive Content Security Policy, disable unnecessary browser permissions, and block framing.

## License

Application code is available under the MIT License. The embedded classical 《周易》 text is public domain; source links are retained in each record and shown in the interface.
