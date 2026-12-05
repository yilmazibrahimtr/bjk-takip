"""Beşiktaş Fuzul takım dosyasına bir EuroLeague maçını işler (yalnızca XML yamalanır;
hücre içi resimler, tablolar, pivotlar ve grafikler korunur).

Kullanım:
  python3 fuzul_takim.py GIRIS.xlsx kaynak/euroleague/E2026-tur-15.json CIKIS.xlsx

Şu an iç saha EuroLeague maçı için doğrulandı (BSL ve deplasman düzeni ayrıca kontrol edilmeli).
"""
import json, re, sys, unicodedata, zipfile, html, datetime
from xml.sax.saxutils import escape

SRC, ROUND_JSON, DST = sys.argv[1:4]
R = json.load(open(ROUND_JSON, encoding='utf8'))
G = next(g for g in R['games'] if 'besiktas' in g['home']['name'].lower() or 'besiktas' in g['away']['name'].lower())
HOME = 'besiktas' in G['home']['name'].lower()
if not HOME: raise SystemExit('Deplasman maçı düzeni henüz doğrulanmadı')
BJK, OPP = (G['teams'][0], G['teams'][1]) if HOME else (G['teams'][1], G['teams'][0])
OPP_NAME = G['away']['name'] if HOME else G['home']['name']

zin = zipfile.ZipFile(SRC)
F = {n: zin.read(n) for n in zin.namelist()}
T = lambda n: F[n].decode('utf8')
def put(n, s): F[n] = s.encode('utf8')
wb = T('xl/workbook.xml')
rels = {a['Id']: 'xl/' + a['Target'] for a in (dict(re.findall(r'(\w+)="([^"]*)"', m)) for m in re.findall(r'<Relationship [^>]*>', T('xl/_rels/workbook.xml.rels')))}
SH = {n: rels[r] for n, r in re.findall(r'<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"', wb)}
SST = [html.unescape(''.join(re.findall(r'<t[^>]*>([^<]*)</t>', x))) for x in re.findall(r'<si>(.*?)</si>', T('xl/sharedStrings.xml'), flags=re.S)]
log = []

def row(xml, r):
    m = re.search(rf'<row [^>]*r="{r}"[^>]*?(?:/>|>.*?</row>)', xml, flags=re.S); return m.group(0) if m else None
def cell(rowxml, col):
    m = re.search(rf'<c r="{col}\d+"(?:[^>]*?/>|[^>]*>.*?</c>)', rowxml, flags=re.S); return m.group(0) if m else None
def val(c):
    v = re.search(r'<v>([^<]*)</v>', c or ''); v = v.group(1) if v else None
    if c and 't="s"' in c and v is not None: return SST[int(v)]
    if c and 'inlineStr' in c: return html.unescape(''.join(re.findall(r'<t[^>]*>([^<]*)</t>', c)))
    return v
def style(c): m = re.search(r' s="(\d+)"', c or ''); return m.group(1) if m else '0'
def S(col, r, s, text): return f'<c r="{col}{r}" s="{s}" t="inlineStr"><is><t xml:space="preserve">{escape(str(text))}</t></is></c>'
def N(col, r, s, v): return f'<c r="{col}{r}" s="{s}"><v>{v}</v></c>'
def IMG(col, r, s, vm): return f'<c r="{col}{r}" s="{s}" t="e" vm="{vm}"><v>#VALUE!</v></c>'
def renum(x, a, b): return re.sub(rf'(<c r="[A-Z]+){a}"', rf'\g<1>{b}"', x).replace(f'r="{a}"', f'r="{b}"', 1)
def norm(s): return [t for t in re.split(r'[^a-z0-9]+', unicodedata.normalize('NFD', str(s or '')).encode('ascii', 'ignore').decode().lower()) if t]

day = (datetime.datetime.fromisoformat(G['utc'].replace('Z', '+00:00')).astimezone(datetime.timezone(datetime.timedelta(hours=3))).date() - datetime.date(1899, 12, 30)).days
COMP = 'EuroLeague'; STAGE = f"Regular Season Round {R['round']}"
tot = lambda t: t['tot']
def players(t): return [p for p in t['p'] if p[3] and p[3] != 'DNP']
def leader(t, i):  # i: API sütun indeksi; eşitlikte PIR, sonra dakika
    best = max(players(t), key=lambda p: (p[i], p[21], p[3]))
    last, _, first = best[1].partition(',')
    nm = ' '.join(w if re.fullmatch(r'[IVX]+', w) else '-'.join(x.capitalize() for x in w.split('-')) for w in (first.strip() + ' ' + last.strip()).split())
    return nm.replace('Dejulius', 'DeJulius').replace('Daquan', 'DaQuan'), best[i]
