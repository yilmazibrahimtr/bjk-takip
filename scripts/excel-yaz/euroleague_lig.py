"""EuroLeague lig dosyasına (EuroLeague_2026-2027.xlsx) bir turu işler.

Dosyayı Excel kütüphanesiyle yeniden kaydetmez (hücre içi resimler kaybolur); yalnızca
ilgili sayfaların XML'ine dokunur, geri kalan her parça bayt bayt korunur.

Kullanım:
  python3 euroleague_lig.py GIRIS.xlsx kaynak/euroleague/E2026-tur-15.json CIKIS.xlsx

Yapılanlar:
  - Fikstür ve Sonuçlar: turun maç satırlarına skor, periyotlar ve kaynak yazılır
  - Oyuncu Maç Verisi: oynayan her oyuncu için satır eklenir (DNP yazılmaz, dakika yuvarlanır)
  - Puan Durumu: resmî tur sonu tablosu yazılır
  - Ana Sayfa / Puan Durumu alt başlıkları güncellenir
  - 'Oyuncu Maç Verisi' aralığı sabit olan formüller 10000. satıra genişletilir
  - Excel açılışta her şeyi yeniden hesaplar (fullCalcOnLoad)
"""
import json, re, sys, unicodedata, zipfile, datetime
from xml.sax.saxutils import escape

SRC, ROUND_JSON, DST = sys.argv[1:4]
R = json.load(open(ROUND_JSON, encoding='utf8'))
zin = zipfile.ZipFile(SRC)
files = {n: zin.read(n) for n in zin.namelist()}
txt = lambda n: files[n].decode('utf8')
def put(n, s): files[n] = s.encode('utf8')

# --- sayfa adı → xml dosyası
wbx = txt('xl/workbook.xml')
rels = txt('xl/_rels/workbook.xml.rels')
rid = {}
for m in re.finditer(r'<Relationship ([^>]*)/>', rels):
    a = dict(re.findall(r'(\w+)="([^"]*)"', m.group(1))); rid[a['Id']] = 'xl/' + a['Target'].lstrip('/').replace('xl/', '')
SHEETS = {n: rid[r] for n, r in re.findall(r'<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"', wbx)}
SHEET_IDX = {n: i for i, (n, _) in enumerate(re.findall(r'<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"', wbx))}

# --- paylaşılan metinler (okuma)
sst_items = re.findall(r'<si>(.*?)</si>', txt('xl/sharedStrings.xml'), flags=re.S)
def sst(i): return ''.join(re.findall(r'<t[^>]*>([^<]*)</t>', sst_items[i])).replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>')

def rows_of(xml): return {int(m.group(1)): m.group(0) for m in re.finditer(r'<row [^>]*r="(\d+)"[^>]*>.*?</row>', xml, flags=re.S)}
def cells(rowxml):
    out = {}
    for m in re.finditer(r'<c r="([A-Z]+)\d+"([^>]*?)(?:/>|>(.*?)</c>)', rowxml, flags=re.S):
        col, attrs, body = m.group(1), m.group(2), m.group(3) or ''
        a = dict(re.findall(r'(\w+)="([^"]*)"', attrs))
        v = re.search(r'<v>([^<]*)</v>', body); v = v.group(1) if v else None
        if a.get('t') == 's' and v is not None: v = sst(int(v))
        elif a.get('t') == 'inlineStr': v = ''.join(re.findall(r'<t[^>]*>([^<]*)</t>', body))
        out[col] = {'v': v, 'a': a, 'xml': m.group(0)}
    return out

def norm(s):
    s = unicodedata.normalize('NFD', str(s or '')).encode('ascii', 'ignore').decode().lower()
    return [t for t in re.split(r'[^a-z0-9]+', s) if t]
