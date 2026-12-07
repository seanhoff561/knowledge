"""Check the daily briefings in data/news/days/YYYY-MM.json and write their list, data/news/days/index.json.

    python tools/check_days.py

Run it after adding a day (see prompts/daily-update.md). It writes nothing and ends with an error if a file is wrong.
build.py runs the same check.
"""
import datetime
import glob
import json
import os
import re
import sys

DAYS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "news", "days")
AREAS = {"politics", "conflict", "economy", "science", "tech", "health", "climate", "space", "society"}
DAY_KEYS = {"date", "headline", "stories"}
STORY_KEYS = {"t", "d", "area", "p", "impact", "src", "recheck", "fix"}


def check(problems):
    """Add what is wrong to `problems`; return the list of months, newest first."""
    index = []
    tomorrow = (datetime.date.today() + datetime.timedelta(days=1)).isoformat()   # somewhere it is already tomorrow
    for path in sorted(glob.glob(os.path.join(DAYS, "[0-9][0-9][0-9][0-9]-[0-9][0-9].json")), reverse=True):
        month = os.path.basename(path)[:-5]
        try:
            with open(path, encoding="utf-8") as f:
                m = json.load(f)
            days = m["days"]
            dates = [d["date"] for d in days]
        except (ValueError, KeyError, TypeError) as e:
            problems.append(f"days/{month}.json cannot be read: {e!r}")
            continue
        if m.get("month") != month:
            problems.append(f"days/{month}: 'month' should be {month!r}")
        if dates != sorted(set(dates), reverse=True):
            problems.append(f"days/{month}: days must be newest first, each date once")
        for d in days:
            where = f"days/{d['date']}"
            try:
                datetime.date.fromisoformat(d["date"])
            except ValueError:
                problems.append(f"{where}: the date must be YYYY-MM-DD")
            if not d["date"].startswith(month + "-") or d["date"] > tomorrow:
                problems.append(f"{where}: the date is not in {month}, or is in the future")
            if not d.get("headline"):
                problems.append(f"{where}: missing 'headline'")
            if set(d) - DAY_KEYS:
                problems.append(f"{where}: unknown keys {sorted(set(d) - DAY_KEYS)}")
            stories = d.get("stories") or []
            if not 1 <= len(stories) <= 8:
                problems.append(f"{where}: needs 1 to 8 stories, has {len(stories)}")
            for i, s in enumerate(stories, 1):
                at = f"{where} story {i}"
                if set(s) - STORY_KEYS:
                    problems.append(f"{at}: unknown keys {sorted(set(s) - STORY_KEYS)}")
                if not s.get("t") or not s.get("d"):
                    problems.append(f"{at}: needs 't' (the claim) and 'd' (what happened)")
                if s.get("area") not in AREAS:
                    problems.append(f"{at}: area {s.get('area')!r} is not one of {sorted(AREAS)}")
                for k in ("p", "impact"):
                    v = s.get(k)
                    if isinstance(v, bool) or not isinstance(v, (int, float)) or not 0 <= v <= 100:
                        problems.append(f"{at}: '{k}' must be a number from 0 to 100")
                src = s.get("src") or []
                if not src or not all(isinstance(x, list) and len(x) == 2 and re.match(r"https?://", str(x[1])) for x in src):
                    problems.append(f"{at}: needs at least one source, each as [label, url]")
        if days:
            index.append({"month": month, "n": len(days), "last": dates[0]})
    return index


def write(index):
    with open(os.path.join(DAYS, "index.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(index, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")


if __name__ == "__main__":
    found = []
    months = check(found)
    if found:
        sys.exit("Not saved:\n- " + "\n- ".join(found))
    write(months)
    print("OK:", ", ".join(f"{m['month']} has {m['n']} day{'s' if m['n'] > 1 else ''}, the last {m['last']}" for m in months) or "no days yet")
