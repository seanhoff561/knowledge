"""Live data for Markets and Predictions, fetched on a schedule by .github/workflows/live-data.yml.

Writes (to the folder given as the first argument, default data/live):
  markets.json      prices and daily / weekly / monthly / year-to-date / 1-year changes for the main
                    stock indices, bond yields, currencies, commodities, crypto and the largest companies,
                    with a 1-year sparkline each (Yahoo Finance chart data, unofficial, delayed ~15 min)
  predictions.json  the largest open prediction markets on Polymarket, Kalshi and Manifold, with the
                    resolution terms, volume, current chances and close date

The GitHub Action publishes both files to the repository's `data` branch, which the site reads from
raw.githubusercontent.com. A copy in data/live is bundled as the fallback when that cannot be reached.
Standard library only.  Run:  python tools/fetch_live.py [outdir]
"""
import gzip
import json
import math
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone, timedelta

UA = "Mozilla/5.0 (compatible; knowledge-site/1.0)"
NOW = datetime.now(timezone.utc)


def get(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*", "Accept-Encoding": "gzip"})
            with urllib.request.urlopen(req, timeout=60) as r:
                b = r.read()
                if r.headers.get("Content-Encoding") == "gzip" or b[:2] == bytes([31, 139]):
                    b = gzip.decompress(b)
                return json.loads(b.decode("utf-8"))
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                print("  failed", url[:110], e, file=sys.stderr)
                return None
            time.sleep(2 + 3 * i)


def sig(x, n=5):
    if x is None or not math.isfinite(x):
        return None
    if x == 0:
        return 0
    return round(x, max(0, n - 1 - int(math.floor(math.log10(abs(x))))))


# ---------------------------------------------------------------- markets
# (symbol, name, kind)   kind: i index, y yield (percent), f fx, c commodity, k crypto, s stock / fund
GROUPS = [
    ("Overview", None),
    ("United States", [("^GSPC", "S&P 500", "i"), ("^IXIC", "Nasdaq Composite", "i"), ("^DJI", "Dow Jones", "i"), ("^RUT", "Russell 2000", "i"), ("^VIX", "VIX (volatility)", "i")]),
    ("Europe", [("^STOXX50E", "Euro Stoxx 50", "i"), ("^FTSE", "FTSE 100 (UK)", "i"), ("^GDAXI", "DAX (Germany)", "i"), ("^FCHI", "CAC 40 (France)", "i"), ("^SSMI", "SMI (Switzerland)", "i")]),
    ("Asia-Pacific", [("^N225", "Nikkei 225 (Japan)", "i"), ("000001.SS", "Shanghai Composite", "i"), ("^HSI", "Hang Seng (Hong Kong)", "i"), ("^NSEI", "Nifty 50 (India)", "i"), ("^KS11", "KOSPI (South Korea)", "i"), ("^TWII", "TAIEX (Taiwan)", "i"), ("^AXJO", "ASX 200 (Australia)", "i")]),
    ("Americas", [("^GSPTSE", "S&P/TSX (Canada)", "i"), ("^BVSP", "Bovespa (Brazil)", "i"), ("^MXX", "IPC (Mexico)", "i")]),
    ("Bonds", [("^IRX", "US 3-month yield", "y"), ("^FVX", "US 5-year yield", "y"), ("^TNX", "US 10-year yield", "y"), ("^TYX", "US 30-year yield", "y")]),
    ("Currencies", [("DX-Y.NYB", "US dollar index", "f"), ("EURUSD=X", "EUR / USD", "f"), ("JPY=X", "USD / JPY", "f"), ("GBPUSD=X", "GBP / USD", "f"), ("CNY=X", "USD / CNY", "f"), ("INR=X", "USD / INR", "f"), ("CHF=X", "USD / CHF", "f")]),
    ("Commodities", [("BZ=F", "Brent crude", "c"), ("CL=F", "WTI crude", "c"), ("NG=F", "Natural gas (US)", "c"), ("GC=F", "Gold", "c"), ("SI=F", "Silver", "c"), ("HG=F", "Copper", "c"), ("ZW=F", "Wheat", "c"), ("ZC=F", "Corn", "c")]),
    ("Crypto", [("BTC-USD", "Bitcoin", "k"), ("ETH-USD", "Ether", "k"), ("SOL-USD", "Solana", "k")]),
    ("Largest companies", [("NVDA", "Nvidia", "s"), ("MSFT", "Microsoft", "s"), ("AAPL", "Apple", "s"), ("GOOGL", "Alphabet", "s"), ("AMZN", "Amazon", "s"), ("META", "Meta", "s"), ("AVGO", "Broadcom", "s"), ("TSM", "TSMC", "s"), ("TSLA", "Tesla", "s"), ("BRK-B", "Berkshire Hathaway", "s")]),
    ("US sectors", [("XLK", "Technology", "s"), ("XLC", "Communication", "s"), ("XLY", "Consumer discretionary", "s"), ("XLF", "Financials", "s"), ("XLV", "Health care", "s"), ("XLI", "Industrials", "s"), ("XLE", "Energy", "s"), ("XLP", "Consumer staples", "s"), ("XLU", "Utilities", "s"), ("XLB", "Materials", "s"), ("XLRE", "Real estate", "s")]),
]
OVERVIEW = ["^GSPC", "^IXIC", "^STOXX50E", "^N225", "000001.SS", "^NSEI", "^TNX", "DX-Y.NYB", "BZ=F", "GC=F", "BTC-USD", "^VIX"]


def chart(sym):
    d = get("https://query1.finance.yahoo.com/v8/finance/chart/" + urllib.parse.quote(sym) + "?range=2y&interval=1d")
    try:
        r = d["chart"]["result"][0]
    except (TypeError, KeyError, IndexError):
        return None
    ts = r.get("timestamp") or []
    cl = (r["indicators"]["quote"][0].get("close") or [])
    pts = [(t, c) for t, c in zip(ts, cl) if c is not None]
    if len(pts) < 5:
        return None
    m = r["meta"]
    last = m.get("regularMarketPrice") or pts[-1][1]
    lt = m.get("regularMarketTime") or pts[-1][0]
    # the series' last bar may be today's live bar; the previous close is the bar before today's date
    day = lambda t: datetime.fromtimestamp(t + (m.get("gmtoffset") or 0), timezone.utc).date()
    today = day(lt)
    hist = [(t, c) for t, c in pts if day(t) < today]
    prev = hist[-1][1] if hist else None

    def back(days):
        cut = lt - days * 86400
        old = [c for t, c in pts if t <= cut]
        return old[-1] if old else None

    ystart = datetime(today.year, 1, 1, tzinfo=timezone.utc).timestamp()
    ytd0 = [c for t, c in pts if t < ystart]
    year = [(t, c) for t, c in pts if t >= lt - 366 * 86400]
    step = max(1, len(year) // 60)
    spark = [sig(c, 4) for _, c in year[::step]]
    if spark and spark[-1] != sig(last, 4):
        spark.append(sig(last, 4))
    return {"p": sig(last, 6), "t": int(lt), "prev": sig(prev, 6), "w": sig(back(7), 6), "m": sig(back(30), 6), "y0": sig(ytd0[-1], 6) if ytd0 else None,
            "y": sig(back(365), 6), "hi": sig(max(c for _, c in year), 6), "lo": sig(min(c for _, c in year), 6), "cur": m.get("currency"), "sp": spark}


def markets():
    groups, q = [], {}
    for g, items in GROUPS:
        if items is None:
            groups.append({"n": g, "s": OVERVIEW})
            continue
        groups.append({"n": g, "s": [s for s, _, _ in items]})
        for s, name, kind in items:
            d = chart(s)
            time.sleep(0.3)
            if d:
                d.update({"n": name, "k": kind})
                q[s] = d
            print(f"  {s:10} {'ok' if d else 'missing'}")
    return {"at": NOW.isoformat(timespec="seconds"), "src": "Yahoo Finance chart data (unofficial; most prices delayed about 15 minutes)", "groups": groups, "q": q}


# ---------------------------------------------------------------- predictions
CATS = ["Politics", "Elections", "World", "Economy", "Tech & AI", "Science", "Health", "Climate", "Companies", "Finance", "Crypto", "Culture", "Sports"]
WEIGHT = {"Politics": 1, "Elections": 1, "World": 1, "Economy": 1, "Tech & AI": 1, "Science": 1, "Health": 1, "Climate": .9, "Companies": .75, "Finance": .7, "Crypto": .5, "Culture": .35, "Sports": .25}
KEYS = [  # first match wins; matched against tags / category / title, lowercase
    ("Sports", ["sport", "nba", "nfl", "mlb", "nhl", "soccer", "football", "tennis", "golf", "ufc", "boxing", "f1", "formula 1", "cricket", "olympic", "champions league", "premier league", "esports", "ncaa", "baseball", "basketball", "hockey", "games"]),
    ("Elections", ["election", "primary", "nominee", "electoral", "midterm", "governor race", "senate race", "house race", "mayor"]),
    ("Crypto", ["crypto", "bitcoin", "ethereum", "solana", "btc", "eth ", "memecoin", "stablecoin", "airdrop"]),
    ("Tech & AI", ["ai", "openai", "artificial intelligence", "gpt", "anthropic", "claude", "gemini", "tech", "science and technology", "spacex", "apple", "nvidia", "chip"]),
    ("Economy", ["fed", "fomc", "interest rate", "inflation", "cpi", "gdp", "recession", "unemployment", "jobs", "economy", "economics", "tariff", "rates", "treasury", "debt ceiling", "macro"]),
    ("Finance", ["financials", "stock", "s&p", "nasdaq", "dow", "ipo", "earnings", "gold", "oil", "commodit", "forex"]),
    ("Companies", ["companies", "company", "ceo", "tesla", "musk", "acquisition", "merger", "business"]),
    ("World", ["geopolitic", "war", "ukraine", "russia", "israel", "gaza", "iran", "china", "taiwan", "nato", "ceasefire", "world", "middle east", "venezuela", "korea", "india", "pakistan", "global"]),
    ("Politics", ["politic", "trump", "congress", "senate", "supreme court", "scotus", "president", "government", "white house", "cabinet", "impeach", "shutdown", "executive order", "prime minister", "parliament", "pope", "policy"]),
    ("Climate", ["climate", "weather", "hurricane", "temperature", "earthquake", "disaster"]),
    ("Health", ["health", "covid", "pandemic", "measles", "bird flu", "h5n1", "vaccine", "fda", "disease"]),
    ("Science", ["science", "space", "nasa", "mars", "moon", "physics"]),
    ("Culture", ["culture", "entertainment", "movie", "box office", "oscars", "grammy", "music", "celebrity", "tv", "youtube", "tiktok", "mention", "awards", "pop culture"]),
]


def cat_of(tags, title):
    """Category from the title first, then from the platform's tags."""
    return _cat(title) or _cat(tags) or "World"


def _cat(text):
    hay = (text or "").lower()
    words = set(hay.replace("|", " ").replace(",", " ").replace("?", " ").split())
    for c, keys in KEYS:
        for k in keys:
            if (" " in k or len(k) > 4) and k in hay:
                return c
            if k in words:
                return c
    return None


def days_to(iso):
    try:
        return (datetime.fromisoformat(iso.replace("Z", "+00:00")) - NOW).total_seconds() / 86400
    except Exception:  # noqa: BLE001
        return None


def short(t, n=700):
    t = " ".join((t or "").split())
    return t if len(t) <= n else t[:n].rsplit(" ", 1)[0] + "…"


MONTHS = ("january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december", "jan ", "feb ", "mar ", "apr ", "jun ", "jul ", "aug ", "sep ", "oct ", "nov ", "dec ")


MON = {m[:3]: i + 1 for i, m in enumerate(MONTHS[:12])}


def when(label):
    """A sort key for ladder labels: dates ("Before Mar 1, 2027", "December 31", "In 2026") or amounts ("↑$1.75T", "Above 4.5%")."""
    t = (label or "").lower().replace(",", " ")
    y = re.search(r"\b(20\d\d)\b", t)
    m = re.search(r"\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*(\d{1,2})?\b", t)
    if y and not m:   # "Before 2028" is the end of 2027; "In 2027" the end of 2027
        return (int(y.group(1)) - 1, 12, 32) if "before" in t else (int(y.group(1)), 12, 31)
    if y or m:
        return (int(y.group(1)) if y else 0, MON[m.group(1)], int(m.group(2) or 0) if m.group(2) else 0)
    n = re.search(r"(-?\d+(?:\.\d+)?)\s*([kmbt%]?)", t.replace("$", ""))
    if n:
        return (float(n.group(1)) * {"k": 1e3, "m": 1e6, "b": 1e9, "t": 1e12}.get(n.group(2), 1), 0, 0)
    return None


def order(outs):
    """Ladders ("by June 30", "before 2028", "above $2T") stay in date or amount order; others by chance, highest first."""
    keys = [when(o[0]) for o in outs]
    ladder = len(outs) > 1 and sum(k is not None for k in keys) >= len(outs) * .7 and len({o[0] for o in outs}) == len(outs)
    if ladder:
        yr = NOW.year
        fix = lambda k: k if k is None or k[0] else (yr + (1 if k[1] < NOW.month else 0), k[1], k[2])   # month with no year: the next one
        return [o for _, o in sorted(zip([fix(k) or (9e18, 0, 0) for k in keys], outs), key=lambda z: z[0])], True
    return sorted(outs, key=lambda o: -(o[1] or 0)), False


def score(p):
    s = math.log10(max(p["v"], 1) + 10 * max(p.get("v24") or 0, 0)) * WEIGHT.get(p["c"], .6)
    d = p.get("dt")
    if d is not None and d < 2:
        s *= .55       # same-day and next-day markets (daily prices, single games) are noise
    if p["s"] == "mf":
        s *= .7        # play money
    top = max((o[1] or 0) for o in p["o"]) if p["o"] else 0
    if not p.get("lad") and (top >= .99 or (len(p["o"]) == 1 and top <= .01)):
        s *= .7        # all but decided
    return round(s, 3)


def polymarket():
    seen, out = set(), []
    for by in ("volume24hr", "volume", "liquidity"):
        for off in range(0, 400, 100):
            d = get(f"https://gamma-api.polymarket.com/events?active=true&closed=false&archived=false&order={by}&ascending=false&limit=100&offset={off}")
            time.sleep(0.4)
            for e in d or []:
                if e["id"] in seen:
                    continue
                seen.add(e["id"])
                ms = [m for m in e.get("markets", []) if m.get("active") and not m.get("closed")]
                if not ms:
                    continue
                outs = []
                for m in ms:
                    try:
                        pr = json.loads(m.get("outcomePrices") or "[]")
                        names = json.loads(m.get("outcomes") or "[]")
                    except ValueError:
                        continue
                    if not pr:
                        continue
                    if len(ms) == 1 and names and names[0] != "Yes":   # e.g. team A vs team B
                        outs = [[n, sig(float(x), 3), None] for n, x in zip(names, pr)]
                        break
                    lab = m.get("groupItemTitle") or ("Yes" if len(ms) == 1 else m.get("question"))
                    outs.append([lab, sig(float(pr[0]), 3), sig(m.get("oneDayPriceChange"), 3)])
                outs, lad = order(outs)
                tags = [t.get("label", "") for t in e.get("tags") or []]
                desc = e.get("description") or (ms[0].get("description") if ms else "")
                p = {"s": "pm", "id": "pm" + e["id"], "t": e.get("title"), "u": "https://polymarket.com/event/" + e.get("slug", ""),
                     "c": cat_of(" ".join(tags), e.get("title")), "v": round(e.get("volume") or 0), "v24": round(e.get("volume24hr") or 0),
                     "liq": round(e.get("liquidity") or 0), "end": (e.get("endDate") or "")[:10], "x": short(desc), "o": outs[:8], "n": len(outs), "tags": tags[:4]}
                if lad:
                    p["lad"] = 1
                p["dt"] = days_to(e.get("endDate") or "")
                out.append(p)
    print(f"  polymarket {len(out)} events")
    return out


def kalshi():
    out, cursor, pages = [], "", 0
    while pages < 100:
        d = get("https://api.elections.kalshi.com/trade-api/v2/events?limit=200&status=open&with_nested_markets=true" + (f"&cursor={cursor}" if cursor else ""))
        pages += 1
        time.sleep(0.25)
        if not d:
            break
        for e in d.get("events", []):
            if e["event_ticker"].startswith("KXMVE"):
                continue
            ms = [m for m in e.get("markets", []) if m.get("status") in ("active", "open")]
            if not ms:
                continue
            f = lambda m, k: float(m.get(k) or 0)
            vol = sum(f(m, "volume_fp") for m in ms)
            if vol < 20000:
                continue

            def price(m):
                b, a, l = f(m, "yes_bid_dollars"), f(m, "yes_ask_dollars"), f(m, "last_price_dollars")
                if b and a and a - b <= .1:
                    return (a + b) / 2
                return l or b or None

            outs, lad = order([[m.get("yes_sub_title") or m.get("title"), sig(price(m), 3),
                                 sig(price(m) - f(m, "previous_price_dollars"), 3) if f(m, "previous_price_dollars") and price(m) else None] for m in ms])
            close = min((m.get("close_time") or "9999") for m in ms)
            m0 = max(ms, key=lambda m: f(m, "volume_fp"))
            terms = (m0.get("rules_primary") or "") + (" " + m0["rules_secondary"].strip() if (m0.get("rules_secondary") or "").strip() else "")
            title = e.get("title") + (f" ({e['sub_title']})" if e.get("sub_title") and e["sub_title"].lower() not in e["title"].lower() and len(e["sub_title"]) < 40 else "")
            p = {"s": "ka", "id": "ka" + e["event_ticker"], "t": title, "u": "https://kalshi.com/markets/" + (e.get("series_ticker") or "").lower(),
                 "c": cat_of(e.get("category"), e.get("title")), "v": round(vol), "v24": round(sum(f(m, "volume_24h_fp") for m in ms)),
                 "liq": round(sum(f(m, "open_interest_fp") for m in ms)), "end": close[:10], "x": short(terms), "o": outs[:8], "n": len(outs), "tags": [e.get("category", "")]}
            if lad:
                p["lad"] = 1
            p["dt"] = days_to(close)
            out.append(p)
        cursor = d.get("cursor")
        if not cursor:
            break
    print(f"  kalshi {len(out)} events ({pages} pages)")
    return out


def manifold():
    out = []
    d = get("https://api.manifold.markets/v0/search-markets?term=&sort=liquidity&filter=open&contractType=ALL&limit=120") or []
    for m in d:
        if m.get("outcomeType") not in ("BINARY", "MULTIPLE_CHOICE") or m.get("isResolved"):
            continue
        if m["outcomeType"] == "BINARY":
            outs = [["Yes", sig(m.get("probability"), 3), None]]
        else:
            full = get("https://api.manifold.markets/v0/market/" + m["id"]) or {}
            time.sleep(0.2)
            outs, _ = order([[a.get("text"), sig(a.get("probability"), 3), None] for a in full.get("answers", [])])
        end = datetime.fromtimestamp(min(m["closeTime"] / 1000, 4e9), timezone.utc).isoformat() if m.get("closeTime") else ""
        p = {"s": "mf", "id": "mf" + m["id"], "t": m.get("question"), "u": m.get("url"), "c": cat_of("", m.get("question")),
             "v": round(m.get("volume") or 0), "v24": round(m.get("volume24Hours") or 0), "liq": round(m.get("totalLiquidity") or 0),
             "end": end[:10], "x": "", "o": outs[:8], "n": len(outs), "tags": []}
        p["dt"] = days_to(end) if end else None
        out.append(p)
    print(f"  manifold {len(out)} markets")
    return out


def predictions():
    allp = []
    for f in (polymarket, kalshi, manifold):
        try:
            allp += f()
        except Exception as e:  # noqa: BLE001
            print("  source failed", f.__name__, e, file=sys.stderr)
    for p in allp:
        p["sc"] = score(p)
        if p.get("dt") is not None:
            p["dt"] = round(p["dt"], 2)
    allp.sort(key=lambda p: -p["sc"])
    # keep the most important, but at least the top of each source and category
    keep, n_src, n_cat = [], {}, {}
    for p in allp:
        big = len(keep) < 260
        if big or n_src.get(p["s"], 0) < 40 or n_cat.get(p["c"], 0) < 15:
            keep.append(p)
            n_src[p["s"]] = n_src.get(p["s"], 0) + 1
            n_cat[p["c"]] = n_cat.get(p["c"], 0) + 1
        if len(keep) >= 400:
            break
    return {"at": NOW.isoformat(timespec="seconds"), "cats": CATS,
            "src": {"pm": "Polymarket (USD)", "ka": "Kalshi (USD; volume in $1 contracts)", "mf": "Manifold (play money)"}, "p": keep}


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "live")
    os.makedirs(out, exist_ok=True)
    what = sys.argv[2] if len(sys.argv) > 2 else "all"
    if what in ("all", "markets"):
        print("markets")
        m = markets()
        if len(m["q"]) > 20:
            json.dump(m, open(os.path.join(out, "markets.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    if what in ("all", "predictions"):
        print("predictions")
        p = predictions()
        if len(p["p"]) > 50:
            json.dump(p, open(os.path.join(out, "predictions.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("done", out)


if __name__ == "__main__":
    main()
