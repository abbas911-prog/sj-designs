// 28 Dec 2026 (Abbas: "I told you to put the direct income tab in the Stock app ... I can't find the tab of direct income"):
// More -> + Direct income (owner phone only). It asks the relay how it reads the line (cashlive read, writes nothing) and posts
// "Income / <what> = <amount> dhs" through the cash door only when the relay answers income. Never on a staff phone.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const DIR = path.join(__dirname, '..'), PW = 'test1234', FILE = process.env.MEMO || 'memo.html';
function lock(obj) { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.pbkdf2Sync(PW, salt, 1000, 32, 'sha256'); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]); return { salt: salt.toString('base64'), iv: iv.toString('base64'), iter: 1000, ct: ct.toString('base64') }; }
const enc = lock({ updated: new Date().toISOString(), cards: [{ id: 'c1', idShort: 1, list: 'r', name: 'SJ-18634 (16) colour = (2) (8/8)', attachments: [] }] });
const W = { knows: true, reads: [], posts: [], done: {}, fail: 0 };
function relay(b) { const req = JSON.parse(b.req);
  if (b.job === 'cashlive') { if (req.op !== 'read') return { ok: false, error: 'bad request' }; W.reads.push(req); if (!req.chk) return { ok: false, error: 'owner password does not match' };
    return { ok: true, reads: req.texts.map(t => { const m = /^income\s*\/\s*(.+?)\s*=\s*([\d.]+)/i.exec(t); return W.knows && m ? { kind: 'income', amount: +m[2], what: m[1] } : { kind: 'expense', amount: 0 }; }) }; }
  if (b.job === 'cash') { if (req.op === 'list') return { ok: true, log: [] }; if (!req.chk) return { ok: false, error: 'owner password does not match' };
    if (W.fail > 0) { W.fail--; return { ok: false, error: 'Slack is busy' }; }
    if (W.done[req.id]) return { ok: true, again: true }; W.done[req.id] = 1; W.posts.push(req); return { ok: true, live: { ok: true, where: 'Main cash +500.00 · SJ 250.00 · SM 250.00' } }; }
  if (b.job === 'cust') return { ok: true, list: [], names: [] };
  if (b.job === 'bills') return { ok: true, bills: [] };
  if (b.job === 'cchat') return { ok: true, customers: [], orders: [] };
  return { ok: true }; }
const srv = http.createServer((rq, rs) => { let u = rq.url.split('?')[0]; if (u === '/memo-data.enc') { rs.setHeader('content-type', 'application/json'); return rs.end(JSON.stringify(enc)); } const f = u === '/memo.html' ? path.join(DIR, FILE) : path.join(DIR, u.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) { rs.setHeader('content-type', 'text/html'); return rs.end(fs.readFileSync(f)); } rs.statusCode = 404; rs.end('nf'); });
async function phone(br, owner) { const pg = await br.newPage({ viewport: { width: 390, height: 844 } }); pg.errs = []; pg.on('pageerror', e => pg.errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route(/script\.google\.com/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(relay(JSON.parse(r.request().postData() || '{}'))) }));
  await pg.route(/ntfy\.sh|api\.github\.com|raw\.githubusercontent|costs\.enc|costing\.enc/, r => r.fulfill({ status: 404, body: 'nf' }));
  await pg.goto(URL0); await pg.evaluate(a => { localStorage.clear(); localStorage.setItem('sj_memo_pw', a[0]); localStorage.setItem('sj_me', a[1] ? 'Abbas' : 'Muhammad'); if (a[1]) { localStorage.setItem('sj_owner', '1'); localStorage.setItem('sj_owner_pin', '1234'); localStorage.setItem('sj_costs', JSON.stringify({ d: '2026-11-20', c: { '18634': 100 } })); } }, [PW, owner]); await pg.reload();
  await pg.waitForSelector('#feed .design', { timeout: 15000 }); return pg; }
