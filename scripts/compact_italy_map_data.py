"""Lossless transport compaction after Italy builders; no geometry simplification."""
import json
from pathlib import Path
FILES=['italy-context','chianti-classico-boundary','barolo-boundary','etna-contrada-reference','barolo-municipalities','piemonte-mga','italy-geographical-units','barbaresco-municipalities','barbaresco-boundary']
report=[]
for name in FILES:
 p=Path('web/public/data')/(name+'.geojson');raw=p.read_bytes();value=json.loads(raw)
 compact=(json.dumps(value,ensure_ascii=False,separators=(',',':'))+'\n').encode()
 assert json.loads(compact)==value
 p.write_bytes(compact);report.append({'file':str(p),'before_bytes':len(raw),'after_bytes':len(compact),'features':len(value['features'])})
print(json.dumps({'before':sum(r['before_bytes'] for r in report),'after':sum(r['after_bytes'] for r in report),'files':report},indent=2))
