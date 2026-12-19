#!/usr/bin/env python3
"""Order memo -> Trello stock. When an INVOICE is sent from memo.html, the pieces sold come off the Trello card title
(asked by Abbas 7 Oct 2026: "deduct those two specific colors quantity from Trello yourself ... synchronized properly").
  - the colour counts in the card title, e.g. (8/8/8/8), and the total, e.g. (32) pcs, are rewritten in place
  - a comment is left on the card: who, invoice no., colour by colour before -> after
  - a card with every colour at 0 moves to the TOP of the FINISH list (his answer, 7 Oct 2026)
  - the same invoice from the same phone is never taken twice (marker in the comment); "return" puts it back once
  - "retbill" (19 Oct 2026, Abbas: "include return bill in the app, so when it's generated automatically add that specific colour on to Trello"):
    a RETURN BILL from the memo adds the pieces it lists back onto that colour of the card (found by card id, or by design number on
    READY / SAMPLES / FINISH); a card that was sold out goes back from FINISH to the top of READY. Once per return number per phone.
Runs on GitHub Actions (workflow memo-stock), started by memo.html. Secrets: TRELLO_TOKEN (read+write), MEMO_PASSWORD. No AI."""
import base64, datetime, hashlib, hmac, json, os, re, sys, urllib.parse, urllib.request

KEY = os.environ.get('TRELLO_KEY', '83fea3748717dd1e3fe28a15f2371759')
API = 'https://api.trello.com/1'
READY, FINISH = '66254dc6f8ade3c3a0c9b7d4', '66254dd30f4c624619d009d8'
MUKHAWAR = '689b79d3903a0253bb115a44'  # 29 Nov 2026: the MUKHAWAR list is sold from the app like READY; a sold-out card goes to FINISH, a return brings it back to MUKHAWAR
SAMPLES = '6824cdd97bb99de098f1b7ae'   # one sample piece per card (7 Oct 2026): selling it moves the card to FINISH, a return moves it back

