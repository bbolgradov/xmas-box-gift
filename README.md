# Заключеният подарък (The locked gift)

A Christmas puzzle game in Bulgarian. A QR code on a 3D-printed gift box opens it.
The player solves 15 single-digit multiplication questions, then adds and subtracts
the answers step by step. The final result is the 3-digit padlock code.

Plain static files. No build step and no dependencies (fonts load from Google Fonts).

## Files

| File | What it does |
|---|---|
| `config.js` | **The settings: padlock code, nephew's name, seed.** |
| `puzzle.js` | Makes the 15 questions and the +/− formula from the code and seed. |
| `game.js` | Game screens, keypad, hints, sounds, snow, saved progress. |
| `index.html`, `style.css` | The page. |
| `tools/check.js` | Prints the questions and the full solution, and tests all codes. |

## 1. Set the code

Edit `config.js`:

```js
var GAME_CONFIG = {
  name: "Ники",   // shown as "Здравей, Ники!" ("" = no name)
  code: "427",    // the padlock code, 000..999
  seed: 1,        // change it for different questions with the same code
};
```

Then print the solution and check it:

```bash
node tools/check.js
```

Best codes: **000–499** (15 different questions, 4–7 subtractions).
Codes 500–749 have fewer subtractions. Codes 750–999 need some repeated questions.

## 2. Try it on your computer

```bash
python3 -m http.server 8123
```

Open <http://localhost:8123>. Progress is saved in the browser.
Add `#reset` to the address to start again: `http://localhost:8123/#reset`.

## 3. Host it on GitHub Pages

1. Create a new GitHub repository and push these files to the `main` branch.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, branch `main`, folder `/ (root)`.
4. After about a minute the game is at `https://<user>.github.io/<repo>/`.

A short repository name gives a short URL, and a short URL gives a simpler QR code.

## 4. QR code for the 3D print

- Make the QR code from the final GitHub Pages URL, with error correction level **H**.
- Keep a white border ("quiet zone") of 4 squares around the code.
- Make each square at least 2.5–3 mm for a print with a 0.4 mm nozzle.
- Use two high-contrast colours (for example a filament change: white base, black squares).
- Scan the printed box with a phone **before** you put the gift inside.

## Notes

- The padlock code is visible in the page source and in a public repository.
  A child will probably not look there.
- After a wrong answer the game says "try again". After two wrong answers it gives a hint.
- Progress is saved on the device, so the player can close the page and continue later.
