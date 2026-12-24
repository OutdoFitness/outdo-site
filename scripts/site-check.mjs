// Weekly joinoutdo.com check. Runs on GitHub's servers in a hidden browser.
// Prints a JSON report between RESULT markers and exits 1 if anything is broken.
import { chromium } from 'playwright';
import tls from 'node:tls';

const BASE = process.env.BASE || 'https://joinoutdo.com';
const SUPA = 'https://ydwwwpbbpuquylmpewok.supabase.co';
const ANON = 'sb_publishable_sd7YffvVK6HH8SGftETXqQ_9_c6U7K4'; // public key, already in the site
const PRIVATE = ['/account.html', '/dashboard.html', '/reset.html', '/confirmed.html', '/admin.html', '/invoice.html'];
const IGNORE_CONSOLE = /googletagmanager|google-analytics|favicon|ERR_BLOCKED_BY_CLIENT|Failed to load resource.*(401|403)/i;

const problems = [];
const warnings = [];
const pages = [];
const bad = (where, what) => problems.push({ where, what });

async function get(url, opts = {}) {
  try { const r = await fetch(url, { redirect: 'follow', ...opts }); return { status: r.status, text: await r.text() }; }
  catch (e) { return { status: 0, text: String(e) }; }
}

// 1. Sitemap and robots
const sm = await get(`${BASE}/sitemap.xml`);
if (sm.status !== 200) bad('sitemap.xml', `status ${sm.status}`);
const sitemapUrls = [...sm.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
if (sitemapUrls.length < 5) bad('sitemap.xml', `only ${sitemapUrls.length} pages listed`);
for (const f of ['/robots.txt', '/llms.txt']) { const r = await get(BASE + f); if (r.status !== 200) bad(f, `status ${r.status}`); }

// 2. Every page in a real browser (desktop and phone size)
const urls = [...new Set([`${BASE}/`, ...sitemapUrls, ...PRIVATE.map((p) => BASE + p),
  `${BASE}/support.html`, `${BASE}/connect.html`, `${BASE}/rules.html`, `${BASE}/terms.html`, `${BASE}/privacy.html`])];
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const links = new Set();
for (const url of urls) {
  const path = url.replace(BASE, '') || '/';
  const isPrivate = PRIVATE.includes(path);
  for (const phone of [false, true]) {
    const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 900 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message || e)));
    page.on('console', (m) => { if (m.type() === 'error' && !IGNORE_CONSOLE.test(m.text())) errs.push(m.text()); });
    const t0 = Date.now();
    let status = 0;
    try { const r = await page.goto(url, { waitUntil: 'load', timeout: 30000 }); status = r ? r.status() : 0; await page.waitForTimeout(1500); }
    catch (e) { errs.push(`load failed: ${e.message}`); }
    const ms = Date.now() - t0;
    const info = await page.evaluate(() => ({
      title: document.title,
      h1: document.querySelectorAll('h1').length,
      ga: !!document.querySelector('script[src*="googletagmanager"]') || /G-CQS32BLFWT/.test(document.documentElement.innerHTML),
      wide: document.documentElement.scrollWidth > window.innerWidth + 2,
      links: [...document.querySelectorAll('a[href]')].map((a) => a.href),
    })).catch(() => ({ title: '', h1: 0, ga: false, wide: false, links: [] }));
    if (!phone) {
      info.links.filter((h) => h.startsWith(BASE)).forEach((h) => links.add(h.split('#')[0].split('?')[0]));
      pages.push({ path, status, ms, title: info.title });
      if (status !== 200) bad(path, `status ${status}`);
      if (!info.title) bad(path, 'no page title');
      if (!isPrivate && info.h1 !== 1) warnings.push({ where: path, what: `${info.h1} H1 headings (should be 1)` });
      if (!isPrivate && !info.ga) warnings.push({ where: path, what: 'Google Analytics tag missing' });
      if (ms > 8000) warnings.push({ where: path, what: `slow to load (${(ms / 1000).toFixed(1)}s)` });
    } else if (info.wide) warnings.push({ where: path, what: 'wider than a phone screen (sideways scrolling)' });
    for (const e of [...new Set(errs)].slice(0, 3)) bad(`${path}${phone ? ' (phone)' : ''}`, `script error: ${e.slice(0, 200)}`);
    await ctx.close();
  }
}
await browser.close();

// 3. Internal links
for (const l of links) {
  if (urls.includes(l)) continue;
  const r = await get(l, { method: 'HEAD' });
  if (r.status >= 400 || r.status === 0) bad(l.replace(BASE, ''), `broken link (status ${r.status})`);
}

// 4. Live data the public pages rely on
const hdr = { apikey: ANON, Authorization: `Bearer ${ANON}`, 'Content-Type': 'application/json' };
for (const fn of ['public_stats', 'public_payout_feed']) {
  const r = await get(`${SUPA}/rest/v1/rpc/${fn}`, { method: 'POST', headers: hdr, body: '{}' });
  if (r.status !== 200) bad(`data: ${fn}`, `status ${r.status} ${r.text.slice(0, 120)}`);
}
// Checkout must be up: signed-out it should refuse (401/400), never crash (5xx) or vanish (404).
const co = await get(`${SUPA}/functions/v1/stripe-checkout`, { method: 'POST', headers: hdr, body: '{"plan":"monthly"}' });
if (co.status >= 500 || co.status === 404 || co.status === 0) bad('payments: stripe-checkout', `status ${co.status}`);

// 5. Security certificate
const daysLeft = await new Promise((res) => {
  const s = tls.connect(443, 'joinoutdo.com', { servername: 'joinoutdo.com' }, () => {
    const c = s.getPeerCertificate(); s.end(); res(Math.round((new Date(c.valid_to) - Date.now()) / 864e5));
  });
  s.on('error', () => res(-1));
});
if (daysLeft < 0) bad('https', 'could not read the certificate');
else if (daysLeft < 14) warnings.push({ where: 'https', what: `certificate expires in ${daysLeft} days` });

const result = { checked_at: new Date().toISOString(), pages: pages.length, links_checked: links.size, cert_days_left: daysLeft, ok: problems.length === 0, problems, warnings, slowest: [...pages].sort((a, b) => b.ms - a.ms).slice(0, 3) };
console.log('----- RESULT -----');
console.log(JSON.stringify(result, null, 1));
console.log('----- END -----');
process.exit(problems.length ? 1 : 0);
