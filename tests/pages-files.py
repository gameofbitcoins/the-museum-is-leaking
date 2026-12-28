"""Check the published game against the release ZIP or a clean source checkout."""
import concurrent.futures, os, json, zipfile, subprocess
from hashlib import sha256
from pathlib import Path

base = os.environ.get('VOYAGE_URL','https://the-museum-is-leaking.pages.dev/').rstrip('/')+'/'
release = Path('Museum-Voyage-web.zip')
if release.is_file():
    with zipfile.ZipFile(release) as archive:
        manifest = {entry.filename: sha256(archive.read(entry)).hexdigest()
                    for entry in archive.infolist() if not entry.is_dir()}
else:
    root = Path('public')
    manifest = {path.relative_to(root).as_posix(): sha256(path.read_bytes()).hexdigest()
                for path in root.rglob('*') if path.is_file() and not path.name.startswith('.')}
assert len(manifest)==101

def audit(key):
    path = '' if key=='index.html' else key
    data = subprocess.check_output(['curl','--compressed','--fail','-sS','-w',r'\n%{http_code} %{content_type}',
                                    '--max-time','45','--retry','2',base + path])
    data,meta = data.rsplit(b'\n',1)
    status,mime = meta.decode().split(' ',1)
    return dict(key=key,bytes=len(data),status=status,mime=mime,match=sha256(data).hexdigest()==manifest[key])

with concurrent.futures.ThreadPoolExecutor(5) as pool:
    rows = list(pool.map(audit,manifest))
print('Exact matches',sum(x['match'] for x in rows),'of',len(rows),'bytes',sum(x['bytes'] for x in rows))
print('Mismatches',[x['key'] for x in rows if not x['match']])
print('Types',sorted(set(x['mime'] for x in rows)))
Path('review').mkdir(exist_ok=True)
Path('review/pages-integrity.json').write_text(json.dumps(dict(url=base,files=rows),indent=2)+'\n')
assert all(x['match'] and x['status']=='200' for x in rows)
