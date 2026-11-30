import re, json, sys
NUM = r'-?[\d,]*\.?\d+'
trip = re.compile(r'^(?P<pre>.*?)\s+(?P<q>' + NUM + r')\s+(?P<r>' + NUM + r')\s+(?P<a>' + NUM + r')(?:\s+(?P<f>[A-Z]))?\s*[`₹]?\s*$')
codeRx = re.compile(r'^(\d{4}|\d{1,2}\.\d+[A-Z]?(?:\.[A-Z]?\d+[A-Z]?)*(?:\([a-z]\))?|[A-Z]{1,3}\d{2,4})\s{2,}(.*)$')
headRx = re.compile(r'^(\d+\.\d+[A-Z]?(?:\.[A-Z]?\d+[A-Z]?)*(?:\([a-z]\))?)\s{2,}\S|^(\d+\.\d+[A-Z]?(?:\.[A-Z]?\d+[A-Z]?){2,})\s+[A-Za-z0-9(]')
addRx = re.compile(r'^\s+Add\s+(.*?)\s{2,}(' + NUM + r')\s*$')
totRx = re.compile(r'^\s+TOTAL\s+(' + NUM + r')\s*([WXYZ])?\s*$', re.I)
costRx = re.compile(r'^\s+Cost (?:of|for)\s+(.*?)\s{2,}(' + NUM + r')\s*$', re.I)
sayRx = re.compile(r'^\s+Say\s+(' + NUM + r')\s*$')
SEC = {'MATERIAL': 'M', 'MATERIALS': 'M', 'LABOUR': 'L', 'MACHINERY': 'P', 'CARRIAGE': 'C', 'T&P': 'T', 'HIRE': 'T'}
UNITS = ['1000 Nos', '100 Nos', '10 Nos', '10 cudm', '100 nos', '1000 nos', '10 nos', 'cudm', 'cum', 'sqm', 'metre', 'day', 'kg', 'kilogram', 'gram', 'quintal', 'tonne', 'litre', 'L.S.', 'each', 'Nos', 'nos', 'set', 'pair', 'bag', 'hour', 'km', 'sqm of door', 'RM', 'kl', 'per', 'No.', 'no.', 'rmt', 'tonne-km']
def f(x): return float(x.replace(',', ''))
def splitUnit(pre):
    p = pre.rstrip()
    for u in sorted(UNITS, key=len, reverse=True):
        m = re.search(r'(?:^|\s{2,}|\s)' + re.escape(u) + r'$', p)
        if m: return p[:m.start()].strip(), u
    t = p.split()
    if len(t) >= 2 and re.search(r'\s{2,}' + re.escape(t[-1]) + '$', p): return p[:p.rfind(t[-1])].strip(), t[-1]
    return p.strip(), ''
