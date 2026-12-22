// Prize places builder for prize duels (HQ and the creator page).
// Pick how many places win and the % each gets (or a preset); it shows the £ for each place
// and returns the pence per place (1st, 2nd, ...). Percentages must add up to 100.
(function () {
  var PRESETS = {
    winner: function () { return [100]; },
    p3: function () { return [50, 30, 20]; },
    p3b: function () { return [60, 25, 15]; },
    p5: function () { return [40, 25, 15, 12, 8]; },
    sliding: function (n) { // each place gets about 80% of the one above
      var w = [], t = 0; for (var i = 0; i < n; i++) { w.push(Math.pow(0.8, i)); t += w[i]; }
      return w.map(function (x) { return Math.round((x / t) * 1000) / 10; });
    },
    equal: function (n) { return Array.apply(null, Array(n)).map(function () { return Math.round((100 / n) * 10) / 10; }); }
  };
  var ord = function (n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  var gbp = function (p) { return '£' + (p / 100).toFixed(2); };

  window.PrizePlaces = function (el, getPotPence, onChange) {
    var pct = [50, 30, 20];
    el.innerHTML =
      '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:6px 0">' +
      '<label>Winning places <input type="number" class="pp-n" min="1" max="200" value="3" style="width:70px"></label>' +
      '<label>Split <select class="pp-preset">' +
      '<option value="p3">Top 3: 50 / 30 / 20</option><option value="p3b">Top 3: 60 / 25 / 15</option>' +
      '<option value="p5">Top 5: 40 / 25 / 15 / 12 / 8</option><option value="winner">Winner takes all</option>' +
      '<option value="sliding">Sliding scale (each place a bit less)</option><option value="equal">Equal shares</option>' +
      '<option value="custom">Custom (type the % below)</option></select></label></div>' +
      '<div class="pp-rows" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:6px"></div>' +
      '<p class="pp-sum" style="margin:8px 0 0;font-size:14px"></p>';
    var nEl = el.querySelector('.pp-n'), preEl = el.querySelector('.pp-preset'), rows = el.querySelector('.pp-rows'), sum = el.querySelector('.pp-sum');
    function pence() {
      var pot = getPotPence() || 0, out = pct.map(function (p) { return Math.floor((pot * p) / 100); });
      var total = pct.reduce(function (a, b) { return a + b; }, 0);
      if (Math.abs(total - 100) < 0.05 && out.length) out[0] += pot - out.reduce(function (a, b) { return a + b; }, 0); // pennies to 1st
      return out;
    }
    function draw() {
      var p = pence();
      rows.innerHTML = pct.map(function (v, i) {
        return '<label style="display:flex;gap:6px;align-items:center;font-size:14px"><span style="width:38px">' + ord(i + 1) + '</span>' +
          '<input type="number" data-i="' + i + '" min="0" max="100" step="0.1" value="' + v + '" style="width:64px">% <b>' + gbp(p[i] || 0) + '</b></label>';
      }).join('');
      summary();
    }
    function summary() {
      var total = Math.round(pct.reduce(function (a, b) { return a + b; }, 0) * 10) / 10;
      sum.innerHTML = Math.abs(total - 100) < 0.05
        ? pct.length + ' winning places, adding up to 100% of the pot.'
        : '<b style="color:#b3261e">The places add up to ' + total + '%. They need to add up to 100%.</b>';
      if (onChange) onChange();
    }
    function money() { var p = pence(); rows.querySelectorAll('b').forEach(function (b, i) { b.textContent = gbp(p[i] || 0); }); }
    function preset() {
      var n = Math.max(1, Math.min(200, parseInt(nEl.value, 10) || 1)), k = preEl.value;
      if (k === 'custom') { while (pct.length < n) pct.push(0); pct = pct.slice(0, n); }
      else {
        pct = PRESETS[k](n);
        if (k !== 'sliding' && k !== 'equal') nEl.value = pct.length;
        var t = pct.reduce(function (a, b) { return a + b; }, 0); // fix rounding so it's exactly 100
        pct[0] = Math.round((pct[0] + 100 - t) * 10) / 10;
      }
      draw();
    }
    nEl.oninput = function () { if (['p3', 'p3b', 'p5', 'winner'].indexOf(preEl.value) >= 0) preEl.value = 'sliding'; preset(); };
    preEl.onchange = preset;
    rows.oninput = function (e) { var i = +e.target.dataset.i; if (isNaN(i)) return; pct[i] = parseFloat(e.target.value) || 0; preEl.value = 'custom'; money(); summary(); };
    draw();
    return {
      redraw: function () { money(); summary(); },
      valid: function () { return Math.abs(pct.reduce(function (a, b) { return a + b; }, 0) - 100) < 0.05; },
      pence: pence,
      set: function (places, pot) { if (!places || !places.length || !pot) return; pct = places.map(function (x) { return Math.round((x / pot) * 1000) / 10; }); nEl.value = pct.length; preEl.value = 'custom'; draw(); }
    };
  };
})();
