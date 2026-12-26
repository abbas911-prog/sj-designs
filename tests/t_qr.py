#!/usr/bin/env python3
"""The QR maker inside memo.html (qrMake, 26 Dec 2026: the link on a green bill), checked from outside the app.
A) against the QR library segno: the same version is chosen, the square is the same cell for cell, and every mask gets the same score.
   segno adds one empty codeword after the data where the standard adds none; a test-only copy of qrMake does the same so the two can be compared.
B) the maker as it is in the app, read back by a QR reader (zxing): every text must come back.
Needs: node, and  pip install segno zxing-cpp numpy.   Run from the repo:  python3 tests/t_qr.py   (ends "0 failed")"""
import json, os, random, string, subprocess, sys, tempfile
import numpy as np, segno, zxingcpp
from segno import encoder
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
memo = open(os.path.join(ROOT, 'memo.html'), encoding='utf-8').read()
a = memo.index('// ---- QR code of a link'); b = memo.index('async function makePDF(canvases){', a)
src = memo[a:b]; assert src.count('function qrMake(text){') == 1
pad = "  for (i = 0; cw.length < dataCW; i++) cw.push(i % 2 ? 0x11 : 0xEC);"; pick = "var best = null, bp = 1e9, bm = 0; for (i = 0; i < 8; i++) { var Q0 = masked(i), pp = penalty(Q0); if (pp < bp) { bp = pp; best = Q0; bm = i; } }"
assert src.count(pad) == 1 and src.count(pick) == 1 and src.count("return { n: n, m: best, v: v, mask: bm };") == 1
quirk = src.replace(pad, "  if (cw.length < dataCW) cw.push(0);\n" + pad).replace(pick, "var PENS = []; " + pick.replace("pp = penalty(Q0);", "pp = penalty(Q0); PENS.push(pp);")).replace("return { n: n, m: best, v: v, mask: bm };", "return { n: n, m: best, v: v, mask: bm, pens: PENS };")
RUN = """\nconst fs = require('fs'); const inp = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
fs.writeFileSync(process.argv[3], JSON.stringify(inp.map(t => { const r = qrMake(t); if (!r) return null; const rows = []; for (let i = 0; i < r.n; i++) { let s = ''; for (let j = 0; j < r.n; j++) s += r.m[i * r.n + j]; rows.push(s); } return { n: r.n, v: r.v, mask: r.mask, pens: r.pens || null, rows }; })));\n"""
random.seed(11)
base = 'https://abbas911-prog.github.io/sj-designs/my.html?b='
texts = [base + 'INV-0125.Ab3dE5gH1jK2', 'https://abbas911-prog.github.io/sj-designs/my-ahmad-al-wasta-libya-r8dp.html', 'A', 'hello', 'مرحبا SJ']
alpha = string.ascii_letters + string.digits + '-._~:/?#[]@!$&()*+,;=%'
for L in list(range(1, 214)) + [14, 15, 26, 27, 42, 43, 62, 63, 84, 85, 106, 107, 122, 123, 152, 153, 180, 181, 212, 213]: texts.append(''.join(random.choice(alpha) for _ in range(L)))
for _ in range(400): texts.append(base + random.choice(['INV', 'RV', 'RET']) + '-%04d.' % random.randint(1, 9999) + ''.join(random.choice(string.ascii_letters + string.digits) for _ in range(12)))
with tempfile.TemporaryDirectory() as T:
    json.dump(texts, open(os.path.join(T, 'in.json'), 'w')); json.dump(['x' * 214], open(os.path.join(T, 'long.json'), 'w'))
    for name, code in (('real', src), ('quirk', quirk)):
        open(os.path.join(T, name + '.js'), 'w', encoding='utf-8').write(code + RUN)
        subprocess.run(['node', os.path.join(T, name + '.js'), os.path.join(T, 'in.json'), os.path.join(T, name + '.json')], check=True)
    subprocess.run(['node', os.path.join(T, 'real.js'), os.path.join(T, 'long.json'), os.path.join(T, 'longout.json')], check=True)
    real = json.load(open(os.path.join(T, 'real.json'))); mq = json.load(open(os.path.join(T, 'quirk.json'))); toolong = json.load(open(os.path.join(T, 'longout.json')))
bad = verd = pend = 0; vers = {}
for t, m in zip(texts, mq):
    bt = t.encode('utf-8'); n = m['n']
    if segno.make(bt, error='m', mode='byte', micro=False, boost_error=False).version != m['v']: verd += 1
    ref = segno.make(bt, error='m', mode='byte', micro=False, boost_error=False, mask=m['mask'], version=m['v'])
    if [''.join(str(int(bool(x))) for x in r) for r in ref.matrix] != m['rows']: bad += 1
    for k in range(8):
        qk = segno.make(bt, error='m', mode='byte', micro=False, boost_error=False, mask=k, version=m['v'])
        M = [bytearray(int(bool(x)) for x in r) for r in qk.matrix]
        for i in range(9):
            if i != 6: M[8][i] = 0; M[i][8] = 0
        for i in range(8): M[8][n - 1 - i] = 0
        for i in range(7): M[n - 1 - i][8] = 0
        if m['v'] >= 7:
            for i in range(18): M[i // 3][n - 11 + i % 3] = 0; M[n - 11 + i % 3][i // 3] = 0
        if sum(encoder.mask_scores(M, n, n)) != m['pens'][k]: pend += 1
    vers[m['v']] = vers.get(m['v'], 0) + 1
unread = 0
for t, m in zip(texts, real):
    im = np.array([[255 if ch == '0' else 0 for ch in r] for r in m['rows']], dtype=np.uint8); im = np.pad(np.kron(im, np.ones((7, 7), dtype=np.uint8)), 28, constant_values=255)
    r = zxingcpp.read_barcodes(im)
    if not (r and r[0].text == t): unread += 1
res = [('A the same version as the library for all %d texts (versions %s)' % (len(texts), ', '.join('%d: %d' % kv for kv in sorted(vers.items()))), verd == 0),
       ('A the square is the same as the library\'s, cell for cell', bad == 0), ('A every mask gets the library\'s score (%d scores)' % (len(texts) * 8), pend == 0),
       ('B the maker as it is in the app: all %d read back by a QR reader' % len(texts), unread == 0), ('a link over 213 characters gives no QR at all (never a wrong one)', toolong == [None])]
fail = 0
for n, v in res:
    if not v: fail += 1
    print(('ok   ' if v else 'FAIL ') + n)
print('\n%d passed, %d failed' % (len(res) - fail, fail)); sys.exit(1 if fail else 0)
