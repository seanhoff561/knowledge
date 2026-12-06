"""Fetch organism silhouettes from PhyloPic for the time explorer.

Reads tools/life_list.py, finds an openly licensed silhouette for each organism
(public domain or CC BY, never NC or SA), and writes data/life.json with the
path data and the credit line the license asks for.

Run:  python tools/fetch_life.py
"""
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from life_list import LIFE  # noqa: E402

API = "https://api.phylopic.org"
H = {"User-Agent": "knowledge-app", "Accept": "application/vnd.phylopic.v2+json"}
NUM = re.compile(r"^[-0-9.eE,\s]+$")


def get(url, raw=False):
    b = urllib.request.urlopen(urllib.request.Request(url, headers=H), timeout=90).read()
    return b.decode("utf-8") if raw else json.loads(b)


def license_name(href):
    if "publicdomain/zero" in href:
        return "CC0"
    if "publicdomain/mark" in href:
        return "Public domain"
    m = re.search(r"licenses/by/([0-9.]+)", href)
    return f"CC BY {m.group(1)}" if m else None


def pick(q, build):
    best = None
    for page in range(3):
        url = (f"{API}/images?build={build}&filter_name={urllib.parse.quote(q.lower())}"
               f"&filter_license_nc=false&filter_license_sa=false&embed_items=true&page={page}")
        try:
            items = get(url).get("_embedded", {}).get("items", [])
        except Exception:
            break
        for it in items:
            lic = license_name(it["_links"]["license"]["href"])
            if not lic:
                continue
            title = (it["_links"]["specificNode"] or {}).get("title", "") or it["_links"]["self"].get("title", "")
            score = (2 if title.lower() == q.lower() else 1 if title.lower().startswith(q.lower()) else 0) * 2 + (1 if lic in ("CC0", "Public domain") else 0)
            if best is None or score > best[0]:
                best = (score, it, lic, title)
        if best and best[0] >= 4:
            break
        if not items:
            break
    return best


def svg_parts(svg):
    vb = re.search(r'viewBox="([^"]+)"', svg)
    tf = re.search(r'<g[^>]*transform="([^"]+)"', svg)
    ds = re.findall(r'<path[^>]*\sd="([^"]+)"', svg)
    if not vb or not ds or not NUM.match(vb.group(1)):
        return None
    t = tf.group(1) if tf else ""
    if t and not re.fullmatch(r"[a-z]+\([-0-9.eE, ]+\)(\s*[a-z]+\([-0-9.eE, ]+\))*", t.strip()):
        return None
    ds = [re.sub(r"\s+", " ", d).strip() for d in ds]
    if not all(re.fullmatch(r"[MmLlHhVvCcSsQqTtAaZz0-9.,eE\s-]+", d) for d in ds):
        return None
    return {"vb": vb.group(1).strip(), "tf": t.strip(), "d": ds}


def one(row, build):
    key, name, q, g, a, b, size, what = row
    hit = pick(q, build)
    base = {"k": key, "n": name, "g": g, "from": a, "to": b, "size": size, "what": what}
    if not hit:
        return dict(base, err="no openly licensed silhouette")
    score, it, lic, title = hit
    svg = get(it["_links"]["vectorFile"]["href"], raw=True)
    parts = svg_parts(svg)
    if not parts:
        return dict(base, err="could not read the SVG")
    who = it.get("attribution") or (it["_links"].get("contributor") or {}).get("title", "")
    return dict(base, **parts, taxon=title, credit=f"{who}, {lic}" if who else lic,
                src="https://www.phylopic.org/images/" + it["uuid"])


if __name__ == "__main__":
    build = get(API + "/")["build"]
    with ThreadPoolExecutor(6) as ex:
        res = list(ex.map(lambda r: one(r, build), LIFE))
    good = [r for r in res if "err" not in r]
    for r in res:
        print(f"{r['k']:>16}  {r.get('err') or (r['taxon'] + '  ·  ' + r['credit'])}")
    with open(os.path.join(HERE, "..", "data", "life.json"), "w", encoding="utf-8") as fh:
        json.dump(good, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(good)} of {len(res)} silhouettes written to data/life.json")
