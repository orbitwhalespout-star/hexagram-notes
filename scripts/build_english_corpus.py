#!/usr/bin/env python3
"""Build a local English Yî King corpus from James Legge's public-domain 1882 translation.

Source transcription: Internet Sacred Text Archive. The extractor keeps the translated
Text and Appendixes I–II, excluding Legge's footnotes and editorial commentary.
Run with a Python environment containing beautifulsoup4.
"""

from __future__ import annotations

import json
import gzip
import hashlib
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE_SNAPSHOT = ROOT / "scripts" / "sources" / "legge-1882-ista.txt.gz"
SOURCE_SHA256 = "91f2cd3c4f94000d9e0f1d0429dc26557c1b97060f4a9bdbb6a25c2f1db42c4f"
BASE = "https://sacred-texts.com/ich/"
ROMAN = re.compile(r"^([IVXLCDM]+)\s*\.\s*(.*)$")
NUMBERED = re.compile(r"^(\d+)\s*\.\s*(.*)$")
ORDINAL_LINE = re.compile(
    r"^(?:In\s+)?the\s+(first|second|third|fourth|fifth|sixth|topmost)\b.*(?:SIX|NINE|line)",
    re.IGNORECASE,
)
ORDINAL_VALUES = {"first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5, "sixth": 6, "topmost": 6}

SOURCE_NOTICE = (
    "James Legge, The Yî King, Sacred Books of the East, vol. 16 "
    "(Oxford: Clarendon Press, 1882). Public-domain translation. Digital transcription "
    "from Internet Sacred Text Archive, used for non-commercial purposes with source "
    "attribution retained."
)



def remove_footnote_blocks(text: str) -> str:
    kept: list[str] = []
    in_footnote = False
    starts = 0
    ends = 0
    for block in re.split(r"(\n\s*\n)", text):
        stripped = block.strip()
        if not in_footnote and stripped.startswith("{fn."):
            in_footnote = True
            starts += 1
        if in_footnote:
            probe = stripped[1:] if stripped.startswith("{fn.") else stripped
            probe = re.sub(r"\{[^{}]*\}", "", probe)
            if re.search(r"}\d*$", probe.rstrip()):
                in_footnote = False
                ends += 1
            continue
        kept.append(block)
    if in_footnote or starts != ends:
        raise ValueError(f"unbalanced source footnotes: {starts} starts, {ends} ends")
    return "".join(kept)


def complete_files() -> dict[str, tuple[str, str]]:
    if not SOURCE_SNAPSHOT.exists():
        raise FileNotFoundError(f"pinned source snapshot is missing: {SOURCE_SNAPSHOT}")
    with gzip.open(SOURCE_SNAPSHOT, "rb") as source_file:
        source_bytes = source_file.read()
    digest = hashlib.sha256(source_bytes).hexdigest()
    if digest != SOURCE_SHA256:
        raise ValueError(f"pinned source digest mismatch: expected {SOURCE_SHA256}, got {digest}")
    source = source_bytes.decode("utf-8")
    markers = list(re.finditer(r'\{file\s+"([^"]*)"\s+"([^"]+)"\}', source))
    if len(markers) < 80:
        raise ValueError(f"complete source exposes only {len(markers)} file sections")
    return {
        marker.group(2): (
            marker.group(1),
            source[marker.end(): markers[index + 1].start() if index + 1 < len(markers) else len(source)],
        )
        for index, marker in enumerate(markers)
    }


def macro_paragraphs(filename: str) -> tuple[str, list[str]]:
    title, body = complete_files()[filename]
    body = remove_footnote_blocks(body)
    body = re.sub(r"\{cont\}|\{section\s+\"[^\"]+\"\}", " ", body, flags=re.IGNORECASE)
    body = re.sub(r"\{p\.\s*\d+\}|\{footnote\s+p\.\s*\d+\}|\{img\s+[^}]+\}", " ", body, flags=re.IGNORECASE)
    body = re.sub(r"\{fr\.\s*([^}]+)\}\s*\.?", r"\1. ", body)
    if "{" in body or "}" in body:
        match = re.search(r"[{}]", body)
        if not match:
            raise ValueError(f"{filename}: unrecognized source macro")
        start = max(0, match.start() - 50)
        raise ValueError(f"{filename}: unrecognized source macro near {body[start:start + 120]!r}")
    body = re.sub(r"\|3([^|]+)\|", r"Ž\1", body)
    body = body.replace("\\.", ".").replace("\\[paragraph continues\\]", "")
    body = body.replace("_", "")
    blocks = []
    for block in re.split(r"\n\s*\n", body):
        text = re.sub(r"\s+", " ", block).strip().lstrip("#").strip()
        if not text or re.fullmatch(r"[=-]+", text):
            continue
        blocks.append(text)
    if filename.startswith("ic") and not filename.startswith("icap"):
        heading_index = next((index for index, block in enumerate(blocks) if "HEXAGRAM" in block.upper() or re.match(r"^[IVXLCDM]+\s*\.", block)), None)
    else:
        heading_index = next((index for index, block in enumerate(blocks) if re.search(r"\bSECTION\s+[IVX]+\b", block.upper())), None)
    if heading_index is None:
        raise ValueError(f"{filename}: content heading absent from complete source")
    return title, blocks[heading_index + 1:]


def content_paragraphs(filename: str) -> tuple[str, list[str]]:
    return macro_paragraphs(filename)


def join_text(parts: list[str]) -> str:
    return re.sub(r"\s+", " ", " ".join(parts)).strip()


def split_numbered(parts: list[str], expected: int) -> tuple[str, list[str]]:
    preface: list[str] = []
    lines: list[list[str]] = []
    current: list[str] | None = None
    for part in parts:
        match = NUMBERED.match(part)
        ordinal = ORDINAL_LINE.match(part) if not match else None
        ocr_one = re.match(r"^I\s*\.\s*(.*)$", part) if not match and not lines else None
        if ocr_one and ORDINAL_LINE.match(ocr_one.group(1)):
            number, body = 1, ocr_one.group(1)
        elif ordinal and ORDINAL_VALUES[ordinal.group(1).lower()] == len(lines) + 1:
            number, body = len(lines) + 1, part
        elif not match and current is not None and len(lines) == 4 and re.match(r"^S\s*\.\s*", part):
            ocr_five = re.match(r"^S\s*\.\s*(.*)$", part)
            if not ocr_five:
                raise ValueError(f"cannot parse OCR line five: {part[:80]}")
            number, body = 5, ocr_five.group(1)
        elif match:
            number, body = int(match.group(1)), match.group(2)
        else:
            number = None
            body = ""
        if number is not None:
            if number != len(lines) + 1:
                raise ValueError(f"number sequence expected {len(lines) + 1}, got {number}: {part[:80]}")
            current = [body]
            lines.append(current)
        elif current is None:
            preface.append(part)
        else:
            current.append(part)
    if len(lines) != expected:
        raise ValueError(f"expected {expected} numbered passages, got {len(lines)}")
    return join_text(preface), [join_text(line) for line in lines]


def parse_main(index: int) -> dict:
    filename = f"ic{index:02}.htm"
    heading, parts = content_paragraphs(filename)
    parts = [part for part in parts if not part.startswith("Explanation of the ")]
    expected = 7 if index in (1, 2) else 6
    judgment, lines = split_numbered(parts, expected)
    if not judgment:
        raise ValueError(f"hexagram {index}: empty judgment")
    title = re.sub(r"\|3([^|]+)\|", r"Ž\1", heading).replace("_", "")
    title = re.sub(r"^[IVXLCDM]+\s*[.:]\s*(?:THE\s+)?|\s+HEXAGRAM$", "", title, flags=re.IGNORECASE).strip().title()
    return {
        "id": index,
        "title": title,
        "guaci": judgment,
        "lines": lines[:6],
        "special": lines[6] if len(lines) == 7 else None,
        "source": BASE + filename,
    }


def roman_value(value: str) -> int:
    numbers = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100, "D": 500, "M": 1000}
    total = 0
    previous = 0
    for char in reversed(value):
        current = numbers[char]
        total += -current if current < previous else current
        previous = max(previous, current)
    return total


