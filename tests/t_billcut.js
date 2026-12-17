// (harness copied from t_onepage.js) 30 Oct 2026 (Abbas): (1) "Nasir's order: I add more designs (Open as memo → send again) — when I go back it does not show the complete photos":
// the Complete order picture held at most 12 designs and, after a change, the screen kept the OLD saved picture. Now the phone draws it from
// every line of the order and draws it again when the order changes. (2) "I want the bill to be a visible photo, like the catalogue":
// Send / Include & share go out as JPEG pictures of the bill pages; 📄 PDF switches back.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const zlib = require('zlib');
// a 600×400 plain JPEG made here (no image library): a tiny baseline JPEG would need an encoder, so the photo is a PNG served as the thumb
function png(w, h) { const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; const c = PIX(x, y, w, h); raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2]; } }
  const crc = b => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const ch = (ty, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(ty), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))]); }
// a studio line-up 800×600 on a light wall: 4 dresses that do NOT sit on equal quarters (red 40-170, green 215-315 narrow, blue 345-545, yellow 600-770)
const DR = [[40, 170, [200, 30, 30]], [215, 315, [30, 160, 40]], [345, 545, [30, 40, 200]], [600, 770, [230, 200, 20]]];
function PIX(x, y, w, h) { if (y > h * 0.12 && y < h * 0.93) for (const d of DR) if (x >= d[0] && x < d[1]) return d[2]; return [238, 236, 232]; }
const PH = png(800, 600);
const DIR = require('path').join(__dirname, '..'), PW = 'test1234';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
const cards = Array.from({ length: 1 }, (_, i) => ({ id: 'c' + (i + 1), idShort: i + 1, list: 'r', name: 'SJ-' + (30001 + i) + ' (32) colour = (4) (8/8/8/8)', attachments: [{ id: 'a' + (i + 1), mimeType: 'image/jpeg', date: '2026-10-01T00:00:00Z', name: 'x.jpg' }] }));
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


// 17 Dec 2026 (Abbas: "whichever colour the customer has chosen, cut that and show them; full colour = the full photo — in the sale bill the
// colouring is not perfect"): the bill cut each colour as an equal quarter of the line-up, so colour 2 showed a piece of the blue dress next to it.
(async () => {
  await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/memo.html';
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 390, height: 844 } }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route(/script\.google\.com/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(JSON.parse(r.request().postData() || '{}'))) }));
  await pg.route(/ntfy\.sh|api\.github\.com|raw\.githubusercontent/, r => r.abort());
  await pg.goto(URL0); await pg.evaluate(pw => { localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Abbas'); }, PW); await pg.reload();
  await pg.waitForSelector('#feed .design', { timeout: 15000 });
  await pg.fill('#name', 'NASIR');
  const out = []; const ok = (n, v) => out.push([n, !!v]);
  // what colours are on the bill page (count of pixels near each dress colour)
  const bill = async cs => pg.evaluate(async cs => { const S = window.__sj; const st = {}; cs.forEach(c => st['30001:' + c] = { all: true }); S.st(st); S.B().inv = null; S.setMode('inv');
    await new Promise(r => setTimeout(r, 300)); const pages = await S.inv(S.B().inv); const g = pages[0].getContext('2d'), D = g.getImageData(0, 0, pages[0].width, pages[0].height).data;
    const ref = { r: [200, 30, 30], g: [30, 160, 40], b: [30, 40, 200], y: [230, 200, 20] }, n = { r: 0, g: 0, b: 0, y: 0 };
    for (let i = 0; i < D.length; i += 4) for (const k in ref) { const c = ref[k]; if (Math.abs(D[i] - c[0]) < 40 && Math.abs(D[i + 1] - c[1]) < 40 && Math.abs(D[i + 2] - c[2]) < 40) n[k]++; }
    return n; }, cs);
  const cuts = await pg.evaluate(async () => { const im = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.src = 'thumbs/x.jpg'; }); var r = window.__memo.cuts(im, 4).map(v => Math.round(v * 800)); return r; });
  ok('the cutter finds the wall gaps between the dresses ' + JSON.stringify(cuts), cuts[1] >= 170 && cuts[1] <= 215 && cuts[2] >= 315 && cuts[2] <= 345 && cuts[3] >= 545 && cuts[3] <= 600);
  const c2 = await bill([2]); ok('colour 2 alone: only the green dress, nothing of blue / red ' + JSON.stringify(c2), c2.g > 500 && c2.b === 0 && c2.r === 0 && c2.y === 0);
  const c3 = await bill([3]); ok('colour 3 alone: only the blue dress, nothing of green / yellow ' + JSON.stringify(c3), c3.b > 500 && c3.g === 0 && c3.y === 0 && c3.r === 0);
  const c13 = await bill([1, 3]); ok('colours 1 + 3: red and blue only ' + JSON.stringify(c13), c13.r > 300 && c13.b > 300 && c13.g === 0 && c13.y === 0);
  const ca = await bill([1, 2, 3, 4]); ok('every colour: the full photo ' + JSON.stringify(ca), ca.r > 300 && ca.g > 300 && ca.b > 300 && ca.y > 300);
  ok('no page errors ' + errs.join(' | '), !errs.length);
  out.forEach(([n, v]) => console.log((v ? 'ok   ' : 'FAIL ') + n)); const f = out.filter(x => !x[1]).length; console.log(out.length - f + '/' + out.length + ' passed');
  await br.close(); srv.close(); process.exit(f ? 1 : 0);
})();
