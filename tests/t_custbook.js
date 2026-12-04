// 4 Dec 2026: one failed open of the customer book made the relay create a NEW empty book and point itself at it ("No customers yet", SM cash 0).
// Real relay.gs + fake Sheets: a book that is set is never replaced; the empty book of that night is mapped back to the real one.
const path = require('path'), crypto = require('crypto'), F = require(path.join(__dirname, '..', 'tools', 'test', 'fakes'));
const PW = 'shop-test-pw', W = F.makeWorld(), relay = F.makeRelay(W, { MEMO_PASSWORD: PW });
function fakeSS(id){ const sheets = {}; const mk = name => { let rows = []; const sh = { get rows(){ return rows; }, getName: () => name, setName: n => { name = n; return sh; }, appendRow: r => { rows.push(r.map(x => String(x == null ? '' : x))); return sh; }, setFrozenRows: () => sh, clearContents: () => { rows = []; return sh; },
    getRange: (a, b) => { if (typeof a === 'string') return { setNumberFormat: () => {} }; const r0 = a - 1, c0 = b - 1; return { setValue: v => { rows[r0][c0] = String(v); }, setValues: vs => { vs.forEach((vr, i) => { rows[r0 + i] = rows[r0 + i] || []; vr.forEach((v, j) => { rows[r0 + i][c0 + j] = String(v == null ? '' : v); }); }); }, setNumberFormat: () => {} }; },
    getDataRange: () => ({ getDisplayValues: () => { const w = Math.max(0, ...rows.map(r => r.length)); return rows.map(r => { const x = r.slice(); while (x.length < w) x.push(''); return x; }); } }), getLastRow: () => rows.length }; return sh; };
  const ss = { getId: () => id, getName: () => id, getUrl: () => 'http://x/' + id, getSheets: () => Object.values(sheets), getSheetByName: n => Object.values(sheets).find(x => x.getName() === n) || null, insertSheet: n => (sheets[n] = mk(n)) }; sheets.Sheet1 = mk('Sheet1'); return ss; }
const SS = {}; let n = 0, down = false, made = 0;
relay.ctx.SpreadsheetApp = { openById: id => { if (down || !SS[id]) throw new Error('Service unavailable'); return SS[id]; }, create: () => { made++; const id = 'ss' + (++n), ss = fakeSS(id); SS[id] = ss; return ss; } };
const P = relay.ctx.PropertiesService.getScriptProperties();
const call = o => { const req = JSON.stringify(Object.assign({ t: Date.now(), dev: 'stf', by: 'Muhammad' }, o)); return JSON.parse(relay.post(JSON.stringify({ job: 'cust', req, sig: crypto.createHmac('sha256', PW).update(req).digest('hex') }))); };
const out = []; const ok = (t, v) => out.push([t, !!v]);
call({ op: 'post', name: 'Matiullah', id: 'rv:RV-0001:stf', type: 'rv', ref: 'RV-0001', recv: 1000, open: 5000, date: '2026-12-04' });
const real = P.getProperty('CUST_SHEET'); const made0 = made;
ok('first use makes the book once and the customer is there', !!real && call({ op: 'get', name: 'Matiullah' }).bal === 4000);
down = true; const r = call({ op: 'list' }); down = false;
ok('a failed open answers an error, it does NOT make a new book', !r.ok && made === made0 && P.getProperty('CUST_SHEET') === real);
ok('the next request reads the real book again (balance 4000)', call({ op: 'get', name: 'Matiullah' }).bal === 4000);
// the empty book made on 4 Dec 2026 is mapped back to the real one by itself
const wrong = '12OQVHEjMSUtLcvykaFiI9I7zJUtCYha9bqNi8ncit-c', right = '1TJfwlodlnFslGDMzXZMtNnkn4ZoQOY1X4x2SOdaY3GI';
SS[right] = SS[real]; SS[wrong] = fakeSS(wrong); P.setProperty('CUST_SHEET', wrong);
ok('the empty book of 4 Dec is replaced by the real one (customer found)', call({ op: 'get', name: 'Matiullah' }).bal === 4000 && P.getProperty('CUST_SHEET') === right);
out.forEach(o => console.log((o[1] ? 'PASS ' : 'FAIL ') + o[0])); console.log(out.filter(o => o[1]).length + ' passed, ' + out.filter(o => !o[1]).length + ' failed');
if (!out.every(o => o[1])) process.exit(1);
