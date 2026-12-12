# Lucky Roll

A calm, accessible, single-player Yahtzee PWA. Five animated dice, classic scoring (including Joker rules), optional synthesized sound, a saved game, and the ten best completed scores. No account, database, or build step is needed. Upper bonuses and Yahtzees animate directly in the roll-status area, with no celebration popup or Continue button. The points remain visible until the next roll; starting a roll or new game safely settles the total.

The Christmas edition features a snowy village and a miniature train above the score. Frosted bulbs twinkle around the board. Each die has six faces and follows its own arc with two smaller bounces, a moving shadow and a sparkle when it lands. The game chooses each result once, before the animation. Held dice stay put on the next roll. The scorecard slides in, and regular scores briefly appear beside your total.

The motion code lives in `dist/motion.mjs` and `dist/christmas.css`. The illustrated village, train and mountain backdrop are local SVGs. The reduced-motion setting keeps the scene still, skips the tumble and shows the final dice and awards directly. Decorations never intercept taps.

Five matching dice trigger a large in-place Yahtzee callout, a gold burst, staggered dice bounces, and an optional fanfare. On a third-roll Yahtzee, the dice-screen celebration stays visible for six seconds before the scorecard opens; Choose score opens it immediately. Opening a menu, choosing a score, or starting over cancels the pending automatic opening. The scorecard carries the callout too. Confirmed Yahtzee points count up over four seconds; the callout remains until the next roll or game. Effects respect reduced motion and sound settings, and never block play.

Normal rolls reserve space for status messages and held labels, so clearing a message or changing a hint does not move the frame or Christmas lights.

The scorecard keeps the roll in a compact evergreen header. Upper and lower categories share a two-column sheet with right-aligned points. A check mark identifies used scores, including zeroes. Remaining, Used and All appear once there are both open and used categories. Select any legal row to see its rule, projected total and any bonuses before confirming. Scrolling keeps the controls in reach on small screens.

## Playing a turn

- **Highest now** opens a preview of the largest legal gain on the current roll, including any new upper or extra Yahtzee bonus. Ties follow scorecard order. The shortcut considers only this turn. You can pick another category before confirming.
- The meter shows progress toward the 63-point upper target. The scorecard shows the current total, projected total and any bonuses before you commit.
- **Undo score** restores the last roll, holds, bonuses and previous leaderboard, even on the final turn. It stays available until you roll again, start over or reload the page.
- **Resume game** brings back your saved turn without rolling. Starting over during an unfinished game requires confirmation.

The unrolled dice have holiday symbols. Larger screens show a snowy village around the board. Both are local SVG artwork.

## Deploy with GitHub Pages

1. Create a GitHub repository, with `main` as the default branch, and upload this project's contents. Include the hidden `.github` directory. A public repository can use GitHub Pages on GitHub Free; private repository Pages availability depends on your plan. The published game will be accessible to anyone with the URL.
2. In the repository, open **Settings → Pages → Build and deployment → Source**, and choose **GitHub Actions**.
3. Open **Actions → Deploy Lucky Roll to GitHub Pages → Run workflow** (or push a change to `main`). The workflow tests the rules and publishes the `dist` directory.
4. Copy the URL from the completed deployment, typically `https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/`, and send it to Dad. All paths work under a repository subdirectory.

If you prefer Netlify or Cloudflare Pages, publish the `dist` directory as static files with no build command. HTTPS is required for offline support and installation, except on localhost.

## Add it to his home screen

- **iPhone/iPad:** open the published link in Safari → Share → Add to Home Screen → Add.
- **Android:** open in Chrome → ⋮ → Install app / Add to Home screen.
- **Computer:** use Chrome or Edge's install icon in the address bar when available.

Visit once while online and wait for the “Ready for offline play” message before relying on offline mode. The game caches its files using a service worker. Keep the same URL: moving to a new domain creates a separate local score history. Installed and browser contexts may keep separate data on some devices. Clearing browser/site data deletes saved games and scores. The app has no cloud sync.

## Run locally

From this directory: `python3 -m http.server 8000 --directory dist`, then open `http://localhost:8000`.

Run rule tests: `node --test tests/*.test.mjs`. The GitHub Pages workflow also checks the real browser layout at phone and desktop sizes, verifies scoring and offline play, and saves screenshots before deployment. To run that check locally, install `playwright@1.62.1`, set `CHROME_BIN` if Chrome is not at `/usr/bin/google-chrome`, and run `node scripts/browser-check.mjs`.

## Updating

Edit files in `dist`, bump the cache version in `dist/sw.js`, and update the matching CSS/JavaScript `?v=` values in both `dist/index.html` and the service-worker asset list. Test, then push to `main`. Versioned asset URLs let existing installations load the matching UI and code together. Close all app windows and reopen to activate an installed update. The current game is stored under the stable `lucky-roll-v1` local-storage key.

## Rules

13 categories, up to three rolls per turn, a 35-point upper bonus at 63, and 100 points for each additional Yahtzee when the Yahtzee box contains 50. Five matching dice after the Yahtzee box has been filled invoke the Joker placement rule. Full house is exactly a pair plus a triple except under Joker rules.

The game uses browser Web Audio, localStorage, a web app manifest, and a service worker. Visual fonts fall back to local system fonts offline. No external scripts, trackers, or paid services are required. This is an independent fan project; Yahtzee is a trademark of its respective owner.


