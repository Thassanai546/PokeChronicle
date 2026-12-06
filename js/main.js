/* App entry point — state, controls, drawer, dialog, URL hash */
(function () {

  /* ── State ── */
  var allSets     = [];
  var seriesOrder = [];   /* unique series, chronological */
  var displayList = [];   /* what's currently rendered */
  var chapters    = [];   /* rendered chapter elements, for scroll tracking */
  var DEFAULT_SORT = 'desc';  /* newest first */
  var state = { sort: DEFAULT_SORT, limit: 0, search: '', series: '' };
  var pillsSort = null;       /* sort order the era tabs were last built in */

  var setCardsCache = {}; /* setId → { cards, live } from the API */
  var setCardsPending = {}; /* setId → in-flight promise (hover prefetch + dialog share it) */
  var fallbackCache = {}; /* setId → CDN-guessed cards when the API is down */
  var eraTopCache   = {}; /* series → top cards by price */
  var dlgIndex     = -1;
  var dlgTrigger   = null;
  var drawerTrigger = null;

  var PRESETS = [0, 25, 50, 100];
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function $(id) { return document.getElementById(id); }
  function behavior() { return reduceMotion.matches ? 'auto' : 'smooth'; }

  /* ── Derive display list from state ── */
  function getDisplaySets() {
    var list = allSets.slice();

    if (state.series) {
      list = list.filter(function (s) { return s.series === state.series; });
    }
    if (state.search) {
      var q = state.search.toLowerCase();
      list = list.filter(function (s) {
        return s.name.toLowerCase().indexOf(q) !== -1 ||
               s.series.toLowerCase().indexOf(q) !== -1 ||
               (s.ptcgoCode && s.ptcgoCode.toLowerCase() === q);
      });
    }
    if (state.sort === 'desc') list.reverse();
    if (state.limit > 0)       list = list.slice(0, state.limit);

    return list;
  }

  /* ── Header count ── */
  function updateCount() {
    var shown = displayList.length;
    var total = allSets.length;
    $('hdr-count').textContent = shown === total ? total + ' sets' : shown + ' / ' + total + ' sets';
  }

  /* ── URL hash persistence ── */
  function pushHash() {
    var parts = [];
    if (state.sort !== DEFAULT_SORT) parts.push('sort=' + state.sort);
    if (state.limit > 0)      parts.push('limit='  + state.limit);
    if (state.search)         parts.push('search=' + encodeURIComponent(state.search));
    if (state.series)         parts.push('series=' + encodeURIComponent(state.series));
    history.replaceState(null, '', parts.length ? '#' + parts.join('&') : location.pathname + location.search);
  }

  function readHash() {
    var hash = location.hash.slice(1);
    if (!hash) return;
    hash.split('&').forEach(function (part) {
      var eq = part.indexOf('=');
      if (eq === -1) return;
      var key = part.slice(0, eq);
      var val;
      try { val = decodeURIComponent(part.slice(eq + 1)); } catch (e) { return; }
      if (key === 'sort'   && (val === 'asc' || val === 'desc')) state.sort   = val;
      if (key === 'limit'  && /^\d+$/.test(val))                 state.limit  = +val;
      if (key === 'search')                                       state.search = val;
      if (key === 'series')                                       state.series = val;
    });
  }

  /* ── Sticky offset (masthead + sticky controls) ── */
  function stickyOffset() {
    var h = document.querySelector('.masthead').offsetHeight;
    var c = $('controls');
    if (getComputedStyle(c).position === 'sticky') h += c.offsetHeight;
    return h + 16;
  }

  function scrollToY(y) {
    window.scrollTo({ top: Math.max(0, y), behavior: behavior() });
  }

  /* Bring the top of the timeline into view, but only if we've scrolled past it */
  function scrollToTimelineTop() {
    var top = $('tl-wrap').getBoundingClientRect().top + window.scrollY - stickyOffset();
    if (window.scrollY > top) scrollToY(top);
  }

  /* ── Apply state → re-render ── */
  function apply(scroll) {
    displayList = getDisplaySets();
    if (pillsSort !== state.sort) {
      TCG_UI.renderPills(seriesOrder, allSets, state.sort);
      pillsSort = state.sort;
    }
    pushHash();
    updateCount();
    syncControls();
    TCG_UI.renderTimeline(displayList, seriesOrder);
    chapters = Array.prototype.slice.call(document.querySelectorAll('.chapter'));
    trackEra();
    if (scroll) scrollToTimelineTop();
  }

  /* Sync all control UI to match current state */
  function syncControls() {
    document.querySelectorAll('#sort-btns button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.sort === state.sort));
    });
    document.querySelectorAll('#limit-btns button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(+b.dataset.limit === state.limit));
    });
    $('custom-limit').value = PRESETS.indexOf(state.limit) === -1 ? state.limit : '';
    var input = $('search-input');
    if (document.activeElement !== input) input.value = state.search;
    document.querySelectorAll('#era-pills .era-tab').forEach(function (p) {
      p.setAttribute('aria-pressed', String(p.dataset.series === state.series));
    });
  }

  /* ── Controls ── */
  function setupControls() {
    $('sort-btns').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-sort]');
      if (!btn || btn.dataset.sort === state.sort) return;
      state.sort = btn.dataset.sort;
      apply(true);
    });

    $('limit-btns').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-limit]');
      if (!btn || +btn.dataset.limit === state.limit) return;
      state.limit = +btn.dataset.limit;
      apply(true);
    });

    var customEl = $('custom-limit');
    function applyCustom() {
      if (!customEl.value.trim()) return;
      var raw = parseInt(customEl.value, 10);
      var val = isNaN(raw) || raw < 1 ? 0 : raw;
      if (val === state.limit) return;
      state.limit = val;
      apply(true);
    }
    customEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { applyCustom(); customEl.blur(); }
    });
    customEl.addEventListener('change', applyCustom);

    var input = $('search-input');
    var timer = null;
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        state.search = input.value.trim();
        apply(true);
      }, 180);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && input.value) {
        e.preventDefault();
        input.value  = '';
        state.search = '';
        apply(false);
      }
    });

    /* "/" focuses search (common convention) */
    document.addEventListener('keydown', function (e) {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      var t = e.target;
      if (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if ($('set-dialog').open) return;
      e.preventDefault();
      input.focus();
    });

    $('era-pills').addEventListener('click', function (e) {
      var btn = e.target.closest('.era-tab');
      if (!btn || btn.dataset.series === state.series) return;
      state.series = btn.dataset.series;
      apply(true);
      /* Centre the pill within its own scroller only (scrollIntoView would
         also touch the window and cancel the smooth scroll above) */
      var row = $('era-pills');
      row.scrollTo({ left: btn.offsetLeft - (row.clientWidth - btn.offsetWidth) / 2, behavior: behavior() });
    });
  }

  function clearFilters() {
    state.search = '';
    state.series = '';
    state.limit  = 0;
    $('search-input').value = '';
    apply(true);
  }

  /* ── Era drawer ── */
  function openDrawer(trigger) {
    drawerTrigger = trigger || document.activeElement;
    var d = $('era-drawer');
    d.inert = false;
    d.classList.add('open');
    $('drawer-backdrop').hidden = false;
    $('eras-open').setAttribute('aria-expanded', 'true');
    document.body.classList.add('no-scroll');
    var active = d.querySelector('.toc-item[aria-current="true"]') || d.querySelector('.toc-item');
    if (active) {
      var toc = $('era-list');
      toc.scrollTop = active.offsetTop - toc.offsetTop - (toc.clientHeight - active.offsetHeight) / 2;
      active.focus({ preventScroll: true });
    }
  }

  function closeDrawer(restoreFocus) {
    var d = $('era-drawer');
    if (!d.classList.contains('open')) return;
    d.classList.remove('open');
    d.inert = true;
    $('drawer-backdrop').hidden = true;
    $('eras-open').setAttribute('aria-expanded', 'false');
    document.body.classList.remove('no-scroll');
    if (restoreFocus !== false && drawerTrigger && drawerTrigger.focus) drawerTrigger.focus();
  }

  function goToEra(series) {
    closeDrawer(false);
    var el = $(TCG_UI.eraId(series));
    if (!el) {
      /* The era is filtered out: reset filters so the chapter exists */
      state.series = ''; state.search = ''; state.limit = 0;
      $('search-input').value = '';
      apply(false);
      el = $(TCG_UI.eraId(series));
    }
    if (!el) return;
    scrollToY(el.getBoundingClientRect().top + window.scrollY - stickyOffset() + 8);
    el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
  }

  function setupDrawer() {
    $('eras-open').addEventListener('click', function () { openDrawer(this); });
    $('drawer-close').addEventListener('click', function () { closeDrawer(); });
    $('drawer-backdrop').addEventListener('click', function () { closeDrawer(); });
    $('era-list').addEventListener('click', function (e) {
      var btn = e.target.closest('.toc-item');
      if (btn) goToEra(btn.dataset.series);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && $('era-drawer').classList.contains('open')) closeDrawer();
    });
  }

  /* ── Current-era tracking (drawer highlight + masthead label) ── */
  var lastEra = null;
  function trackEra() {
    var line = stickyOffset() + 24;
    var current = null;
    for (var i = 0; i < chapters.length; i++) {
      if (chapters[i].getBoundingClientRect().top <= line) current = chapters[i];
      else break;
    }
    var series = current ? current.dataset.series : null;
    if (series === lastEra) return;
    lastEra = series;

    document.querySelectorAll('#era-list .toc-item').forEach(function (b) {
      if (b.dataset.series === series) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });

    var label = $('now-viewing');
    if (series) {
      var no = document.createElement('span');
      no.textContent = 'Ch.' + TCG_UI.pad2(seriesOrder.indexOf(series) + 1);
      label.replaceChildren(no, document.createTextNode(series));
      label.style.setProperty('--era', TCG_API.getSeriesColor(series));
      label.hidden = false;
    } else {
      label.hidden = true;
    }
  }

  /* ── Scroll-driven UI (one listener, rAF-throttled) ── */
  function setupScroll() {
    var bar  = $('progress');
    var top  = $('scroll-top');
    var raf  = null;

    function update() {
      raf = null;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = 'scaleX(' + (max > 0 ? window.scrollY / max : 0) + ')';
      top.classList.toggle('show', window.scrollY > 700);
      trackEra();
    }

    window.addEventListener('scroll', function () {
      if (!raf) raf = requestAnimationFrame(update);
    }, { passive: true });
    window.addEventListener('resize', function () {
      if (!raf) raf = requestAnimationFrame(update);
    });

    top.addEventListener('click', function () { scrollToY(0); });
    update();
  }

  /* ── Set / era dialog ── */
  var PAGE      = 36;    /* cards per "show more" batch */
  var dlgMode   = 'set'; /* 'set' | 'era' */
  var dlgTab    = 'value';
  var dlgShown  = PAGE;
  var dlgReq    = 0;     /* guards against late responses for a previous view */
  var dlgEra    = null;  /* series shown in era mode */

  function openDialog() {
    var dlg = $('set-dialog');
    if (!dlg.open) dlg.showModal();
    dlg.querySelector('[data-dlg-close]').focus();
  }

  function resetDialogScroll() {
    $('set-dialog').scrollTop = 0;
    $('dlg-body').scrollTop = 0;
  }

  function openSet(setId, trigger) {
    var idx = displayList.findIndex(function (s) { return s.id === setId; });
    if (idx === -1) return;
    dlgTrigger = trigger || null;
    dlgMode  = 'set';
    dlgIndex = idx;
    dlgTab   = 'value';
    showDialogSet();
    openDialog();
  }

  function showDialogSet() {
    var set = displayList[dlgIndex];
    var req = ++dlgReq;
    dlgShown = PAGE;
    TCG_UI.renderDialog(set, dlgIndex, displayList.length);
    TCG_UI.setTab(dlgTab);
    resetDialogScroll();

    if (setCardsCache[set.id]) { renderSetPanel(); return; }
    delete fallbackCache[set.id];
    getSetCards(set)
      .then(function (res) {
        if (!res.live) fallbackCache[set.id] = res;
        if (req === dlgReq) renderSetPanel();
      })
      .catch(function () {
        if (req === dlgReq) TCG_UI.renderPanelError();
      });
  }

  /* One request per set, shared by hover-prefetch and the dialog.
     Only real API results are cached, so a failed load is retried next time. */
  function getSetCards(set) {
    if (setCardsCache[set.id]) return Promise.resolve(setCardsCache[set.id]);
    if (setCardsPending[set.id]) return setCardsPending[set.id];
    var p = TCG_API.fetchSetCards(set).then(function (res) {
      if (res.live) setCardsCache[set.id] = res;
      return res;
    });
    setCardsPending[set.id] = p;
    p.then(clear, clear);
    function clear() { delete setCardsPending[set.id]; }
    return p;
  }

  function renderSetPanel() {
    var set = displayList[dlgIndex];
    var res = setCardsCache[set.id] || fallbackCache[set.id];
    if (!res) return;
    if (dlgTab === 'value') TCG_UI.renderTopCards(res.cards, { live: res.live });
    else                    TCG_UI.renderAllCards(res.cards, dlgShown);
  }

  function switchTab(tab) {
    if (dlgMode !== 'set' || tab === dlgTab) return;
    dlgTab = tab;
    dlgShown = PAGE;
    TCG_UI.setTab(tab);
    renderSetPanel();
  }

  function showMore() {
    var btn = document.querySelector('#dlg-panel [data-more]');
    var firstNew = dlgShown;
    dlgShown += PAGE;
    renderSetPanel();
    /* Move focus to the first newly revealed card so keyboard users keep their place */
    var cards = document.querySelectorAll('#dlg-panel .pv');
    if (btn && cards[firstNew]) cards[firstNew].focus();
  }

  function openEra(series, trigger) {
    var sets = allSets.filter(function (s) { return s.series === series; });
    if (!sets.length) return;
    dlgTrigger = trigger || null;
    dlgMode = 'era';
    dlgEra  = series;
    var req = ++dlgReq;
    TCG_UI.renderEraDialog(series, sets, seriesOrder.indexOf(series) + 1);
    resetDialogScroll();
    openDialog();

    if (eraTopCache[series]) { TCG_UI.renderEraTop(eraTopCache[series]); return; }
    getEraTop(series)
      .then(function (cards) {
        if (req === dlgReq) TCG_UI.renderEraTop(cards);
      })
      .catch(function () {
        if (req === dlgReq) TCG_UI.renderPanelError("Couldn't load prices for this era. The card API may be down.");
      });
  }

  var eraTopPending = {};
  function getEraTop(series) {
    if (eraTopCache[series]) return Promise.resolve(eraTopCache[series]);
    if (eraTopPending[series]) return eraTopPending[series];
    var p = TCG_API.fetchEraTop(series, 12).then(function (cards) {
      eraTopCache[series] = cards;
      return cards;
    });
    eraTopPending[series] = p;
    p.then(clear, clear);
    function clear() { delete eraTopPending[series]; }
    return p;
  }

  /* Start loading a set's cards (or an era's chase cards) when the pointer
     rests on it, so the dialog is usually ready by the time it opens. */
  function setupPrefetch() {
    var wrap = $('tl-wrap'), timer = null, target = null;
    function cancel() { clearTimeout(timer); target = null; }

    wrap.addEventListener('mouseover', function (e) {
      var el = e.target.closest('.set-card, [data-era-top]');
      if (!el || el === target) return;
      cancel();
      target = el;
      timer = setTimeout(function () {
        if (el.dataset.eraTop) { getEraTop(el.dataset.eraTop).catch(function () {}); return; }
        var set = allSets.find(function (s) { return s.id === el.dataset.setId; });
        if (set) getSetCards(set).catch(function () {});
      }, 200);
    });
    wrap.addEventListener('mouseout', function (e) {
      if (target && !target.contains(e.relatedTarget)) cancel();
    });
  }

  function stepDialog(delta) {
    if (dlgMode !== 'set') return;
    var next = dlgIndex + delta;
    if (next < 0 || next >= displayList.length) return;
    dlgIndex = next;
    showDialogSet();
    /* Keep the underlying card in sync so focus returns to the right place */
    dlgTrigger = document.querySelector('.set-card[data-set-id="' + displayList[dlgIndex].id + '"]');
  }

  function setupDialog() {
    var dlg = $('set-dialog');

    $('tl-wrap').addEventListener('click', function (e) {
      var card = e.target.closest('.set-card');
      if (card) { openSet(card.dataset.setId, card); return; }
      var era = e.target.closest('[data-era-top]');
      if (era) { openEra(era.dataset.eraTop, era); return; }
      if (e.target.closest('[data-action="clear-filters"]')) clearFilters();
    });

    dlg.addEventListener('click', function (e) {
      if (e.target === dlg) { dlg.close(); return; }            /* backdrop click */
      if (e.target.closest('[data-dlg-close]')) { dlg.close(); return; }
      var nav = e.target.closest('[data-dlg-nav]');
      if (nav && !nav.disabled) { stepDialog(+nav.dataset.dlgNav); return; }
      var tab = e.target.closest('[data-tab]');
      if (tab) { switchTab(tab.dataset.tab); return; }
      if (e.target.closest('[data-more]')) { showMore(); return; }
      if (e.target.closest('[data-retry]')) {
        if (dlgMode === 'set') { dlgTab = 'value'; showDialogSet(); }
        else if (dlgEra) openEra(dlgEra, dlgTrigger);
      }
    });

    dlg.addEventListener('keydown', function (e) {
      if (e.target.closest && e.target.closest('input, textarea')) return;
      if (e.key === 'ArrowLeft')  { e.preventDefault(); stepDialog(-1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); stepDialog(1); }
    });

    dlg.addEventListener('close', function () {
      dlgReq++;
      if (dlgTrigger && document.contains(dlgTrigger)) {
        dlgTrigger.focus({ preventScroll: true });
        var r = dlgTrigger.getBoundingClientRect();
        if (r.top < stickyOffset() || r.bottom > window.innerHeight) {
          scrollToY(r.top + window.scrollY - stickyOffset() - 20);
        }
      }
    });
  }

  /* ── Hero buttons ── */
  function setupHero() {
    $('hero').addEventListener('click', function (e) {
      var a = e.target.closest('[data-action]');
      if (!a) return;
      if (a.dataset.action === 'open-eras') openDrawer(a);
      if (a.dataset.action === 'start') {
        e.preventDefault();
        scrollToY($('controls').getBoundingClientRect().top + window.scrollY -
          document.querySelector('.masthead').offsetHeight);
      }
    });
    document.querySelector('.brand').addEventListener('click', function (e) {
      e.preventDefault();
      scrollToY(0);
    });
  }

  /* ── Data ── */
  function setData(raw) {
    allSets = raw.slice().sort(function (a, b) {
      return TCG_API.parseDate(a.releaseDate) - TCG_API.parseDate(b.releaseDate);
    });
    seriesOrder = [];

    /* Days since the previous set (chronological), for the gap tag on each card */
    allSets.forEach(function (s, i) {
      s._gapDays = i === 0 ? null : Math.round(
        (TCG_API.parseDate(s.releaseDate) - TCG_API.parseDate(allSets[i - 1].releaseDate)) / 86400000
      );
      if (seriesOrder.indexOf(s.series) === -1) seriesOrder.push(s.series);
    });

    /* Drop a series filter from an old/invalid link */
    if (state.series && seriesOrder.indexOf(state.series) === -1) state.series = '';
  }

  function renderAll() {
    TCG_UI.renderTickers(allSets, seriesOrder);
    TCG_UI.renderHero(allSets, seriesOrder.length);
    TCG_UI.renderToc(seriesOrder, allSets);
    pillsSort = null;   /* force the era tabs to rebuild */
    lastEra = null;
    $('search-input').placeholder = 'Search ' + allSets.length + ' expansions, eras or set codes…';
    apply(false);
  }

  /* Cheap fingerprint to tell whether live data differs from what's shown */
  function fingerprint(sets) {
    return sets.map(function (s) { return s.id + ':' + s.printedTotal + ':' + s.releaseDate; }).sort().join('|');
  }

  /* Quietly check the live API; only re-render if something actually changed */
  function refreshFromLive() {
    TCG_API.fetchLiveSets().then(function (live) {
      if (fingerprint(live) === fingerprint(allSets)) return;
      function update() { setData(live); renderAll(); }
      var dlg = $('set-dialog');
      if (dlg.open) dlg.addEventListener('close', update, { once: true });
      else update();
    }).catch(function (err) {
      console.warn('[BINDER] Live refresh failed; showing saved data.', err);
    });
  }

  /* ── Magazine cover ──
     Stays up until the reader opens it (click, tap, scroll or any key).
     The data loads behind it, so it doubles as the loading screen. */

  function setupCover() {
    var el = $('cover');
    var noop = { ready: function () {} };
    if (!el) return noop;
    if (document.documentElement.classList.contains('no-cover')) { el.remove(); return noop; }

    var dataReady = false, wantOpen = false, opened = false;
    var label = el.querySelector('.cover-open-label');
    document.body.classList.add('no-scroll');
    $('cover-open').focus({ preventScroll: true });

    /* Small images paint instantly; swap in the high-res scans once downloaded */
    el.querySelectorAll('img[data-hires]').forEach(function (img) {
      var hi = new Image();
      hi.onload = function () { img.src = hi.src; };
      hi.src = img.dataset.hires;
    });

    function open() {
      if (opened) return;
      opened = true;
      try { sessionStorage.setItem('binder.opened', '1'); } catch (e) {}
      document.body.classList.remove('no-scroll');
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('wheel', request);
      window.removeEventListener('touchmove', request);
      el.classList.add('opening');
      var page = el.querySelector('.cover-page');
      var remove = function () { if (el.parentNode) el.remove(); };
      page.addEventListener('transitionend', function (e) {
        if (e.target === page && e.propertyName === 'transform') remove();
      });
      setTimeout(remove, 1600);   /* safety net if transitionend doesn't fire */
    }

    function maybeOpen() {
      if (dataReady && wantOpen) open();
    }

    function request() {
      wantOpen = true;
      if (!dataReady && label) label.textContent = 'Loading…';
      maybeOpen();
    }

    function onKey(e) {
      if (e.key === 'Tab') return;   /* let keyboard users reach the button normally */
      e.preventDefault();
      request();
    }

    el.addEventListener('click', request);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('wheel', request, { passive: true });
    window.addEventListener('touchmove', request, { passive: true });

    return { ready: function () { dataReady = true; maybeOpen(); } };
  }

  /* ── Boot ── */
  async function init() {
    var cover = setupCover();
    try {
      readHash();

      var initial = await TCG_API.loadInitialSets();
      setData(initial.sets);

      setupControls();
      setupDrawer();
      setupDialog();
      setupPrefetch();
      setupHero();

      $('loading').hidden = true;
      $('controls').hidden = false;
      $('colophon').hidden = false;

      renderAll();
      setupScroll();
      cover.ready();

      if (initial.source !== 'live') refreshFromLive();

    } catch (err) {
      $('loading').hidden = true;
      $('error').hidden = false;
      cover.ready();   /* open the cover so the error message is visible */
      console.error('[BINDER]', err);
    }
  }

  document.addEventListener('DOMContentLoaded', init);

}());
