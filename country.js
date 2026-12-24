/* Shows joinoutdo.com in the visitor's own money (Jared, 23 Dec).
   Rewards are the same share of the Plus price everywhere: £9.99, $9.99, CA$17.99 or €14.99 a month,
   so every amount is the UK figure times (local price / 9.99). Keep in step with the app (src/lib/money.ts)
   and the plus_price_local setting. Country comes from the visitor's choice, else their time zone. */
(function () {
  var C = {
    GB: { name: 'UK', sym: '£', f: 1, minor: 'p', bank: 'UK', m: 9.99, y: 109.99 },
    US: { name: 'US', sym: '$', f: 1, minor: '¢', bank: 'US', m: 9.99, y: 109.99 },
    CA: { name: 'Canada', sym: 'CA$', f: 17.99 / 9.99, minor: '¢', bank: 'Canadian', m: 17.99, y: 204.99 },
    IE: { name: 'Ireland', sym: '€', f: 14.99 / 9.99, minor: 'c', bank: 'Irish', m: 14.99, y: 159.99 }
  };
  var CA_TZ = /^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Moncton|Glace_Bay|Goose_Bay|Whitehorse|Yellowknife|Iqaluit|Rankin_Inlet|Resolute|Cambridge_Bay|Inuvik|Dawson_Creek|Dawson|Fort_Nelson|Creston|Swift_Current|Atikokan|Nipigon|Thunder_Bay|Rainy_River|Pangnirtung|Blanc-Sablon)$/;
  function guess() {
    try {
      var q = new URLSearchParams(location.search).get('country');
      if (q && C[q.toUpperCase()]) { localStorage.setItem('outdo_country', q.toUpperCase()); return q.toUpperCase(); }
      var s = localStorage.getItem('outdo_country'); if (s && C[s]) return s;
    } catch (e) {}
    var tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    if (tz === 'Europe/Dublin') return 'IE';
    if (CA_TZ.test(tz)) return 'CA';
    if (/^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Juneau|Sitka|Indiana\/|Kentucky\/|North_Dakota\/|Menominee|Nome|Adak|Metlakatla|Yakutat)|Pacific\/Honolulu)/.test(tz)) return 'US';
    return 'GB';
  }
  var code = guess(), c = C[code];

  function major(v, dec) {
    if (!dec && v >= 10) v = Math.round(v);
    return c.sym + v.toLocaleString('en-GB', dec || v % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {});
  }
  function local(t) {
    // Real store prices first (Plus is not a straight multiple of the UK price).
    var exact = { '109.99': c.y, '9.17': c.y / 12, '9.89': c.m * 12 - c.y, '9.99': c.m };
    t = t.replace(/(?:£|&pound;)(109\.99|9\.17|9\.89|9\.99)\b/g, function (_, k) { return '\u0000' + exact[k].toFixed(2); });
    t = t.replace(/(?:£|&pound;)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?/g, function (_, w, d) {
      var v = Math.round(Number(w.replace(/,/g, '') + (d || '')) * c.f * 100) / 100;
      return major(c.f === 1 ? Number(w.replace(/,/g, '') + (d || '')) : v, !!d);
    });
    t = t.replace(/£/g, c.sym).replace(/\u0000/g, c.sym);
    t = t.replace(/(^|[^\w.,£$€])(\d+(?:\.\d+)?)p\b/g, function (_, pre, n) {
      var v = n.indexOf('.') >= 0 ? Math.round(Number(n) * c.f * 10) / 10 : Math.round(Number(n) * c.f);
      return pre + (v >= 100 ? major(v / 100, true) : v + c.minor);
    });
    return t.replace(/\bUK bank account/g, c.bank + ' bank account').replace(/\bin pounds\b/g, 'in your own currency');
  }
  function walk(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentNode && n.parentNode.nodeName;
        if (p === 'SCRIPT' || p === 'STYLE' || p === 'NOSCRIPT' || (n.parentNode.closest && n.parentNode.closest('[data-nolocal]'))) return NodeFilter.FILTER_REJECT;
        return /£|\dp\b|UK bank account|in pounds/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
    }), list = [], n;
    while ((n = w.nextNode())) list.push(n);
    list.forEach(function (x) { var v = local(x.nodeValue); if (v !== x.nodeValue) x.nodeValue = v; });
  }

  // Small pill in the corner showing the current country; tap it to choose another (24 Dec: the
  // full bar covered small print on phones).
  function picker() {
    var box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:50;background:#10251C;color:#F4F1EA;border-radius:999px;padding:4px;font:600 13px/1 Inter,system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);display:flex;gap:2px;align-items:center';
    box.setAttribute('data-nolocal', '');
    var label = function (k) { return C[k].name.replace('United Kingdom', 'UK').replace('United States', 'US') + ' ' + C[k].sym.replace('CA', ''); };
    var cur = document.createElement('button');
    cur.type = 'button'; cur.textContent = label(code) + ' \u25BE';
    cur.setAttribute('aria-label', 'Prices shown for ' + C[code].name + '. Change country');
    cur.setAttribute('aria-expanded', 'false');
    cur.style.cssText = 'border:0;border-radius:999px;padding:7px 11px;cursor:pointer;font:inherit;background:#C5F58C;color:#10251C';
    box.appendChild(cur);
    var opts = [];
    ['GB', 'US', 'CA', 'IE'].filter(function (k) { return k !== code; }).forEach(function (k) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = label(k); b.hidden = true;
      b.style.cssText = 'border:0;border-radius:999px;padding:7px 10px;cursor:pointer;font:inherit;background:transparent;color:#F4F1EA';
      b.onclick = function () { try { localStorage.setItem('outdo_country', k); } catch (e) {} location.reload(); };
      opts.push(b); box.appendChild(b);
    });
    cur.onclick = function () {
      var open = cur.getAttribute('aria-expanded') !== 'true';
      cur.setAttribute('aria-expanded', open ? 'true' : 'false');
      opts.forEach(function (b) { b.hidden = !open; });
    };
    document.body.appendChild(box);
  }

  function run() {
    if (code === 'GB') { picker(); return; }
    document.querySelectorAll('.uk-only').forEach(function (e) { e.style.display = 'none'; });
    document.querySelectorAll('.intl-only').forEach(function (e) { e.hidden = false; });
    walk(document.body);
    picker();
    new MutationObserver(function (ms) {
      ms.forEach(function (m) {
        if (m.type === 'characterData') { var v = local(m.target.nodeValue); if (v !== m.target.nodeValue) m.target.nodeValue = v; }
        m.addedNodes && m.addedNodes.forEach(function (a) { if (a.nodeType === 3) { var v = local(a.nodeValue); if (v !== a.nodeValue) a.nodeValue = v; } else if (a.nodeType === 1) walk(a); });
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    try { if (window.oaEv) oaEv('country_view', { country: code }); } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