let URL0;
(async () => {
  await new Promise(r => srv.listen(0, r)); URL0 = 'http://localhost:' + srv.address().port + '/memo.html';
  const br = await chromium.launch(); const out = [];
  const pg = await phone(br, true);
  await pg.click('#nav [data-nv="more"]'); await pg.waitForTimeout(300);
  const tile = await pg.evaluate(() => { var m = document.getElementById('more'); return /Direct income/.test(m.textContent) && /دخل مباشر/.test(m.textContent); });
  out.push(['owner phone: More has the + Direct income tile', tile]);
  await pg.click('#morebody [data-go="incopen"]'); await pg.waitForTimeout(200);
  out.push(['the tile opens the income screen', await pg.$eval('#inc', e => !e.hidden)]);
  await pg.fill('#incw', 'Commission'); await pg.fill('#inca', '500'); await pg.waitForTimeout(100);
  const ln = await pg.$eval('#incln', e => e.textContent);
  out.push(['it shows the line, Main cash and the two halves', /Income \/ Commission = 500 dhs/.test(ln) && /Main cash goes up by 500\.00/.test(ln) && /SJ's half250\.00/.test(ln) && /SM's half250\.00/.test(ln)]);
  // a relay that does not know income: nothing is posted
  W.knows = false; await pg.click('#incsend'); await pg.waitForTimeout(700);
  out.push(['old relay (would read it as an expense): nothing posted, said so', W.posts.length === 0 && /does not know income/.test(await pg.$eval('#incmsg', e => e.textContent)) && /Nothing was posted/.test(await pg.$eval('#incmsg', e => e.textContent))]);
  // new relay, the post fails once: pressed again = posted ONCE
  W.knows = true; W.fail = 9; await pg.click('#incsend'); await pg.waitForTimeout(2500);
  const m2 = await pg.$eval('#incmsg', e => e.textContent);
  out.push(['a refused post is said, and nothing is entered', W.posts.length === 0 && /Not sent/.test(m2)]);
  W.fail = 0; await pg.click('#incsend'); await pg.waitForTimeout(900);
  out.push(['posted once, exactly "Income / Commission = 500 dhs", with the owner proof', W.posts.length === 1 && W.posts[0].text === 'Income / Commission = 500 dhs' && !!W.posts[0].chk && W.posts[0].photos.length === 0]);
  out.push(['the read check was asked first, with the owner proof', W.reads.length >= 2 && W.reads.every(q => !!q.chk)]);
  out.push(['it says Entered and the boxes are empty again', /Entered/.test(await pg.$eval('#incmsg', e => e.textContent)) && (await pg.$eval('#incw', e => e.value)) === '' && (await pg.$eval('#inca', e => e.value)) === '']);
  await pg.click('#incsend'); await pg.waitForTimeout(400);
  out.push(['an empty screen posts nothing', W.posts.length === 1]);
  await pg.fill('#incw', 'Scrap / sold = x'); await pg.fill('#inca', '120.50'); await pg.click('#incsend'); await pg.waitForTimeout(900);
  out.push(['signs in the words cannot break the line; halves 60.25', W.posts.length === 2 && W.posts[1].text === 'Income / Scrap sold x = 120.5 dhs']);
  out.push(['Close shuts it', await pg.evaluate(() => { document.getElementById('incx').click(); return document.getElementById('inc').hidden; })]);
  out.push(['no page errors (owner)', pg.errs.length === 0]); if (pg.errs.length) console.log(pg.errs);
  // staff phone
  const st = await phone(br, false); const n0 = W.posts.length;
  await st.click('#nav [data-nv="more"]'); await st.waitForTimeout(300);
  out.push(['staff phone: no Direct income tile', !(await st.evaluate(() => /Direct income/.test(document.getElementById('more').textContent)))]);
  await st.evaluate(() => document.getElementById('incopen').click()); await st.waitForTimeout(200);
  out.push(['staff phone: the screen does not open and nothing can be posted', (await st.$eval('#inc', e => e.hidden)) && W.posts.length === n0]);
  out.push(['no page errors (staff)', st.errs.length === 0]); if (st.errs.length) console.log(st.errs);
  let bad = 0; out.forEach(x => { if (!x[1]) bad++; console.log((x[1] ? 'ok   ' : 'FAIL ') + x[0]); }); console.log(out.length - bad + ' / ' + out.length); await br.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
