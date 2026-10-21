"""Offline integrity checks; inventory candidates are not verified vineyard links."""
import json
from collections import Counter
from pathlib import Path
producers=json.loads(Path('content/producers.json').read_text())
rows=json.loads(Path('docs/ribera-vineyard-source-inventory.json').read_text())
ids={p['id'] for p in producers if p['region']=='ribera'}
assert len(rows)==len(ids)==302
assert {r['producer_id'] for r in rows}==ids
allowed={'no-official-site','candidate-evidence','no-vineyard-evidence-on-checked-pages','fetch-failed'}
for r in rows:
 assert r['status'] in allowed and r['checked']=='2026-10-21'
 assert not any(k in r for k in ('lonlat','geometry_ids','owner','verified'))
 if r['status']=='candidate-evidence':assert any(p['excerpts'] for p in r['pages'])
 for p in r['pages']:assert p['url'].startswith(('https://','http://')) and Path(p['file']).is_file()
print(dict(Counter(r['status'] for r in rows)))
