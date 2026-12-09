const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = require('path').join(__dirname, '..'), PW = 'test1234';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
const cards = [
  { id: 'c9', idShort: 9, list: 'r', name: 'SJ = **(75308-B)** (142) pcs ,,, colors = (5) ,,,,(28-2/28-2/28-2/28-2/30-2)', attachments: [{ id: 'a9', mimeType: 'image/jpeg', date: '2026-12-09T00:00:00Z', name: 'x.jpg' }] },
  { id: 'c8', idShort: 8, list: 'r', name: 'SJ = **(75308-B)** (131) pcs ,,, colors = (5) ,,,,(24-2/27-2/28-2/26-2/25-2)', attachments: [{ id: 'a8', mimeType: 'image/jpeg', date: '2026-12-09T00:00:00Z', name: 'x.jpg' }] },
  { id: 'c7', idShort: 7, list: 'r', name: 'SJ = **75308** (37) pcs ,,,,colors = (5) ,,,,,,(6/8/8/7/8)', attachments: [{ id: 'a7', mimeType: 'image/jpeg', date: '2026-11-01T00:00:00Z', name: 'x.jpg' }] },
  { id: 'c6', idShort: 6, list: 'r', name: 'SJ-18634 (16) colour = (2) (8/8) - M', attachments: [{ id: 'a6', mimeType: 'image/jpeg', date: '2026-11-01T00:00:00Z', name: 'x.jpg' }] }];
const enc = lock({ updated: new Date().toISOString(), cards });
const BILLS = {}, ORDS = { oold: { id: 'oold', name: '#50 Matiullah naif', created: Date.now() - 86400000, items: [{ no: '18634', pcs: 8, c: 'C1 8', loc: 'g' }], pcs: 8, steps: { s1: { by: 'M', t: 1 } } } }, posts = [], slack = []; let gun = {};
const CUST = [{ name: '#50 Matiullah naif', bal: 279799, n: 3, last: '2026-10-18' }, { name: '#29 Mama bakhta', bal: -135, n: 5, last: '2026-10-19' }, { name: 'Musalim', bal: 0, n: 1, last: '2026-10-10' }];
function relay(b) { const req = JSON.parse(b.req);
  if (b.job === 'bills') { if (req.op === 'list') return { ok: true, bills: Object.values(BILLS).map(x => Object.assign({}, x, { data: undefined })) }; if (req.op === 'get') return BILLS[req.ref] ? Object.assign({ ok: true }, BILLS[req.ref]) : { ok: false, error: 'not saved' }; if (req.op === 'put') { BILLS[req.ref] = Object.assign({}, req, { updated: new Date().toISOString() }); return { ok: true, status: req.status }; } if (req.op === 'del') { delete BILLS[req.ref]; return { ok: true }; } }
  if (b.job === 'orders') { const o = ORDS[req.id];
    if (req.op === 'add') ORDS[req.id] = Object.assign(o || { id: req.id, created: Date.now(), steps: {} }, { name: req.name, items: req.items, pcs: req.pcs, dl: req.dl, by: req.by });
    if (req.op === 'tick') o.steps[req.step] = req.on ? { by: req.by, t: Date.now() } : null;
    if (req.op === 'link') { ['gts', 'cts', 'bill'].forEach(f => { if (req[f]) o[f] = req[f]; }); }
    return { ok: true, orders: Object.values(ORDS) }; }
  if (b.job === 'slackpdf2') { if (req.op === 'file') return { ok: true, fid: 'F1' }; slack.push(req); return { ok: true, file: 'F2', to: req.to, ts: req.to === 'godown' ? '1760900000.1' : '1760900000.2' }; }
  if (b.job === 'cust') { if (req.op === 'list') return { ok: true, list: CUST, sheet: '' }; if (req.op === 'get') return { ok: true, found: true, name: req.name, open: 0, odate: '2026-10-01', bal: 279799, n: 1, entries: [{ id: 'x', type: 'inv', ref: 'INV-1', date: '2026-10-18', sale: 279799, recv: 0, adj: 0 }] }; return { ok: true, found: false, names: [] }; }
  if (b.job === 'cchat') {
    if (req.op === 'list' || req.op === 'ping') return { ok: true, customers: [], orders: [], gun: gun };
    if (req.op === 'thread' && req.ch === 'godown') return { ok: true, root: req.root, msgs: [{ ts: req.root, root: true, memo: true, who: 'Godown pick list', text: 'Pick: SJ-18634', files: [] }].concat(posts.filter(p => p.ch === 'godown').map(p => ({ ts: p.ts, who: p.who, text: p.text, files: [] }))) };
    if (req.op === 'thread') return { ok: true, root: req.root, msgs: [{ ts: req.root, memo: true, who: 'Order memo', text: 'memo', files: [] }].concat(posts.filter(p => p.ch !== 'godown' && p.root === req.root).map(p => ({ ts: p.ts, who: p.who, text: p.text, files: [] }))) };
    if (req.op === 'post' || req.op === 'up') { posts.push({ ch: req.ch || '', root: req.root, who: req.who, text: req.text, op: req.op, files: (req.files || []).length, ts: String(Date.now() / 1000) }); return { ok: true, ts: '1' }; }
    if (req.op === 'upurl') return { ok: false, error: 'the relay does not know "upurl" yet - Abbas must deploy the new version' };   // a relay from before 20 Nov 2026: the photo goes the old way
    if (req.op === 'findroot') return { ok: true, gts: req.name === '#50 Matiullah naif' ? '1760800000.5' : '', cts: '' };
    if (req.op === 'mkroot') { slack.push({ mk: req.ch, text: req.text }); return { ok: true, ts: '1760900000.9' }; }
  }
  if (b.job === 'stock') return { ok: true };
  return { ok: false, error: 'not in test ' + b.job + ' ' + req.op }; }