# ---------- the card title: same reading as memo.html parseTitle(), but keeping where each number sits ----------
def parse(t):
    s = t.replace('**', '  ').replace('{', '(').replace('}', ')')          # same length as t, so spans point into t
    s = re.sub(r'\(\s*rows?\b[^)]*\)', lambda m: ' ' * len(m.group()), s, flags=re.I)   # '(row 3)' is the godown row (9 Oct 2026), never a colour count
    m = re.search(r'(?:SJ|SH|Sj|sj)\s*[-=:]*\s*\(?\s*(\d{3,6})', s) or re.search(r'\b(\d{4,6})\b', s)
    no = m.group(1) if m else ''
    ci = re.search(r'colou?rs?', s, re.I); ci = ci.start() if ci else -1
    head, off = (s[:ci], ci) if ci >= 0 else (s, 0)
    hn = [(int(x.group(1)), x.span(1)) for x in re.finditer(r'\(\s*(?:pcs\s*)?(\s*\d+\s*)(?:pcs\s*)?,?\)', head, re.I)]   # (67) (pcs67) (pcs 60 ) (70pcs) - 23 Oct 2026
    hn = [(v, (a + len(x) - len(x.lstrip()), b - (len(x) - len(x.rstrip())))) for (v, (a, b)), x in zip(hn, [head[a:b] for _, (a, b) in hn])]
    if no and hn and hn[0][0] == int(no): hn.pop(0)
    total = hn[0] if hn else None
    if total is None:
        m2 = re.search(r'(\d+)\s*\)?\s*p(?:cs|cc|is|ics)', head, re.I) or re.search(r'pcs\s*\(?\s*(\d+)', head, re.I)   # 67 pcs / 20pcc / pcs 67
        if m2: total = (int(m2.group(1)), m2.span(1))
    tail = (s[ci:] if ci >= 0 else s) + ')'
    grp = []                                                # (position, [cells]) per bracket group; one cell per colour: [pcs, (start, end) in t, pure_number]
    for g in re.finditer(r'\(([^()]*/[^()]*?|\s*\d+\s*-\s*[A-Za-z0-9]+\s*)\)', tail):   # (8-1/8-2) = pieces-row per colour; a single colour may be (8-1) (12 Oct 2026)
        pos = g.start(1); gc = []
        toks = g.group(1).split('/')
        for tok in toks:
            if not tok.strip() and len(toks) > 1: pos += len(tok) + 1; continue   # "(14/14/14/14/14/)" or "(8-3//0-3)": a stray slash is not a colour (23 + 27 Oct 2026)
            d = re.search(r'\d+', tok)
            if d:
                a, b = off + pos + d.start(), off + pos + d.end()
                gc.append([int(d.group()), (a, b) if b <= len(t) else None, bool(re.fullmatch(r'\s*\d+\s*', tok))])
            else:
                gc.append([0, None, False])
            pos += len(tok) + 1
        grp.append((g.start(), gc))
    # 30 Oct 2026 (Abbas, SJ-40032 "colour= 1 ___(60)": "why can't I select this design?"; SJ-51862 "colour _(5)__(8/4/12/8)_(16)"): a colour's count
    # written as a plain "(60)" with no slash was never read. A plain (N) after the word colour counts as a colour when the slashed groups alone do
    # not make the card total and adding the plain ones does; the colour NUMBER right after the word ("colour = (5)") never counts.
    if total is not None and sum(c[0] for _, gc in grp for c in gc) != total[0]:
        ct = re.match(r'colou?rs?', tail, re.I); ce = ct.end() if ct else 0
        pl = [m for m in re.finditer(r'\(\s*(\d+)\s*\)', tail) if not re.fullmatch(r'[\s=:._,\-…]*', tail[ce:m.start()])]
        if pl and sum(c[0] for _, gc in grp for c in gc) + sum(int(m.group(1)) for m in pl) == total[0]:
            for m in pl:
                a, b = off + m.start(1), off + m.end(1)
                grp.append((m.start(), [[int(m.group(1)), (a, b) if b <= len(t) else None, True]]))
            grp.sort(key=lambda x: x[0])
    # 19 Dec 2026 (Abbas, SJ-45871 "colour= (5) ,,,(2/2/3/2)_(0)": a 5th colour kept at 0 for a return - "it's not coming in the count for me to
    # select this color"): when the slashed groups already make the total but the card names MORE colours ("colour = (5)"), plain "(0)" groups
    # after them are those colours, at 0 pcs (a 0 never changes the total). Same rule in memo.html.
    elif total is not None:
        nc = re.search(r'colou?rs?\.?\s*=?\s*\(\s*(\d+)\s*\)', tail, re.I)
        ct = re.match(r'colou?rs?', tail, re.I); ce = ct.end() if ct else 0
        pl = [m for m in re.finditer(r'\(\s*(\d+)\s*\)', tail) if not re.fullmatch(r'[\s=:._,\-…]*', tail[ce:m.start()])]
        if nc and pl and all(int(m.group(1)) == 0 for m in pl) and sum(len(gc) for _, gc in grp) + len(pl) == int(nc.group(1)):
            for m in pl:
                a, b = off + m.start(1), off + m.end(1)
                grp.append((m.start(), [[0, (a, b) if b <= len(t) else None, True]]))
            grp.sort(key=lambda x: x[0])
    # 30 Oct 2026 (Abbas, SJ-83942 "Sj 83942 (8pcs) 1 colour": "it has colour 1, I've written it already"): one colour and no count bracket =
    # that colour holds the whole total (a sale then changes only the total, "(8pcs)" → "(4pcs)")
    if not grp and total is not None and re.search(r'(?<!\d)1\s*colou?rs?\b|colou?rs?\s*[.=:_\-]*\s*\(?\s*1\s*\)?(?!\s*[\d/])', s, re.I):
        grp.append((len(tail), [[total[0], None, True, 'total']]))   # 4th field: this colour IS the total (its number lives in the total's place)
    cells = [c for _, gc in grp for c in gc]
    groups = len(grp)
    ncol = re.search(r'colou?rs?\.?\s*=?\s*\(\s*(\d+)\s*\)', tail, re.I)
    sm = sum(c[0] for c in cells)
    return {'no': no, 'total': total, 'cells': cells, 'groups': groups, 'sum': sm, 'gsz': [max(1, len(gc)) for _, gc in grp],
            'ok': total is not None and sm == total[0] and groups > 0}

