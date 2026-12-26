// The bill's own link (26 Dec 2026). Abbas saw it on INV-0121 ("the tap is good") and the pictures of the page it opens ("Yes, go for this ... any bill
// that has been pressed green"): a green-pressed invoice carries a QR + TAP OR SCAN left of its totals, a real tap area in the PDF, and the same link
// as the words under the bill (a photo cannot be tapped). The link is the bill's own: my.html?b=<number>.<12 letters>. Since the evening of 26 Dec the
// letters come from the relay with the confirmed number (bills op next; the real relay.gs is checked in t_pages.js and t_pgapp.js) - a relay that
// gives none (its older version) means a bill without a link, whatever the switch says.
// It is OFF until the page side can answer such a link (billlink.json {"on": 1}); one phone alone: memo.html#bl=1. Checks: off = a bill exactly
// as before; on = the letters are saved in the bill, the QR on the paper is the QR of that link, the PDF has one tap area with that link and is still
// a sound file, the words carry it; a draft, a cancelled green button and a receipt carry none. (Harness as in t_green.js.)
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = path.join(__dirname, '..'), PW = 'test1234', SITE = 'https://abbas911-prog.github.io/sj-designs/';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
const cards = [{ id: 'c1', idShort: 1, list: 'r', name: 'SJ-18634 (160) colour = (2) (80/80)', attachments: [] }];
const enc = lock({ updated: new Date().toISOString(), cards });
const BILLS = {}, custPosts = []; let refuse = null, GATE = 0, NOLK = false;
const LK = ref => { const C = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; return [...crypto.createHash('sha256').update('t|' + ref).digest()].slice(0, 12).map(x => C[x % 57]).join(''); };
function relay(b) { const req = JSON.parse(b.req || '{}');
  if (b.job === 'bills') { if (req.op === 'list') return { ok: true, bills: Object.values(BILLS).map(x => Object.assign({}, x, { data: undefined })) };
    if (req.op === 'get') return BILLS[req.ref] ? Object.assign({ ok: true }, BILLS[req.ref]) : { ok: false, error: 'not saved' };
    if (req.op === 'next') return NOLK ? { ok: true, ref: req.ref } : { ok: true, ref: req.ref, lk: req.type === 'inv' ? LK(req.ref) : '' };
    if (req.op === 'put') { BILLS[req.ref] = Object.assign({}, BILLS[req.ref] || {}, req, { updated: new Date().toISOString() }); return { ok: true, ref: req.ref, status: req.status }; }
    return { ok: true }; }
  if (b.job === 'cust') { if (req.op === 'post') { custPosts.push(req); return { ok: true, name: req.name, bal: 0, n: 1 }; } if (req.op === 'names') return { ok: true, names: ['#50 Matiullah Naif'] };
    if (req.op === 'get') return { ok: true, found: true, name: '#50 Matiullah Naif', open: 0, odate: '2026-10-01', bal: 100, n: 1, entries: [] }; return { ok: true, list: [] }; }
  if (b.job === 'cchat') { if (/ntfy/.test(req.op)) return { ok: true }; return { ok: true, customers: [], orders: [] }; }
  if (b.job === 'orders') return { ok: true, orders: [] };
  if (b.job === 'live') return { ok: true, cards };
  return { ok: true }; }