ALIAS = {'munich': 'munih', 'bayern': 'munih', 'milan': 'milano', 'olimpia': 'milano', 'zvezda': 'zvezda', 'crvena': 'zvezda', 'kaunas': 'zalgiris'}
DROP = {'fc', 'bc', 'kk', 'sk', 'basket', 'basketball', 'istanbul', 'tel', 'aviv', 'athens', 'piraeus', 'belgrade', 'aktor', 'tarfin', 'fuzul', 'mozzart', 'bet', 'rapyd', 'ibi', 'kosner', 'vitoria', 'gasteiz', 'ldlc', 'villeurbanne', 'armani', 'meridianbet', 'the'}
def tkeys(name): return {ALIAS.get(t, t) for t in norm(name) if t not in DROP and len(t) > 2}
def team_score(api_name, file_name):
    a, b = tkeys(api_name), tkeys(file_name)
    return len(a & b) / max(1, min(len(a), len(b)))

def inl(col, r, s, text): return f'<c r="{col}{r}" s="{s}" t="inlineStr"><is><t xml:space="preserve">{escape(str(text))}</t></is></c>'
def num(col, r, s, v): return f'<c r="{col}{r}" s="{s}"><v>{v}</v></c>'

KST = datetime.timezone(datetime.timedelta(hours=9))
def excel_date(iso):  # dosyadaki tarih = maçın UTC günü (14. turla doğrulandı)
    d = datetime.datetime.fromisoformat(iso.replace('Z', '+00:00')).date()
    return (d - datetime.date(1899, 12, 30)).days

played = [g for g in R['games'] if g.get('played') and g.get('teams')]
log = []

# ===================== Fikstür ve Sonuçlar =====================
fx_name = SHEETS['Fikstür ve Sonuçlar']; fx = txt(fx_name); fxr = rows_of(fx)
fx_rows = {r: cells(x) for r, x in fxr.items() if r >= 5}
team_vm = {}  # dosyadaki takım adı → arma resmi (vm)
for r, c in fx_rows.items():
    for nc, ic in (('C', 'D'), ('E', 'F')):
        if c.get(nc) and c.get(ic) and 'vm' in c[ic]['a']: team_vm.setdefault(c[nc]['v'], c[ic]['a']['vm'])
code2name = {}; game2no = {}
for g in played:
    day = excel_date(g['utc'])
    cand = [(r, c) for r, c in fx_rows.items() if c.get('B') and c['B']['v'] and abs(float(c['B']['v']) - day) <= 1]
    best = max(cand, key=lambda rc: team_score(g['home']['name'], rc[1]['C']['v']) + team_score(g['away']['name'], rc[1]['E']['v']), default=None)
    sc = best and team_score(g['home']['name'], best[1]['C']['v']) + team_score(g['away']['name'], best[1]['E']['v'])
    if not best or sc < 1.0: raise SystemExit(f"Fikstürde eşleşmedi: {g['home']['name']} - {g['away']['name']} ({sc})")
    r, c = best
    code2name[g['home']['code']] = c['C']['v']; code2name[g['away']['code']] = c['E']['v']
    game2no[g['code']] = (int(float(c['A']['v'])), r, c['C']['v'], c['E']['v'])
    q = {x['Team']: x for x in g['quarters']}
    qs = list(g['quarters'])
    def per(i):
        x = qs[i]; ks = sorted(k for k in x if k.startswith('Quarter'))
        base = [int(x.get(f'Quarter{n}') or 0) for n in range(1, 5)]
        ot = sum(int(x[k] or 0) for k in ks if int(k[7:]) > 4)
        return base, ot
    (h4, hot), (a4, aot) = per(0), per(1)
    old = fxr[r]
    head = old[:old.index('<c r="G%d"' % r)] if f'<c r="G{r}"' in old else old[:old.index(f'<c r="T{r}"')]
    tail = old[old.index(f'<c r="T{r}"'):].replace(' s="40" ', ' s="6" ')
    mid = num('G', r, 14, g['home']['score']) + num('H', r, 14, g['away']['score'])
    mid += ''.join(num(col, r, 6, v) for col, v in zip('IJKL', h4)) + ''.join(num(col, r, 6, v) for col, v in zip('MNOP', a4))
    mid += num('Q', r, 6, hot) + num('R', r, 6, aot)
    mid += inl('S', r, 16, f"https://live.euroleague.net/api/Boxscore?gamecode={g['code']}&seasoncode={R['season']}")
    fx = fx.replace(old, head + mid + tail)
    log.append(f"Fikstür satır {r} (maç {game2no[g['code']][0]}): {c['C']['v']} {g['home']['score']}-{g['away']['score']} {c['E']['v']}")
