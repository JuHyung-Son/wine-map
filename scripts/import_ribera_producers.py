"""Import official directory identities; withhold spatial-review candidates.
Run: python3 scripts/import_ribera_producers.py
"""
import json
from pathlib import Path

if __name__ == '__main__':
    rows = json.loads(Path('docs/ribera-directory-research.json').read_text())['producers']
    outside = {x['source'] for x in json.loads(Path('docs/ribera-coordinate-audit.json').read_text())['outside_markers']}
    path = Path('content/producers.json')
    content = json.loads(path.read_text())
    existing = {p['id']:p for p in content}
    for row in rows:
        id = 'ribera-' + row['source'].rsplit('/',1)[-1]
        if id in existing:
            continue  # Preserve subsequent editorial work and independently verified coordinates.
        producer = dict(id=id,region='ribera',kind='winery',name=row['name'],sources=[row['source']],
                        source_type='official',accessed='2026-10-21',wines=[])
        if 'coordinates' in row and row['source'] not in outside:
            producer.update(lonlat=row['coordinates'],coord_src='official-directory',
                coord_evidence=row['source']+' · Official DO directory marker, checked 2026-10-21. Winery location, not vineyard ownership. Not independently GPS-verified.')
        content.append(producer)
        existing[id]=producer
    assert len({p['id'] for p in content}) == len(content)
    assert len([p for p in content if p['region']=='ribera']) == len(rows)
    path.write_text(json.dumps(content,ensure_ascii=False,indent=2)+'\n')
