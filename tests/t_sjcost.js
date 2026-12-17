// 17 Dec 2026 (Abbas: "the star key's small area gives me the cost — you're still taking it the old way; take the cost from the Google Sheets stock"):
// the ★ cost check (and costOf) use the cost per pc of the "SJ Stock" tab (relay cust op sjcost, owner only); the old PDF only when the sheet has none.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = path.join(__dirname, '..'), PW = 'test1234', FILE = process.env.MEMO || 'memo.html';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
const enc = lock({ updated: new Date().toISOString(), cards: [{ id: 'c1', idShort: 1, list: 'r', name: 'SJ-18634 (16) colour = (2) (8/8)', attachments: [] }] });
const ASK = [];
function relay(b) { const req = JSON.parse(b.req);
  if (b.job === 'cust') { if (req.op === 'sjcost') { ASK.push(req); return req.chk ? { ok: true, c: { '18634': 77.5 }, now: { '18634': 40 } } : { ok: false, error: 'owner only' }; } return { ok: true, list: [], names: [] }; }
  if (b.job === 'bills') return { ok: true, bills: [] };
  if (b.job === 'cchat') return { ok: true, customers: [], orders: [] };
  return { ok: true }; }
const srv = http.createServer((rq, rs) => { let u = rq.url.split('?')[0]; if (u === '/memo-data.enc') { rs.setHeader('content-type', 'application/json'); return rs.end(JSON.stringify(enc)); } const f = u === '/memo.html' ? path.join(DIR, FILE) : path.join(DIR, u.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) { rs.setHeader('content-type', 'text/html'); return rs.end(fs.readFileSync(f)); } rs.statusCode = 404; rs.end('nf'); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/memo.html';
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 390, height: 844 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route(/script\.google\.com/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(JSON.parse(r.request().postData() || '{}'))) }));
  await pg.route(/ntfy\.sh|api\.github\.com|raw\.githubusercontent|costs\.enc|costing\.enc/, r => r.fulfill({ status: 404, body: 'nf' }));
  await pg.goto(URL0); await pg.evaluate(pw => { localStorage.clear(); localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Abbas'); localStorage.setItem('sj_owner', '1'); localStorage.setItem('sj_owner_pin', '1234'); localStorage.setItem('sj_costs', JSON.stringify({ d: '2026-11-20', c: { '18634': 100, '99999': 50 } })); }, PW); await pg.reload();
  await pg.waitForSelector('#feed .design', { timeout: 15000 });
  const out = [];
  await pg.click('#mybtn'); await pg.waitForTimeout(1200); await pg.fill('#clq', '18634'); await pg.dispatchEvent('#clq', 'input'); await pg.waitForTimeout(600);
  const r1 = await pg.$eval('#clres', e => e.textContent);
  out.push(['the ★ cost box shows the SJ Stock sheet cost 77.50, not the old 100', /SJ Stock sheet/.test(r1) && /77\.50/.test(r1) && !/100\.00 AED/.test(r1)]);
  out.push(['its prices are worked out on the sheet cost (+20% = 93)', /77\.50 × 1\.20 = 93\.00/.test(r1)]);
  out.push(['asked with the owner proof', ASK.length > 0 && ASK.every(q => !!q.chk)]);
  await pg.fill('#clq', '99999'); await pg.dispatchEvent('#clq', 'input'); await pg.waitForTimeout(400);
  const r2 = await pg.$eval('#clres', e => e.textContent);
  out.push(['a design not in the sheet falls back to the old PDF, said so', /old PDF/.test(r2) && /50\.00/.test(r2)]);
  out.push(['no page errors', errs.length === 0]); if (errs.length) console.log(errs);
  let bad = 0; out.forEach(x => { if (!x[1]) bad++; console.log((x[1] ? 'ok   ' : 'FAIL ') + x[0]); }); console.log(out.length - bad + ' / ' + out.length); await br.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