put(fx_name, fx)

# ===================== Oyuncu Maç Verisi =====================
pm_name = SHEETS['Oyuncu Maç Verisi']; pm = txt(pm_name)
pmr = rows_of(pm); last = max(pmr)
known = {}      # takım → {anahtar: dosyadaki oyuncu adı}
portrait_vm = {}
done_games = set()
for r, x in pmr.items():
    if r < 5: continue
    c = cells(x)
    t, p = c.get('C', {}).get('v'), c.get('G', {}).get('v')
    if not t or not p: continue
    known.setdefault(t, {})[' '.join(sorted(norm(p)))] = p
    if 'H' in c and 'vm' in c['H']['a']: portrait_vm.setdefault(f'{t} · {p}', c['H']['a']['vm'])
    if 'D' in c and 'vm' in c['D']['a']: team_vm.setdefault(t, c['D']['a']['vm'])
    if c.get('A', {}).get('v'): done_games.add(int(float(c['A']['v'])))

def file_name(team, api):  # "WALKER IV, LONNIE" → dosyadaki yazım ya da "Lonnie Walker IV"
    k = ' '.join(sorted(norm(api)))
    if k in known.get(team, {}): return known[team][k]
    toks = set(norm(api))
    for kk, v in known.get(team, {}).items():   # kısmi eşleşme (ör. ikinci soyadı eksik)
        if len(toks & set(kk.split())) >= 2: return v
    last_, _, first = api.partition(',')
    ln, fn = norm(last_), norm(first)
    # kısaltılmış ad (Nate/Nathan, Nikos/Nikolaos, Zach/Zacharie): soyadı aynı, ilk ad aynı harflerle başlıyor
    cands = [v for kk, v in known.get(team, {}).items() if ln and set(ln) <= set(kk.split())
             and fn and any(t != ln[0] and (t.startswith(fn[0][:3]) or fn[0].startswith(t[:3])) for t in kk.split())]
    if len(cands) == 1: return cands[0]
    nm = (first.strip() + ' ' + last_.strip()).strip()
    return ' '.join(w.capitalize() if not re.fullmatch(r'[IVX]+', w) else w for w in nm.split())

def mins(m):
    if not m or m == 'DNP': return None
    mm, ss = m.split(':'); return int(mm) + (1 if int(ss) >= 30 else 0)

