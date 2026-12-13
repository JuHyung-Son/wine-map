"""Write Côte d'Or and Chablis Grand Cru guide pages from the climat index.

Facts (area, commune, child climats, catalogue wines) come from the public
climat index and content/producers.json. The hectare figure is the area of
the INAO reference polygon stored in that index, published under Licence
Ouverte. The script does not invent a planted area or a grape the catalogue
and the cited pages do not record.

  python3 scripts/write_burgundy_grand_cru_pages.py --climats .tmp/climats.json
"""
import argparse
import json
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
INAO = 'https://www.data.gouv.fr/fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao/'
BIVB_33 = 'https://www.vins-bourgogne.fr/faq/faq,2529,9409.html?args=Y29tcF9pZD0xNTQ3JmFjdGlvbj12aWV3X3FyJmlkPTcmZmFxX2NhdD03fA%3D%3D'
BIVB_NUITS = 'https://www.bourgogne-wines.com/wine-and-terroir/our-vineyards/cote-de-nuits-and-hautes-cotes-de-nuits/cote-de-nuits-and-hautes-cotes-de-nuits-purple-and-gold,2470,9313.html'
BIVB_BEAUNE = 'https://www.bourgogne-wines.com/wine-and-terroir/our-vineyards/cote-de-beaune-and-hautes-cotes-de-beaune/cote-de-beaune-and-the-hautes-cotes-de-beaune-a-winegrowing-region-renowned-for-its-legendary-wines,2471,9314.html'
BIVB_CHABLIS = 'https://www.bourgogne-wines.com/wine-and-terroir/our-vineyards/chablis-and-the-grand-auxerrois/chablis-and-grand-auxerrois-the-green-gold-of-the-bourgogne-region,2469,9312.html'
BIVB_MONTRACHET = 'https://www.bourgogne-wines.com/our-wines-our-terroir/all-bourgogne-wines/gallery_files/site/321/402/19992/20741.pdf'
BIVB_CHARLEMAGNE = 'https://www.bourgogne-wines.com/wine-and-terroir/bourgogne-and-its-appellations/gallery_files/site/321/402/79294/79362.pdf'
CHABLIS_CLIMATS = 'https://www.chablis-wines.com/explore/chablis-appellations/chablis-grand-cru/chablis-grand-cru%2C1820%2C7663.html'
CHABLIS_GRAPE = 'https://www.chablis-wines.com/explore/the-terroir/one-single-varietal/one-single-varietal,1826,7668.html'
BUILT = '2026-11-20'
MONTRACHET = {
    'montrachet', 'batard-montrachet', 'bienvenues-batard-montrachet',
    'chevalier-montrachet', 'criots-batard-montrachet',
}
SMALL = {'de', 'du', 'des', 'la', 'le', 'les', 'et', 'sur', 'sous', 'en', 'aux'}
REGION = {
    'cote-nuits': ('Côte de Nuits', '코트 드 뉘', 'コート・ド・ニュイ'),
    'cote-beaune': ('Côte de Beaune', '코트 드 본', 'コート・ド・ボーヌ'),
    'chablis': ('Chablis', '샤블리', 'シャブリ'),
}
COLOUR = {
    'rouge': ('red', '적포도주', '赤'),
    'blanc': ('white', '백포도주', '白'),
}
GRAPE = {
    'Pinot Noir': ('Pinot Noir', '피노 누아', 'ピノ・ノワール'),
    'Chardonnay': ('Chardonnay', '샤르도네', 'シャルドネ'),
}
def title(key, lang):
    return T[key][{'en': 0, 'ko': 1, 'ja': 2}[lang]]


