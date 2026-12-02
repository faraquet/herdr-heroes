import glob
import json
import os
import re
import sys
import time

TAIL = 1024 * 1024
HOME = os.path.expanduser("~")


def tail_lines(path, size=TAIL):
    with open(path, "rb") as f:
        f.seek(0, os.SEEK_END)
        end = f.tell()
        f.seek(max(0, end - size))
        data = f.read().decode("utf-8", "replace")
    lines = data.splitlines()
    return lines[1:] if end > size else lines


def head_json(path):
    with open(path, "rb") as f:
        try:
            return json.loads(f.readline())
        except ValueError:
            return {}


def first_timestamp(path):
    with open(path, "rb") as f:
        for _ in range(50):
            line = f.readline()
            if not line:
                return None
            try:
                stamp = json.loads(line).get("timestamp")
            except ValueError:
                continue
            if stamp:
                return stamp
    return None


def records(lines):
    for line in lines:
        try:
            yield json.loads(line)
        except ValueError:
            continue


def window_label(minutes):
    if minutes == 10080:
        return "Weekly"
    if minutes and minutes % 1440 == 0:
        return f"{minutes // 1440}-day"
    if minutes and minutes % 60 == 0:
        return f"{minutes // 60}-hour"
    return f"{minutes}-minute"


def claude_limits():
    try:
        with open(os.path.join(HOME, ".claude", "heroes-rate-limits.json")) as f:
            data = json.load(f)
    except (OSError, ValueError):
        return None
    now = time.time()
    found = [
        {"label": label, "used": (data.get(key) or {}).get("used_percentage"), "resets": (data.get(key) or {}).get("resets_at")}
        for key, label in (("five_hour", "5-hour"), ("seven_day", "Weekly"))
        if (data.get(key) or {}).get("resets_at", 0) > now
    ]
    return found or None


def norm(text):
    return re.sub(r"^\W+", "", text or "").strip().lower()


def claude(cwd, title):
    folder = os.path.join(HOME, ".claude", "projects", re.sub(r"[^A-Za-z0-9]", "-", cwd))
    files = sorted(glob.glob(os.path.join(folder, "*.jsonl")), key=os.path.getmtime, reverse=True)[:15]
    want = norm(title)
    for path in files:
        info = {"title": None, "model": None, "usage": None, "mode": None, "branch": None, "prompt": None, "turns": 0}
        for o in records(tail_lines(path)):
            kind = o.get("type")
            if kind == "ai-title":
                info["title"] = o.get("aiTitle")
            elif kind == "assistant":
                message = o.get("message") or {}
                if message.get("model") and message.get("model") != "<synthetic>":
                    info["model"] = message["model"]
                    info["usage"] = message.get("usage")
                info["branch"] = o.get("gitBranch") or info["branch"]
                info["turns"] += 1
            elif kind == "permission-mode":
                info["mode"] = o.get("permissionMode")
            elif kind == "last-prompt":
                info["prompt"] = o.get("lastPrompt")
        if not want or norm(info["title"]) != want:
            continue
        usage = info["usage"] or {}
        context = sum(usage.get(k, 0) for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"))
        start = first_timestamp(path)
        return {
            "session": os.path.basename(path)[:-6],
            "title": info["title"],
            "model": info["model"],
            "context": context or None,
            "window": None,
            "output": usage.get("output_tokens"),
            "mode": info["mode"],
            "branch": info["branch"],
            "prompt": info["prompt"],
            "started": start,
            "updated": os.path.getmtime(path),
            "limits": claude_limits(),
        }
    return None


def codex(cwd):
    cutoff = time.time() - 7 * 86400
    files = [
        p
        for p in glob.glob(os.path.join(HOME, ".codex", "sessions", "*", "*", "*", "*.jsonl"))
        if os.path.getmtime(p) > cutoff
    ]
    for path in sorted(files, key=os.path.getmtime, reverse=True)[:40]:
        meta = head_json(path)
        if (meta.get("payload") or {}).get("cwd") != cwd:
            continue
        info = {"model": None, "tokens": None, "limits": None, "mode": None, "prompt": None}
        for o in records(tail_lines(path, 4 * TAIL)):
            payload = o.get("payload") or {}
            if o.get("type") == "turn_context":
                info["model"] = payload.get("model") or info["model"]
                info["mode"] = payload.get("approval_policy") or info["mode"]
            elif payload.get("type") == "token_count":
                info["tokens"] = payload.get("info") or info["tokens"]
                info["limits"] = payload.get("rate_limits") or info["limits"]
            elif payload.get("type") == "user_message":
                info["prompt"] = payload.get("message") or info["prompt"]
        tokens = info["tokens"] or {}
        last = tokens.get("last_token_usage") or {}
        total = tokens.get("total_token_usage") or {}
        limits = info["limits"] or {}
        return {
            "session": (meta.get("payload") or {}).get("id"),
            "title": None,
            "model": info["model"],
            "context": last.get("input_tokens"),
            "window": tokens.get("model_context_window"),
            "output": total.get("output_tokens"),
            "mode": info["mode"],
            "branch": None,
            "prompt": info["prompt"],
            "started": (meta.get("payload") or {}).get("timestamp"),
            "updated": os.path.getmtime(path),
            "limits": [
                {"label": window_label(w.get("window_minutes")), "used": w.get("used_percent"), "resets": w.get("resets_at")}
                for w in (limits.get("primary"), limits.get("secondary"))
                if w and (w.get("resets_at") or 0) > time.time()
            ]
            or None,
        }
    return None


def main():
    agent = json.loads(sys.argv[1])
    app = (agent.get("app") or agent.get("program") or "").lower()
    cwd = agent.get("cwd") or ""
    if "codex" in app:
        result = codex(cwd)
    elif "claude" in app:
        result = claude(cwd, agent.get("title"))
    else:
        result = None
    print(json.dumps(result))


main()
