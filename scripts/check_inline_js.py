from pathlib import Path
import re
import subprocess
import sys
import tempfile

html = Path("app/src/main/assets/index.html").read_text(encoding="utf-8")
scripts = re.findall(r"<script\\b[^>]*>(.*?)</script\\s*>", html, flags=re.IGNORECASE | re.DOTALL)
if not scripts:
    print("No inline JavaScript block found.", file=sys.stderr)
    raise SystemExit(1)

with tempfile.NamedTemporaryFile(mode="w", suffix=".mjs", encoding="utf-8") as source:
    source.write("\\n".join(scripts))
    source.flush()
    subprocess.run(["node", "--check", source.name], check=True)

print("Embedded JavaScript syntax is valid.")