T = {
    'boundary': ('Reference boundary', '참고 경계', '参照境界'),
    'grape': ('Grape', '품종', '品種'),
    'wines': ('Wines and producers in the catalogue', '카탈로그의 와인과 생산자', 'カタログのワインと生産者'),
    'neighbours': ('Neighbouring Grand Cru appellations', '이웃한 그랑 크뤼', '隣接するグラン・クリュ'),
    'children': ('Climats named inside this appellation', '이 아펠라시옹 안의 클리마', 'このアペラシオンのクリマ'),
    'where': ('Where the index places it', '색인이 두는 위치', '索引上の位置'),
}
LICENCE = {
    'en': 'The mapped boundary is the INAO vineyard-parcel delimitation, published under Licence Ouverte. Any hectare figure is the area of that reference polygon in the WineGIS index built on 2026-11-20, not a planted area and not a legal survey.',
    'ko': '지도의 경계는 INAO 포도밭 구획 경계이며 Licence Ouverte로 공개된 자료입니다. 헥타르 수치는 2026-11-20에 만든 WineGIS 색인에 기록된 그 참고 다각형의 면적이고, 식재 면적이나 법적 측량이 아닙니다.',
    'ja': '地図の境界は INAO の区画境界で、Licence Ouverte で公開された資料です。ヘクタールの数値は 2026-11-20 構築の WineGIS 索引にある参照ポリゴンの面積であり、植栽面積や法的測量ではありません。',
}


def fmt_area(n):
    if isinstance(n, int):
        return str(n)
    return f'{n:.4f}'.rstrip('0').rstrip('.')


def pretty_commune(raw):
    parts = []
    for i, part in enumerate(raw.split('-')):
        low = part.lower()
        parts.append(low if i and low in SMALL else low.capitalize())
    return '-'.join(parts)


def join_en(items):
    if len(items) == 1:
        return items[0]
    if len(items) == 2:
        return f'{items[0]} and {items[1]}'
    return ', '.join(items[:-1]) + f' and {items[-1]}'


def grape_name(name, lang):
    return GRAPE.get(name, (name, name, name))[{'en': 0, 'ko': 1, 'ja': 2}[lang]]


def cited(eid, region, lang):
    lines = []
    if region == 'cote-nuits':
        lines.append({
            'en': 'The BIVB describes the Côte de Nuits as mainly red wine and names Pinot Noir as the grape behind most of its Grands Crus.',
            'ko': 'BIVB는 코트 드 뉘를 주로 적포도주 산지로 설명하고, 그랑 크뤼 대부분의 품종으로 피노 누아를 듭니다.',
            'ja': 'BIVBはコート・ド・ニュイを主に赤ワインの産地と説明し、グラン・クリュの多くをピノ・ノワールとしています。',
        }[lang])
    if eid in MONTRACHET:
        lines.append({
            'en': 'The BIVB presents Montrachet as a white wine made from Chardonnay, and groups Bâtard-Montrachet, Bienvenues-Bâtard-Montrachet, Chevalier-Montrachet and Criots-Bâtard-Montrachet with it.',
            'ko': 'BIVB는 몽라셰를 샤르도네로 만드는 화이트 와인으로 소개하고, 바타르 몽라셰, 비엥브뉘 바타르 몽라셰, 슈발리에 몽라셰, 크리오 바타르 몽라셰를 같은 계열의 그랑 크뤼로 둡니다.',
            'ja': 'BIVBはMontrachetをシャルドネの白ワインとして紹介し、Bâtard-Montrachet、Bienvenues-Bâtard-Montrachet、Chevalier-Montrachet、Criots-Bâtard-Montrachetを同じ系統のグラン・クリュとしています。',
        }[lang])
    if eid == 'corton-charlemagne':
        lines.append({
            'en': 'The BIVB presents Corton-Charlemagne as a white Grand Cru.',
            'ko': 'BIVB는 코르통 샤를마뉴를 화이트 그랑 크뤼로 소개합니다.',
            'ja': 'BIVBはCorton-Charlemagneを白のグラン・クリュとして紹介しています。',
        }[lang])
    if eid == 'charlemagne':
        lines.append({
            'en': 'The BIVB says the Charlemagne appellation is not currently used and that its area lies inside Corton-Charlemagne.',
            'ko': 'BIVB는 샤를마뉴 아펠라시옹이 현재 쓰이지 않으며 그 범위가 코르통 샤를마뉴 안에 있다고 설명합니다.',
            'ja': 'BIVBはCharlemagneというアペラシオンは現在使われておらず、その範囲はCorton-Charlemagneの中にあると説明しています。',
        }[lang])
    if eid == 'chablis-grand-cru':
        lines.append({
            'en': 'The Chablis growers\' association describes Chablis as a single variety, Chardonnay.',
            'ko': '샤블리 생산자 협회는 샤블리를 단일 품종 샤르도네로 설명합니다.',
            'ja': 'シャブリの生産者団体はシャブリを単一品種シャルドネと説明しています。',
        }[lang])
    return ' '.join(lines)


