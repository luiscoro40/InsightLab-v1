from pathlib import Path
import re
import subprocess
import sys

html = Path("app/src/main/assets/index.html").read_text(encoding="utf-8")
scripts = re.findall(r"<script\\b[^>]*>(.*?)</script\\s*>", html, flags=re.IGNORECASE | re.DOTALL)
if not scripts:
    print("No inline JavaScript block found.", file=sys.stderr)
    raise SystemExit(1)

subprocess.run(
    ["node", "--check", "--input-type=module"],
    input="\\n".join(scripts),
    text=True,
    check=True,
)
print("Embedded JavaScript syntax is valid.")