LEAD = {k: (leader(BJK, i), leader(OPP, i)) for k, i in (('pts', 4), ('reb', 13), ('ast', 14), ('pir', 21))}

# --- rakip logosu: Puan Durumu'ndaki takım satırının resmi
pdx = T(SH['Puan Durumu'])
pd_rows = {int(r): x for r, x in re.findall(r'<row [^>]*r="(\d+)"[^>]*>(.*?)</row>', pdx, flags=re.S)}
el_rows = list(range(7, 27))
team_vm = {val(cell(pd_rows[r], 'D')): re.search(r'vm="(\d+)"', cell(pd_rows[r], 'C')).group(1) for r in el_rows}
def match_team(api):
    a = {t for t in norm(api) if len(t) > 3} - {'basket', 'basketball', 'istanbul', 'athens', 'aktor', 'fuzul'}
    sc = {n: len(a & set(norm(n))) for n in team_vm}
    best = max(sc, key=sc.get)
    if sc[best] == 0: raise SystemExit(f'Takım eşleşmedi: {api}')
    return best
OPP_VM = team_vm[match_team(OPP_NAME)]

# ===================== MAÇ SONUÇLARI =====================
ms = T(SH['MAÇ SONUÇLARI'])
nums = [int(float(val(cell(row(ms, r), 'A')) or 0)) for r in range(2, 400, 2) if row(ms, r) and (val(cell(row(ms, r), 'A')) or '').strip()]
GAME_NO = max(nums) + 1
r1 = 2 * GAME_NO; r2 = r1 + 1; t1, t2 = row(ms, r1 - 2), row(ms, r1 - 1)
if val(cell(row(ms, r1), 'A')): raise SystemExit('MAÇ SONUÇLARI hedef satırı dolu')
sc = f"{G['home']['score']}-{G['away']['score']}"
a = renum(t1, r1 - 2, r1); b = renum(t2, r1 - 1, r2)
def setc(x, col, new):
    old = cell(x, col); return x.replace(old, new) if old else x
st = lambda x, col: style(cell(x, col))
a = setc(a, 'A', N('A', r1, st(a, 'A'), GAME_NO)); a = setc(a, 'B', N('B', r1, st(a, 'B'), day))
a = setc(a, 'E', S('E', r1, st(a, 'E'), 'Regular Season')); a = setc(a, 'F', N('F', r1, st(a, 'F'), R['round']))
a = setc(a, 'I', S('I', r1, st(a, 'I'), sc)); a = setc(a, 'J', S('J', r1, st(a, 'J'), OPP_NAME)); a = setc(a, 'K', IMG('K', r1, st(a, 'K'), OPP_VM))
for x_i, (rr, side) in enumerate(((r1, 0), (r2, 1))):
    x = a if side == 0 else b
    for (nc, vc), k in zip((('L', 'M'), ('N', 'O'), ('P', 'Q'), ('R', 'S')), ('pts', 'reb', 'ast', 'pir')):
        nm, v = LEAD[k][side]
        x = setc(x, nc, S(nc, rr, st(x, nc), nm)); x = setc(x, vc, N(vc, rr, st(x, vc), v))
    if side == 0: a = x
    else: b = x
ms = ms.replace(row(ms, r1), a, 1).replace(row(ms, r2), b, 1)
put(SH['MAÇ SONUÇLARI'], ms)
log.append(f'MAÇ SONUÇLARI: maç {GAME_NO} satır {r1}-{r2}: Beşiktaş {sc} {OPP_NAME}')

