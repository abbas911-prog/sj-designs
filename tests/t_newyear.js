// 1 Jan 2027, from a bug search: (1) Timo's quick line without a year ("2 Jan" typed in December) went to last January; (2) a receipt whose line
// dropped lost its discount (only the line being sent was kept on the phone); (3) "Not saved to the balance yet" stood on a bill for good.
const fs = require('fs'), path = require('path'), vm = require('vm'), D = path.join(__dirname, '..'); let p = 0, f = 0;
const ok = (n, v) => { v ? p++ : f++; console.log((v ? 'ok   ' : 'FAIL ') + n); };
const T = fs.readFileSync(path.join(D, 'timo.html'), 'utf8'), cut = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const quick = (now, text) => { const R = Date; class FD extends R { constructor(...a) { a.length ? super(...a) : super(now); } }; const pad = n => String(n).padStart(2, '0'), key = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const c = vm.createContext({ Date: FD, pad, todayK: () => key(new R(now)), addDays: (k, n) => { const d = new R(k + 'T12:00'); d.setDate(d.getDate() + n); return key(d); } });
  return vm.runInContext(cut(T, 'const MONTHS=', 'function quickTask') + ';parseQuick(' + JSON.stringify(text) + ').k', c); };
[['2026-12-29T20:00', 'Pay rent 2 Jan #T1', '2027-01-02'], ['2026-12-29T20:00', 'Pay rent Jan 5', '2027-01-05'], ['2026-12-29T20:00', 'Cheque 5/1', '2027-01-05'], ['2026-12-29T20:00', 'Cheque 5/1/2026', '2026-01-05'],
 ['2027-01-01T20:00', 'Call 25 Jan', '2027-01-25'], ['2027-01-01T20:00', 'Look at 30 Dec', '2026-12-30'], ['2027-06-10T20:00', 'Old 20 May', '2027-05-20'], ['2026-12-29T20:00', 'Call tomorrow', '2026-12-30']]
  .forEach(x => { const k = quick(x[0], x[1]); ok(`on ${x[0].slice(0, 10)} "${x[1]}" = ${x[2]} (${k})`, k === x[2]); });
(async () => {
  const M = fs.readFileSync(path.join(D, 'memo.html'), 'utf8'), st = {}, sent = []; let down = true;
  const el = { innerHTML: '' }, B = { mode: 'rv' }, c = vm.createContext({ B, JSON, Object, String, Math, ls: (k, v) => v === undefined ? st[k] : (st[k] = v), devId: () => 'dev1', custId: (k, d) => k + ':' + d.ref + ':dev1', n2: x => +x || 0, custHint: () => {}, custNames: () => {}, saveWork: () => {}, invCalc: d => ({ total: 100, paid: 40 }), vchCalc: d => ({ amount: +d.amount, disc: +d.disc || 0 }),
    custCall: async o => { if (down) throw new Error('Failed to fetch'); sent.push(o); return { ok: true, name: o.name, bal: 0, n: 1 }; } });
  vm.runInContext(cut(M, 'function custQ(v)', 'async function custVoid'), c);
  const d = B.rv = { ref: 'RV-0700', name: '#1 Test', date: '2027-01-01', amount: '6950', disc: '10' };
  await c.custAfter('rv', d); ok('the line dropped: the receipt says so', /Failed/.test(d.saveErr));
  ok('the receipt AND its discount wait on the phone', JSON.parse(st.sj_custq).map(x => x.id).join() === 'rv:RV-0700:dev1,disc:RV-0700:dev1');
  down = false; await c.custFlush(); ok('back online: both reach the statement (6950 and -10)', sent.length === 2 && sent[0].recv === 6950 && sent[1].adj === -10 && st.sj_custq === '[]');
  ok('"Not saved yet" goes away once the line went through', !!c.custWaits && !c.custWaits(d) && /d\.saveErr && custWaits\(d\)/.test(M));
  sent.length = 0; await c.custAfter('rv', d); ok('online: each line is sent once', sent.length === 2 && st.sj_custq === '[]');
  console.log(`\n${p} passed, ${f} failed`); process.exit(f ? 1 : 0);
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
