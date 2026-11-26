# Think Ahead — educational board games for children

Ten playable games, each with a parent/teacher "Ask your child" prompt, the skills it develops, rules, and a computer opponent where relevant.
Chess · Blokus · Rush Hour · Qwirkle · Ayo/Oware · Ludo · Draughts · Scrabble · Jenga · Morabaraba.

No build step and no dependencies. Serve the folder over HTTP (Scrabble loads its word list with `fetch`):

    cd thinking-games && python3 -m http.server 8000     # then open http://localhost:8000

Scores are stored only in the browser (localStorage).

## Layout
- `core.js` registry + DOM helpers · `app.js` home / setup / play screens · `style.css`
- `games/*.js` one file per game: rules engine (`engine`), AI, UI (`mount`)
- `data/words.txt` Scrabble dictionary (from the `word-list` package, MIT, see `data/WORDLIST-LICENSE.txt`)
- `data/rushhour-puzzles.js` 20 puzzles generated and solver-verified by `tools/gen-rushhour.js`
- `tests/*.test.js` engine tests (`node tests/chess.test.js` …); `tests/smoke.js`, `play.js`, `mobile.js` Playwright checks

## Before publishing
Chess, Draughts, Ludo, Ayo and Morabaraba are traditional games. **Qwirkle, Blokus, Rush Hour, Scrabble and Jenga are trademarked commercial games**; these are independent implementations of the rules, so check trademark/branding with a legal adviser (or rename them, e.g. "Word Tiles", "Corner Blocks") before a commercial release.
