/* Giấy chibi xanh lá — shared helpers (mascot SVG, confetti, count-up).
   Loaded only on Construction surfaces + first-run picker. */
(function () {
  // Custom-drawn chibi construction worker: yellow helmet, waving arm,
  // holding a book. Inline SVG, no external artwork.
  var MASCOT = '' +
  '<svg viewBox="0 0 120 120" width="100%" height="100%" role="img" aria-label="Tokutei Gino mascot">' +
    '<ellipse cx="60" cy="112" rx="30" ry="5" fill="#C9D9A8" opacity=".7"/>' +
    '<rect x="44" y="86" width="12" height="22" rx="5" fill="#37474F"/>' +
    '<rect x="64" y="86" width="12" height="22" rx="5" fill="#37474F"/>' +
    '<rect x="40" y="104" width="18" height="7" rx="3.5" fill="#5D4037"/>' +
    '<rect x="62" y="104" width="18" height="7" rx="3.5" fill="#5D4037"/>' +
    '<path d="M38 58 Q60 48 82 58 L86 90 Q60 98 34 90 Z" fill="#43A047"/>' +
    '<path d="M38 58 Q60 48 82 58 L83 68 Q60 59 37 68 Z" fill="#F9A825"/>' +
    '<rect x="56" y="62" width="8" height="30" rx="3" fill="#2E7D32"/>' +
    '<g class="p-arm-wave"><path d="M80 62 Q96 52 98 36" stroke="#FFCCBC" stroke-width="10" stroke-linecap="round" fill="none"/>' +
    '<circle cx="99" cy="33" r="7" fill="#FFCCBC"/></g>' +
    '<path d="M40 64 Q28 74 30 86" stroke="#FFCCBC" stroke-width="10" stroke-linecap="round" fill="none"/>' +
    '<g transform="rotate(-8 34 92)"><rect x="18" y="80" width="30" height="24" rx="3" fill="#FFFDF6" stroke="#558B2F" stroke-width="2.5"/>' +
    '<line x1="33" y1="82" x2="33" y2="102" stroke="#C9D9A8" stroke-width="2"/>' +
    '<line x1="22" y1="88" x2="30" y2="88" stroke="#B5CC8C" stroke-width="2" stroke-linecap="round"/>' +
    '<line x1="22" y1="94" x2="30" y2="94" stroke="#B5CC8C" stroke-width="2" stroke-linecap="round"/>' +
    '<line x1="37" y1="88" x2="44" y2="88" stroke="#B5CC8C" stroke-width="2" stroke-linecap="round"/>' +
    '<line x1="37" y1="94" x2="44" y2="94" stroke="#B5CC8C" stroke-width="2" stroke-linecap="round"/></g>' +
    '<circle cx="60" cy="38" r="24" fill="#FFE0D1"/>' +
    '<circle cx="42" cy="44" r="5" fill="#FFAB91" opacity=".8"/>' +
    '<circle cx="78" cy="44" r="5" fill="#FFAB91" opacity=".8"/>' +
    '<circle cx="51" cy="40" r="3" fill="#263238"/><circle cx="69" cy="40" r="3" fill="#263238"/>' +
    '<circle cx="52" cy="39" r="1" fill="#fff"/><circle cx="70" cy="39" r="1" fill="#fff"/>' +
    '<path d="M54 49 Q60 54 66 49" stroke="#6D4C41" stroke-width="2.5" stroke-linecap="round" fill="none"/>' +
    '<path d="M34 34 Q36 12 60 11 Q84 12 86 34 Z" fill="#FDD835"/>' +
    '<rect x="55" y="6" width="10" height="12" rx="4" fill="#F9A825"/>' +
    '<rect x="30" y="32" width="60" height="7" rx="3.5" fill="#F9A825"/>' +
    '<circle cx="60" cy="24" r="6" fill="#43A047"/><text x="60" y="28" text-anchor="middle" font-size="9" font-weight="bold" fill="#fff">特</text>' +
  '</svg>';


  // Food variant: same chibi, chef hat + apron + tray (Thực phẩm).
  var CHEF = MASCOT
    .replace('<path d="M34 34 Q36 12 60 11 Q84 12 86 34 Z" fill="#FDD835"/>',
             '<circle cx="44" cy="20" r="11" fill="#FFFDF6" stroke="#C9D9A8" stroke-width="2"/><circle cx="60" cy="14" r="13" fill="#FFFDF6" stroke="#C9D9A8" stroke-width="2"/><circle cx="76" cy="20" r="11" fill="#FFFDF6" stroke="#C9D9A8" stroke-width="2"/>')
    .replace('<rect x="55" y="6" width="10" height="12" rx="4" fill="#F9A825"/>','')
    .replace('<rect x="30" y="32" width="60" height="7" rx="3.5" fill="#F9A825"/>',
             '<rect x="36" y="30" width="48" height="8" rx="4" fill="#FFFDF6" stroke="#C9D9A8" stroke-width="2"/>')
    .replace('<circle cx="60" cy="24" r="6" fill="#43A047"/><text x="60" y="28" text-anchor="middle" font-size="9" font-weight="bold" fill="#fff">特</text>','')
    .replace('fill="#43A047"/>','fill="#FB8C00"/>',1);

  function mascotHTML(size, chef) {
    return '<span class="p-mascot" style="width:' + size + 'px;height:' + size + 'px">' + (chef ? CHEF : MASCOT) + '</span>';
  }
  function mountMascots(root) {
    (root || document).querySelectorAll('[data-p-mascot]').forEach(function (el) {
      if (el.dataset.pDone) return;
      el.dataset.pDone = '1';
      var v = el.getAttribute('data-p-mascot') || '';
      el.innerHTML = mascotHTML(parseInt(v.replace('chef',''), 10) || 72, v.indexOf('chef') === 0);
    });
  }

  var reduced = false;
  try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  function confetti() {
    if (reduced) return;
    var box = document.createElement('div');
    box.className = 'p-confetti';
    var colors = ['#43A047', '#FDD835', '#66BB6A', '#FFB74D', '#A5D6A7'];
    for (var i = 0; i < 36; i++) {
      var p = document.createElement('i');
      p.style.left = (Math.random() * 100) + 'vw';
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = (1.1 + Math.random() * 0.9) + 's';
      p.style.animationDelay = (Math.random() * 0.25) + 's';
      p.style.transform = 'rotate(' + (Math.random() * 360) + 'deg)';
      box.appendChild(p);
    }
    document.body.appendChild(box);
    setTimeout(function () { box.remove(); }, 2400);
  }

  function countUp(el, target, suffix) {
    if (!el) return;
    if (reduced) { el.textContent = target + (suffix || ''); return; }
    var start = null, dur = 900;
    function step(ts) {
      if (!start) start = ts;
      var k = Math.min(1, (ts - start) / dur);
      var eased = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(target * eased) + (suffix || '');
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }


  // Whole-app press ripple (round 4): delegated, body.paper only.
  var PRESSABLE = 'button,a[href],[onclick],[role="button"],.p-tile,.p-more-tile,' +
    '.p-set-card,.exam-list a,.opt,.tbn-item,.p-toggle,.lang-card-opt,' +
    '.p-ind-card,.p-group-tile,.rm-row,.p-chip,.deck-btn,.guide-btn,.contact-btn';
  document.addEventListener('pointerdown', function (e) {
    if (reduced || !document.body.classList.contains('paper')) return;
    var el = e.target.closest ? e.target.closest(PRESSABLE) : null;
    if (!el || el.disabled) return;
    el.classList.add('p-pressed');
    setTimeout(function () { el.classList.remove('p-pressed'); }, 180);
    var r = el.getBoundingClientRect();
    if (r.width < 24 || r.height < 18) return;
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    var wrap = document.createElement('span');
    wrap.className = 'p-ripple-wrap';
    var rip = document.createElement('span');
    rip.className = 'p-ripple';
    var d = Math.max(r.width, r.height) * 2.1;
    rip.style.width = rip.style.height = d + 'px';
    rip.style.left = (e.clientX - r.left) + 'px';
    rip.style.top = (e.clientY - r.top) + 'px';
    wrap.appendChild(rip);
    el.appendChild(wrap);
    setTimeout(function () { wrap.remove(); }, 600);
  }, { passive: true });

  window.Paper = { mascotHTML: mascotHTML, mountMascots: mountMascots, confetti: confetti, countUp: countUp };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { mountMascots(); });
  else mountMascots();
})();
