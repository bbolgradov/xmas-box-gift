# Заключеният подарък (The locked gift)

A Christmas puzzle game in Bulgarian. A QR code on a 3D-printed gift box opens it.
The player solves 5 single-digit multiplication questions, then adds and subtracts
the answers step by step. The final result is the 3-digit padlock code.

Plain static files. No build step and no dependencies (fonts load from Google Fonts).

## Files

| File | What it does |
|---|---|
| `config.js` | **The settings: padlock code, nephew's name, seed.** |
| `puzzle.js` | Makes the 5 questions and the +/− formula from the code and seed. |
| `game.js` | Game screens, keypad, hints, sounds, snow, saved progress. |
| `index.html`, `style.css` | The page. |
| `tools/check.js` | Prints the questions and the full solution, and tests all codes. |

## 1. Set the code

Edit `config.js`:

```js
var GAME_CONFIG = {
  name: "Ники",   // shown as "Здравей, Ники!" ("" = no name)
  code: "152",    // the padlock code, best 000..170
  seed: 1,        // change it for different questions with the same code
};
```

Then print the solution and check it:

```bash
node tools/check.js
```

Best codes: **000–170** (5 different questions, 2 subtractions).
Codes 171–256 have 1 or 2 subtractions. Codes 257–322 have 1 at most.
Most codes 323–405 need repeated questions or do not work.
Codes above 405 do not work, because 5 × 9 × 9 = 405.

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

`tools/qr.py` makes the QR code for the live URL. The files go into `print/`:

```bash
uv run --with segno python tools/qr.py            # 60 mm plate
uv run --with segno python tools/qr.py --size 80  # 80 mm plate
```

| File | Use |
|---|---|
| `qr-combined.stl` | One-colour printer: print it and change the filament at the height that the script prints (2.0 mm). |
| `qr-plate.stl` + `qr-code.stl` | Multi-colour printer (AMS/MMU): load both as one object with two parts, light plate and dark squares. |
| `qr-modules.svg` | Only the dark squares: import into your CAD or slicer to emboss the code on the box model. |
| `qr.svg`, `qr.png` | Black on white, for a screen or paper scan test. |

Options: `--size` (plate mm), `--border` (light border in squares), `--base` (plate mm),
`--relief` (square height mm), `--error` (`l`, `m`, `q`, `h`).

- Default error correction is **L** (7% repair). It gives a 29×29 grid with the largest squares; use `--error q` for 25% repair (33×33).
- Use two high-contrast colours: a light plate and black squares.
- A larger plate is easier to print and to scan. Squares of 1.5 mm work with a 0.4 mm nozzle; 2 mm or more is safer.
- Scan the printed code with a phone **before** you put the gift inside.

## Notes

- The padlock code is visible in the page source and in a public repository.
  A child will probably not look there.
- After a wrong answer the game says "try again". After two wrong answers it gives a hint.
- Progress is saved on the device, so the player can close the page and continue later.
- "Start again" (start screen) and "play again" (end screen) ask for confirmation before they clear the progress.
