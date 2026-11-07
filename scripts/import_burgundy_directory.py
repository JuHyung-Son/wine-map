"""Apply a reviewed BIVB directory inventory, offline and without guessing identities.

The inventory records every official source ID, including duplicates and exclusions.
No wines, appellation membership or ownership are inferred from directory entries.
Existing producer records are retained; this import only adds missing identities and
appends their directory provenance. --apply is required to write producers.json.
"""
import argparse
import copy
import json
from pathlib import Path

DEFAULT_INVENTORY = Path('docs/burgundy-directory-2026-11-07.json')


def reconcile(producers, inventory):
    result = copy.deepcopy(producers)
    by_id = {p['id']: p for p in result}
    assert len(by_id) == len(result), 'duplicate existing producer ID'
    source_ids = set()
    added = []
    for row in inventory['records']:
        sid = row['source_id']
        assert sid not in source_ids, f'duplicate source ID: {sid}'
        source_ids.add(sid)
        assert row['decision'] in ('include', 'exclude'), sid
        if row['decision'] == 'exclude':
            assert row['reason'] and not row.get('producer_id'), sid
            continue
        pid = row['producer_id']
        assert row['source_url'].startswith('https://www.vins-bourgogne.fr/'), sid
        if pid not in by_id:
            p = row.get('new_producer')
            assert p and p['id'] == pid and p['region'] == 'burgundy', sid
            assert p['wines'] == [] and p['source_type'] == 'official', sid
            assert row['source_url'] in p['sources'], sid
            p = copy.deepcopy(p)
            result.append(p)
            by_id[pid] = p
            added.append(pid)
        p = by_id[pid]
        assert p['region'] == 'burgundy', sid
        if row['source_url'] not in p['sources']:
            p['sources'].append(row['source_url'])
        # Reviewed names of the same identity, not automatic fuzzy matches.
        for alias in row.get('search_aliases', []):
            if alias != p['name'] and alias not in p.get('search_aliases', []):
                p.setdefault('search_aliases', []).append(alias)
    assert len(source_ids) == inventory['source_record_count']
    return result, added


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inventory', type=Path, default=DEFAULT_INVENTORY)
    parser.add_argument('--producers', type=Path, default=Path('content/producers.json'))
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    producers = json.loads(args.producers.read_text())
    inventory = json.loads(args.inventory.read_text())
    result, added = reconcile(producers, inventory)
    print(json.dumps({'added': len(added), 'burgundy_total': sum(p.get('region') == 'burgundy' for p in result), 'apply': args.apply}))
    if args.apply:
        args.producers.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    main()