def rewrite(t, p, new):
    """new = list of piece counts, one per colour; returns the new title text with only those numbers changed"""
    edits = [(c[1], str(v)) for c, v in zip(p['cells'], new) if c[1] and c[0] != v]
    tot = sum(new)
    if p['total'] and p['total'][0] != tot: edits.append((p['total'][1], str(tot)))
    for (a, b), txt in sorted(edits, key=lambda e: -e[0][0]):
        t = t[:a] + txt + t[b:]
    return t

# ---------- Trello ----------
TOKEN = os.environ.get('TRELLO_TOKEN', '').strip()
def call(method, path, **q):
    q.update(key=KEY, token=TOKEN)
    url = API + path + '?' + urllib.parse.urlencode(q)
    req = urllib.request.Request(url, method=method, data=b'' if method in ('PUT', 'POST') else None)
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read() or b'null')

_LISTS = {}
def find_card(no):
    """The Trello card of a design number for a return: READY first, then SAMPLES, then FINISH (top = most recently moved there).
    '6668-1' only matches a card whose title carries 6668-1; a plain '6668' prefers a card with no suffix."""
    no = re.sub(r'^S[JH]-?', '', str(no).strip(), flags=re.I).replace(' ', '')
    m = re.match(r'\d{3,6}', no)
    if not m: return None
    base, suf = m.group(), no[len(m.group()):]
    for lst in (READY, MUKHAWAR, SAMPLES, FINISH):
        if lst not in _LISTS: _LISTS[lst] = call('GET', '/lists/%s/cards' % lst, fields='name,idList,closed')
        hits = [c for c in _LISTS[lst] if parse(c['name'])['no'] == base]
        if suf: hits = [c for c in hits if (base + suf) in c['name'].replace(' ', '')]
        else: hits = sorted(hits, key=lambda c: bool(re.search(base + r'\s*-\s*[A-Za-z0-9]', c['name'])))
        if hits: return hits[0]['id']
    return None