def colour_sentence(colours, lang):
    total = sum(colours.values())
    red, white = colours.get('rouge', 0), colours.get('blanc', 0)
    if red + white != total:
        raise SystemExit(f'unexpected wine colours: {dict(colours)}')
    if lang == 'en':
        if total == 1 and red == 1:
            return 'The linked wine is red.'
        if total == 1 and white == 1:
            return 'The linked wine is white.'
        if len(colours) == 1 and red == total:
            return f'All {total} linked wines are red.'
        if len(colours) == 1 and white == total:
            return f'All {total} linked wines are white.'
        red_s = '1 is red' if red == 1 else f'{red} are red'
        white_s = '1 is white' if white == 1 else f'{white} are white'
        return f'Of the {total} linked wines, {red_s} and {white_s}.'
    if lang == 'ko':
        if total == 1 and red == 1:
            return '연결된 와인 1병은 적포도주입니다.'
        if total == 1 and white == 1:
            return '연결된 와인 1병은 백포도주입니다.'
        if len(colours) == 1 and red == total:
            return f'연결된 와인 {total}병은 모두 적포도주입니다.'
        if len(colours) == 1 and white == total:
            return f'연결된 와인 {total}병은 모두 백포도주입니다.'
        return f'연결된 와인 {total}병 가운데 적포도주 {red}병, 백포도주 {white}병입니다.'
    if total == 1 and red == 1:
        return 'つながっているワイン1本は赤です。'
    if total == 1 and white == 1:
        return 'つながっているワイン1本は白です。'
    if len(colours) == 1 and red == total:
        return f'つながっているワイン{total}本はすべて赤です。'
    if len(colours) == 1 and white == total:
        return f'つながっているワイン{total}本はすべて白です。'
    return f'つながっているワイン{total}本のうち、赤{red}本、白{white}本です。'


def grape_sentence(grapes, lang):
    if not grapes:
        return {
            'en': 'None of them declare a grape variety, so this page does not name one from the catalogue.',
            'ko': '연결된 와인 가운데 품종을 적은 병은 없습니다. 카탈로그에 없는 품종은 적지 않습니다.',
            'ja': 'つながっているワインのうち、品種を記したものはありません。カタログにない品種は書きません。',
        }[lang]
    bits = []
    for name, n in grapes.most_common():
        label = grape_name(name, lang)
        if lang == 'en':
            bits.append(f'{n} declare {label}' if n != 1 else f'1 declares {label}')
        elif lang == 'ko':
            bits.append(f'{n}병이 {label}를')
        else:
            bits.append(f'{n}本が{label}')
    if lang == 'en':
        return 'Of the linked wines, ' + join_en(bits) + '.'
    if lang == 'ko':
        return '연결된 와인 가운데 ' + ', '.join(bits) + ' 품종으로 적습니다.'
    return 'つながっているワインのうち、' + '、'.join(bits) + 'を品種として記しています。'


def sources_for(eid, region):
    out = [
        {'name': 'INAO · Vineyard parcel boundaries (Licence Ouverte)', 'url': INAO},
        {'name': 'BIVB · FAQ: the 33 Grand Cru appellations', 'url': BIVB_33},
    ]
    if region == 'cote-nuits':
        out.append({'name': 'BIVB · Côte de Nuits and Hautes Côtes de Nuits', 'url': BIVB_NUITS})
    elif region == 'cote-beaune':
        out.append({'name': 'BIVB · Côte de Beaune and Hautes Côtes de Beaune', 'url': BIVB_BEAUNE})
    elif region == 'chablis':
        out.append({'name': 'BIVB · Chablis and the Grand Auxerrois', 'url': BIVB_CHABLIS})
    if eid in MONTRACHET:
        out.append({'name': 'BIVB · Montrachet', 'url': BIVB_MONTRACHET})
    if eid in {'charlemagne', 'corton-charlemagne'}:
        out.append({'name': 'BIVB · Corton-Charlemagne (Charlemagne not in use)', 'url': BIVB_CHARLEMAGNE})
    if eid == 'chablis-grand-cru':
        out.append({'name': 'Chablis · Grand Cru climats', 'url': CHABLIS_CLIMATS})
        out.append({'name': 'Chablis · One single varietal', 'url': CHABLIS_GRAPE})
    return out


