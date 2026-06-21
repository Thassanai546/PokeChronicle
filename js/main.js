/* App entry point — state, controls, sidebar, URL hash */
(function () {

  /* ── State ── */
  var allSets = [];
  var state = { sort: 'asc', limit: 0, search: '', series: '' };

  /* Card-preview cache: setId → array of card objects */
  var previewCache = {};

  /* ── Derive display list from state ── */
  function getDisplaySets() {
    var list = allSets.slice();

    if (state.series) {
      list = list.filter(function (s) { return s.series === state.series; });
    }
    if (state.search) {
      var q = state.search.toLowerCase();
      list = list.filter(function (s) { return s.name.toLowerCase().indexOf(q) !== -1; });
    }
    if (state.sort === 'desc') list = list.reverse();
    if (state.limit > 0)      list = list.slice(0, state.limit);

    return list;
  }

  /* ── Header count ── */
  function updateCount() {
    var shown = getDisplaySets().length;
    var total = allSets.length;
    var el    = document.getElementById('hdr-count');
    el.textContent = shown === total
      ? total + ' expansions'
      : shown + ' of ' + total;
  }

  /* ── URL hash persistence ── */
  function pushHash() {
    var parts = [];
    if (state.sort   !== 'asc') parts.push('sort='   + state.sort);
    if (state.limit  >  0)      parts.push('limit='  + state.limit);
    if (state.search)           parts.push('search=' + encodeURIComponent(state.search));
    if (state.series)           parts.push('series=' + encodeURIComponent(state.series));
    history.replaceState(null, '', parts.length ? '#' + parts.join('&') : location.pathname);
  }

  function readHash() {
    var hash = location.hash.slice(1);
    if (!hash) return;
    hash.split('&').forEach(function (part) {
      var eq  = part.indexOf('=');
      var key = part.slice(0, eq);
      var val = decodeURIComponent(part.slice(eq + 1));
      if (key === 'sort'   && (val === 'asc' || val === 'desc')) state.sort   = val;
      if (key === 'limit'  && !isNaN(+val))                      state.limit  = +val;
      if (key === 'search')                                       state.search = val;
      if (key === 'series')                                       state.series = val;
    });
  }

  /* ── Apply state → re-render ── */
  function apply(scrollTop) {
    pushHash();
    updateCount();
    syncControls();
    TCG_UI.renderTimeline(getDisplaySets());
    setupSidebarHighlight();
    if (scrollTop !== false) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* Sync all control UI to match current state (used after hash restore) */
  function syncControls() {
    /* Sort */
    document.querySelectorAll('#sort-btns button').forEach(function (b) {
      b.classList.toggle('active', b.dataset.sort === state.sort);
    });
    /* Limit */
    var presets = [0, 25, 50, 100];
    document.querySelectorAll('#limit-btns button').forEach(function (b) {
      b.classList.toggle('active', +b.dataset.limit === state.limit);
    });
    var custom = document.getElementById('custom-limit');
    custom.value = presets.indexOf(state.limit) === -1 ? state.limit : '';
    /* Search */
    document.getElementById('search-input').value = state.search;
    /* Era pills */
    document.querySelectorAll('.era-pill').forEach(function (p) {
      p.classList.toggle('active', p.dataset.series === state.series);
    });
  }

  /* ── Sort controls ── */
  function setupSortControls() {
    document.getElementById('sort-btns').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-sort]');
      if (!btn || btn.dataset.sort === state.sort) return;
      state.sort = btn.dataset.sort;
      apply();
    });
  }

  /* ── Limit controls ── */
  function setLimit(value) {
    state.limit = value;
    var presets = [0, 25, 50, 100];
    document.querySelectorAll('#limit-btns button').forEach(function (b) {
      b.classList.toggle('active', +b.dataset.limit === value);
    });
    if (presets.indexOf(value) !== -1) {
      document.getElementById('custom-limit').value = '';
    }
  }

  function setupLimitControls() {
    document.getElementById('limit-btns').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-limit]');
      if (!btn) return;
      var val = +btn.dataset.limit;
      if (val === state.limit) return;
      setLimit(val);
      apply();
    });

    var customEl = document.getElementById('custom-limit');
    function applyCustom() {
      if (!customEl.value.trim()) return;
      var raw = parseInt(customEl.value, 10);
      var val = isNaN(raw) || raw < 1 ? 0 : raw;
      setLimit(val);
      apply();
    }
    customEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { applyCustom(); customEl.blur(); }
    });
    customEl.addEventListener('blur', applyCustom);
  }

  /* ── Search control ── */
  function setupSearchControl() {
    var input   = document.getElementById('search-input');
    var timeout = null;

    input.addEventListener('input', function () {
      clearTimeout(timeout);
      timeout = setTimeout(function () {
        state.search = input.value.trim();
        apply(false);  /* don't scroll on search — keep viewport position */
      }, 200);
    });

    /* Clear on Escape */
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        input.value  = '';
        state.search = '';
        apply(false);
      }
    });
  }

  /* ── Era filter pills ── */
  function buildEraPills() {
    var seen    = [];
    var pillsEl = document.getElementById('era-pills');

    /* Collect unique series in chronological order */
    allSets.forEach(function (s) {
      if (seen.indexOf(s.series) === -1) seen.push(s.series);
    });

    /* "All" pill */
    var allPill = document.createElement('button');
    allPill.className     = 'era-pill active';
    allPill.dataset.series = '';
    allPill.textContent   = 'All';
    pillsEl.appendChild(allPill);

    seen.forEach(function (series) {
      var color = TCG_API.getSeriesColor(series);
      var pill  = document.createElement('button');
      pill.className      = 'era-pill';
      pill.dataset.series = series;
      pill.style.setProperty('--pill-color', color);
      pill.innerHTML = '<span class="era-pill-dot"></span>' + series;
      pillsEl.appendChild(pill);
    });

    pillsEl.addEventListener('click', function (e) {
      var btn = e.target.closest('.era-pill');
      if (!btn) return;
      var newSeries = btn.dataset.series;
      if (newSeries === state.series) return;
      state.series = newSeries;
      document.querySelectorAll('.era-pill').forEach(function (p) {
        p.classList.toggle('active', p.dataset.series === state.series);
      });
      apply();
    });
  }

  /* ── Era sidebar ── */
  function buildSidebar() {
    var seen    = [];
    var listEl  = document.getElementById('era-list');

    allSets.forEach(function (s) {
      if (seen.indexOf(s.series) === -1) seen.push(s.series);
    });

    seen.forEach(function (series) {
      var color = TCG_API.getSeriesColor(series);
      var li    = document.createElement('li');
      li.dataset.series = series;
      li.style.setProperty('--era-li-color', color);
      li.innerHTML = '<span class="era-li-dot"></span>' + series;
      li.addEventListener('click', function () {
        /* Scroll to this era's anchor */
        var slug   = series.replace(/[^a-z0-9]/gi, '-').toLowerCase();
        var anchor = document.getElementById('era-' + slug);
        if (anchor) {
          anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        /* Also filter to this era */
        state.series = series;
        document.querySelectorAll('.era-pill').forEach(function (p) {
          p.classList.toggle('active', p.dataset.series === state.series);
        });
        /* Close sidebar on narrow screens */
        if (window.innerWidth < 1280) closeSidebar();
        apply(false);
      });
      listEl.appendChild(li);
    });
  }

  function setupSidebarHighlight() {
    var wrap    = document.getElementById('tl-wrap');
    var anchors = Array.from(wrap.querySelectorAll('.era-anchor'));
    if (!anchors.length) return;

    function highlight() {
      var mid     = window.innerHeight * 0.35;
      var current = null;
      anchors.forEach(function (a) {
        if (a.getBoundingClientRect().top <= mid) current = a.dataset.series;
      });
      document.querySelectorAll('#era-list li').forEach(function (li) {
        li.classList.toggle('active', li.dataset.series === current);
      });
    }

    /* Debounce slightly for performance */
    var rafId = null;
    function onScroll() {
      if (rafId) return;
      rafId = requestAnimationFrame(function () { rafId = null; highlight(); });
    }

    /* Remove old listener before attaching a new one */
    if (wrap._sidebarScroll) window.removeEventListener('scroll', wrap._sidebarScroll);
    wrap._sidebarScroll = onScroll;
    window.addEventListener('scroll', onScroll, { passive: true });

    highlight(); /* run once immediately */
  }

  /* Sidebar open/close */
  function openSidebar() {
    document.getElementById('era-sidebar').classList.add('open');
    document.getElementById('sidebar-backdrop').classList.add('show');
  }

  function closeSidebar() {
    document.getElementById('era-sidebar').classList.remove('open');
    document.getElementById('sidebar-backdrop').classList.remove('show');
  }

  function setupSidebarToggle() {
    document.getElementById('sidebar-open').addEventListener('click', openSidebar);
    document.getElementById('sidebar-close').addEventListener('click', closeSidebar);
    document.getElementById('sidebar-backdrop').addEventListener('click', closeSidebar);
  }

  /* ── Scroll-to-top button ── */
  function setupScrollTop() {
    var btn   = document.getElementById('scroll-top');
    var shown = false;

    window.addEventListener('scroll', function () {
      var should = window.scrollY > 400;
      if (should !== shown) {
        shown = should;
        btn.classList.toggle('show', shown);
      }
    }, { passive: true });

    btn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ── Scroll progress bar ── */
  function setupScrollProgress() {
    var bar = document.getElementById('progress');
    window.addEventListener('scroll', function () {
      var pct = window.scrollY /
        (document.documentElement.scrollHeight - window.innerHeight) * 100;
      bar.style.width = pct + '%';
    }, { passive: true });
  }

  /* ── Card gallery expand ── */
  function setupCardExpand() {
    document.getElementById('tl-wrap').addEventListener('click', function (e) {
      var toggle = e.target.closest('.card-toggle');
      if (!toggle) return;

      var card   = toggle.closest('.set-card');
      var setId  = card.dataset.setId;
      var gallery = card.querySelector('.card-gallery');
      var label   = toggle.querySelector('.toggle-label');

      var isExpanded = card.classList.toggle('expanded');
      label.textContent = isExpanded ? 'Hide cards' : 'Preview cards';

      /* Only fetch once */
      if (!isExpanded || gallery.dataset.loaded) return;

      gallery.innerHTML = '<div class="gallery-loading"><img src="images/loading.gif" alt="Loading…" class="loading-gif loading-gif--sm"></div>';

      /* Use cache if available */
      if (previewCache[setId]) {
        renderGallery(gallery, previewCache[setId]);
        return;
      }

      TCG_API.fetchCardPreviews(setId)
        .then(function (cards) {
          previewCache[setId] = cards;
          renderGallery(gallery, cards);
        })
        .catch(function () {
          gallery.innerHTML = '<p class="gallery-err">Could not load card previews.</p>';
          gallery.dataset.loaded = '1';
        });
    });
  }

  function renderGallery(galleryEl, cards) {
    if (!cards.length) {
      galleryEl.innerHTML = '<p class="gallery-err">No card images available.</p>';
    } else {
      galleryEl.innerHTML = cards.map(function (c) {
        return '<img src="' + c.images.small + '" alt="' + c.id + '" loading="lazy">';
      }).join('');
    }
    galleryEl.dataset.loaded = '1';
  }

  /* ── Boot ── */
  async function init() {
    try {
      readHash();

      var raw = await TCG_API.fetchSets();
      allSets = raw.sort(function (a, b) {
        return TCG_API.parseDate(a.releaseDate) - TCG_API.parseDate(b.releaseDate);
      });

      TCG_UI.renderHero(allSets);
      updateCount();

      /* Build sidebar and era pills before first render */
      buildSidebar();
      buildEraPills();

      /* Wire all controls */
      setupSortControls();
      setupLimitControls();
      setupSearchControl();
      setupSidebarToggle();
      setupScrollTop();
      setupScrollProgress();
      setupCardExpand();

      /* Show controls */
      document.getElementById('controls').classList.remove('hidden');

      /* Sync UI to hash-restored state, then render */
      syncControls();
      TCG_UI.renderTimeline(getDisplaySets());
      setupSidebarHighlight();

      document.getElementById('loading').style.display = 'none';

    } catch (err) {
      document.getElementById('loading').style.display = 'none';
      document.getElementById('error').classList.add('show');
      console.error('[TCG Timeline]', err);
    }
  }

  document.addEventListener('DOMContentLoaded', init);

}());