# ===================== MAÇ BAZINDA =====================
mb = T(SH['MAÇ BAZINDA']); rb = GAME_NO + 1; tb = row(mb, rb - 1)
tt = tot(BJK)
x = renum(tb, rb - 1, rb).replace(f"'MAÇ SONUÇLARI'!H{r1-2}", f"'MAÇ SONUÇLARI'!H{r1}").replace(f"'MAÇ SONUÇLARI'!I{r1-2}", f"'MAÇ SONUÇLARI'!I{r1}")
x = re.sub(r'(<c r="[CD]\d+" s="\d+"><f>.*?</f>)<v>[^<]*</v>', r'\1', x)
x = setc(x, 'A', S('A', rb, '35', COMP)); x = setc(x, 'B', S('B', rb, '35', OPP_NAME))
for col, k in zip('EFGHIJKLMNOPQR', ('FieldGoalsMade2', 'FieldGoalsAttempted2', 'FieldGoalsMade3', 'FieldGoalsAttempted3', 'FreeThrowsMade', 'FreeThrowsAttempted',
                                     'OffensiveRebounds', 'DefensiveRebounds', 'TotalRebounds', 'Assistances', 'Steals', 'Turnovers', 'BlocksFavour', 'Valuation')):
    x = setc(x, col, N(col, rb, '35', tt[k]))
x = setc(x, 'S', cell(row(mb, rb), 'S'))  # satırdaki paylaşılan Sonuç formülü korunur
mb = mb.replace(row(mb, rb), x, 1); put(SH['MAÇ BAZINDA'], mb)
log.append(f'MAÇ BAZINDA: satır {rb}')

# ===================== Maç Kartı =====================
mk = T(SH['Maç Kartı']); last = int(re.search(r'\$B\$54:\$B\$(\d+)', mk).group(1)); rk = last + 1
if row(mk, rk): raise SystemExit('Maç Kartı hedef satırı dolu')
x = renum(row(mk, last), last, rk)
x = re.sub(rf"('MAÇ SONUÇLARI'!\$[A-Z]+\$){r1-2}\b", rf'\g<1>{r1}', x)
x = re.sub(r'(<c r="[A-Z]+\d+"[^>]*>)(<f[^>]*?(?:/>|>[^<]*</f>))<v>[^<]*</v>', r'\1\2', x)
x = re.sub(r' t="(str|e)"(?=[^>]*><f)', '', x)
x = setc(x, 'B', N('B', rk, style(cell(x, 'B')), GAME_NO))
q = G['quarters']; qb, qo = (q[0], q[1]) if HOME else (q[1], q[0])
def ot(qq): return sum(int(v or 0) for k, v in qq.items() if k.startswith('Quarter') and int(k[7:]) > 4)
vals = [qb.get(f'Quarter{i}', 0) for i in range(1, 5)] + [ot(qb)] + [qo.get(f'Quarter{i}', 0) for i in range(1, 5)] + [ot(qo)]
cols = ['AC', 'AD', 'AE', 'AF', 'AG', 'AH', 'AI', 'AJ', 'AK', 'AL']
def side(t):
    o = tot(t); fgm = o['FieldGoalsMade2'] + o['FieldGoalsMade3']; fga = o['FieldGoalsAttempted2'] + o['FieldGoalsAttempted3']
    return [o['Points'], fgm, fga, o['FieldGoalsMade2'], o['FieldGoalsAttempted2'], o['FieldGoalsMade3'], o['FieldGoalsAttempted3'], o['FreeThrowsMade'], o['FreeThrowsAttempted'],
            o['OffensiveRebounds'], o['DefensiveRebounds'], o['TotalRebounds'], o['Assistances'], o['Steals'], o['Turnovers'], o['BlocksFavour'], o['FoulsCommited'], o['Valuation']]
def colseq(a, n):
    def c2n(c):
        k = 0
        for ch in c: k = k * 26 + ord(ch) - 64
        return k
    def n2c(k):
        s = ''
        while k: k, m = divmod(k - 1, 26); s = chr(65 + m) + s
        return s
    return [n2c(c2n(a) + i) for i in range(n)]
cols += colseq('BC', 36); vals += side(BJK) + side(OPP)
for c, v in zip(cols, vals): x = setc(x, c, N(c, rk, style(cell(x, c)), v))
lc = colseq('CM', 16); lv = []
for side_i in (0, 1):
    for k in ('pts', 'reb', 'ast', 'pir'): lv += list(LEAD[k][side_i])