def run(req):
    op, ref, dev = req.get('op', 'sell'), str(req.get('ref', '')).strip(), str(req.get('dev', ''))[:16]
    who = str(req.get('who', '')).strip()[:60]
    tag = '#memo %s %s %s' % (op, ref, dev)
    by_card = {}
    out = []
    for l in req.get('lines', []):
        if int(l.get('pcs', 0)) > 0:
            cid = str(l.get('card') or '')
            if not cid and op == 'retbill':
                try: cid = find_card(l.get('no', '')) or ''
                except Exception as e: cid = ''
                if not cid: out.append({'card': '', 'no': str(l.get('no', '')), 'err': 'no Trello card found for SJ-%s on READY / MUKHAWAR / SAMPLES / FINISH' % l.get('no', '')}); continue
            by_card.setdefault(cid, []).append((int(l['c']), int(l['pcs']), str(l.get('no', ''))))
    for cid, lines in by_card.items():
        r = {'card': cid, 'no': lines[0][2]}
        try:
            card = call('GET', '/cards/' + cid, fields='name,idList,closed')
            if op == 'retbill' and card.get('closed'):                    # an archived card comes back for the returned pieces
                call('PUT', '/cards/' + cid, closed='false'); card['closed'] = False
            r['no'] = parse(card['name'])['no'] or r['no']
            notes = [a['data']['text'] for a in call('GET', '/cards/%s/actions' % cid, filter='commentCard', limit=1000)]
            if op != 'check' and any(n.splitlines()[-1].strip() == tag for n in notes if n.strip()):
                r.update(skip='already done for ' + ref); out.append(r); continue
            if op == 'return':                                            # put back exactly what that invoice took
                sold = [n for n in notes if n.strip() and n.splitlines()[-1].strip() == '#memo sell %s %s' % (ref, dev)]
                if not sold: r.update(err='no sale for %s on this card' % ref); out.append(r); continue
                lines = [(int(a), int(b), r['no']) for a, b in re.findall(r'colour (\d+): \d+ → \d+ \(−(\d+)\)', sold[0])]
            if op == 'retbill' and (card['idList'] == SAMPLES or any(n.strip() and n.splitlines()[0].startswith('SOLD SAMPLE') for n in notes)) and not parse(card['name'])['ok']:
                out.append(sample(cid, card, op, ref, who, tag, r)); continue
            if card['idList'] == SAMPLES or (op == 'return' and any('SAMPLE' in n.splitlines()[0] for n in notes if n.strip() and n.splitlines()[-1].strip() == '#memo sell %s %s' % (ref, dev))):
                out.append(sample(cid, card, op, ref, who, tag, r)); continue
            p = parse(card['name'])
            if not p['ok']:
                r.update(err='card title does not add up (%s = %d, card says %s) — not changed' %
                         ('+'.join(str(c[0]) for c in p['cells']), p['sum'], p['total'][0] if p['total'] else '?')); out.append(r); continue
            new = [c[0] for c in p['cells']]; desc = []
            # 5 Nov 2026 (Abbas, INV-0037 Matiullah #50: 26670 / 34571 / 80656 / 89990 "colour = (1)" were refused as "colour 1 not on the card"):
            # the one-colour-holds-the-total cell has no place of its own in the title, which this check took for a missing colour
            onc = lambda c: 1 <= c <= len(new) and (p['cells'][c - 1][1] or p['cells'][c - 1][3:] == ['total'])
            miss = sorted(set(c for c, pcs, _ in lines if not onc(c)))
            if miss and op != 'check':                                    # 28 Oct 2026: was only a note in the comment, the card marked done and the phone told ✓
                r.update(err='colour %s not on the card (it has %d colours) — nothing changed on this card; fix the colour number and try again'
                         % (', '.join(map(str, miss)), len(new))); out.append(r); continue
            for c, pcs, _ in sorted(lines):
                if not onc(c):
                    desc.append('colour %d: not on the card' % c); continue
                b = new[c - 1]
                if op in ('return', 'retbill'):
                    new[c - 1] = b + pcs; desc.append('colour %d: %d → %d (+%d)' % (c, b, new[c - 1], pcs))
                else:
                    take = min(b, pcs); new[c - 1] = b - take
                    desc.append('colour %d: %d → %d (−%d)%s' % (c, b, new[c - 1], take, '' if take == pcs else ' · %d short' % (pcs - take)))
            name = rewrite(card['name'], p, new)
            check = parse(name)
            assert [c[0] for c in check['cells']] == new and check['ok'], 'rewrite check failed'
            if op == 'check':                                             # test run: say what would change, write nothing
                r.update(before=card['name'], after=name, left=sum(new), lines=desc, moved='(check only — Trello not changed)'); out.append(r); continue
            if name != card['name']:
                call('PUT', '/cards/' + cid, name=name)
            moved = ''
            if op == 'sell' and sum(new) == 0 and card['idList'] != FINISH:
                call('PUT', '/cards/' + cid, idList=FINISH, pos='top'); moved = 'moved to FINISH (sold out)' + (' from MUKHAWAR' if card['idList'] == MUKHAWAR else '')
            if op in ('return', 'retbill') and card['idList'] == FINISH and sum(new) > 0:
                # where it was sold out from: the newest "moved to FINISH" note of this card says so (notes come newest first)
                last = next((n for n in notes if 'moved to FINISH' in n), '')
                home = MUKHAWAR if 'from MUKHAWAR' in last else READY
                call('PUT', '/cards/' + cid, idList=home, pos='top'); moved = 'moved back to ' + ('MUKHAWAR' if home == MUKHAWAR else 'READY')
            head = ('SOLD' if op == 'sell' else 'RETURN BILL' if op == 'retbill' else 'RETURNED') + ' · %s%s · from the order memo' % (ref, ' · ' + who if who else '')
            text = '\n'.join([head] + desc + ([moved] if moved else []) + ['%d pcs left' % sum(new), tag])
            call('POST', '/cards/%s/actions/comments' % cid, text=text)
            r.update(before=card['name'], after=name, left=sum(new), lines=desc, moved=moved)
        except Exception as e:
            r.update(err='%s: %s' % (type(e).__name__, str(e)[:200]))
        out.append(r)
    return out