def sections_for(fact, stats, lang):
    name, ko = fact['name'], fact['ko']
    area, village = fact['area_ha'], fact['village']
    communes = fact['communes']
    region_en, region_ko, region_ja = REGION[fact['region']]
    shown = ko if lang == 'ko' else name
    region = {'en': region_en, 'ko': region_ko, 'ja': region_ja}[lang]
    commune_text = join_en(communes) if lang == 'en' else (' · '.join(communes) if lang == 'ko' else '、'.join(communes))
    where = {
        'en': f'{name} is a Grand Cru appellation in the {region_en}. The index places it in {village}. The communes on the entry are {commune_text}.',
        'ko': f'{ko}({name})는 {region_ko}의 그랑 크뤼입니다. 색인은 이 항목을 {village}에 둡니다. 항목의 코뮌은 {commune_text}입니다.',
        'ja': f'{name}は{region_ja}のグラン・クリュです。索引はこの項目を{village}に置きます。項目のコミューンは{commune_text}です。',
    }[lang]
    boundary = {
        'en': f'The WineGIS index built on {BUILT} records {area} ha for this reference polygon.',
        'ko': f'{BUILT}에 만든 WineGIS 색인의 이 참고 다각형 면적은 {area} ha입니다.',
        'ja': f'{BUILT} 構築の WineGIS 索引で、この参照ポリゴンの面積は{area} haです。',
    }[lang]
    if fact['shared_with']:
        others = join_en(fact['shared_with']) if lang == 'en' else (' · '.join(fact['shared_with']) if lang == 'ko' else '、'.join(fact['shared_with']))
        boundary += ' ' + {
            'en': f'The index stores the same {area} ha figure on {others}, so these are not separate measurements to add together.',
            'ko': f'색인은 같은 {area} ha를 {others}에도 적습니다. 둘을 더할 별도의 면적이 아닙니다.',
            'ja': f'索引は同じ{area} haを{others}にも記録しています。足し合わせる別の面積ではありません。',
        }[lang]
    if fact['children']:
        boundary += ' ' + {
            'en': 'This figure is the parent appellation polygon. It contains the named climats below, so it is not the area of one of those climats.',
            'ko': '이 수치는 상위 아펠라시옹 다각형의 면적입니다. 아래 클리마를 포함하므로 그중 한 밭의 면적이 아닙니다.',
            'ja': 'この数値は親アペラシオンのポリゴン面積です。下のクリマを含むので、そのうちの一つの面積ではありません。',
        }[lang]
    boundary += ' ' + LICENCE[lang]
    cite = cited(fact['id'], fact['region'], lang)
    catalogue = colour_sentence(Counter(stats['colours']), lang) + ' ' + grape_sentence(Counter(stats['grapes']), lang)
    grape = (cite + ' ' if cite else '') + catalogue
    n_w, n_p = stats['wines'], len(stats['producers'])
    wine_word = 'wine' if n_w == 1 else 'wines'
    producer_word = 'producer' if n_p == 1 else 'producers'
    wines = {
        'en': f'The catalogue links {n_w} {wine_word} from {n_p} {producer_word}. The links are those records, not a roster of every grower who uses the name.',
        'ko': f'카탈로그에는 생산자 {n_p}곳의 와인 {n_w}병이 연결되어 있습니다. 아래 링크는 그 기록이며, 이 이름을 쓰는 모든 생산자의 명단이 아닙니다.',
        'ja': f'カタログには生産者{n_p}のワイン{n_w}本がつながっています。下のリンクはその記録であり、この名前を使うすべての生産者の一覧ではありません。',
    }[lang]
    if n_w == 0:
        wines = {
            'en': 'The catalogue does not yet link a wine to this appellation.',
            'ko': '카탈로그에는 아직 이 아펠라시옹에 연결된 와인이 없습니다.',
            'ja': 'カタログには、まだこのアペラシオンにつながったワインがありません。',
        }[lang]
    wine_section = {'title': title('wines', lang), 'text': wines}
    links = link_list(stats, lang)
    if links:
        wine_section['links'] = links
    sections = [
        {'title': title('where', lang), 'text': where},
        {'title': title('boundary', lang), 'text': boundary},
        {'title': title('grape', lang), 'text': grape},
        wine_section,
    ]
    if fact['neighbours']:
        sections.append({
            'title': title('neighbours', lang),
            'text': {
                'en': 'These Grand Cru appellations share a commune with this entry in the index.',
                'ko': '색인에서 이 항목과 코뮌을 공유하는 그랑 크뤼입니다.',
                'ja': '索引でこの項目とコミューンを共有するグラン・クリュです。',
            }[lang],
            'links': [{'name': n['name'] if lang != 'ko' else f"{n['ko']} ({n['name']})", 'kind': 'climat', 'id': n['id']} for n in fact['neighbours']],
        })
    if fact['children']:
        shown_children = fact['children'] if len(fact['children']) <= 8 else fact['children'][:8]
        if len(fact['children']) <= 8:
            names = join_en([c['name'] for c in fact['children']]) if lang == 'en' else (' · '.join(c['name'] for c in fact['children']) if lang == 'ko' else '、'.join(c['name'] for c in fact['children']))
            text = {
                'en': f'The index lists {len(fact["children"])} climats whose parent is this appellation: {names}.',
                'ko': f'색인에는 이 아펠라시옹을 상위로 둔 클리마 {len(fact["children"])}곳이 있습니다. {names}.',
                'ja': f'索引には、このアペラシオンを親とするクリマが{len(fact["children"])}あります。{names}。',
            }[lang]
        else:
            text = {
                'en': f'The index lists {len(fact["children"])} climats whose parent is this appellation. The links are the first 8 in name order.',
                'ko': f'색인에는 이 아펠라시옹을 상위로 둔 클리마 {len(fact["children"])}곳이 있습니다. 링크는 이름순 앞 8곳입니다.',
                'ja': f'索引には、このアペラシオンを親とするクリマが{len(fact["children"])}あります。リンクは名前順の先頭8件です。',
            }[lang]
        sections.append({
            'title': title('children', lang),
            'text': text,
            'links': [{'name': c['name'], 'kind': 'climat', 'id': c['id']} for c in shown_children],
        })
    return sections


