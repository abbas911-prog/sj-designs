// (harness copied from t_ordpic.js) 30 Oct 2026 (Abbas): (1) "Nasir's order: I add more designs (Open as memo → send again) — when I go back it does not show the complete photos":
// the Complete order picture held at most 12 designs and, after a change, the screen kept the OLD saved picture. Now the phone draws it from
// every line of the order and draws it again when the order changes. (2) "I want the bill to be a visible photo, like the catalogue":
// Send / Include & share go out as JPEG pictures of the bill pages; 📄 PDF switches back.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const zlib = require('zlib');
// a 600×400 plain JPEG made here (no image library): a tiny baseline JPEG would need an encoder, so the photo is a PNG served as the thumb
function png(w, h) { const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = 180; raw[o + 1] = 60; raw[o + 2] = 90; } }
  const crc = b => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const ch = (ty, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(ty), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))]); }
const PH = png(600, 400);
const DIR = require('path').join(__dirname, '..'), PW = 'test1234';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
const cards = Array.from({ length: 15 }, (_, i) => ({ id: 'c' + (i + 1), idShort: i + 1, list: 'r', name: 'SJ-' + (30001 + i) + ' (16) colour = (2) (8/8)', attachments: [{ id: 'a' + (i + 1), mimeType: 'image/jpeg', date: '2026-10-01T00:00:00Z', name: 'x.jpg' }] }));
cards.push({ id: 'c16', idShort: 16, list: 'r', name: 'SJ-30016 (48) colour = (12) (4/4/4/4/4/4/4/4/4/4/4/4)', attachments: [{ id: 'a16', mimeType: 'image/jpeg', date: '2026-10-01T00:00:00Z', name: 'x.jpg' }] });   // 30 Dec 2026: 12 colours on one photo = each dress is tiny on the pick list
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
    if (req.op === 'findroot') return { ok: true, gts: req.name === '#50 Matiullah naif' ? '1760800000.5' : '', cts: '' };
    if (req.op === 'mkroot') { slack.push({ mk: req.ch, text: req.text }); return { ok: true, ts: '1760900000.9' }; }
  }
  if (b.job === 'stock') return { ok: true };
  return { ok: false, error: 'not in test ' + b.job + ' ' + req.op }; }
const HIT = {}; const srv = http.createServer((rq, rs) => { let u = rq.url.split('?')[0]; if (/^\/(thumbs|keep)\/.*\.jpg$/.test(u)) { HIT[u] = (HIT[u] || 0) + 1; rs.setHeader('content-type', 'image/jpeg'); return rs.end(PH); } if (u === '/memo-data.enc') { rs.setHeader('content-type', 'application/json'); return rs.end(JSON.stringify(enc)); } const f = path.join(DIR, u === '/' ? 'memo.html' : u.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) { rs.setHeader('content-type', 'text/html'); return rs.end(fs.readFileSync(f)); } rs.statusCode = 404; rs.end('nf'); });