def sample(cid, card, op, ref, who, tag, r):
    """A SAMPLES card is one piece and its title has no counts: a sale moves it to the TOP of FINISH, a return puts it back on SAMPLES."""
    if op == 'check':
        r.update(before=card['name'], after=card['name'], left=0, lines=['sample: 1 → 0 (−1)'], moved='(check only — would move to FINISH)'); return r
    if op == 'sell':
        if card['idList'] != SAMPLES:
            r.update(skip='sample is not on the SAMPLES list any more'); return r
        call('PUT', '/cards/' + cid, idList=FINISH, pos='top'); moved, line, left = 'moved to FINISH (sample sold)', 'sample: 1 → 0 (−1)', 0
    else:
        if card['idList'] == SAMPLES:
            r.update(skip='sample is already on SAMPLES'); return r
        call('PUT', '/cards/' + cid, idList=SAMPLES, pos='top'); moved, line, left = 'moved back to SAMPLES', 'sample: 0 → 1 (+1)', 1
    head = ('SOLD SAMPLE' if op == 'sell' else 'RETURNED SAMPLE') + ' · %s%s · from the order memo' % (ref, ' · ' + who if who else '')
    call('POST', '/cards/%s/actions/comments' % cid, text='\n'.join([head, line, moved, '%d pcs left' % left, tag]))
    r.update(before=card['name'], after=card['name'], left=left, lines=[line], moved=moved)
    return r

# ---------- 50-50 bill ledger (Abbas, 9 Oct 2026: "when the bill is generated, do the 50-50 process ... I review it, then I press OK") ----------
# Every invoice that goes out with "Include & share" is kept in bills.enc (locked with the shop password, because staff make the bills).
# The owner's 50-50 screen in memo.html reads it, reprices it from the inventory costs ON HIS PHONE (costs never come here), and
# when he presses MAKE BILL the batch is marked posted here (op "billdone"); "billopen" puts a posted batch back for a redo.
BILLS, B_ITER = 'bills.enc', 200000

def b_key(pw, salt):
    return hashlib.pbkdf2_hmac('sha256', pw.encode(), salt, B_ITER, 32)

def ledger_load(pw):
    if not os.path.exists(BILLS):
        return {'bills': [], 'batches': []}
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    box = json.load(open(BILLS))
    k = hashlib.pbkdf2_hmac('sha256', pw.encode(), base64.b64decode(box['salt']), box['iter'], 32)
    return json.loads(AESGCM(k).decrypt(base64.b64decode(box['iv']), base64.b64decode(box['ct']), None))

def ledger_save(pw, L):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    L['updated'] = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    salt, iv = os.urandom(16), os.urandom(12)
    ct = AESGCM(b_key(pw, salt)).encrypt(iv, json.dumps(L, ensure_ascii=False).encode(), None)
    json.dump({'v': 1, 'iter': B_ITER, 'salt': base64.b64encode(salt).decode(), 'iv': base64.b64encode(iv).decode(),
               'ct': base64.b64encode(ct).decode()}, open(BILLS, 'w'))

def num(v):
    try:
        return round(float(v), 2)
    except Exception:
        return 0.0

SALES = 'C05UZRSS9RP'   # #sales on the SJTC Slack

