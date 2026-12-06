# BINDER

A fan-made magazine of every Pokémon TCG expansion (from Base Set to right now!)

**Live:** https://thassanai.com/PokeChronicle/

<table>
  <tr>
    <td rowspan="3" width="36%" valign="top">
      <img src="https://github.com/user-attachments/assets/4eff9bf6-3578-4353-aab0-c5c001e8f5ac" alt="BINDER home page, full scroll" width="100%" />
    </td>
    <td>
      <img src="https://github.com/user-attachments/assets/827bf978-4b36-43a4-b0ba-260ec8647d18" alt="BINDER screenshot 2" width="100%" />
    </td>
  </tr>
  <tr>
    <td>
      <img src="https://github.com/user-attachments/assets/a02660b5-6258-4da6-86ea-788caec1fbdf" alt="BINDER screenshot 3" width="100%" />
    </td>
  </tr>
  <tr>
    <td>
      <img src="https://github.com/user-attachments/assets/b508ad47-94c2-4508-8944-865f5e28a4e8" alt="BINDER screenshot 4" width="100%" />
    </td>
  </tr>
</table>

## Features
- Every set, grouped into era "chapters", newest or oldest first
- Click a set to see its chase cards (ranked by market price) or browse every card
- Chase cards for each whole era
- Search, era tabs, and shareable links that keep your filters

## Data
Set and card data come from the [Pokémon TCG API](https://pokemontcg.io). A saved copy in `data/sets.json` makes the page load instantly and keeps it working when the API is down. To update it:

    curl -s "https://api.pokemontcg.io/v2/sets?pageSize=250" -o data/sets.json

Plain HTML, CSS and JavaScript, with no frameworks or build step.

*Fan project. Not affiliated with Nintendo, Creatures, GAME FREAK or The Pokémon Company.*
