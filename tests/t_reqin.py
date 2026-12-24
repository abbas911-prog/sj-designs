# 25 Dec 2026: a job reads its request from the event file, still checks the signature, and its log shows nothing of the sale
import hashlib, hmac, json, os, subprocess, sys, tempfile
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); bad = 0
def ok(n, v):
    global bad; bad += not v; print(('ok   ' if v else 'FAIL ') + n)
def job(script, req, pw='right-pw', signed='right-pw', args=()):
    T = tempfile.mkdtemp(); s = json.dumps(req); ev = os.path.join(T, 'ev.json')
    sig = hmac.new(signed.encode(), s.encode(), hashlib.sha256).hexdigest()
    json.dump({'inputs': {'req': s, 'sig': sig}}, open(ev, 'w'))
    env = {k: v for k, v in os.environ.items() if k not in ('REQ', 'SIG', 'CAT_LOCAL')}; env.update(GITHUB_EVENT_PATH=ev, MEMO_PASSWORD=pw)
    r = subprocess.run([sys.executable, os.path.join(D, script), *args], cwd=T, env=env, capture_output=True, text=True)
    f = os.path.join(T, 'jobs', req['id'] + '.json'); return r, sig, json.load(open(f)) if os.path.exists(f) else {}, T
bill = {'name': 'SECRET CUSTOMER', 'total': 1234, 'lines': [{'no': '48188', 'qty': 4, 'rate': 987, 'amount': 3948}]}
r, sig, res, T = job('tools/stock.py', {'id': 'q1', 'op': 'sell', 'ref': 'INV-9', 'dev': 'd', 'lines': [], 'bill': bill})
ok('signed sale is accepted and kept for 50-50', res.get('ok') is True and res.get('bill') == 'bill kept for 50-50' and os.path.exists(T + '/bills.enc'))
o = r.stdout + r.stderr
ok('log has no name, price or signature', not any(x in o for x in ('SECRET', '987', 'INV-9', sig)) and 'job q1: ok' in o)
r, sig, res, T = job('tools/stock.py', {'id': 'q2', 'op': 'sell', 'lines': [], 'bill': bill}, signed='wrong')
ok('wrong password is refused, nothing kept', res.get('ok') is False and 'not signed' in res.get('error', '') and not os.path.exists(T + '/bills.enc'))
for sc in ('tools/catalog/build.py', 'tools/page2/build.py'):
    r, sig, res, T = job(sc, {'id': 'q3', 'name': 'SECRET CUSTOMER', 'items': []}, signed='wrong')
    ok(sc + ' refuses a wrong password, log clean', 'not signed' in res.get('error', '') and 'SECRET' not in r.stdout + r.stderr and sig not in r.stdout + r.stderr)
r, sig, res, T = job('tools/catalog/build.py', {'id': 'q4', 'kind': 'costs', 't': 1, 'n': 1, 'd': '2026-12-25', 'blob': {'salt': 'a' * 8, 'iv': 'b' * 8, 'ct': 'c' * 8}})
ok('signed costs request goes through', res.get('ok') is True and os.path.exists(T + '/costs.enc'))
for w in ('memo-stock', 'memo-catalog', 'memo-page2'):
    t = open(os.path.join(D, '.github/workflows', w + '.yml')).read(); ok(w + ' never prints the request', '${{ inputs.' not in t)
print('%d failed' % bad); sys.exit(bool(bad))