new_rows = []; r = last
for g in played:
    no, _, hname, aname = game2no[g['code']]
    if no in done_games: log.append(f'Maç {no} zaten işlenmiş, atlandı'); continue
    day = excel_date(g['utc'])
    for ti, t in enumerate(g['teams']):
        team, opp = (hname, aname) if ti == 0 else (aname, hname)
        ps = [p for p in t['p'] if mins(p[3]) is not None]
        ps.sort(key=lambda p: norm(p[1])[0] if norm(p[1]) else '')
        for p in ps:
            r += 1; name = file_name(team, p[1]); key = f'{team} · {name}'
            cv = lambda col, ref: (f' vm="{team_vm[ref]}"' if ref in team_vm else '')
            fimg = lambda col, ref_expr: f"IFERROR(IF(ISBLANK(INDEX('Görsel Dizini'!$B$2:$B$564,MATCH({ref_expr},'Görsel Dizini'!$A$2:$A$564,0))),\"\",INDEX('Görsel Dizini'!$B$2:$B$564,MATCH({ref_expr},'Görsel Dizini'!$A$2:$A$564,0))),\"\")"
            gimg = lambda ref_expr: f"IF(ISBLANK(INDEX('Görsel Dizini'!$B$2:$B$564,IFERROR(MATCH({ref_expr},'Görsel Dizini'!$A$2:$A$564,0),1))),\"\",INDEX('Görsel Dizini'!$B$2:$B$564,IFERROR(MATCH({ref_expr},'Görsel Dizini'!$A$2:$A$564,0),1)))"
            vm_t, vm_o, vm_p = team_vm.get(team), team_vm.get(opp), portrait_vm.get(key)
            V = lambda vm: f' vm="{vm}"' if vm else ''
            f = lambda col, s, vm, formula: f'<c r="{col}{r}" s="{s}" t="e"{V(vm)}><f>{escape(formula)}</f><v>#VALUE!</v></c>'
            row = [num('A', r, 6, no), num('B', r, 15, day), inl('C', r, 25, team), f('D', 6, vm_t, fimg('D', f'C{r}')),
                   inl('E', r, 25, opp), f('F', 6, vm_o, fimg('F', f'E{r}')), inl('G', r, 25, name),
                   f('H', 6, vm_p, fimg('H', f'C{r}&" · "&G{r}')), num('I', r, 6, int(p[2])), num('J', r, 6, mins(p[3])), num('K', r, 14, p[4]),
                   num('L', r, 6, p[5]), num('M', r, 6, p[6]), num('N', r, 6, p[7]), num('O', r, 6, p[8]), num('P', r, 6, p[9]), num('Q', r, 6, p[10]),
                   num('R', r, 6, p[13]), num('S', r, 6, p[14]), num('T', r, 6, p[15]), num('U', r, 6, p[16]), num('V', r, 6, p[17]), num('W', r, 14, p[21]),
                   inl('X', r, 16, key),
                   f('Y', 16, vm_t, gimg(f"'Oyuncu Maç Verisi'!$C${r}")), f('Z', 16, vm_o, gimg(f"'Oyuncu Maç Verisi'!$E${r}")),
                   f('AA', 16, vm_p, gimg(f"'Oyuncu Maç Verisi'!$C${r}&\" · \"&'Oyuncu Maç Verisi'!$G${r}"))]
            new_rows.append(f'<row r="{r}" spans="1:27" ht="31.05" customHeight="1">' + ''.join(row) + '</row>')
    log.append(f'Maç {no}: {hname} - {aname} oyuncu satırları eklendi')
if new_rows:
    pm = pm.replace('</sheetData>', ''.join(new_rows) + '</sheetData>', 1)
    pm = re.sub(r'<dimension ref="A1:AA\d+"/>', f'<dimension ref="A1:AA{r}"/>', pm)
    pm = re.sub(r'<autoFilter ref="A4:AA\d+"', f'<autoFilter ref="A4:AA{r}"', pm)
    wbx = re.sub(r"('Oyuncu Maç Verisi'!\$A\$4:\$X\$)\d+", lambda m: m.group(1) + str(r), wbx)
put(pm_name, pm)
log.append(f'Oyuncu Maç Verisi: {len(new_rows)} satır eklendi (son satır {r})')

