# Cookie Book

Fan-made catalog of CookieRun: Kingdom cookies and treasures with proper filters: rarity, type, position, element, skill effects and your own collection.

- Static site: `index.html` + `cookies.json` + `treasures.json`, no build step.
- Cookie data comes from game data (version 7.11) cross-checked with the [CookieRun: Kingdom Wiki](https://cookierunkingdom.fandom.com); skill-effect tags combine wiki categories with manual review.
- `skills.json` — every cookie's in-game skill numbers at max skill level (100), resolved from the game's own stat templates by `scripts/update_skills.py` (refreshed weekly with `builds.json`).
- `modes.json` — game modes: official data from the game files (current Guild Battle bosses and the game's recommended teams, Kingdom Arena season and its bonus cookies, Arcade Arena seasons) plus community teams from `community.json`; built by `scripts/update_modes.py`, which hides community teams whose newest source is older than 8 weeks.
- `community.json` — community teams with sources and dates, collected weekly (no Russian sources).
- `texts.json` — hand-written UA/EN skill descriptions; every percentage in them is checked against `skills.json` by the tests.
- Images are loaded from the CookieRun: Kingdom Wiki.
- Your collection is stored only in your browser (localStorage).

Not affiliated with Devsisters. CookieRun: Kingdom and all related assets belong to Devsisters Corp.

Code licensed under AGPL-3.0.

## Tests

Automated checks live in `tests/` (Playwright):

- **data** – every cookie and treasure has valid rarity, class, position, elements, effects, cooldown, release date and image path;
- **filters** – what the page shows is compared with an independent recount from the JSON (chip counters, combinations, "match all/any", search slang, address bar);
- **sort**, **collection**, **dialog / treasures / language**;
- **layout** – no sideways scrolling from 360 px to desktop, tap targets big enough;
- **mobile** – three cards per row, hiding header, filter pill, bottom sheets (swipe down to close, page locked behind).

Run them with `npm install && npx playwright install chromium && npm test`.
They also run on GitHub for every push.
