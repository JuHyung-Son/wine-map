"""Validate completed grand-cru outputs and write the viewport tile index (local only)."""
import json, math
from pathlib import Path

root = Path('.data/build/canopy-grand-cru')
status = json.loads((root/'status.json').read_text())
catalog = json.loads(Path('.data/build/canopy-grand-cru-catalog.json').read_text())
expected = catalog['regions']['burgundy']['available']
assert status.get('complete') and not status['errors']
assert set(status['ready'] + status['empty']) == set(expected) and len(expected) == 59
entries = []
for key in sorted(expected):
    d = json.loads((root/f'{key}.json').read_text())
    assert d['version'] == 1 and d['gridSize'] == 200 and d['cellMeters'] == 5
    b = d['bounds']; assert len(b) == 4 and all(map(math.isfinite,b)) and b[0]<b[2] and b[1]<b[3]
    seen = set()
    for i,x,y,h in d['samples']:
        assert isinstance(i,int) and 0<=i<40000 and i not in seen
        assert b[0]<=x<=b[2] and b[1]<=y<=b[3] and 3<=h<=45
        seen.add(i)
    for field, prop in [('points','url_npl'),('ground','url_mnt')]:
        assert d['provenance'][field] == expected[key]['properties'][prop]
    entries.append({'id':key,'bounds':b,'samples':len(seen)})
(root/'index.json').write_text(json.dumps(entries,separators=(',',':'))+'\n')
print(f'Validated {len(entries)} tiles, {sum(e["samples"] for e in entries):,} samples')