def post_sales(text, osig):
    """MAKE BILL (Abbas, 9 Oct 2026: "when I enter make bill" it goes to Slack). Posts the complete bill to #sales with the
    SLACK_BOT_TOKEN secret (added by Abbas). Only his phones can post: the text must be signed with the OWNER password.
    Returns the Slack message ts. Raises on any problem (no key, not the owner, Slack refused), so nothing is marked posted."""
    tok = os.environ.get('SLACK_BOT_TOKEN', '').strip()
    if not tok:
        raise ValueError('the Slack key (GitHub secret SLACK_BOT_TOKEN) is not set yet - nothing posted')
    opw = os.environ.get('OWNER_PASSWORD', '')
    if not text.strip():
        raise ValueError('empty bill text - nothing posted')
    if not (opw and hmac.compare_digest(hmac.new(opw.encode(), text.encode(), hashlib.sha256).hexdigest(), osig)):
        raise ValueError('MAKE BILL must come from a phone with the owner password - nothing posted')
    def send(body):
        rq = urllib.request.Request('https://slack.com/api/chat.postMessage', data=json.dumps(body).encode(), method='POST',
                                    headers={'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json; charset=utf-8'})
        with urllib.request.urlopen(rq, timeout=60) as r:
            return json.loads(r.read())
    r = send({'channel': SALES, 'markdown_text': text, 'unfurl_links': False})
    if not r.get('ok') and r.get('error') in ('invalid_arguments', 'invalid_blocks', 'markdown_text_conflict'):
        r = send({'channel': SALES, 'text': text, 'mrkdwn': True})
    if not r.get('ok'):
        raise ValueError('Slack said ' + str(r.get('error')) + ' - nothing posted')
    return r.get('ts', '')

def ledger(req, pw, cards):
    """Returns a short note for the memo, or '' when the ledger is not touched."""
    op, ref, dev = req.get('op'), str(req.get('ref', '')).strip()[:40], str(req.get('dev', ''))[:16]
    if op not in ('sell', 'return', 'billdone', 'billopen', 'billdel', 'billprice'):
        return ''
    L = ledger_load(pw)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    find = lambda r, d: next((b for b in L['bills'] if b['ref'] == r and b['dev'] == d), None)
    if op == 'sell':
        bill = req.get('bill')
        if not isinstance(bill, dict):
            return ''
        lines = [{'no': str(l.get('no', ''))[:20], 'key': str(l.get('key', ''))[:24], 'qty': int(num(l.get('qty'))), 'rate': num(l.get('rate')),
                  'amount': num(l.get('amount'))} for l in bill.get('lines', [])[:80]]
        rec = {'ref': ref, 'dev': dev, 't': now, 'date': str(bill.get('date', ''))[:10], 'name': str(bill.get('name', ''))[:80],
               'lines': lines, 'extras': [{'d': str(e.get('d', ''))[:60], 'a': num(e.get('a'))} for e in bill.get('extras', [])[:10]],
               'disc': num(bill.get('disc')), 'vat': num(bill.get('vat')), 'total': num(bill.get('total')), 'sub': num(bill.get('sub')),
               'pcs': sum(l['qty'] for l in lines), 'stock_ok': not any('err' in c for c in cards), 'st': 'open'}
        old = find(ref, dev)
        if old:
            if old.get('st') == 'posted':
                return 'bill already in a posted 50-50 batch'
            old.update(rec); old.pop('returned', None); old.pop('deleted', None)   # a new Include (after Undo) is a fresh bill
        else:
            L['bills'].append(rec)
        note = 'bill kept for 50-50'
    elif op == 'return':
        b = find(ref, dev)
        if not b:
            return ''
        b['returned'] = now                                           # Abbas, 9 Oct 2026: a bill leaves 50-50 ONLY by his Delete button -
        note = 'pieces returned - bill stays in 50-50 until Delete'   # an Undo on the invoice just notes it on the bill
    else:
        refs = [(str(r[0])[:40], str(r[1])[:16]) for r in req.get('refs', [])[:200] if isinstance(r, list) and len(r) == 2]
        hit = [b for b in L['bills'] if (b['ref'], b['dev']) in refs]
        if op == 'billdone':
            bid = 'B' + now.replace('-', '').replace(':', '')[:15]
            batch = req.get('batch') if isinstance(req.get('batch'), dict) else {}
            ts = post_sales(str(batch.get('text', '')), str(req.get('osig', '')))   # raises -> nothing marked posted
            L['batches'].append({'id': bid, 't': now, 'refs': [[b['ref'], b['dev']] for b in hit], 'total': num(batch.get('total')),
                                 'pcs': int(num(batch.get('pcs'))), 'date': str(batch.get('date', ''))[:12], 'text': str(batch.get('text', ''))[:6000], 'slack': ts})
            for b in hit:
                b['st'], b['batch'] = 'posted', bid
            note = '%d bill(s) posted to #sales (%s)' % (len(hit), bid)
        elif op == 'billprice':                                       # 19 Nov 2026 (Abbas: Nawroz INV-0056 went green with no price - 50-50 and Jarvis showed 0)
            rates = req.get('rates') if isinstance(req.get('rates'), dict) else {}
            n = 0
            for b in hit:
                if b.get('st') != 'open':
                    continue
                old_sub = sum(num(l.get('amount')) for l in b['lines'])
                for k, v in rates.items():
                    i = int(num(k)); r = num(v)
                    if 0 <= i < len(b['lines']) and r > 0:
                        l = b['lines'][i]; l['rate'] = r; l['amount'] = round(l['qty'] * r, 2); n += 1
                new_sub = round(sum(num(l.get('amount')) for l in b['lines']), 2)
                b['total'] = round(num(b.get('total')) + new_sub - old_sub, 2); b['sub'] = new_sub; b['priced'] = now
            note = '%d price(s) saved in the 50-50 bill' % n
        elif op == 'billdel':                                         # Abbas, 9 Oct 2026: "give an option of removing the whole bill"
            for b in hit:
                if b.get('st') == 'open':
                    b['st'], b['deleted'] = 'deleted', now
            note = '%d bill(s) removed from 50-50' % len([b for b in hit if b.get('st') == 'deleted'])
        else:
            for b in hit:
                b['st'] = 'open'; b.pop('batch', None)
            note = '%d bills back in 50-50' % len(hit)
    L['bills'] = L['bills'][-400:]
    L['batches'] = L['batches'][-60:]
    ledger_save(pw, L)
    return note