(async () => {
  await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/memo.html';
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 390, height: 844 } }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route(/script\.google\.com/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(JSON.parse(r.request().postData() || '{}'))) }));
  await pg.route(/ntfy\.sh|api\.github\.com|raw\.githubusercontent/, r => r.abort());
  await pg.addInitScript(() => { window.__shared = []; navigator.canShare = () => true; navigator.share = async o => { window.__shared.push((o.files || []).map(f => f.name + ' ' + f.type)); }; try { navigator.clipboard.writeText = async t => { window.__clip = t; }; } catch (e) {} });
  await pg.goto(URL0); await pg.evaluate(pw => { localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Abbas'); }, PW); await pg.reload();
  await pg.waitForSelector('#feed .design', { timeout: 15000 });
  const out = []; const ok = (n, v) => out.push([n, !!v]);
  const pick = async n => { const ds = await pg.$$('#feed .design'); await (await ds[n].$('.step button:nth-child(3)')).click(); await pg.waitForTimeout(80); };
  await pg.fill('#name', 'NASIR');
  for (let n = 0; n < 8; n++) await pick(n);
  const r8 = await pg.evaluate(async () => { const S = window.__sj; S.setMode('inv'); await new Promise(r => setTimeout(r, 300)); var d = S.B().inv;
    var pg = await S.inv(d); window.__dump = pg.map(c => c.toDataURL('image/jpeg', 0.6)); return { n: pg.length, lines: S.invCalc(d).lines.length }; });
  if (process.env.DUMP) { const u = await pg.evaluate(() => window.__dump); u.forEach((x, i) => fs.writeFileSync(process.env.DUMP + '/inv' + i + '.jpg', Buffer.from(x.split(',')[1], 'base64'))); }
  ok('invoice with 8 designs fits ONE page ' + JSON.stringify(r8), r8.n === 1 && r8.lines === 8);
  const p4 = await pg.evaluate(async () => { const M = window.__memo, s0 = M.state(); var st = {}; Object.keys(s0).slice(0, 4).forEach(k => st[k] = s0[k]); var pp = await M.pages({ st: st, pick: true }); window.__dump = pp.map(c => c.toDataURL('image/jpeg', 0.6)); return pp.length; });
  if (process.env.DUMP) { const u = await pg.evaluate(() => window.__dump); u.forEach((x, i) => fs.writeFileSync(process.env.DUMP + '/pick' + i + '.jpg', Buffer.from(x.split(',')[1], 'base64'))); }
  ok('godown pick list with 4 designs is ONE sheet (was 4) — got ' + p4, p4 === 1);
  const p8 = await pg.evaluate(async () => (await window.__memo.pages({ st: window.__memo.state(), pick: true })).length);
  // 30 Dec 2026 (Abbas, ORD-0044: "The colors has to be visible. This is very small"): a design whose dresses are small on the sheet gets one BIG picture per colour to pick
  const big = await pg.evaluate(async () => { const M = window.__memo, v = Object.values(M.state())[0], T = [], f0 = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t) { T.push(String(t)); return f0.apply(this, arguments); };
    const a = await M.pages({ st: { '30016:2': v, '30016:7': v, '30016:11': v }, pick: true }); const ta = T.splice(0); const b = await M.pages({ st: { '30001:1': v }, pick: true }); const tb = T.splice(0); CanvasRenderingContext2D.prototype.fillText = f0;
    window.__dump2 = a.map(c => c.toDataURL('image/jpeg', .8)); return { na: a.length, a: ta.filter(t => /^Colour \d+$/.test(t)), b: tb.filter(t => /^Colour \d+$/.test(t)) }; });
  if (process.env.DUMP) { const u = await pg.evaluate(() => window.__dump2); u.forEach((x, i) => fs.writeFileSync(process.env.DUMP + '/big' + i + '.jpg', Buffer.from(x.split(',')[1], 'base64'))); }
  ok('12 colours on one photo: each colour to pick is drawn big with its number, still one sheet — ' + JSON.stringify(big), big.na === 1 && big.a.join() === 'Colour 2,Colour 7,Colour 11');
  ok('a design with 2 colours keeps the short block (no big pictures) — ' + JSON.stringify(big.b), big.b.length === 0);
  ok('pick list with 8 designs: 2–3 sheets (was 8) — got ' + p8, p8 >= 2 && p8 <= 3);
  const m8 = await pg.evaluate(async () => (await window.__memo.pages({ st: window.__memo.state() })).length);
  ok('customer order memo unchanged: one design per page — got ' + m8, m8 === 8);
  for (let n = 8; n < 15; n++) await pick(n);
  const r15 = await pg.evaluate(async () => { const S = window.__sj; S.setMode('inv'); await new Promise(r => setTimeout(r, 300)); return (await S.inv(S.B().inv)).length; });
  ok('invoice with 15 designs still prints, on 2 pages — got ' + r15, r15 === 2);
  ok('no page errors ' + errs.join(' | '), !errs.length);
  out.forEach(([n, v]) => console.log((v ? 'ok   ' : 'FAIL ') + n)); const f = out.filter(x => !x[1]).length; console.log(out.length - f + '/' + out.length + ' passed');
  await br.close(); srv.close(); process.exit(f ? 1 : 0);
})();
