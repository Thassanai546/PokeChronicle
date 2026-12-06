<<<<<<< HEAD
# BINDER

A fan-made magazine of every Pokémon TCG expansion, from Base Set to right now. Built as a single-page app with plain HTML, CSS, and JavaScript — no build tools, no frameworks.

Card data comes from the [Pokémon TCG API](https://pokemontcg.io), which is free and doesn't need an API key for basic use.

## What it does

- Displays all expansions in chronological order with set logos, card counts, release dates, and legality status
- Click any expansion to see its most valuable cards (TCGplayer market prices) or browse every card in the set
- Each era has a "Chase cards" button that ranks the priciest cards across the whole era
- Search by name, filter by era, sort old-to-new or new-to-old, and limit how many sets load
- Sidebar lets you jump directly to an era; the URL updates so you can share or bookmark any view
- Sparkline in the header shows how set sizes have changed over time

## Running it

Just open `index.html` in a browser. Everything is fetched at runtime from the API.

If you run into CORS issues opening it as a `file://` URL, spin up any local server:

```bash
npx serve .
# or
python -m http.server
```

## Structure

```
index.html
css/
  styles.css
js/
  api.js       fetch + date utilities
  ui.js        DOM builders
  main.js      state, controls, event wiring
images/
  ball.png
  cynthia.jpg
  loading.gif
```

## Data

All expansion data is pulled live from `api.pokemontcg.io/v2/sets`. That API is often flaky (transient 500/502 errors), so requests are retried, and if it is still unavailable the app falls back to the bundled snapshot in `data/sets.json`. Refresh the snapshot occasionally to pick up new sets:

```bash
curl -s "https://api.pokemontcg.io/v2/sets?pageSize=250" -o data/sets.json
```

(Re-run if it returns an error page instead of JSON.)

Card preview images (shown when you expand a set) come from the same API on demand and are cached for the session. The free tier allows 1,000 requests per day.
=======
# Pokémon TCG Timeline

### Link: [https://thassanai546.github.io/PokeChronicle/]

Welcome, this is a timeline of every Pokémon TCG expansion, from Base Set all the way to the present. Card data comes from the [Pokémon TCG API](https://pokemontcg.io), which is free and doesn't need an API key for basic use!

## Features

- Displays all expansions in chronological order with set logos, card counts, release dates, and legality status
- Click any expansion to preview nine cards from that set
- Search by name, filter by era, sort old-to-new or new-to-old, and limit how many sets load
- Sidebar lets you jump directly to an era; the URL updates so you can share or bookmark any view
- Sparkline in the header shows how set sizes have changed over time

## Data

All expansion data is pulled live from `api.pokemontcg.io/v2/sets`. Card preview images (shown when you expand a set) come from the same API on demand and are cached for the session. The free tier allows 1,000 requests per day.

## Preview
<img width="1916" height="941" alt="image" src="https://github.com/user-attachments/assets/5b65e8f9-93fb-43b8-b0e8-88c028b5119e" />
<img width="1916" height="949" alt="image" src="https://github.com/user-attachments/assets/1c17dd6c-6a91-4123-bb62-ef9f95bab4a8" />

>>>>>>> 2bb1721b7c16b99e2aa1073448ce1b3365ebe7e5