for c, v in zip(lc, lv): x = setc(x, c, (S if isinstance(v, str) else N)(c, rk, style(cell(x, c)), v))
mk = mk.replace('</sheetData>', x + '</sheetData>', 1)
mk = re.sub(rf'(<f t="shared" ref="[A-Z]+54:[A-Z]+){last}"', rf'\g<1>{rk}"', mk)
mk = re.sub(rf'(\$54:\$[A-Z]+\$){last}\b', rf'\g<1>{rk}', mk)
mk = re.sub(r'(<dimension ref="[A-Z]+\d+:[A-Z]+)\d+', rf'\g<1>{rk}', mk)
mk = mk.replace(f'1 ile {last - 53} arasında', f'1 ile {rk - 53} arasında')
put(SH['Maç Kartı'], mk)
se = T(SH['Sezonun Enleri']); n0 = len(re.findall(rf"'Maç Kartı'!\$[A-Z]+\$54:\$[A-Z]+\${last}\b", se))
se = re.sub(rf"('Maç Kartı'!\$[A-Z]+\$54:\$[A-Z]+\$){last}\b", rf'\g<1>{rk}', se); put(SH['Sezonun Enleri'], se)
log.append(f'Maç Kartı: satır {rk}; aralıklar {last}→{rk} (Sezonun Enleri {n0} formül)')

# ===================== Oyuncu sayfaları =====================
by_name = {}
for p in BJK['p']: by_name[frozenset(norm(p[1]))] = p
tables = {}
for n in F:
    if n.startswith('xl/tables/table'):
        m = re.search(r'name="PlayerStats_([^"]+)"[^>]*ref="O1:AN(\d+)"', T(n))
        if m: tables[m.group(1)] = (n, int(m.group(2)))
for name, path in SH.items():
    if not re.search(r'<tableParts', T(path)) or name not in [k for k in SH][16:31]: continue
    key = re.sub(r'[^A-Za-z0-9]+', '_', unicodedata.normalize('NFD', name).encode('ascii', 'ignore').decode()).strip('_')
    tpath, tend = tables[key]
    s = T(path); rr = tend + 1; prev = row(s, tend); cur = row(s, rr)
    if val(cell(cur, 'O')): raise SystemExit(f'{name}: satır {rr} dolu')
    p = next((v for k, v in by_name.items() if k == frozenset(norm(name)) or (len(k & frozenset(norm(name))) >= 2)), None)
    dnp = p is None or not p[3] or p[3] == 'DNP'
    new = cur
    def sty(c): return style(cell(prev, c))
    parts = {'O': N('O', rr, sty('O'), GAME_NO), 'P': IMG('P', rr, sty('P'), 1), 'Q': S('Q', rr, sty('Q'), STAGE),
             'R': S('R', rr, sty('R'), 'İç Saha' if HOME else 'Deplasman'), 'S': IMG('S', rr, sty('S'), OPP_VM), 'T': S('T', rr, sty('T'), OPP_NAME)}
    stat_cols = ['U', 'V', 'W', 'X', 'Y', 'Z', 'AA', 'AB', 'AC', 'AD', 'AE', 'AF', 'AG', 'AH', 'AI', 'AJ', 'AK', 'AL', 'AM', 'AN']
    if dnp:
        for c in stat_cols: parts[c] = S(c, rr, sty(c), 'DNP')
    else:
        parts['U'] = S('U', rr, sty('U'), p[3]); parts['V'] = S('V', rr, sty('V'), 'Y' if int(p[2]) else 'N')
        for c, i in zip(stat_cols[2:], (4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21)): parts[c] = N(c, rr, sty(c), p[i])
    for c, xml in parts.items(): new = setc(new, c, xml)
    s = s.replace(cur, new, 1); put(path, s)
    tx = T(tpath).replace(f'ref="O1:AN{tend}"', f'ref="O1:AN{rr}"'); put(tpath, tx)
    log.append(f"{name}: {'DNP' if dnp else p[3] + ' dk, ' + str(p[4]) + ' sayı, PIR ' + str(p[21])}")