def parse_appendix_sections(filenames: list[str]) -> dict[int, list[str]]:
    records: dict[int, list[str]] = {}
    current: list[str] | None = None
    for filename in filenames:
        _, parts = content_paragraphs(filename)
        for part in parts:
            match = ROMAN.match(part)
            if match:
                index = roman_value(match.group(1))
                if index in records:
                    raise ValueError(f"duplicate appendix section {index}")
                current = [match.group(2)] if match.group(2) else []
                records[index] = current
            elif current is not None:
                current.append(part)
    if sorted(records) != list(range(1, 65)):
        missing = sorted(set(range(1, 65)) - set(records))
        raise ValueError(f"appendix sections incomplete: missing {missing}")
    return records


def strip_paragraph_numbers(parts: list[str]) -> str:
    cleaned: list[str] = []
    for part in parts:
        match = NUMBERED.match(part)
        if match:
            cleaned.append(match.group(2))
        else:
            cleaned.append(part)
    return join_text(cleaned)


def validate(records: list[dict]) -> None:
    if len(records) != 64:
        raise ValueError(f"expected 64 records, got {len(records)}")
    for expected_id, item in enumerate(records, start=1):
        if item["id"] != expected_id or len(item["lines"]) != 6:
            raise ValueError(f"invalid record {expected_id}")
        if re.match(r"^[IVXLCDM]+\s*[.:]", item["title"], re.IGNORECASE) or "hexagram" in item["title"].lower():
            raise ValueError(f"source heading leaked into title {expected_id}: {item['title']}")
        for field in ("title", "guaci", "tuan", "xiang", "source"):
            if not item[field]:
                raise ValueError(f"empty {field} in {expected_id}")
        if any(not line["text"] or not line["xiang"] for line in item["lines"]):
            raise ValueError(f"empty line translation in {expected_id}")
        text_fields = [item["guaci"], item["tuan"], item["xiang"]]
        text_fields.extend(value for line in item["lines"] for value in (line["text"], line["xiang"]))
        if item["special"]:
            text_fields.extend((item["special"]["text"], item["special"]["xiang"]))
        if any("{" in value or "}" in value for value in text_fields):
            raise ValueError(f"source macro leaked into record {expected_id}")
    specials = [item["id"] for item in records if item["special"]]
    if specials != [1, 2]:
        raise ValueError(f"unexpected special passages: {specials}")