def link_list(stats, lang):
    links = []
    producers = sorted(stats['producers'].values(), key=lambda p: (-p['wines'], p['name']))[:6]
    for p in producers:
        links.append({'name': p['name'], 'kind': 'producer', 'id': p['id']})
    wines = sorted(stats['wine_rows'], key=lambda w: (w['producer'], w['name']))[:6]
    for w in wines:
        links.append({'name': f"{w['producer']} · {w['name']}", 'kind': 'wine', 'id': w['id']})
    return links


def new_copy(fact, stats, lang):
    name, ko, area, village = fact['name'], fact['ko'], fact['area_ha'], fact['village']
    if lang == 'en':
        title = f'{name} wine map: location and appellation'
        description = f'{name} on the WineGIS map: {village}, INAO boundary {area} ha (Licence Ouverte), and the wines linked to it.'
        intro = f'{name} is a Grand Cru appellation in {village}. The map link opens WineGIS on this appellation. Figures on this page come from the index or from the sources below.'
    elif lang == 'ko':
        title = f'{ko} 와인 지도: 위치와 아펠라시옹'
        description = f'{ko}({name}) 와인 지도. {village}, INAO 참고 경계 {area} ha (Licence Ouverte), 이웃 클리마와 연결된 와인.'
        intro = f'{ko}({name})는 {village}의 그랑 크뤼 아펠라시옹입니다. 지도 링크는 WineGIS에서 이 아펠라시옹을 엽니다. 이 페이지의 수치는 색인이나 아래 출처에서 왔습니다.'
    else:
        title = f'{name}のワイン地図：場所とアペラシオン'
        description = f'{name}のワイン地図。{village}、INAO参照境界 {area} ha（Licence Ouverte）、隣接クリマとつながっているワイン。'
        intro = f'{name}は{village}のグラン・クリュのアペラシオンです。地図リンクは WineGIS でこのアペラシオンを開きます。このページの数値は索引か下の出典から来ています。'
    if fact['id'] == 'chablis-grand-cru':
        intro += ' ' + {
            'en': 'This is one page for the appellation. The seven climats are listed from the index, not given separate pages.',
            'ko': '이 페이지는 아펠라시옹 하나에 대한 페이지입니다. 일곱 클리마는 색인에서 나열하며 페이지를 나누지 않습니다.',
            'ja': 'このページはアペラシオン一つについてのページです。七つのクリマは索引から並べ、ページは分けません。',
        }[lang]
    return {
        'title': title,
        'description': description,
        'intro': intro,
        'sections': sections_for(fact, stats, lang),
        'limitations': LICENCE[lang] + ' ' + {
            'en': 'Commune boundaries, cadastral lieux-dits and producer parcels are different datasets. This page is not a complete inventory of producers or ownership.',
            'ko': '코뮌 경계, 지적 리외디, 생산자 필지는 서로 다른 자료입니다. 이 페이지는 생산자나 소유의 전체 목록이 아닙니다.',
            'ja': 'コミューン境界、地籍リュー・ディ、生産者の区画は別の資料です。このページは生産者や所有の完全な一覧ではありません。',
        }[lang],
    }


