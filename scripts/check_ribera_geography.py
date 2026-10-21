"""Extract and compare official population-unit lists; does not certify polygon edges.
Run: uv run --with pymupdf python scripts/check_ribera_geography.py
"""
import json
import re
from collections import Counter
from pathlib import Path
import pymupdf

RAW = Path('.data/raw/ribera')


def extract(path):
    with pymupdf.open(path) as document:
        text = '\n'.join(page.get_text() for page in document)
    text = text.split('4. DELIMITACIÓN DEL ÁREA GEOGRÁFICA.', 1)[1].split('5. RENDIMIENTO', 1)[0]
    # Remove PDF page/table headings before joining wrapped municipality names.
    lines = [s.strip() for s in text.splitlines()]
    text = '\n'.join(s for s in lines if s and s not in {
        'PDO-ES-A0626', 'BURGOS', 'SEGOVIA', 'SORIA', 'VALLADOLID',
        'Provincia', 'Municipio', 'Unidad Poblacional',
    } and not s.startswith('Página '))
    text = text.split('Cualquier modificación', 1)[0]
    starts = list(re.finditer(r'(?m)^(09 Burgos|40 Segovia|42 Soria|47 Valladolid)\s+', text))
    result = []
    for i, match in enumerate(starts):
        body = text[match.end():starts[i+1].start() if i+1 < len(starts) else len(text)]
        row = re.fullmatch(r'(\d{3})\s+(.+?)\s+(\d{6})\s+(.+?)\s*', body, re.S)
        assert row, f'Unparsed official row: {body}'
        code, province = match.group(1).split(' ', 1)
        result.append({'province_code': code, 'province': province,
                       'municipality_code': row[1], 'municipality': ' '.join(row[2].split()),
                       'population_unit_code': row[3], 'name': ' '.join(row[4].split())})
    assert len(result) == 118
    assert Counter(r['province'] for r in result) == {'Burgos':64,'Segovia':5,'Soria':25,'Valladolid':24}
    assert len({(r['province_code'],r['municipality_code'],r['population_unit_code']) for r in result}) == 118
    return result


if __name__ == '__main__':
    old = extract(RAW / 'specification-2021.pdf')
    current = extract(RAW / 'specification-2023.pdf')
    same = old == current
    output = {'source':'https://www.riberadelduero.es/sites/default/files/2023-08/PLIEGO_DOUE%2031-07-23_0.pdf',
              'source_pages':[14,15,16,17], 'compared_to':'https://riberadelduero.es/sites/default/files/2021-07/PLIEGO%20DE%20CONDICIONES%20DOP%20RIBERA%20DEL%20DUERO_rev%204_web.pdf',
              'same_as_2021':same, 'count':len(current), 'entries':current,
              'limitation':'List equality is not a geometric comparison and does not certify the 2020 polygon against legal boundaries.'}
    Path('docs/ribera-population-units.json').write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n')
    print(f'118 unique units; provincial counts checked; identical to 2021: {same}')
