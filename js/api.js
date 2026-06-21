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

  /* Fetch all sets in one request (250 covers the full catalogue) */
  async function fetchSets() {
    var r = await fetch(ENDPOINT + '?pageSize=250');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    var body = await r.json();
    return body.data;
  }

  /* Fetch up to 9 card images for a given set id */
  async function fetchCardPreviews(setId) {
    var r = await fetch(
      ENDPOINT.replace('/sets', '/cards') +
      '?q=set.id:' + setId + '&pageSize=9&select=id,images'
    );
    if (!r.ok) throw new Error('HTTP ' + r.status);
    var body = await r.json();
    return body.data;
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

  return { fetchSets, fetchCardPreviews, parseDate, fmtDate, fmtGap, getSeriesColor };

}());
