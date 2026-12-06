/* Pokémon TCG API — data fetching, date utilities, and series metadata */
var TCG_API = (function () {

  var ENDPOINT = 'https://api.pokemontcg.io/v2/sets';

  /* Known series → accent colour */
  var SERIES_COLORS = {
    'Base':                   '#d4a843',
    'Gym':                    '#c49030',
    'Neo':                    '#6db85e',
    'Legendary Collection':   '#b07cd8',
    'e-Card':                 '#52b8d8',
    'EX':                     '#d86845',
    'Diamond & Pearl':        '#5878d8',
    'Platinum':               '#98a8b8',
    'HeartGold & SoulSilver': '#d8a820',
    'Call of Legends':        '#c8904c',
    'Black & White':          '#9098a8',
    'XY':                     '#48b8a8',
    'Sun & Moon':             '#e08038',
    'Sword & Shield':         '#7868e0',
    'Scarlet & Violet':       '#d050a0',
  };

  function getSeriesColor(series) {
    if (SERIES_COLORS[series]) return SERIES_COLORS[series];
    /* Deterministic fallback hue for unknown series */
    var hash = 0;
    for (var i = 0; i < series.length; i++) {
      hash = series.charCodeAt(i) + ((hash << 5) - hash);
    }
    return 'hsl(' + (Math.abs(hash) % 360) + ', 48%, 62%)';
  }

  /* Local snapshot of /v2/sets, served alongside the site (GitHub Pages) */
  var SNAPSHOT = 'data/sets.json';

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  /* GET JSON, retrying on network errors and 5xx/429 responses.
     The pokemontcg.io API frequently returns transient 500/502s. */
  async function fetchJSON(url, attempts) {
    attempts = attempts || 6;   /* backoff 0.4s → 6.4s; the API often fails several times in a row */
    var lastErr;
    for (var i = 0; i < attempts; i++) {
      /* Abort requests that hang so we can retry / fall back instead of waiting forever */
      let ctrl  = typeof AbortController !== 'undefined' ? new AbortController() : null;
      let timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 15000) : null;
      try {
        var r = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
        if (r.ok) return await r.json();
        lastErr = new Error('HTTP ' + r.status);
        if (r.status < 500 && r.status !== 429) break; /* not worth retrying */
      } catch (err) {
        lastErr = err;
      } finally {
        clearTimeout(timer);
      }
      if (i < attempts - 1) await sleep(400 * Math.pow(2, i));
    }
    throw lastErr;
  }

  function num(x) { return typeof x === 'number' && isFinite(x) ? x : null; }

  /* The API occasionally has incomplete entries (e.g. a new set with no
     printedTotal). Fill gaps so one bad record can't break totals/charts. */
  function normalizeSets(list) {
    return (list || []).filter(function (s) {
      return s && s.id && s.name && /^\d{4}\/\d{1,2}\/\d{1,2}$/.test(s.releaseDate || '');
    }).map(function (s) {
      var printed = num(s.printedTotal), total = num(s.total);
      if (printed === null) printed = total !== null ? total : 0;
      if (total === null)   total = printed;
      s.printedTotal = printed;
      s.total        = total;
      s.series       = s.series || 'Other';
      s.images       = s.images || {};
      s.legalities   = s.legalities || {};
      return s;
    });
  }

  /* ── Set list loading: show local data instantly, refresh from the API later ── */
  var CACHE_KEY = 'binder.sets.v1';
  var CACHE_MAX_AGE = 14 * 86400000;   /* two weeks */

  function readCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE_KEY));
      if (c && c.data && Date.now() - c.t < CACHE_MAX_AGE) {
        var sets = normalizeSets(c.data);
        if (sets.length) return sets;
      }
    } catch (e) { /* private mode / corrupt entry */ }
    return null;
  }

  function writeCache(data) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), data: data })); }
    catch (e) { /* storage full or disabled */ }
  }

  /* All sets from the live API (one request; 250 covers the full catalogue) */
  async function fetchLiveSets() {
    var body = await fetchJSON(ENDPOINT + '?pageSize=250', 4);
    var sets = normalizeSets(body && body.data);
    if (!sets.length) throw new Error('Empty response');
    writeCache(sets);
    return sets;
  }

  /* Fast first paint: last visit's cached copy, else the bundled snapshot,
     and only if both are missing, wait on the (slow, flaky) live API. */
  async function loadInitialSets() {
    var cached = readCache();
    if (cached) return { sets: cached, source: 'cache' };
    try {
      var snap = await fetchJSON(SNAPSHOT, 2);
      var sets = normalizeSets(snap.data);
      if (sets.length) return { sets: sets, source: 'snapshot' };
    } catch (e) {
      console.warn('[BINDER] Snapshot unavailable, waiting on live API:', e);
    }
    return { sets: await fetchLiveSets(), source: 'live' };
  }

  var CARDS = ENDPOINT.replace('/sets', '/cards');
  var CARD_FIELDS = 'id,name,number,rarity,images,tcgplayer,cardmarket';

  var VARIANT_LABELS = {
    normal: 'Normal',
    holofoil: 'Holo',
    reverseHolofoil: 'Reverse Holo',
    '1stEditionHolofoil': '1st Ed. Holo',
    '1stEditionNormal': '1st Ed.',
    '1stEdition': '1st Ed.',
    unlimitedHolofoil: 'Unlimited Holo',
    unlimited: 'Unlimited'
  };

  /* Highest market price across a card's printings.
     Prefers TCGplayer (USD); falls back to Cardmarket (EUR). */
  function bestPrice(card) {
    var tp = card.tcgplayer && card.tcgplayer.prices;
    var best = null;
    if (tp) {
      Object.keys(tp).forEach(function (variant) {
        var p = tp[variant] || {};
        var v = num(p.market) !== null ? p.market : num(p.mid);
        if (v !== null && v > 0 && (!best || v > best.value)) {
          best = {
            value: v, currency: 'USD',
            variant: VARIANT_LABELS[variant] || variant,
            source: 'TCGplayer', url: card.tcgplayer.url, updated: card.tcgplayer.updatedAt
          };
        }
      });
    }
    if (!best && card.cardmarket && card.cardmarket.prices) {
      var cm = card.cardmarket.prices;
      var v = num(cm.trendPrice) || num(cm.averageSellPrice);
      if (v) best = { value: v, currency: 'EUR', variant: '', source: 'Cardmarket', url: card.cardmarket.url, updated: card.cardmarket.updatedAt };
    }
    return best;
  }

  function slimCard(c) {
    return {
      id: c.id,
      name: c.name,
      number: c.number || '',
      rarity: c.rarity || '',
      images: c.images || {},
      setName: c.set ? c.set.name : '',
      price: bestPrice(c)
    };
  }

  /* Natural card-number order: 1, 2, 10, 100, then TG01, SV001… */
  function compareNumbers(a, b) {
    var na = /^\d+$/.test(a.number), nb = /^\d+$/.test(b.number);
    if (na !== nb) return na ? -1 : 1;
    var ia = parseInt(a.number.replace(/\D+/g, ''), 10) || 0;
    var ib = parseInt(b.number.replace(/\D+/g, ''), 10) || 0;
    if (na && nb) return ia - ib;
    var pa = a.number.replace(/\d+/g, ''), pb = b.number.replace(/\d+/g, '');
    return pa === pb ? ia - ib : pa < pb ? -1 : 1;
  }

  /* Every card in a set, with prices. Pages through sets larger than 250.
     Resolves { cards, live }. If the API is down, live=false and the cards
     are guessed from the image CDN (no names or prices). */
  async function fetchSetCards(set) {
    try {
      var cards = [], page = 1, totalCount = Infinity;
      while (cards.length < totalCount && page <= 4) {
        var body = await fetchJSON(CARDS + '?q=' + encodeURIComponent('set.id:' + set.id) +
          '&pageSize=250&page=' + page + '&select=' + CARD_FIELDS);
        cards = cards.concat(body.data || []);
        totalCount = body.totalCount || cards.length;
        if (!body.data || !body.data.length) break;
        page++;
      }
      return { cards: cards.map(slimCard).sort(compareNumbers), live: true };
    } catch (err) {
      console.warn('[TCG Timeline] Card API failed, using CDN fallback:', err);
      var guessed = [];
      var n = Math.max(1, Math.min(set.printedTotal || 0, 400));
      for (var i = 1; i <= n; i++) {
        guessed.push({
          id: set.id + '-' + i, name: '', number: String(i), rarity: '', setName: set.name, price: null,
          images: {
            small: 'https://images.pokemontcg.io/' + set.id + '/' + i + '.png',
            large: 'https://images.pokemontcg.io/' + set.id + '/' + i + '_hires.png'
          }
        });
      }
      return { cards: guessed, live: false };
    }
  }

  /* Most valuable cards across a whole era (series). The API sorts by one
     price field at a time, so ask for the top holo and top 1st-edition holo
     printings and merge them. */
  async function fetchEraTop(series, count) {
    count = count || 12;
    var q = encodeURIComponent('set.series:"' + series.replace(/"/g, '') + '"');
    var fields = ['holofoil', '1stEditionHolofoil'];
    var results = await Promise.allSettled(fields.map(function (f) {
      return fetchJSON(CARDS + '?q=' + q + '&orderBy=-tcgplayer.prices.' + f + '.market' +
        '&pageSize=' + (count + 6) + '&select=' + CARD_FIELDS + ',set');
    }));
    var ok = results.filter(function (r) { return r.status === 'fulfilled'; });
    if (!ok.length) throw results[0].reason;

    var seen = {}, cards = [];
    ok.forEach(function (r) {
      (r.value.data || []).forEach(function (c) {
        if (seen[c.id]) return;
        seen[c.id] = true;
        var s = slimCard(c);
        if (s.price && s.price.currency === 'USD') cards.push(s);
      });
    });
    cards.sort(function (a, b) { return b.price.value - a.price.value; });
    return cards.slice(0, count);
  }

  function topByPrice(cards, count) {
    return cards.filter(function (c) { return c.price; })
      .sort(function (a, b) {
        /* USD and EUR aren't comparable; rank USD first */
        if (a.price.currency !== b.price.currency) return a.price.currency === 'USD' ? -1 : 1;
        return b.price.value - a.price.value;
      })
      .slice(0, count || 12);
  }

  function fmtPrice(p) {
    if (!p) return '';
    return new Intl.NumberFormat('en-US', {
      style: 'currency', currency: p.currency,
      maximumFractionDigits: p.value >= 100 ? 0 : 2
    }).format(p.value);
  }

  function parseDate(s) {
    var p = s.split('/');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }

  function fmtDate(s) {
    return parseDate(s).toLocaleDateString('en-US', {
      year: 'numeric', month: 'short', day: 'numeric'
    });
  }

  function fmtGap(ms) {
    var days = Math.round(ms / 86400000);
    if (days < 14)  return days + (days !== 1 ? ' days' : ' day') + ' later';
    if (days < 60)  return Math.round(days / 7) + ' weeks later';
    if (days < 365) {
      var mo = Math.round(days / 30);
      return mo + (mo !== 1 ? ' months' : ' month') + ' later';
    }
    var yr = (days / 365.25).toFixed(1);
    return yr + (parseFloat(yr) !== 1 ? ' years' : ' year') + ' later';
  }

  return {
    loadInitialSets: loadInitialSets,
    fetchLiveSets: fetchLiveSets,
    fetchSetCards: fetchSetCards,
    fetchEraTop: fetchEraTop,
    topByPrice: topByPrice,
    fmtPrice: fmtPrice,
    parseDate: parseDate,
    fmtDate: fmtDate,
    fmtGap: fmtGap,
    getSeriesColor: getSeriesColor
  };

}());
