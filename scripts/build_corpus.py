#!/usr/bin/env python3
"""Build a local classical Zhouyi corpus from the 64 public-domain Wikisource pages."""

from __future__ import annotations

import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

from bs4 import BeautifulSoup

NAMES = [
    "乾", "坤", "屯", "蒙", "需", "訟", "師", "比", "小畜", "履", "泰", "否", "同人", "大有", "謙", "豫",
    "隨", "蠱", "臨", "觀", "噬嗑", "賁", "剝", "復", "无妄", "大畜", "頤", "大過", "坎", "離", "咸", "恆",
    "遯", "大壯", "晉", "明夷", "家人", "睽", "蹇", "解", "損", "益", "夬", "姤", "萃", "升", "困", "井",
    "革", "鼎", "震", "艮", "漸", "歸妹", "豐", "旅", "巽", "兌", "渙", "節", "中孚", "小過", "既濟", "未濟",
]

TRIGRAM_BITS = {
    "乾": [1, 1, 1], "兌": [1, 1, 0], "離": [1, 0, 1], "震": [1, 0, 0],
    "巽": [0, 1, 1], "坎": [0, 1, 0], "艮": [0, 0, 1], "坤": [0, 0, 0],
}
SOURCE_ALIASES = {"恆": "恒"}

API = "https://zh.wikisource.org/w/api.php"
USER_AGENT = "HexagramNotes/1.0 (https://github.com/orbitwhalespout-star)"
ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".corpus-cache"


def compact_text(node) -> str:
    fragment = BeautifulSoup(str(node), "html.parser")
    for tag in fragment.select("small, sup, style"):
        tag.decompose()
    return re.sub(r"\s+", "", fragment.get_text("", strip=True))


def direct_child(node, name: str):
    return node.find(name, recursive=False)


def section_li(soup: BeautifulSoup, label: str):
    marker = soup.find("b", string=lambda value: value and value.strip() == label)
    if not marker:
        raise ValueError(f"missing section {label}")
    return marker.find_parent("li")


def split_line(text: str) -> tuple[str, str]:
    match = re.match(r"([^：:，,]+)[：:，,](.*)", text)
    if not match:
        raise ValueError(f"cannot parse line: {text}")
    return match.group(1), match.group(2)


def fetch_page(name: str) -> dict:
    page_name = SOURCE_ALIASES.get(name, name)
    CACHE.mkdir(parents=True, exist_ok=True)
    cache_file = CACHE / f"{page_name}.json"
    if cache_file.exists():
        return json.loads(cache_file.read_text(encoding="utf-8"))
    params = urllib.parse.urlencode({
        "action": "parse", "page": f"周易/{page_name}", "prop": "text", "format": "json",
        "formatversion": "2", "redirects": "1",
    })
    request = urllib.request.Request(f"{API}?{params}", headers={"User-Agent": USER_AGENT})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=40) as response:
                payload = json.load(response)
                if "parse" not in payload:
                    raise RuntimeError(payload.get("error", payload))
                parsed = payload["parse"]
                cache_file.write_text(json.dumps(parsed, ensure_ascii=False), encoding="utf-8")
                return parsed
        except Exception:
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))
    raise RuntimeError("unreachable")