items = {}
for fn in sys.argv[1:]:
    LS = [x.rstrip('\n').replace('\x0c', '') for x in open(fn, encoding='utf-8', errors='ignore')]
    LS = [x for x in LS if x.strip() and not re.match(r'^\s*\d+\s+SUB HEAD|^SUB HEAD|^\s*SUB HEAD', x) and not re.match(r'^\s*\d{1,4}\s*$', x)]
    cur = None; pend = None; ptxt = []; sec = 'M'; unitCarry = ''; costPend = None; txtbuf = []
    for li, line in enumerate(LS):
        if re.match(r'^ {1,2}\d', line): line = line.lstrip(' ')
        if re.match(r'^Code\s+Description', line): continue
        h = headRx.match(line)
        between = cur is None or items[cur]['say'] is not None or (not items[cur]['L'] and not items[cur]['A'])
        if h and not trip.match(line):
            nxt = ' '.join(LS[li + 1:li + 14])
            if (between or re.search(r'Details of cost|Code\s+Description', nxt)) and not re.search(r'Rate as per|Same as', line, re.I) and not re.match(r'^\d+\.\d+.*\s{3,}' + NUM + r'\s*$', line):
                c = h.group(1) or h.group(2)
                if cur and cur in items and not items[cur]['L'] and items[cur]['say'] is None: del items[cur]
                if c in items and items[c].get('say'): c = c + '#2'
                items[c] = {'L': [], 'A': [], 'say': None, 'basis': None, 'bu': '', 'tot': [], 'src': fn.split('/')[-1], 'line': li}
                cur = c; pend = None; ptxt = []; sec = 'M'; unitCarry = ''; continue
        if cur is None: continue
        it = items[cur]
        if it['say'] is not None: continue
        s = line.strip()
        if s.upper() in SEC: sec = SEC[s.upper()]; continue
        m = re.match(r'^Details? of (?:cost for\s+)?(.*)$', s, re.I)
        if m: it['bu'] = m.group(1).strip(); continue
        m = sayRx.match(line)
        if m: it['say'] = f(m.group(1)); continue
        m = totRx.match(line)
        if m: it['tot'].append(f(m.group(1))); continue
        am = re.match(r'^\s+(.*?)\s{3,}(' + NUM + r')\s*$', line)
        if am and not trip.match(line) and not it['tot'] and not re.match(r'^\s+(TOTAL|Cost|Say)\b', line, re.I) and it['L']:
            dtxt = ' '.join(txtbuf + [am.group(1).strip()]).strip()
            it['L'].append(['', re.sub(r'\s+', ' ', dtxt), None, None, '', None, f(am.group(2)), sec, ''])
            txtbuf = []; pend = None; ptxt = []; continue
        m = addRx.match(line)
        if m:
            lab = m.group(1); amt = f(m.group(2)); pm = re.search(r'(\d+(?:\.\d+)?)\s*%', lab); fm = re.search(r'factor\s*(\d*\.\d+)', lab)
            pct = float(fm.group(1)) * 100 if fm else (float(pm.group(1)) if pm else None)
            ex = re.search(r'on\s*[“"]\s*[WXYZ]\s*-\s*([A-Z])', lab)
            name = 'Water charges' if re.search(r'water', lab, re.I) else ('GST (multiplying factor ' + fm.group(1) + ')') if fm else 'CPOH' if re.search(r'CPOH|profit', lab, re.I) else 'Labour cess' if re.search(r'cess', lab, re.I) else re.sub(r'\s+on\s*[“"].*$', '', lab).strip()
            it['A'].append([pct, name, 0, amt, ex.group(1) if ex else ''] if pct is not None else [None, lab.strip(), 1, amt, '']); continue
        if re.match(r'^\s+Cost (?:of|for)\s', line) and not re.search(NUM + r'\s*$', line.strip()[-14:] if False else line):
            costPend = line.strip(); continue
        if costPend:
            mm = re.match(r'^\s+(.*?)\s{2,}(' + NUM + r')\s*$', line)
            if mm: line = '         ' + costPend + ' ' + mm.group(1) + '    ' + mm.group(2)
            costPend = None
        m = costRx.match(line)
        if m:
            q = m.group(1).strip().rstrip('.')
            bm = re.match(r'^([\d.,]+)', q)
            if it['basis'] is None: it['basis'] = (f(bm.group(1)) if bm else 1.0, q, f(m.group(2)))
            continue
        m = trip.match(line)
        if m:
            pre = m.group('pre'); cm = codeRx.match(pre)
            code = cm.group(1) if cm else (pend or '')
            body = cm.group(2) if cm else pre
            desc, unit = splitUnit(body)
            if unitCarry and unit and not unit[0].isdigit(): unit = unitCarry + ' ' + unit
            dtxt = ' '.join(ptxt + [desc]).strip()
            it['L'].append([code, re.sub(r'\s+', ' ', dtxt), f(m.group('r')), None, unit, f(m.group('q')), f(m.group('a')), sec, m.group('f') or ''])
            pend = None; ptxt = []; unitCarry = ''; txtbuf = []; continue
        cm = codeRx.match(line)
        if cm and not line.startswith(' '):
            pend = cm.group(1); txt = cm.group(2).strip()
            um = re.search(r'\s{2,}(10|100|1000)$', txt)
            if um: unitCarry = um.group(1); txt = txt[:um.start()]
            ptxt = [txt]; continue
        um = re.search(r'\s{3,}(10|100|1000)$', line)
        if um and pend: unitCarry = um.group(1); ptxt.append(line[:um.start()].strip()); continue
        txtbuf = (txtbuf + [s])[-3:]
        if pend: ptxt.append(s)
        elif not re.match(r'^(Qty|Note)', s): it['bu'] = (it['bu'] + ' ' + s).strip() if len(it['bu']) < 300 else it['bu']
def calc(it):
    L = it['L']; run = sum(l[6] for l in L)
    for a in it['A']:
        if a[2] or a[0] is None: run += a[3]; continue
        ex = sum(l[6] for l in L if a[4] and l[8] == a[4])
        run += (run - ex) * a[0] / 100
    return run
out = {}
for c, it in items.items():
    if not it['L'] or it['say'] is None: continue
    okAmt = all(l[2] is None or abs(l[2] * l[5] - l[6]) <= max(0.06, abs(l[6]) * 0.002) for l in it['L'])
    b = it['basis'][0] if it['basis'] else 1.0
    tot = calc(it); costB = it['basis'][2] if it['basis'] else None
    okTot = (costB is not None and abs(tot - costB) <= max(0.6, costB * 0.0015)) or (costB is None and abs(tot - it['say']) <= max(0.11, it['say'] * 0.0015))
    okW = bool(it['tot']) and abs(sum(l[6] for l in it['L']) - it['tot'][0]) <= max(0.6, it['tot'][0] * 0.0015) if it['A'] else True
    okSay = abs(tot / b - it['say']) <= max(0.11, it['say'] * 0.0015)
    if not okSay and it['say']:
        for k in (10, 100, 1000, 0.1, 0.01, 0.001):
            if abs(tot / (b * k) - it['say']) <= max(0.11, it['say'] * 0.0015): b = b * k; okSay = True; break
    it['ok'] = bool(okAmt and okTot and okSay and okW); it['calc'] = tot; it['b'] = b
    out[c] = it
json.dump(out, open('/tmp/darchk/full.json', 'w'))
print('parsed', len(out), 'validated', sum(1 for x in out.values() if x['ok']))