const srv = http.createServer((rq, rs) => { const u = rq.url.split('?')[0]; if (u === '/memo-data.enc') { rs.setHeader('content-type', 'application/json'); return rs.end(JSON.stringify(enc)); }
  if (u === '/billlink.json') { rs.setHeader('content-type', 'application/json'); return rs.end(JSON.stringify({ on: GATE })); }
  const f = path.join(DIR, u.slice(1) || 'memo.html'); if (!/costs?\.enc|costing/.test(u) && fs.existsSync(f) && fs.statSync(f).isFile()) { rs.setHeader('content-type', u.endsWith('.html') ? 'text/html' : u.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); return rs.end(fs.readFileSync(f)); } rs.statusCode = 404; rs.end('nf'); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const URL0 = 'http://localhost:' + srv.address().port + '/memo.html';
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 390, height: 844 } }); const errs = [], alerts = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => { alerts.push(d.message()); if (refuse && refuse.test(d.message())) d.dismiss(); else d.accept(); });
  await pg.route(/script\.google\.com/, async r => { const b = JSON.parse(r.request().postData() || '{}'), q = JSON.parse(b.req || '{}'); if (/ntfy/.test(q.op)) await new Promise(x => setTimeout(x, 1500)); r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(b)) }); });
  await pg.route(/ntfy\.sh|github/, r => r.abort());
  await pg.addInitScript(() => { window.__shares = []; window.navigator.canShare = () => true; window.navigator.share = async o => { window.__shares.push({ text: o.text, files: (o.files || []).map(f => f.name + '|' + f.type) }); }; });
  const boot = async hash => { await pg.goto(URL0 + (hash || '')); await pg.evaluate(pw => { localStorage.setItem('sj_memo_pw', pw); localStorage.setItem('sj_me', 'Abbas'); localStorage.setItem('sj_dev', 'devB'); }, PW); await pg.goto(URL0 + (hash || '')); await pg.reload();
    await pg.waitForSelector('#feed .design:not([hidden])', { timeout: 15000 }); await pg.click('#nav button[data-nv="more"]'); await pg.click('.mgrid button[data-go="bills"]'); await pg.waitForTimeout(900); };
  await boot();
  const out = []; const ok = (n, v) => out.push([n, !!v]);
  const newInv = async () => { await pg.evaluate(() => { const S = window.__sj, B = S.B(); B.inv = null; S.st({ '18634:1': { pcs: 4, sets: 0, all: false } }); S.setMode('inv'); }); await pg.waitForTimeout(500);
    await pg.fill('#bform input[data-k="name"]', '#50 Matiullah Naif'); await pg.waitForTimeout(2300); await pg.fill('#bform input[data-p="18634"]', '100'); await pg.waitForTimeout(600); };
  // what the bill on the screen is made of: its letters, the tap areas of its pages, the QR read off the paper (compared with the QR of the link), the PDF taken apart
  const look = () => pg.evaluate(async () => { const S = window.__sj, B = S.B(), d = B.inv, pages = B.pages || [], last = pages[pages.length - 1], L = [].concat.apply([], pages.map(p => p._links || []));
    const buf = new Uint8Array(await B.pdf.arrayBuffer()); let pdf = ''; for (let i = 0; i < buf.length; i++) pdf += String.fromCharCode(buf[i]);
    const xr = pdf.lastIndexOf('xref\n0 '), total = +pdf.slice(xr + 7, xr + 14).split('\n')[0], rows = pdf.slice(pdf.indexOf('\n', xr + 7) + 1).split('\n').slice(1, total); let sound = pdf.indexOf('startxref\n' + xr + '\n') > 0 && rows.length === total - 1;
    rows.forEach((r, i) => { if (pdf.substr(+r.slice(0, 10), String(i + 1).length + 6) !== (i + 1) + ' 0 obj') sound = false; });
    let qr = null; if (L.length) { const m = S.qrMake(L[0].url), g = last.getContext('2d'), sc = Math.max(4, Math.floor(260 / m.n)), x0 = L[0].x + 10, y0 = L[0].y + 10; let same = 0;
      for (let a = 0; a < m.n; a++) for (let b = 0; b < m.n; b++) { const px = g.getImageData(x0 + b * sc + (sc >> 1), y0 + a * sc + (sc >> 1), 1, 1).data; if ((px[0] < 128 ? 1 : 0) === m.m[a * m.n + b]) same++; } qr = { n: m.n, same, all: m.n * m.n, sc }; }
    const rect = (pdf.match(/\/Rect \[([\d. ]+)\]/) || [])[1], uri = (pdf.match(/\/URI \(([^)]*)\)/) || [])[1], mb = (pdf.match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/) || []);
    return { ref: d.ref, st: d.status, lk: d.lk || '', links: L, qr, annots: (pdf.match(/\/Subtype \/Link/g) || []).length, hasAnn: pdf.indexOf('/Annots') > 0, uri, rect: rect ? rect.split(' ').map(Number) : null, mb: [+mb[1], +mb[2]], sound, total, objs: (pdf.match(/\n\d+ 0 obj\n/g) || []).length, share: window.__shares[window.__shares.length - 1] || null, nshare: window.__shares.length, on: S.blOn() }; });
  const saved = ref => { try { return JSON.parse((BILLS[ref] || {}).data || '{}').d || {}; } catch (e) { return {}; } };

  // 1 - the switch is off (as the site has it today): a green bill is exactly as before
  await newInv(); await pg.click('#dinc'); await pg.waitForTimeout(4500);
  const a = await look();
  ok('1 switch off: the bill went green, no block, no tap area in the PDF (its letters wait in the bill)', a.st === 'included' && !a.on && a.lk === LK(a.ref) && a.links.length === 0 && a.annots === 0 && !a.hasAnn && a.sound && a.total === 6);
  ok('1 switch off: the words under the bill are only "INVOICE ' + a.ref + '"', a.share && a.share.text === 'INVOICE ' + a.ref);

  // 2 - on for this phone: the link is the bill's own
  await pg.evaluate(() => localStorage.setItem('sj_bl_try', '1'));
  await newInv(); await pg.click('#dinc'); await pg.waitForTimeout(5000);
  const b = await look(), link = SITE + 'my.html?b=' + b.ref + '.' + b.lk;
  ok('2 on: the bill carries the 12 letters the relay gave with its number, saved with it (' + b.lk + ')', b.st === 'included' && /^[A-HJ-NP-Za-km-z2-9]{12}$/.test(b.lk) && b.lk === LK(b.ref) && saved(b.ref).lk === b.lk && saved(b.ref).lkRef === b.ref && saved(b.ref).status === 'included');
  ok('2 on: one tap area, its link is my.html?b=<number>.<letters>, left of the totals', b.links.length === 1 && b.links[0].url === link && b.links[0].x === 50 && b.links[0].w === 570 && b.links[0].x + b.links[0].w < 640);
  ok('2 on: the QR on the paper is the QR of that link, every square of it (' + (b.qr ? b.qr.same + ' of ' + b.qr.all + ', ' + b.qr.sc + ' px a square' : 'none') + ')', b.qr && b.qr.n === 37 && b.qr.same === b.qr.all && b.qr.sc === 7);
  ok('2 on: the PDF has one tap area with that link and is still a sound file (' + b.objs + ' parts, ' + JSON.stringify(b.rect) + ')', b.annots === 1 && b.uri === link && b.sound && b.total === 7 && b.objs === 6);
  ok('2 on: the tap area in the PDF lies where the block is drawn', b.rect && Math.abs(b.rect[0] - 24) < 0.1 && Math.abs(b.rect[2] - 297.63) < 0.1 && b.rect[1] > 0 && b.rect[3] < b.mb[1] && Math.abs((b.rect[3] - b.rect[1]) - b.links[0].h * 595.28 / 1240) < 0.1 && Math.abs(b.rect[3] - (b.mb[1] - b.links[0].y * 595.28 / 1240)) < 0.1);
  ok('2 on: the words under the bill carry the same link; the bill goes as a photo', b.share && b.share.text === 'INVOICE ' + b.ref + '\n\nYour own page · صفحتك الخاصة\n' + link && /\.jpg\|image\/jpeg$/.test(b.share.files[0] || ''));
  ok('2 on: the statement line is as always (400)', custPosts.filter(p => p.ref === b.ref && p.type === 'inv' && +p.sale === 400).length === 1);

  // 3 - the same green bill opened again from Saved bills: the same link
  await pg.evaluate(() => { const B = window.__sj.B(); B.inv = null; }); await pg.evaluate(r => window.__sj.bsOpen(r), b.ref); await pg.waitForTimeout(3000);
  const c = await look();
  ok('3 opened again: the same letters and the same link on the paper', c.ref === b.ref && c.lk === b.lk && c.links.length === 1 && c.links[0].url === link && c.qr && c.qr.same === c.qr.all);

  // 3b - a green bill that was undone (its pieces went back) and is included again under a new number gets letters of its own
  await pg.evaluate(R => { const s = JSON.parse(localStorage.getItem('sj_stock') || '{}'); s['devB|' + R] = { st: 'returned', op: 'return', ref: R, lines: [], t: Date.now() }; localStorage.setItem('sj_stock', JSON.stringify(s)); }, b.ref);
  await boot(); await pg.evaluate(() => { window.__sj.B().inv = null; }); await pg.evaluate(r => window.__sj.bsOpen(r), b.ref); await pg.waitForTimeout(3000);
  await pg.click('#dinc'); await pg.waitForTimeout(7000);
  const u = await look();
  ok('3b undone, then included again as ' + u.ref + ': letters of its own (' + u.lk + '), the undone bill keeps its own', u.ref !== b.ref && u.st === 'included' && /^[A-HJ-NP-Za-km-z2-9]{12}$/.test(u.lk) && u.lk !== b.lk && saved(b.ref).lk === b.lk && u.links.length === 1 && u.links[0].url === SITE + 'my.html?b=' + u.ref + '.' + u.lk);

  // 4 - Cancel at the last question: nothing is sent, the draft carries no block
  await newInv(); let n0 = (await look()).nshare; refuse = /^Include INV-/; await pg.click('#dinc'); await pg.waitForTimeout(4000); refuse = null;
  const d4 = await look();
  ok('4 Cancel at "Include ...?": not green, nothing shared, no block left on the draft', d4.st !== 'included' && d4.nshare === n0 && d4.links.length === 0 && d4.annots === 0);
  // 5 - the orange button (a draft that goes to the customer before the goods are confirmed): no link
  n0 = d4.nshare; await pg.click('#dsend'); await pg.waitForTimeout(3500);
  const d5 = await look();
  ok('5 a draft sent with the orange button: no block, the words are only its number', d5.nshare === n0 + 1 && d5.share.text === 'INVOICE ' + d5.ref && d5.links.length === 0 && d5.st !== 'included');

  // 6 - the shop's switch is a file on the site; one phone can stay off
  await pg.evaluate(() => localStorage.removeItem('sj_bl_try')); GATE = 1; await boot(); await pg.waitForTimeout(4200);
  const on6 = await pg.evaluate(() => window.__sj.blOn());
  await boot('#bl=0'); await pg.waitForTimeout(4200);
  const off6 = await pg.evaluate(() => ({ on: window.__sj.blOn(), t: localStorage.getItem('sj_bl_try'), hash: location.hash }));
  ok('6 billlink.json {"on":1} switches it on for every phone; memo.html#bl=0 keeps this phone off', on6 === true && off6.on === false && off6.t === '0' && off6.hash === '');
  await boot('#bl='); GATE = 0;
  ok('6 memo.html#bl= puts this phone back to what the shop has', (await pg.evaluate(() => localStorage.getItem('sj_bl_try'))) === null);

  // 6b - a relay that gives no letters (its version before 26 Dec, evening): the bill goes green without a link, even with the switch on
  await pg.evaluate(() => localStorage.setItem('sj_bl_try', '1')); NOLK = true; await newInv(); await pg.click('#dinc'); await pg.waitForTimeout(5000); NOLK = false;
  const g6 = await look();
  ok('6b no letters from the relay: green, no block, no tap area, the words are only its number', g6.st === 'included' && g6.on === true && !g6.lk && g6.links.length === 0 && g6.annots === 0 && g6.share.text === 'INVOICE ' + g6.ref);
  await pg.evaluate(() => localStorage.removeItem('sj_bl_try'));

  // 7 - the QR maker itself, on a link whose QR was checked square by square against a QR library and read back by a QR reader
  const q7 = await pg.evaluate(() => { const r = window.__sj.qrMake('https://abbas911-prog.github.io/sj-designs/my.html?b=INV-0125.Ab3dE5gH1jK2'); let h = 2166136261, dark = 0; for (let i = 0; i < r.m.length; i++) { h ^= r.m[i]; h = Math.imul(h, 16777619) >>> 0; dark += r.m[i]; } return { n: r.n, v: r.v, mask: r.mask, dark, h, long: window.__sj.qrMake(new Array(215).join('x')) }; });
  ok('7 the QR of a known link is the known one (37 squares a side, 700 dark)', q7.n === 37 && q7.v === 5 && q7.mask === 3 && q7.dark === 700 && q7.h === 3485148573 && q7.long === null);
  ok('no page errors', errs.length === 0); if (errs.length) console.log(errs);
  await br.close(); srv.close();
  let fail = 0; out.forEach(([n, v]) => { if (!v) fail++; console.log((v ? 'ok   ' : 'FAIL ') + n); }); console.log(`\n${out.length - fail} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST CRASH', e); process.exit(1); });
