"""Safe Affix cPanel deployment. Credentials come from environment variables."""
from pathlib import Path
import os, paramiko, time, urllib.request

host = os.environ["AFFIX_DEPLOY_HOST"]
port = int(os.environ.get("AFFIX_DEPLOY_PORT", "22"))
user = os.environ["AFFIX_DEPLOY_USER"]
password = os.environ["AFFIX_DEPLOY_PASSWORD"]
root = os.environ.get("AFFIX_DEPLOY_ROOT", "/home/dpeospci/nodeapp")
local = Path(__file__).resolve().parents[1] / "dist"

transport = paramiko.Transport((host, port)); transport.connect(username=user, password=password)
sftp = paramiko.SFTPClient.from_transport(transport)
for live in (f"{root}/dist/index.js", f"{root}/dist/public/index.html"):
    try: sftp.rename(live + ".previous", live + ".older")
    except OSError: pass
    try: sftp.posix_rename(live, live + ".previous")
    except OSError: pass
for source in (local / "public" / "assets").iterdir():
    if source.is_file(): sftp.put(str(source), f"{root}/dist/public/assets/{source.name}", confirm=False)
# Root public assets (social preview, logos, favicon, manifest and service worker)
# are part of the build too and must not be left behind when a new one is added.
for source in (local / "public").iterdir():
    if source.is_file() and source.name != "index.html":
        sftp.put(str(source), f"{root}/dist/public/{source.name}", confirm=False)
sftp.put(str(local / "public" / "index.html"), f"{root}/dist/public/index.html", confirm=False)
sftp.put(str(local / "index.js"), f"{root}/dist/index.js", confirm=False)
trigger = Path("/tmp/affix-restart.txt"); trigger.write_text("")
sftp.put(str(trigger), f"{root}/tmp/restart.txt", confirm=False)
sftp.close(); transport.close()

time.sleep(5)
try:
    with urllib.request.urlopen("https://affixworld.com/health", timeout=20) as response:
        if response.status != 200: raise RuntimeError(f"health returned {response.status}")
except Exception:
    transport = paramiko.Transport((host, port)); transport.connect(username=user, password=password)
    sftp = paramiko.SFTPClient.from_transport(transport)
    for live in (f"{root}/dist/index.js", f"{root}/dist/public/index.html"):
        try: sftp.posix_rename(live + ".previous", live)
        except OSError: pass
    sftp.put(str(trigger), f"{root}/tmp/restart.txt", confirm=False)
    sftp.close(); transport.close()
    raise
print("Deployment healthy; previous server and HTML retained for rollback")