# ===================== Puan Durumu (EuroLeague) =====================
st = sorted(R['standings']['teams'], key=lambda t: t['position'])
used = {}
for t in st: used[t['club']['code']] = match_team(t['club']['name'])
if len(set(used.values())) != 20: raise SystemExit('Puan durumu eşleşmesi tekil değil: ' + str(used))
for i, t in enumerate(st):
    r = 7 + i; old = pd_rows[r]; nm = used[t['club']['code']]; x = old
    for col, v in (('B', t['position']), ('E', t['gamesPlayed']), ('F', t['gamesWon']), ('G', t['gamesLost']), ('I', t['pointsFor']), ('J', t['pointsAgainst'])):
        x = x.replace(cell(x, col), N(col, r, style(cell(x, col)), v))
    x = x.replace(cell(x, 'C'), IMG('C', r, style(cell(x, 'C')), team_vm[nm]))
    x = x.replace(cell(x, 'D'), S('D', r, style(cell(x, 'D')), nm))
    x = re.sub(r'(<c r="[HKL]\d+"[^>]*>)(<f[^>]*?(?:/>|>[^<]*</f>))<v>[^<]*</v>', r'\1\2', x)
    pdx = pdx.replace(f'>{old}</row>', f'>{x}</row>', 1)
put(SH['Puan Durumu'], pdx)
log.append('Puan Durumu: EuroLeague 15. tur sonu resmî tablo')

# ===================== Fikstür: oynanan maç kalan listeden çıkar =====================
fx = T(SH['Fikstür'])
fr = {int(r): m for r, m in ((m.group(1), m.group(0)) for m in re.finditer(r'<row [^>]*r="(\d+)"[^>]*>.*?</row>', fx, flags=re.S))}
cand = [r for r in range(14, 59) if r in fr and val(cell(fr[r], 'F')) == COMP and abs(float(val(cell(fr[r], 'C')) or 0) - day) <= 1 and match_team(OPP_NAME) in (val(cell(fr[r], 'I')) or '')]
if cand:
    r0 = cand[0]; COLS = list('BCDEFGHIJKL'); rows_ = sorted(r for r in fr if r0 <= r <= 58)
    newx = {r: fr[r] for r in rows_}
    for r in rows_:
        src = fr.get(r + 1) if r < 58 else None
        x = newx[r]
        for c in COLS:
            old = cell(x, c); s_ = style(old)
            if src is not None and cell(src, c):
                sc_ = cell(src, c); repl = re.sub(rf'<c r="{c}\d+" s="\d+"', f'<c r="{c}{r}" s="{s_}"', sc_, count=1)
            else:
                repl = f'<c r="{c}{r}" s="{s_}"/>'
            x = x.replace(old, repl, 1) if old else x
        newx[r] = x
    for r in rows_: fx = fx.replace(fr[r], newx[r], 1)
    put(SH['Fikstür'], fx); log.append(f'Fikstür: oynanan maç (satır {r0}) kalan maçlardan çıkarıldı')

# ===================== Grafik aralıkları ve metinler =====================
n_games = GAME_NO
for n in [n for n in F if n.startswith('xl/charts/chart') and n.endswith('.xml')]:
    s = T(n); s2 = re.sub(r"('Savunma Analizi'!\$[A-Z]+\$47:\$[A-Z]+\$)(\d+)", lambda m: m.group(1) + str(46 + n_games), s)
    if s2 != s: put(n, s2); log.append(f'{n}: Savunma Analizi aralığı {n_games} maça genişletildi')
sx = T('xl/sharedStrings.xml')
sx = re.sub(r'Maç grafikleri ilk \d+ maçı', f'Maç grafikleri ilk {n_games} maçı', sx)
gun = datetime.date(1899, 12, 30) + datetime.timedelta(days=day)
sx = re.sub(r'EuroLeague \d+\. hafta ve BSL (\d+)\. hafta sonrası, [\d.]+\.', lambda m: f"EuroLeague {R['round']}. hafta ve BSL {m.group(1)}. hafta sonrası, {gun.day:02d}.{gun.month:02d}.{gun.year}.", sx)
put('xl/sharedStrings.xml', sx)
if 'fullCalcOnLoad' not in wb: wb = wb.replace('<calcPr ', '<calcPr fullCalcOnLoad="1" ', 1)
put('xl/workbook.xml', wb)

with zipfile.ZipFile(DST, 'w', zipfile.ZIP_DEFLATED) as z:
    for info in zin.infolist(): z.writestr(info, F[info.filename])
print('\n'.join(log))
