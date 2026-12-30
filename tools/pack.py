# python tools/pack.py [out.zip]: zips extension/ for the Chrome Web Store (manifest.json at the zip root, forward-slash names, deflate).
import json, os, sys, zipfile
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'extension')
version = json.load(open(os.path.join(root, 'manifest.json')))['version']
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, '..', 'dist', f'ad-to-art-{version}.zip')
os.makedirs(os.path.dirname(out), exist_ok=True)
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for d, _, files in os.walk(root):
        for f in sorted(files):
            p = os.path.join(d, f)
            z.write(p, os.path.relpath(p, root).replace(os.sep, '/'))
print(out)
