/* DOM builders — depends on TCG_API */
var TCG_UI = (function () {

  var IMG_CDN = 'https://images.pokemontcg.io/';

  /* ── Helpers ── */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function eraId(series) {
    return 'era-' + series.replace(/[^a-z0-9]/gi, '-').toLowerCase();
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function year(set) { return set.releaseDate.split('/')[0]; }

  /* Compact gap label: "+3 wk", "+2 mo", "+1.4 yr" */
  function shortGap(days) {
    if (days == null) return 'First set';
    if (days === 0)   return 'Same day';
    if (days < 14)    return '+' + days + ' d';
    if (days < 60)    return '+' + Math.round(days / 7) + ' wk';
    if (days < 365)   return '+' + Math.round(days / 30) + ' mo';
    return '+' + (days / 365.25).toFixed(1) + ' yr';
  }

  function yearRange(sets) {
    var ys = sets.map(year).sort();
    var a = ys[0], b = ys[ys.length - 1];
    return a === b ? a : a + '–' + b;
  }

  function sumCards(sets) {
    return sets.reduce(function (t, s) { return t + s.printedTotal; }, 0);
  }

  /* ── Tickers (top strip + black era band) ── */
  function renderTickers(allSets, seriesOrder) {
    var latest = allSets[allSets.length - 1];
    var bits = [
      'Pull rates not guaranteed',
      allSets.length + ' expansions',
      year(allSets[0]) + ' — ' + year(latest),
      'Pull rates not guaranteed',
      sumCards(allSets).toLocaleString() + ' cards printed',
      'Latest drop: ' + latest.name,
      'Pull rates not guaranteed',
      seriesOrder.length + ' eras'
    ];
    var line = '<span>+++ ' + bits.map(esc).join(' +++ ') + ' +++</span>';
    document.getElementById('ticker-top').innerHTML = line + line;

    var tones = ['t-lime', 't-grey', 't-white'];
    var band = seriesOrder.map(function (s, i) {
      return '<span class="' + tones[i % 3] + '">' + esc(s) + '</span><span class="t-star">✦</span>';
    }).join('');
    var bandEl = document.getElementById('era-band');
    bandEl.innerHTML = '<div class="era-band-track"><div>' + band + '</div><div>' + band + '</div></div>';
    bandEl.hidden = false;
  }

  /* ── Sparkline SVG (card counts over time) ── */
  function buildSparkline(sets) {
    if (sets.length < 2) return '';

    var W = 1000, H = 100, pad = 4;
    var max = 0;
    sets.forEach(function (s) { if (s.printedTotal > max) max = s.printedTotal; });

    var pts = sets.map(function (s, i) {
      var x = pad + (i / (sets.length - 1)) * (W - 2 * pad);
      var y = H - pad - (s.printedTotal / max) * (H - 2 * pad);
      return [x, y, s];
    });

    var linePath = pts.map(function (p, i) {
      return (i === 0 ? 'M' : 'L') + p[0].toFixed(1) + ',' + p[1].toFixed(1);
    }).join(' ');

    var areaPath = linePath +
      ' L' + pts[pts.length - 1][0].toFixed(1) + ',' + H +
      ' L' + pts[0][0].toFixed(1) + ',' + H + ' Z';

    var w = W / sets.length;
    var hitRects = pts.map(function (p) {
      return '<rect class="spark-hit" x="' + (p[0] - w / 2).toFixed(1) + '" y="0"' +
        ' width="' + w.toFixed(1) + '" height="' + H + '" fill="transparent"' +
        ' data-name="' + esc(p[2].name) + '"' +
        ' data-year="' + year(p[2]) + '"' +
        ' data-count="' + p[2].printedTotal + '"' +
        ' data-x="' + p[0].toFixed(1) + '"' +
        ' data-y="' + p[1].toFixed(1) + '"/>';
    }).join('');

    return '' +
      '<figure class="spark">' +
        '<figcaption class="spark-head">' +
          '<span class="kicker">Cards per expansion</span>' +
          '<span class="spark-hint">Hover or drag to explore</span>' +
        '</figcaption>' +
        '<div class="spark-plot">' +
          '<svg class="spark-svg" id="sparkline-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img"' +
          ' aria-label="Line chart of printed card counts for each set from ' + year(sets[0]) + ' to ' + year(sets[sets.length - 1]) + '. Largest set has ' + max + ' cards.">' +
            '<path class="spark-area" d="' + areaPath + '"/>' +
            '<path class="spark-line" d="' + linePath + '"/>' +
            '<line class="spark-guide" x1="0" x2="0" y1="0" y2="' + H + '"/>' +
            hitRects +
          '</svg>' +
          '<span class="spark-dot" id="spark-dot"></span>' +
          '<div class="spark-tip" id="spark-tip" aria-hidden="true"></div>' +
        '</div>' +
        '<div class="spark-axis"><span>' + year(sets[0]) + '</span><span>' + year(sets[sets.length - 1]) + '</span></div>' +
      '</figure>';
  }

  function setupSparklineHover() {
    var svg = document.getElementById('sparkline-svg');
    var tip = document.getElementById('spark-tip');
    var dot = document.getElementById('spark-dot');
    if (!svg || !tip || !dot) return;
    var guide = svg.querySelector('.spark-guide');
    var hits  = Array.prototype.slice.call(svg.querySelectorAll('.spark-hit'));

    function show(clientX) {
      var r = svg.getBoundingClientRect();
      var i = Math.max(0, Math.min(hits.length - 1, Math.floor((clientX - r.left) / r.width * hits.length)));
      var t = hits[i];
      var x = parseFloat(t.dataset.x), y = parseFloat(t.dataset.y);
      var px = x / 1000 * r.width, py = y / 100 * r.height;

      guide.setAttribute('x1', x); guide.setAttribute('x2', x);
      dot.style.transform = 'translate(' + px + 'px,' + py + 'px)';
      tip.innerHTML = '<b>' + esc(t.dataset.name) + '</b><span>' + t.dataset.year + ' · ' + t.dataset.count + ' cards</span>';
      tip.style.left = Math.max(70, Math.min(r.width - 70, px)) + 'px';
      svg.parentNode.classList.add('active');
    }
    function hide() { svg.parentNode.classList.remove('active'); }

    svg.addEventListener('pointermove', function (e) { show(e.clientX); });
    svg.addEventListener('pointerdown', function (e) { show(e.clientX); });
    svg.addEventListener('pointerleave', hide);
  }

  /* ── Hero ── */
  function renderHero(allSets, seriesCount) {
    var totalCards = sumCards(allSets);
    var first      = allSets[0];
    var latest     = allSets[allSets.length - 1];
    var years      = Math.round(
      (TCG_API.parseDate(latest.releaseDate) - TCG_API.parseDate(first.releaseDate)) / (365.25 * 86400000)
    );
    var startYear = year(first), endYear = year(latest);

    function polaroid(cls, src, label, yr) {
      return '<figure class="polaroid ' + cls + '">' +
        '<figcaption><span>' + esc(label) + '</span><span>' + esc(yr) + '</span></figcaption>' +
        '<img src="' + src + '" alt="" loading="eager" onerror="this.closest(\'figure\').remove()">' +
      '</figure>';
    }

    var hero = document.getElementById('hero');
    hero.innerHTML = '' +
      '<div class="hero-inner">' +
        '<div class="hero-top">' +
          '<div class="hero-copy">' +
            '<p class="kicker kicker--tag">Special Issue · ' + startYear + '–' + endYear + '</p>' +
            '<h1 class="hero-title">From Base Set<br><span class="hl">to right now.</span></h1>' +
            '<p class="hero-sub">From your first Base Set pack to whatever just dropped. It\'s all in here.</p>' +
            '<div class="hero-actions">' +
              '<a class="btn btn-lime" href="#tl-wrap" data-action="start">Start reading <span aria-hidden="true">↓</span></a>' +
              '<button type="button" class="btn btn-outline" data-action="open-eras">Jump to an era</button>' +
            '</div>' +
          '</div>' +
          '<div class="hero-collage" aria-hidden="true">' +
            polaroid('p1', IMG_CDN + 'base1/4.png', 'Base Set', startYear) +
            polaroid('p2', IMG_CDN + latest.id + '/1.png', latest.name, endYear) +
            polaroid('p3', IMG_CDN + 'base1/2.png', 'Base Set', startYear) +
            '<span class="sticker"><b>' + allSets.length + '</b>sets</span>' +
          '</div>' +
        '</div>' +

        '<div class="hero-mid">' +
          '<section class="numbers" aria-labelledby="numbers-h">' +
            '<header class="numbers-head">' +
              '<h2 id="numbers-h">By the numbers</h2>' +
              '<span>' + startYear + ' → ' + endYear + '</span>' +
            '</header>' +
            '<ul class="numbers-row">' +
              '<li class="num">' +
                '<span class="num-idx" aria-hidden="true">01</span>' +
                '<strong class="num-big">' + allSets.length + '</strong>' +
                '<span class="num-cap">sets, and counting.</span>' +
              '</li>' +
              '<li class="num num--lime">' +
                '<span class="num-idx" aria-hidden="true">02</span>' +
                '<strong class="num-big">' + totalCards.toLocaleString() + '</strong>' +
                '<span class="num-cap">cards printed. Good luck finishing that binder.</span>' +
              '</li>' +
              '<li class="num">' +
                '<span class="num-idx" aria-hidden="true">03</span>' +
                '<strong class="num-big">' + years + '</strong>' +
                '<span class="num-cap">years since Base Set hit the shelves.</span>' +
              '</li>' +
            '</ul>' +
          '</section>' +
          '<aside class="editor-note" aria-label="Editor\'s note">' +
            '<p class="editor-tag">Editor\'s note</p>' +
            '<div class="editor-body">' +
              '<img src="images/cynthia.jpg" alt="Thass" class="editor-pic">' +
              '<div>' +
                '<p class="editor-name">Thass</p>' +
                '<p>Welcome! Every Pokémon TCG expansion from ' + startYear + ' to ' + endYear +
                  ', in one place. Which era takes you back? What\'s your favourite set?</p>' +
              '</div>' +
            '</div>' +
          '</aside>' +
        '</div>' +

        buildSparkline(allSets) +
      '</div>' +
      '<p class="hero-giant" aria-hidden="true">' + startYear + '—' + endYear + '</p>';

    hero.hidden = false;
    setupSparklineHover();
  }

  /* ── Set card (grid cell) ── */
  function buildCard(set, i) {
    var color   = TCG_API.getSeriesColor(set.series);
    var secrets = set.total - set.printedTotal;
    var L       = set.legalities || {};
    var date    = TCG_API.fmtDate(set.releaseDate);

    /* Unlimited is legal for nearly every set, so only show the meaningful formats */
    var tags = '' +
      (L.standard === 'Legal' ? '<span class="tag tag-std">Standard</span>' : '') +
      (L.expanded === 'Legal' ? '<span class="tag tag-exp">Expanded</span>' : '');

    var meta = [set.printedTotal + ' cards'];
    if (secrets > 0) meta.push('+' + secrets + ' secret');
    if (set.ptcgoCode) meta.push(set.ptcgoCode);

    var label = set.name + ', ' + set.series + ' era, released ' + date + ', ' +
      set.printedTotal + ' cards. Open card preview';

    var gapTitle = set._gapDays == null
      ? 'First set ever released'
      : set._gapDays === 0 ? 'Released the same day as the previous set'
      : TCG_API.fmtGap(set._gapDays * 86400000) + ' than the previous set';

    return '' +
      '<li class="cell" style="--i:' + Math.min(i, 8) + '">' +
        '<button type="button" class="set-card" data-set-id="' + esc(set.id) + '" aria-haspopup="dialog"' +
        ' aria-label="' + esc(label) + '" style="--era:' + color + '">' +
          '<span class="sc-media">' +
            '<span class="sc-gap" title="' + esc(gapTitle) + '">' + shortGap(set._gapDays) + '</span>' +
            '<img class="sc-sym" src="' + esc(set.images.symbol) + '" alt="" loading="lazy" decoding="async" onerror="this.remove()">' +
            '<img class="sc-logo" src="' + esc(set.images.logo) + '" alt="" loading="lazy" decoding="async"' +
            ' onerror="this.parentNode.classList.add(\'no-logo\')">' +
            '<span class="sc-fallback">' + esc(set.name) + '</span>' +
          '</span>' +
          '<span class="sc-body">' +
            '<span class="sc-date">' + esc(date) + '</span>' +
            '<span class="sc-name">' + esc(set.name) + '</span>' +
            '<span class="sc-meta">' + meta.map(esc).join('<i>/</i>') + '</span>' +
            (tags ? '<span class="sc-tags">' + tags + '</span>' : '') +
            '<span class="sc-cta">Preview cards <span class="sc-arrow" aria-hidden="true">→</span></span>' +
          '</span>' +
        '</button>' +
      '</li>';
  }

  /* ── Chapter (one era) ── */
  function buildChapter(group, seriesOrder) {
    var color = TCG_API.getSeriesColor(group.series);
    var no    = seriesOrder.indexOf(group.series) + 1;
    var sets  = group.sets;

    return '' +
      '<section class="chapter" id="' + eraId(group.series) + '" data-series="' + esc(group.series) + '"' +
      ' style="--era:' + color + '" aria-labelledby="' + eraId(group.series) + '-t">' +
        '<header class="chapter-head">' +
          '<p class="chapter-no">Ch.<b>' + pad2(no) + '</b></p>' +
          '<h2 class="chapter-title" id="' + eraId(group.series) + '-t"><span>' + esc(group.series) + '</span></h2>' +
          '<div class="chapter-side">' +
            '<dl class="chapter-meta">' +
              '<div><dt>Years</dt><dd>' + yearRange(sets) + '</dd></div>' +
              '<div><dt>Sets</dt><dd>' + sets.length + '</dd></div>' +
              '<div><dt>Cards</dt><dd>' + sumCards(sets).toLocaleString() + '</dd></div>' +
            '</dl>' +
            '<button type="button" class="chapter-top" data-era-top="' + esc(group.series) + '" aria-haspopup="dialog">' +
              '<span>Chase cards</span><span aria-hidden="true">★</span>' +
            '</button>' +
          '</div>' +
        '</header>' +
        '<ul class="set-grid">' + sets.map(buildCard).join('') + '</ul>' +
      '</section>';
  }

  /* ── Timeline — renders the (possibly filtered/sorted) display list ── */
  function renderTimeline(displaySets, seriesOrder) {
    var wrap = document.getElementById('tl-wrap');

    if (wrap._revealObs) { wrap._revealObs.disconnect(); wrap._revealObs = null; }

    if (displaySets.length === 0) {
      wrap.innerHTML = '' +
        '<div class="tl-empty">' +
          '<p class="tl-empty-big">Nothing here.</p>' +
          '<p>No expansions match your search or filters.</p>' +
          '<button type="button" class="btn btn-lime" data-action="clear-filters">Clear all filters</button>' +
        '</div>';
      return;
    }

    /* Group by series, keeping the order in which each series first appears */
    var groups = [], map = {};
    displaySets.forEach(function (s) {
      if (!map[s.series]) { map[s.series] = { series: s.series, sets: [] }; groups.push(map[s.series]); }
      map[s.series].sets.push(s);
    });

    wrap.innerHTML = groups.map(function (g) { return buildChapter(g, seriesOrder); }).join('');

    /* Scroll reveal */
    if ('IntersectionObserver' in window) {
      var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          e.target.classList.add('in');
          obs.unobserve(e.target);
        });
      }, { rootMargin: '0px 0px -8% 0px' });
      wrap.querySelectorAll('.set-grid').forEach(function (el) { obs.observe(el); });
      wrap._revealObs = obs;
    } else {
      wrap.querySelectorAll('.set-grid').forEach(function (el) { el.classList.add('in'); });
    }
  }

  /* ── Era drawer list ── */
  function renderToc(seriesOrder, allSets) {
    var list = document.getElementById('era-list');
    list.innerHTML = seriesOrder.map(function (series, i) {
      var sets = allSets.filter(function (s) { return s.series === series; });
      return '' +
        '<li><button type="button" class="toc-item" data-series="' + esc(series) + '"' +
        ' style="--era:' + TCG_API.getSeriesColor(series) + '">' +
          '<span class="toc-no">' + pad2(i + 1) + '</span>' +
          '<span class="toc-name">' + esc(series) + '</span>' +
          '<span class="toc-yr">' + yearRange(sets) + '</span>' +
        '</button></li>';
    }).join('');
  }

  /* ── Era filter: binder divider tabs (ordered to match the current sort) ── */
  function renderPills(seriesOrder, allSets, sort) {
    var el = document.getElementById('era-pills');
    var order = seriesOrder.map(function (s, i) { return { series: s, no: i + 1 }; });
    if (sort === 'desc') order.reverse();

    el.innerHTML = '' +
      '<button type="button" class="era-tab era-tab--all" data-series="">' +
        '<span class="tab-no" aria-hidden="true">★</span>' +
        '<span class="tab-name">All</span>' +
        '<span class="tab-n">' + allSets.length + '<span class="visually-hidden"> sets</span></span>' +
      '</button>' +
      order.map(function (o) {
        var n = allSets.filter(function (s) { return s.series === o.series; }).length;
        return '<button type="button" class="era-tab" data-series="' + esc(o.series) + '"' +
          ' style="--era:' + TCG_API.getSeriesColor(o.series) + '">' +
          '<span class="tab-no"><span class="visually-hidden">Chapter </span>' + pad2(o.no) + '</span>' +
          '<span class="tab-name">' + esc(o.series) + '</span>' +
          '<span class="tab-n">' + n + '<span class="visually-hidden"> sets</span></span>' +
        '</button>';
      }).join('');
  }

  /* ── Set preview dialog ── */
  function renderDialog(set, idx, total) {
    var color   = TCG_API.getSeriesColor(set.series);
    var secrets = set.total - set.printedTotal;
    var L       = set.legalities || {};
    var formats = ['standard', 'expanded', 'unlimited'].filter(function (f) { return L[f] === 'Legal'; })
      .map(function (f) { return f.charAt(0).toUpperCase() + f.slice(1); });

    document.getElementById('dlg-count').textContent = 'Set ' + (idx + 1) + ' of ' + total;
    var prev = document.getElementById('dlg-prev'), next = document.getElementById('dlg-next');
    prev.hidden = next.hidden = false;
    prev.disabled = idx <= 0;
    next.disabled = idx >= total - 1;

    function fact(k, v) { return '<div><dt>' + k + '</dt><dd>' + esc(v) + '</dd></div>'; }

    document.getElementById('dlg-body').innerHTML = '' +
      '<div class="dlg-info" style="--era:' + color + '">' +
        '<div class="dlg-media"><img src="' + esc(set.images.logo) + '" alt="' + esc(set.name) + ' logo" onerror="this.remove()"></div>' +
        '<p class="kicker"><span class="dot" aria-hidden="true"></span>' + esc(set.series) + ' era</p>' +
        '<h2 class="dlg-title" id="dlg-title">' + esc(set.name) + '</h2>' +
        '<dl class="facts">' +
          fact('Released', TCG_API.fmtDate(set.releaseDate)) +
          fact('Printed cards', set.printedTotal) +
          fact('Secret rares', secrets > 0 ? secrets : 'None') +
          (set.ptcgoCode ? fact('Set code', set.ptcgoCode) : '') +
          fact('Legal in', formats.length ? formats.join(', ') : 'None') +
        '</dl>' +
      '</div>' +
      '<div class="dlg-cards">' +
        '<div class="dlg-tabs">' +
          '<div class="seg seg--sm" role="group" aria-label="Card view">' +
            '<button type="button" data-tab="value" aria-pressed="true">Chase cards</button>' +
            '<button type="button" data-tab="all" aria-pressed="false">All cards <span class="seg-n" id="dlg-all-n">' + set.total + '</span></button>' +
          '</div>' +
        '</div>' +
        '<div id="dlg-panel" aria-live="polite">' + loadingBlock('Loading cards…') + '</div>' +
      '</div>';
  }

  function loadingBlock(text) {
    return '<div class="pv-loading"><img src="images/loading.gif" alt="" class="loading-gif loading-gif--sm"><span>' + esc(text) + '</span>' +
      '<span class="pv-slow">The card API is being slow, still trying…</span></div>';
  }

  function setPanel(html) {
    var p = document.getElementById('dlg-panel');
    if (p) p.innerHTML = html;
  }

  function setTab(tab) {
    document.querySelectorAll('#dlg-body [data-tab]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
    });
  }

  function priceNote(cards) {
    var p = null;
    cards.some(function (c) { if (c.price && c.price.updated) { p = c.price; return true; } return false; });
    return '<p class="price-note">' +
      (p ? 'Market prices from ' + esc(p.source) + ', updated ' + esc(p.updated) + '. ' : '') +
      'Prices are estimates for the most valuable printing of each card and change daily.</p>';
  }

  /* Ranked grid: rank, image, name, set/rarity, price */
  function topCardsHtml(cards, showSet) {
    return '<ol class="top-grid">' + cards.map(function (c, i) {
      var big = c.images.large || c.images.small || '';
      var sub = [showSet ? c.setName : '', c.number ? '#' + c.number : '', c.rarity].filter(Boolean).join(' · ');
      return '' +
        '<li class="top-card">' +
          '<a class="top-img" href="' + esc(big) + '" target="_blank" rel="noopener"' +
          ' aria-label="' + esc(c.name) + ', full-size image (opens in new tab)">' +
            '<span class="top-rank" aria-hidden="true">' + pad2(i + 1) + '</span>' +
            '<img src="' + esc(c.images.small) + '" alt="" loading="lazy">' +
          '</a>' +
          '<div class="top-info">' +
            '<p class="top-name"><span class="visually-hidden">Rank ' + (i + 1) + ': </span>' + esc(c.name) + '</p>' +
            '<p class="top-sub">' + esc(sub) + '</p>' +
            '<a class="top-price" href="' + esc(c.price.url) + '" target="_blank" rel="noopener"' +
            ' aria-label="' + esc(TCG_API.fmtPrice(c.price)) + ' on ' + esc(c.price.source) + ' (opens in new tab)">' +
              '<b>' + esc(TCG_API.fmtPrice(c.price)) + '</b>' +
              (c.price.variant ? '<span>' + esc(c.price.variant) + '</span>' : '') +
            '</a>' +
          '</div>' +
        '</li>';
    }).join('') + '</ol>';
  }

  function renderTopCards(cards, opts) {
    opts = opts || {};
    if (!opts.live) {
      setPanel('<div class="pv-msg">Prices are unavailable right now because the card API isn\'t responding.' +
        '<span class="pv-actions"><button type="button" class="btn btn-lime" data-retry>Try again</button>' +
        '<button type="button" class="btn btn-outline" data-tab="all">Browse all cards</button></span></div>');
      return;
    }
    var top = TCG_API.topByPrice(cards, 12);
    if (!top.length) {
      setPanel('<div class="pv-msg">No price data for this set.' +
        '<button type="button" class="btn btn-outline" data-tab="all">Browse all cards instead</button></div>');
      return;
    }
    setPanel(topCardsHtml(top, false) + priceNote(top));
  }

  /* Plain card grid, revealed in batches */
  function renderAllCards(cards, shown) {
    if (!cards.length) { setPanel('<p class="pv-msg">No card images available for this set.</p>'); return; }
    var slice = cards.slice(0, shown);
    var left  = cards.length - slice.length;
    setPanel(
      '<div class="pv-grid">' + slice.map(function (c) {
        var big = c.images.large || c.images.small || '';
        var label = (c.name ? c.name + ', ' : '') + 'card ' + c.number;
        return '<a class="pv" href="' + esc(big) + '" target="_blank" rel="noopener" aria-label="' + esc(label) + ', full size (opens in new tab)">' +
          '<img src="' + esc(c.images.small) + '" alt="" loading="lazy" onerror="this.closest(\'a\').remove()">' +
          '<span class="pv-no">' + esc(c.number) + '</span>' +
        '</a>';
      }).join('') + '</div>' +
      (left > 0
        ? '<button type="button" class="btn btn-lime pv-more" data-more>Show ' + Math.min(left, 36) + ' more <span class="pv-more-n">(' + left + ' left)</span></button>'
        : '')
    );
    var n = document.getElementById('dlg-all-n');
    if (n) n.textContent = cards.length;
  }

  function renderPanelError(text) {
    setPanel('<div class="pv-msg">' + esc(text || 'Couldn\'t load cards.') +
      '<span class="pv-actions"><button type="button" class="btn btn-lime" data-retry>Try again</button></span></div>');
  }

  /* ── Era chase-cards dialog ── */
  function renderEraDialog(series, sets, no) {
    var color = TCG_API.getSeriesColor(series);
    var biggest = sets.reduce(function (a, b) { return b.printedTotal > a.printedTotal ? b : a; }, sets[0]);

    document.getElementById('dlg-count').textContent = 'Chapter ' + pad2(no) + ' · Chase cards';
    document.getElementById('dlg-prev').hidden = true;
    document.getElementById('dlg-next').hidden = true;

    function fact(k, v) { return '<div><dt>' + k + '</dt><dd>' + esc(v) + '</dd></div>'; }

    document.getElementById('dlg-body').innerHTML = '' +
      '<div class="dlg-info" style="--era:' + color + '">' +
        '<div class="dlg-media dlg-media--era"><span class="chapter-no">Ch.<b>' + pad2(no) + '</b></span></div>' +
        '<p class="kicker"><span class="dot" aria-hidden="true"></span>Era spotlight</p>' +
        '<h2 class="dlg-title" id="dlg-title">' + esc(series) + '</h2>' +
        '<dl class="facts">' +
          fact('Years', yearRange(sets)) +
          fact('Sets', sets.length) +
          fact('Printed cards', sumCards(sets).toLocaleString()) +
          fact('Biggest set', biggest.name + ' (' + biggest.printedTotal + ')') +
        '</dl>' +
      '</div>' +
      '<div class="dlg-cards">' +
        '<p class="kicker">Top 12 of the era · ranked by market price</p>' +
        '<div id="dlg-panel" aria-live="polite">' + loadingBlock('Ranking cards…') + '</div>' +
      '</div>';
  }

  function renderEraTop(cards) {
    if (!cards.length) { setPanel('<p class="pv-msg">No price data for this era.</p>'); return; }
    setPanel(topCardsHtml(cards, true) + priceNote(cards));
  }

  return {
    renderHero: renderHero,
    renderTickers: renderTickers,
    renderTimeline: renderTimeline,
    renderToc: renderToc,
    renderPills: renderPills,
    renderDialog: renderDialog,
    renderTopCards: renderTopCards,
    renderAllCards: renderAllCards,
    renderPanelError: renderPanelError,
    renderEraDialog: renderEraDialog,
    renderEraTop: renderEraTop,
    setTab: setTab,
    eraId: eraId,
    pad2: pad2
  };

}());
