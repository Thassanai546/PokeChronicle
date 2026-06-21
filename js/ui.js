/* DOM builders — depends on TCG_API */
var TCG_UI = (function () {

  /* ── Individual set card ── */
  function buildCard(set) {
    var color   = TCG_API.getSeriesColor(set.series);
    var secrets = set.total - set.printedTotal;

    var legalBadges = [
      set.legalities && set.legalities.standard  === 'Legal'
        ? '<span class="badge std">Standard</span>'  : '',
      set.legalities && set.legalities.expanded  === 'Legal'
        ? '<span class="badge exp">Expanded</span>'  : '',
      set.legalities && set.legalities.unlimited === 'Legal'
        ? '<span class="badge unl">Unlimited</span>' : '',
    ].join('');

    return `
      <div class="set-card" data-set-id="${set.id}"
           style="--era-color:${color}">
        <div class="logo-row">
          <img class="logo-img" src="${set.images.logo}"   alt="${set.name}"
               onerror="this.style.display='none'">
          <img class="sym-img"  src="${set.images.symbol}" alt=""
               onerror="this.style.display='none'">
        </div>
        <div class="series-lbl">${set.series}</div>
        <div class="set-name">${set.name}</div>
        <div class="chips">
          <span class="chip hi">${set.printedTotal} cards</span>
          ${secrets > 0 ? `<span class="chip">${secrets} secret${secrets > 1 ? 's' : ''}</span>` : ''}
          ${set.ptcgoCode ? `<span class="chip">${set.ptcgoCode}</span>` : ''}
        </div>
        <div class="set-date">${TCG_API.fmtDate(set.releaseDate)}</div>
        ${legalBadges ? `<div class="legal-row">${legalBadges}</div>` : ''}
        <div class="card-toggle">
          <span class="toggle-arrow">▶</span>
          <span class="toggle-label">Preview cards</span>
        </div>
        <div class="card-gallery"></div>
      </div>`;
  }

  /* ── Sparkline SVG (card counts over time) ── */
  function buildSparkline(sets) {
    if (sets.length < 2) return '';

    var W = 1000, H = 68, pad = 2;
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

    /* Invisible hover hit-targets per set */
    var hitRects = pts.map(function (p) {
      var w = W / sets.length;
      return '<rect class="spark-hit" x="' + (p[0] - w / 2).toFixed(1) + '" y="0"' +
        ' width="' + w.toFixed(1) + '" height="' + H + '"' +
        ' fill="transparent"' +
        ' data-name="' + p[2].name.replace(/"/g, '&quot;') + '"' +
        ' data-count="' + p[2].printedTotal + '"' +
        ' data-x="' + p[0].toFixed(1) + '"' +
        ' data-y="' + p[1].toFixed(1) + '"' +
        '/>';
    }).join('');

    /* Hover dot */
    var dot = '<circle class="sparkline-dot" r="3" cx="0" cy="0"/>';

    return `
      <div class="sparkline-wrap">
        <div class="sparkline-label">Cards per expansion</div>
        <div style="position:relative">
          <svg class="sparkline-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"
               id="sparkline-svg">
            <path class="sparkline-area" d="${areaPath}"/>
            <path class="sparkline-line"  d="${linePath}"/>
            ${dot}
            ${hitRects}
          </svg>
          <div class="sparkline-tooltip" id="spark-tip"></div>
        </div>
      </div>`;
  }

  /* ── Hero stats section (always uses the full dataset) ── */
  function renderHero(allSets) {
    var totalCards = allSets.reduce(function (s, x) { return s + x.printedTotal; }, 0);
    var firstDate  = TCG_API.parseDate(allSets[0].releaseDate);
    var lastDate   = TCG_API.parseDate(allSets[allSets.length - 1].releaseDate);
    var years      = Math.round((lastDate - firstDate) / (365.25 * 86400000));
    var startYear  = allSets[0].releaseDate.split('/')[0];
    var endYear    = allSets[allSets.length - 1].releaseDate.split('/')[0];

    var hero = document.getElementById('hero');
    hero.innerHTML = `
      <div class="hero-profile">
        <img src="images/cynthia.jpg" alt="Thass" class="profile-pic">
        <div class="profile-name">Thass</div>
        <p class="profile-desc">Welcome! Every Pokémon TCG expansion from ${startYear} to ${endYear}, in one place. Which era takes you back? What's your favourite set?</p>
        <p class="profile-desc profile-desc--caps">Search by name, filter by era, or sort and limit the timeline however you like. Click any expansion to preview cards from the set, and use the sidebar to jump between eras instantly.</p>
      </div>
      <div class="stats-row">
        <div class="stat">
          <div class="stat-n">${allSets.length}</div>
          <div class="stat-l">Expansions</div>
        </div>
        <div class="stat">
          <div class="stat-n">${totalCards.toLocaleString()}</div>
          <div class="stat-l">Cards printed</div>
        </div>
        <div class="stat">
          <div class="stat-n">${years}</div>
          <div class="stat-l">Years of history</div>
        </div>
      </div>
      ${buildSparkline(allSets)}`;

    hero.classList.add('show');

    /* Wire sparkline hover after insertion */
    setupSparklineHover();
  }

  function setupSparklineHover() {
    var svg = document.getElementById('sparkline-svg');
    var tip = document.getElementById('spark-tip');
    var dot = svg && svg.querySelector('.sparkline-dot');
    if (!svg || !tip || !dot) return;

    /* Compute the SVG's rendered x-scale factor */
    svg.addEventListener('mousemove', function (e) {
      var target = e.target;
      if (!target.classList.contains('spark-hit')) return;

      var svgRect  = svg.getBoundingClientRect();
      var scaleX   = svgRect.width  / 1000;
      var scaleY   = svgRect.height / 68;
      var cx       = parseFloat(target.dataset.x) * scaleX;
      var cy       = parseFloat(target.dataset.y) * scaleY;

      dot.setAttribute('cx', parseFloat(target.dataset.x));
      dot.setAttribute('cy', parseFloat(target.dataset.y));
      dot.style.opacity = '1';

      tip.textContent = target.dataset.name + ' — ' + target.dataset.count + ' cards';
      tip.style.left  = cx + 'px';
      tip.style.bottom = (svgRect.height - cy + 10) + 'px';
      tip.style.opacity = '1';
    });

    svg.addEventListener('mouseleave', function () {
      dot.style.opacity = '0';
      tip.style.opacity = '0';
    });
  }

  /* ── Timeline — renders the (possibly filtered/sorted) display list ── */
  function renderTimeline(displaySets) {
    var wrap = document.getElementById('tl-wrap');

    /* Disconnect old observer before wiping DOM */
    if (wrap._scrollObs) { wrap._scrollObs.disconnect(); wrap._scrollObs = null; }
    if (wrap._revealObs) { wrap._revealObs.disconnect(); wrap._revealObs = null; }

    wrap.innerHTML = '';

    /* Empty state */
    if (displaySets.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'tl-empty';
      empty.innerHTML = '<strong>No expansions found</strong>Try adjusting your search or filters.';
      wrap.appendChild(empty);
      wrap.classList.add('show');
      return;
    }

    var prevDate   = null;
    var prevYear   = null;
    var prevSeries = null;

    displaySets.forEach(function (set, i) {
      var date   = TCG_API.parseDate(set.releaseDate);
      var yr     = date.getFullYear();
      var color  = TCG_API.getSeriesColor(set.series);

      /* Era anchor — injected once per series change, used by sidebar highlight */
      if (set.series !== prevSeries) {
        var anchor = document.createElement('div');
        anchor.className = 'era-anchor';
        anchor.id = 'era-' + set.series.replace(/[^a-z0-9]/gi, '-').toLowerCase();
        anchor.dataset.series = set.series;
        wrap.appendChild(anchor);
        prevSeries = set.series;
      }

      /* Year badge */
      if (yr !== prevYear) {
        var yb = document.createElement('div');
        yb.className = 'yr-badge';
        yb.innerHTML = '<span>' + yr + '</span>';
        wrap.appendChild(yb);
        prevYear = yr;
      }

      /* Gap indicator */
      if (prevDate !== null) {
        var gl = document.createElement('div');
        gl.className = 'gap-ind';
        gl.innerHTML = '<span>' + TCG_API.fmtGap(date - prevDate) + '</span>';
        wrap.appendChild(gl);
      }

      /* Alternating card row */
      var side = i % 2 === 0 ? 'left' : 'right';
      var row  = document.createElement('div');
      row.className    = 'set-row';
      row.dataset.side = side;
      row.style.setProperty('--era-color', color);
      row.innerHTML = side === 'left'
        ? buildCard(set) + '<div class="spacer"></div>'
        : '<div class="spacer"></div>' + buildCard(set);

      wrap.appendChild(row);
      prevDate = date;
    });

    /* Scroll-reveal IntersectionObserver */
    var revObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('in');
        var card = e.target.querySelector('.set-card');
        if (card) card.classList.add('in');
        revObs.unobserve(e.target);
      });
    }, { threshold: 0.1 });

    wrap.querySelectorAll('.set-row').forEach(function (el) { revObs.observe(el); });
    wrap._revealObs = revObs;

    wrap.classList.add('show');
  }

  return { renderHero, renderTimeline };

}());