const srv = http.createServer((rq, rs) => { let u = rq.url.split('?')[0]; if (u === '/memo-data.enc') { rs.setHeader('content-type', 'application/json'); return rs.end(JSON.stringify(enc)); } const f = path.join(DIR, u === '/' ? 'memo.html' : u.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) { rs.setHeader('content-type', 'text/html'); return rs.end(fs.readFileSync(f)); } rs.statusCode = 404; rs.end('nf'); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/memo.html';
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 390, height: 844 } }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route(/script\.google\.com/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(JSON.parse(r.request().postData() || '{}'))) }));
  await pg.route(/ntfy\.sh|api\.github\.com|raw\.githubusercontent/, r => r.abort());
  await pg.goto(URL0); await pg.evaluate(pw => { localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Abbas'); }, PW); await pg.reload();
  await pg.waitForSelector('#feed .design', { timeout: 15000 });
  const out = []; const t = q => pg.$eval(q, e => e.textContent.trim()).catch(() => ''); const vis = q => pg.$eval(q, e => !e.hidden && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0).catch(() => false);
  // 9 Dec 2026 (Abbas, screenshot: the READY card "(75308-B)" shown as SJ-75308): a letter right after the number is part of the design
  const nos = (await pg.$$eval('#feed .design', L => L.map(e => e.dataset.no).sort().join()));
  out.push(['the two 75308-B cards are 75308-B and 75308-B-2, the plain card stays 75308, "18634 - M" stays 18634: ' + nos, nos === '18634,75308,75308-B,75308-B-2']);
  out.push(['the screen says SJ-75308-B · 142 pcs', (await t('#feed .design[data-no="75308-B"]')).replace(/\s+/g, '').indexOf('75308-B142pcs') >= 0 || /75308-B[\s\S]*142/.test(await t('#feed .design[data-no="75308-B"]'))]);
  const vm = require('vm'), rg = fs.readFileSync(path.join(DIR, 'tools', 'relay.gs'), 'utf8'), fn = n => rg.slice(rg.indexOf('function ' + n + '('), rg.indexOf('\n', rg.indexOf('function ' + n + '('))) ;
  const ctx = {}; vm.createContext(ctx); vm.runInContext(rg.slice(rg.indexOf('function acctKey('), rg.indexOf('function acctResolve(')) + fn('acctResolve'), ctx);
  const R = k => vm.runInContext('acctResolve(acctKey(' + JSON.stringify(k) + '), { "SJ-75308": 1, "SJ-75308-B": 1, "SJ-81016": 1 })', ctx);
  out.push(['accounts: 75308-B and its 2nd card count on SJ-75308-B, 81016-2 on SJ-81016: ' + [R('75308-B'), R('75308-B-2'), R('81016-2'), R('75308')].join(' '), R('75308-B') === 'SJ-75308-B' && R('75308-B-2') === 'SJ-75308-B' && R('81016-2') === 'SJ-81016' && R('75308') === 'SJ-75308']);
  out.push(['no page errors', errs.length === 0]); if (errs.length) console.log(errs);
  let bad = 0; out.forEach(x => { if (!x[1]) bad++; console.log((x[1] ? 'ok   ' : 'FAIL ') + x[0]); }); console.log(out.length - bad + ' / ' + out.length); await br.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
