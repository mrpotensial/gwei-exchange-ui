#!/usr/bin/env python3
"""STE-80 checker for the board docs (see docs/STYLE.md).

Usage: python3 ste_check.py [-v] FILE.md [FILE.md ...]
Flags long sentences, passive voice, "-ing" words, banned words, contractions and dashes.
UI text in double quotes, inline code and code blocks are not checked (they must match the boards exactly).
"""
import re
import sys

IMPERATIVE = {"select", "type", "open", "close", "use", "write", "set", "check", "run", "choose", "copy",
              "enter", "go", "add", "remove", "turn", "allow", "deposit", "withdraw", "repay", "supply",
              "borrow", "scroll", "drag", "wait", "confirm", "cancel", "create", "connect"}
ING_OK = {"thing", "nothing", "something", "anything", "everything", "string", "during", "morning", "evening",
          "ceiling", "ring", "bring", "king", "wing", "spring", "swing", "ping", "sing", "sling", "bling",
          "warning", "heading", "padding", "spacing", "setting", "settings", "rating"}
BANNED = [r"\bshould\b", r"\bplease\b", r"\bsimply\b", r"\bjust\b", r"\beasily\b", r"\bbasically\b",
          r"\be\.g\.", r"\bi\.e\.", r"\betc\b", r"\bmay want\b", r"\butili[sz]e\b", r"(?<!-)\bclick(s|ed)?\b",
          r"\btap(s|ped)?\b", r"\bpress(es|ed)?\b", r"\bdisplay(s|ed)?\b", r"\brender(s|ed)?\b"]
PASSIVE = re.compile(r"\b(is|are|was|were|be|been|being)\s+(\w+ly\s+)?(\w+ed|shown|seen|done|made|given|taken|"
                     r"sent|hidden|known|written|built|drawn|kept|left|put|found|held|paid|sold|bought|chosen|"
                     r"broken|frozen|shut|thrown)\b", re.I)
CONTRACTION = re.compile(r"\b\w+n't\b|\b(it|that|there|what|he|she|they|we|you|i|who|here)'(s|re|ll|ve|d|m)\b", re.I)
DASH = re.compile(r"[—–]|\s-\s")


def sentences(path):
    in_code = False
    for n, raw in enumerate(open(path, encoding="utf-8"), 1):
        line = raw.rstrip("\n")
        if line.strip().startswith("```"):
            in_code = not in_code
            continue
        if in_code or not line.strip() or line.lstrip().startswith("#") or re.match(r"^\s*\|?\s*-{3,}", line):
            continue
        text = re.sub(r"`[^`]*`", "CODE", line)
        text = re.sub(r"\"[^\"]*\"|“[^”]*”", "Q", text)
        text = re.sub(r"\*\*[^*]+\.\*\*", "", text)          # field labels like **Purpose.**
        text = re.sub(r"[*_]", "", text)
        text = re.sub(r"^\s*([-*]|\d+\.)\s+", "", text)
        cells = [c.strip() for c in text.split("|")] if "|" in text else [text]
        for cell in cells:
            for s in re.split(r"(?<=[.!?])\s+(?=[A-Z\"Q])", cell):
                s = s.strip()
                if len(re.findall(r"[A-Za-z0-9]+", s)) >= 3:
                    yield n, s


def flags(s):
    out = []
    words = re.findall(r"[A-Za-z0-9][A-Za-z0-9'./%-]*", s)
    first = words[0].lower() if words else ""
    limit = 20 if first in IMPERATIVE else 25
    if len(words) > limit:
        out.append(f"long({len(words)}>{limit})")
    if PASSIVE.search(s):
        out.append("passive")
    for i, w in enumerate(words):
        lw = w.lower().strip(".")
        if re.match(r"^[A-Z][A-Za-z0-9]*-[A-Za-z0-9-]+$", w):   # board or file names, for example T-Limit-2-Processing
            continue
        if lw.endswith("ing") and lw not in ING_OK and len(lw) > 4 and not (i > 0 and w[0].isupper()):
            out.append(f"ing:{lw}")
            break
    for b in BANNED:
        m = re.search(b, s, re.I)
        if m:
            out.append(f"word:{m.group(0).lower()}")
    if CONTRACTION.search(s):
        out.append("contraction")
    if DASH.search(s):
        out.append("dash")
    return out


def main(argv):
    verbose = "-v" in argv
    files = [a for a in argv if a != "-v"]
    grand_total = grand_clean = 0
    for path in files:
        total = clean = 0
        counts, bad = {}, []
        for n, s in sentences(path):
            total += 1
            f = flags(s)
            if not f:
                clean += 1
            else:
                bad.append((n, f, s))
                for k in f:
                    key = k.split(":")[0].split("(")[0]
                    counts[key] = counts.get(key, 0) + 1
        pct = 100.0 * clean / total if total else 100.0
        grand_total += total
        grand_clean += clean
        print(f"{path}: {clean}/{total} sentences clean ({pct:.1f}%)  " +
              "  ".join(f"{k}={v}" for k, v in sorted(counts.items())))
        if verbose:
            for n, f, s in bad:
                print(f"  L{n} {','.join(f)}: {s[:140]}")
    if len(files) > 1 and grand_total:
        print(f"TOTAL: {grand_clean}/{grand_total} clean ({100.0 * grand_clean / grand_total:.1f}%)")


if __name__ == "__main__":
    main(sys.argv[1:])