def parse_hexagram(index: int, requested_name: str, parsed: dict) -> dict:
    soup = BeautifulSoup(parsed["text"], "html.parser")
    heading = soup.find("dt")
    name = compact_text(heading) if heading else requested_name
    image_line = heading.find_next("p") if heading else None
    combination_text = compact_text(image_line) if image_line else ""
    combination = re.search(r"([乾兌離震巽坎艮坤])下([乾兌離震巽坎艮坤])上", combination_text)
    if not combination:
        raise ValueError(f"{requested_name}: cannot parse trigram combination from {combination_text}")
    lower, upper = combination.groups()

    jing = section_li(soup, "易經：")
    guaci_node = direct_child(jing, "ul")
    lines_node = direct_child(jing, "ol")
    if not guaci_node or not lines_node:
        raise ValueError(f"{requested_name}: incomplete 易經 section")
    guaci = compact_text(guaci_node)
    guaci = re.sub(rf"^{re.escape(name)}[：:]", "", guaci)
    line_texts = [compact_text(item) for item in lines_node.find_all("li", recursive=False)]

    tuan_section = section_li(soup, "彖曰：")
    tuan_node = direct_child(tuan_section, "ul")
    if not tuan_node:
        raise ValueError(f"{requested_name}: missing 彖 text")
    tuan = compact_text(tuan_node)

    xiang_section = section_li(soup, "象曰：")
    xiang_main_node = direct_child(xiang_section, "ul")
    xiang_lines_node = direct_child(xiang_section, "ol")
    if not xiang_main_node or not xiang_lines_node:
        raise ValueError(f"{requested_name}: incomplete 象 section")
    xiang = compact_text(xiang_main_node)
    xiang_lines = [compact_text(item) for item in xiang_lines_node.find_all("li", recursive=False)]

    if len(line_texts) not in (6, 7) or len(xiang_lines) != len(line_texts):
        raise ValueError(f"{requested_name}: line counts {len(line_texts)} / {len(xiang_lines)}")

    line_records = []
    for position, (line_text, image_text) in enumerate(zip(line_texts[:6], xiang_lines[:6]), start=1):
        line_name, scripture = split_line(line_text)
        line_records.append({"position": position, "name": line_name, "text": scripture, "xiang": image_text})

    special = None
    if len(line_texts) == 7:
        special_name, special_text = split_line(line_texts[6])
        special = {"name": special_name, "text": special_text, "xiang": xiang_lines[6]}

    return {
        "id": index,
        "name": name,
        "symbol": chr(0x4DC0 + index - 1),
        "bits": TRIGRAM_BITS[lower] + TRIGRAM_BITS[upper],
        "lower": lower,
        "upper": upper,
        "guaci": guaci,
        "tuan": tuan,
        "xiang": xiang,
        "lines": line_records,
        "special": special,
        "source": f"https://zh.wikisource.org/wiki/周易/{urllib.parse.quote(SOURCE_ALIASES.get(requested_name, requested_name))}",
        "revision": parsed.get("revid"),
    }


def validate(records: list[dict]) -> None:
    if len(records) != 64:
        raise ValueError(f"expected 64 hexagrams, got {len(records)}")
    bit_keys = {"".join(map(str, item["bits"])) for item in records}
    if len(bit_keys) != 64:
        raise ValueError(f"expected 64 unique bit patterns, got {len(bit_keys)}")
    for expected_id, item in enumerate(records, start=1):
        if item["id"] != expected_id or len(item["lines"]) != 6:
            raise ValueError(f"invalid record {item['name']}")
        for key in ("name", "guaci", "tuan", "xiang"):
            if not item[key]:
                raise ValueError(f"empty {key} in {item['name']}")
    specials = [item["name"] for item in records if item["special"]]
    if specials != ["乾", "坤"]:
        raise ValueError(f"unexpected special lines: {specials}")


def main() -> None:
    records = []
    for index, name in enumerate(NAMES, start=1):
        print(f"[{index:02}/64] {name}", flush=True)
        records.append(parse_hexagram(index, name, fetch_page(name)))
        time.sleep(0.5)
    validate(records)
    payload = json.dumps(records, ensure_ascii=False, indent=2) + "\n"
    (ROOT / "data").mkdir(parents=True, exist_ok=True)
    (ROOT / "src").mkdir(parents=True, exist_ok=True)
    (ROOT / "data" / "hexagrams.json").write_text(payload, encoding="utf-8")
    (ROOT / "src" / "hexagrams.js").write_text(
        "// Classical text: public-domain Zhouyi, collated from Chinese Wikisource.\n"
        f"export const HEXAGRAMS = {payload.rstrip()};\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(records)} complete records.")


if __name__ == "__main__":
    main()