def main() -> None:
    main_text = [parse_main(index) for index in range(1, 65)]
    tuan_sections = parse_appendix_sections(["icap1-1.htm", "icap1-2.htm"])
    xiang_sections = parse_appendix_sections(["icap2-1.htm", "icap2-2.htm"])
    records = []
    for base in main_text:
        index = base["id"]
        tuan = strip_paragraph_numbers(tuan_sections[index])
        great_image, line_images = split_numbered(xiang_sections[index], 7 if index in (1, 2) else 6)
        records.append({
            "id": index,
            "title": base["title"],
            "guaci": base["guaci"],
            "tuan": tuan,
            "xiang": great_image,
            "lines": [
                {"position": position, "text": text, "xiang": line_images[position - 1]}
                for position, text in enumerate(base["lines"], start=1)
            ],
            "special": (
                {"text": base["special"], "xiang": line_images[6]}
                if base["special"] else None
            ),
            "source": base["source"],
        })
    validate(records)
    payload = json.dumps(records, ensure_ascii=False, indent=2) + "\n"
    (ROOT / "data").mkdir(parents=True, exist_ok=True)
    (ROOT / "data" / "hexagrams-en.json").write_text(payload, encoding="utf-8")
    (ROOT / "src" / "hexagrams-en.js").write_text(
        f"// {SOURCE_NOTICE}\nexport const HEXAGRAMS_EN = {payload.rstrip()};\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(records)} complete English records ({len(payload.encode('utf-8'))} bytes).")


if __name__ == "__main__":
    main()
