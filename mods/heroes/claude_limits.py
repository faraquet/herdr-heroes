import json
import os
import sys
import tempfile

data = json.load(sys.stdin)
limits = data.get("rate_limits")
if limits:
    path = os.path.expanduser("~/.claude/heroes-rate-limits.json")
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(path))
    with os.fdopen(fd, "w") as f:
        json.dump(limits, f)
    os.replace(tmp, path)