def upsert_sections(copy, fresh, lang):
    by_title = {s['title']: s for s in fresh}
    kept = [s for s in copy['sections'] if s['title'] not in by_title]
    # On an existing page, keep the hand-written sections and append the data sections except "where", which repeats the intro.
    data = [s for s in fresh if s['title'] != title('where', lang)]
    copy['sections'] = kept + data
    if 'Licence Ouverte' not in copy['limitations']:
        copy['limitations'] = copy['limitations'].rstrip() + ' ' + LICENCE[lang]
    return copy


def load_stats(producers, by_id, grand_ids):
    stats = {i: {'wines': 0, 'producers': {}, 'grapes': Counter(), 'colours': Counter(), 'wine_rows': []} for i in grand_ids}
    for p in producers:
        if p.get('region') != 'burgundy':
            continue
        for w in p.get('wines') or []:
            refs = []
            if w.get('appellation'):
                refs.append(w['appellation'])
            refs += w.get('vineyards') or []
            targets = set()
            for ref in refs:
                if not ref.startswith('climat:'):
                    continue
                cid = ref.split(':', 1)[1]
                entry = by_id.get(cid)
                if cid in grand_ids:
                    targets.add(cid)
                parent = entry.get('parent') if entry else None
                if parent in grand_ids:
                    targets.add(parent)
            for t in targets:
                s = stats[t]
                s['wines'] += 1
                s['producers'].setdefault(p['id'], {'id': p['id'], 'name': p['name'], 'wines': 0})
                s['producers'][p['id']]['wines'] += 1
                for g in w.get('grapes') or []:
                    s['grapes'][g] += 1
                if w.get('colour'):
                    s['colours'][w['colour']] += 1
                s['wine_rows'].append({'id': w['id'], 'name': w['name'], 'producer': p['name']})
    return stats


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--climats', type=Path, default=Path('.tmp/climats.json'))
    ap.add_argument('--producers', type=Path, default=ROOT / 'content/producers.json')
    args = ap.parse_args()
    index = json.loads(args.climats.read_text())
    entries = index['entries']
    by_id = {e['id']: e for e in entries}
    grands = [e for e in entries if e.get('grade') == 'grand' and e.get('kind') == 'app' and e.get('region') in REGION]
    if len(grands) != 33:
        raise SystemExit(f'expected 33 grand cru appellations, found {len(grands)}')
    children = defaultdict(list)
    for e in entries:
        parent = e.get('parent')
        if parent in {g['id'] for g in grands} and e.get('kind') == 'denom':
            children[parent].append({'id': e['id'], 'name': e['name'], 'ko': e.get('ko') or e['name']})
    for group in children.values():
        group.sort(key=lambda c: c['name'])
    areas = defaultdict(list)
    for e in grands:
        areas[fmt_area(e['area_ha'])].append(e['name'])
    communes_of = {e['id']: {pretty_commune(c) for c in e.get('communes') or []} for e in grands}
    facts = []
    for e in sorted(grands, key=lambda x: x['id']):
        shared = [n for n in areas[fmt_area(e['area_ha'])] if n != e['name']]
        neighbours = []
        mine = communes_of[e['id']]
        for other in sorted(grands, key=lambda x: x['name']):
            if other['id'] == e['id']:
                continue
            if mine & communes_of[other['id']]:
                neighbours.append({'id': other['id'], 'name': other['name'], 'ko': other.get('ko') or other['name']})
        facts.append({
            'id': e['id'],
            'name': e['name'],
            'ko': e.get('ko') or e['name'],
            'region': e['region'],
            'village': e.get('village') or pretty_commune((e.get('communes') or [''])[0]),
            'communes': [pretty_commune(c) for c in e.get('communes') or []],
            'area_ha': fmt_area(e['area_ha']),
            'built': BUILT,
            'shared_with': shared,
            'neighbours': neighbours,
            'children': children.get(e['id'], []),
        })
    stats = load_stats(json.loads(args.producers.read_text()), by_id, {f['id'] for f in facts})
    facts_path = ROOT / 'web/src/pages/burgundyGrandCruFacts.json'
    facts_path.write_text(json.dumps({
        'built': BUILT,
        'licence': 'Licence Ouverte',
        'source': INAO,
        'appellations': [{k: f[k] for k in ('id', 'name', 'ko', 'region', 'village', 'communes', 'area_ha', 'shared_with', 'children')} for f in facts],
    }, ensure_ascii=False, indent=2) + '\n')

    guides_path = ROOT / 'web/src/pages/entityGuides.json'
    guides = json.loads(guides_path.read_text())
    by_slug = {g['slug']: g for g in guides}
    locales = {}
    for lang in ('en', 'ko', 'ja'):
        path = ROOT / f'web/src/locales/entityGuides.{lang}.json'
        locales[lang] = (path, json.loads(path.read_text()))
    added = []
    for fact in facts:
        slug = fact['id']
        for lang in ('en', 'ko', 'ja'):
            fresh_sections = sections_for(fact, stats[fact['id']], lang)
            path, doc = locales[lang]
            generated = slug in doc and any(s['title'] == title('where', lang) for s in doc[slug].get('sections') or [])
            if slug in doc and not generated:
                upsert_sections(doc[slug], fresh_sections, lang)
            else:
                doc[slug] = new_copy(fact, stats[fact['id']], lang)
        if slug in by_slug:
            guide = by_slug[slug]
            guide['reviewed'] = '2026-12-13'
            have = {s['url'] for s in guide.get('sources') or []}
            for source in sources_for(fact['id'], fact['region']):
                if source['url'] not in have:
                    guide.setdefault('sources', []).append(source)
                    have.add(source['url'])
        else:
            guides.append({
                'slug': slug,
                'label': fact['ko'],
                'region': 'burgundy',
                'item': {'kind': 'climat', 'id': fact['id']},
                'sources': sources_for(fact['id'], fact['region']),
                'reviewed': '2026-12-13',
            })
            added.append(slug)
    guides_path.write_text(json.dumps(guides, ensure_ascii=False, indent=2) + '\n')
    for lang, (path, doc) in locales.items():
        path.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'appellations': len(facts), 'added': added, 'updated': [f['id'] for f in facts if f['id'] not in added]}, ensure_ascii=False))


if __name__ == '__main__':
    main()