# ===================== Puan Durumu =====================
st = R.get('standings') and R['standings'].get('teams')
if st:
    pd_name = SHEETS['Puan Durumu']; pdx = txt(pd_name); pdr = rows_of(pdx)
    def api2file(club):
        if club['code'] in code2name: return code2name[club['code']]
        return max(team_vm, key=lambda n: team_score(club['name'], n))
    for i, t in enumerate(sorted(st, key=lambda t: t['position'])):
        rr = 5 + i
        if rr not in pdr: break
        name = api2file(t['club']); vm = team_vm.get(name)
        V = f' vm="{vm}"' if vm else ''
        g, w, l = t['gamesPlayed'], t['gamesWon'], t['gamesLost']
        img = lambda expr: f"IFERROR(IF(ISBLANK(INDEX('Görsel Dizini'!$B$2:$B$564,MATCH({expr},'Görsel Dizini'!$A$2:$A$564,0))),\"\",INDEX('Görsel Dizini'!$B$2:$B$564,MATCH({expr},'Görsel Dizini'!$A$2:$A$564,0))),\"\")"
        img2 = f"IF(ISBLANK(INDEX('Görsel Dizini'!$B$2:$B$564,IFERROR(MATCH('Puan Durumu'!$B${rr},'Görsel Dizini'!$A$2:$A$564,0),1))),\"\",INDEX('Görsel Dizini'!$B$2:$B$564,IFERROR(MATCH('Puan Durumu'!$B${rr},'Görsel Dizini'!$A$2:$A$564,0),1)))"
        old = pdr[rr]; head = re.match(r'<row [^>]*>', old).group(0)
        body = (num('A', rr, 3, t['position']) + inl('B', rr, 41, name) + f'<c r="C{rr}" s="41" t="e"{V}><f>{escape(img(f"B{rr}"))}</f><v>#VALUE!</v></c>'
                + num('D', rr, 3, g) + num('E', rr, 3, w) + num('F', rr, 3, l) + num('G', rr, 5, w / g if g else 0)
                + num('H', rr, 3, t['pointsFor']) + num('I', rr, 3, t['pointsAgainst']) + num('J', rr, 3, t['pointsFor'] - t['pointsAgainst'])
                + f'<c r="K{rr}" s="3" t="e"{V}><f>{escape(img2)}</f><v>#VALUE!</v></c>')
        pdx = pdx.replace(old, head + body + '</row>')
    tr_months = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
    lastday = max(datetime.datetime.fromisoformat(g['utc'].replace('Z', '+00:00')) for g in played)
    sub = f"{lastday.day} {tr_months[lastday.month - 1]} {lastday.year} tarihli resmî tablo · {R['round']}. tur sonu · EuroLeague resmî servisi"
    pdx = re.sub(r'<c r="A2" s="145" t="s"><v>\d+</v></c>', inl('A', 2, 145, sub), pdx, count=1)
    put(pd_name, pdx)
    log.append('Puan Durumu: ' + sub)

# ===================== Ana Sayfa alt başlığı =====================
hs_name = SHEETS.get('Ana Sayfa')
if hs_name:
    hx = txt(hs_name)
    m = re.search(r'<c r="A2" s="(\d+)" t="s"><v>(\d+)</v></c>', hx)
    if m:
        old = sst(int(m.group(2)))
        total = sum(1 for rr, c in rows_of(txt(fx_name)).items() if rr >= 5 and re.search(rf'<c r="G{rr}" s="14"><v>', c))
        new = re.sub(r'\d+ tamamlanan maç', f'{total} tamamlanan maç', old)
        new = re.sub(r'\d+\. hafta sonu', f"{R['round']}. hafta sonu", new)
        hx = hx.replace(m.group(0), inl('A', 2, m.group(1), new)); put(hs_name, hx)
        log.append('Ana Sayfa: ' + new)

# ===================== Sabit aralıklı formüller =====================
for name, path in SHEETS.items():
    if path == pm_name: continue
    s = txt(path)
    s2 = re.sub(r"('Oyuncu Maç Verisi'!\$[A-Z]+\$5:\$[A-Z]+\$)3152\b", r'\g<1>10000', s)
    if s2 != s: put(path, s2); log.append(f'{name}: sabit aralıklar 10000. satıra genişletildi ({len(re.findall(chr(36)+"3152", s)) - len(re.findall(chr(36)+"3152", s2))})')

# ===================== Açılışta tam yeniden hesaplama =====================
if 'fullCalcOnLoad' not in wbx: wbx = re.sub(r'<calcPr ', '<calcPr fullCalcOnLoad="1" ', wbx, count=1)
put('xl/workbook.xml', wbx)

with zipfile.ZipFile(DST, 'w', zipfile.ZIP_DEFLATED) as z:
    for info in zin.infolist(): z.writestr(info, files[info.filename])
print('\n'.join(log))
