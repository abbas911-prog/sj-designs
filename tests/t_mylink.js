// my.html, the general loader of a customer's page (26 Dec 2026): besides ?c=<page code> it now takes a bill's own link ?b=<bill number>.<12 letters>
// (the block on a green invoice of the SJ app) and asks the relay for it. Checks: the old ?c= link asks exactly as before; ?b= asks op=cget&b=...;
// a page that comes back is shown; no page, or a link that is not a bill link, says "not ready" and asks nothing it should not.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const DIR = path.join(__dirname, '..');
const srv = http.createServer((rq, rs) => { const u = rq.url.split('?')[0], f = path.join(DIR, u.slice(1)); if (fs.existsSync(f) && fs.statSync(f).isFile()) { rs.setHeader('content-type', 'text/html'); return rs.end(fs.readFileSync(f)); } rs.statusCode = 404; rs.end('nf'); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const U = 'http://localhost:' + srv.address().port + '/my.html';
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 390, height: 844 } }); const asked = [], errs = []; let answer = { ok: true, page: '<h1 id="hi">his page</h1>' };
  pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/script\.google\.com/, r => { asked.push(r.request().url().split('/exec')[1]); r.fulfill({ contentType: 'application/json', body: JSON.stringify(answer) }); });
  const out = []; const ok = (n, v) => out.push([n, !!v]);
  const open = async q => { asked.length = 0; await pg.goto(U + q); await pg.waitForTimeout(700); return { asked: asked.slice(), hi: await pg.$('#hi') ? 1 : 0, txt: await pg.evaluate(() => document.body.innerText) }; };
  let r = await open('?c=R8dPmUXx490Q');
  ok('?c=<page code>: asks the relay exactly as before and shows the page', r.asked.length === 1 && r.asked[0] === '?op=cget&pg=R8dPmUXx490Q' && r.hi);
  r = await open('?b=INV-0125.Ab3dE5gH1jK2');
  ok('?b=<bill>.<letters>: asks op=cget&b=INV-0125.Ab3dE5gH1jK2 and shows the page that comes back', r.asked.length === 1 && r.asked[0] === '?op=cget&b=INV-0125.Ab3dE5gH1jK2' && r.hi);
  r = await open('?b=INV-0125.Ab3dE5gH1jK2&fbclid=xyz');
  ok('something added behind the link by an app does not break it', r.asked[0] === '?op=cget&b=INV-0125.Ab3dE5gH1jK2' && r.hi);
  answer = { ok: false, error: 'bad request' }; r = await open('?b=INV-0125.Ab3dE5gH1jK2');
  ok('a relay that does not know bill links yet: "This link is not ready", in Arabic too', r.asked.length === 1 && !r.hi && /This link is not ready/.test(r.txt) && /الرابط غير جاهز/.test(r.txt));
  answer = { ok: true, page: '<h1 id="hi">x</h1>' };
  for (const q of ['?b=INV-0125', '?b=INV-0125.short', '?b=<script>.Ab3dE5gH1jK2', '?b=INV-0125.Ab3dE5gH1jK2x', '']) { r = await open(q); ok('not a bill link (' + (q || 'nothing') + '): nothing is asked, "not ready"', r.asked.length === 0 && !r.hi && /not ready/.test(r.txt)); }
  ok('no page errors', errs.length === 0); if (errs.length) console.log(errs);
  await br.close(); srv.close();
  let fail = 0; out.forEach(([n, v]) => { if (!v) fail++; console.log((v ? 'ok   ' : 'FAIL ') + n); }); console.log(`\n${out.length - fail} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST CRASH', e); process.exit(1); });