def main():
    req_s, sig = os.environ.get('REQ', ''), os.environ.get('SIG', '')
    pw = os.environ.get('MEMO_PASSWORD', '')
    req = json.loads(req_s)
    jid = re.sub(r'[^a-z0-9-]', '', str(req.get('id', '')))[:40] or 'x'
    good = bool(pw) and hmac.compare_digest(hmac.new(pw.encode(), req_s.encode(), hashlib.sha256).hexdigest(), sig)
    res = {'id': jid, 'op': req.get('op'), 'ref': req.get('ref')}
    if not good:
        res.update(ok=False, error='not signed with the shop password')
    elif req.get('op') == 'keep':                                     # 10 Oct 2026: small picture of an order for the memo's Orders list
        oid = re.sub(r'[^A-Za-z0-9_-]', '', str(req.get('ref', '')))[:40]
        try:
            img = base64.b64decode(str(req.get('img', '')), validate=True)
            if not oid or not img.startswith(b'\xff\xd8') or len(img) > 60000:
                raise ValueError('not a small JPEG')
            os.makedirs('keep', exist_ok=True)
            open('keep/%s.jpg' % oid, 'wb').write(img)
            res.update(ok=True, kept='keep/%s.jpg' % oid, bytes=len(img))
        except Exception as e:
            res.update(ok=False, error='preview not saved: %s' % str(e)[:120])
    else:
        cards = run(req) if req.get('op') not in ('billdone', 'billopen', 'billdel', 'billprice') else []
        res.update(ok=not any('err' in c for c in cards), cards=cards)
        try:
            note = ledger(req, pw, cards)
            if note: res['bill'] = note
        except Exception as e:
            res['bill_err'] = '%s: %s' % (type(e).__name__, str(e)[:160])
            if req.get('op') in ('billdone', 'billopen', 'billdel', 'billprice'): res.update(ok=False, error='50-50 list not updated: ' + res['bill_err'])
    os.makedirs('jobs', exist_ok=True)
    json.dump(res, open('jobs/%s.json' % jid, 'w'), ensure_ascii=False, indent=1)
    print(json.dumps(res, ensure_ascii=False, indent=1))

if __name__ == '__main__':
    main()
