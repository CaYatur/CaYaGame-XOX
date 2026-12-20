<p align="center"><img src="game/assets/cover.png" alt="Tic-Tac-Toe" width="720"></p>

# XOX · CaYaGame

[Türkçe](README.md) · Player guide: [ABOUT.en.md](ABOUT.en.md) · [ABOUT.tr.md](ABOUT.tr.md)

Tic-tac-toe in five modes, made for [game.cayadev.com](https://game.cayadev.com). Play the computer at four levels, two people on one device, or a friend in an online room. Turkish and English. No dependencies: plain HTML, CSS and JavaScript modules.

## Modes

| Mode | Board | To win |
| --- | --- | --- |
| Classic | 3×3 | three in a row |
| Fading | 3×3 | three in a row; each player keeps at most three marks, the oldest vanishes on the fourth |
| Big board | 7×7 | four in a row |
| Five | 13×13 | five in a row |
| Ultimate | 9 small boards | win small boards, line up three on the big board; where you play sends your opponent there |

## Features

- **Computer opponent, four levels (Easy, Medium, Hard, Expert):** full minimax in Classic (Expert never loses), alpha-beta search in Fading, window scoring with a shallow search on the big boards, Monte Carlo tree search in Ultimate.
- **Online:** quick match (same mode), private rooms with invite links, the site's room list, rematches, series score, quick reactions, spectators, host picks the mode. If a player leaves, the round goes to the one who stayed.
- **Same device:** the starting player alternates every round.
- **Replays:** your last 12 games, move by move, with play/pause and a slider.
- **Rating (Elo-like), stats and streaks:** beating a stronger opponent earns more. Games with a hint or undo don't count.
- **14 achievements and 3 leaderboards** (most wins, longest streak, highest rating).
- **Four themes:** Night, Neon, Paper, Sunset.
- **Sound effects** synthesized with WebAudio (no audio files), with mute and volume.
- **Accessibility:** full keyboard play (arrows, Enter/Space, 1-9 in Classic), screen reader labels, `prefers-reduced-motion`, touch and mouse.
- **Cloud save:** signed in with a cayadev.com account, profile and replays follow you.

## Adding it to the site

1. game.cayadev.com admin panel → **Add game** → repository: `CaYatur/CaYaGame-XOX`.
2. **Check:** validates `cayagame.json` (the game is published from the `game/` folder, `root: "game"`).
3. **Import**, try the draft with **Try**, then **Publish**.

The game id is `xox`, at `/en/g/xox`. For later versions, bump `version` in `cayagame.json` and use **Update from GitHub** on the game page.

## Running locally

```bash
node tools/serve.js        # http://localhost:8080/game/
```

The game loads the CaYaGame SDK from, in order: the site's `/sdk/v1/cayagame.js`, an optional local copy at `game/vendor/cayagame.js` (git-ignored), `https://game.cayadev.com/sdk/v1/cayagame.js`. Off the site, the SDK runs in its standalone mode: guest player, local saves and a test room that works between tabs of the same browser (open the game in two tabs to try online play). If none loads, the game falls back to its own small offline mode; add `?sdk=offline` to force it. Add `?lang=en` to try another language.

## Tests

```bash
npm test                   # Node 22+, no dependencies
npm run validate           # check cayagame.json
```

- Rules engine, AI, online match logic, profile/rating/achievements and `cayagame.json` tests.
- A browserless UI smoke test: the game opens in a tiny fake DOM, games are played from the menu, replays and panels are opened.
- A room test with the real SDK: two SDK instances in standalone mode join one room and play a round and a rematch. Point `CAYAGAME_SDK` at the SDK file, or keep a `GameCaYaDev-System` clone next to this repo; otherwise the test is skipped.
- `tools/validate.js` runs game.cayadev.com's own validator (`GAMECAYADEV_DIR` or the neighbouring `GameCaYaDev-System` clone) the same way the importer does; without it, only the game's own checks run.

## Images

The icon, cover, default avatar and achievement icons are drawn in code by `tools/make-images.py` (needs Pillow, uses no fonts):

```bash
python3 tools/make-images.py
```

## How online play works

One player in the room is the host. Players send moves to the host (`{ t: 'move', idx, round }`); the host checks them with the rules engine and writes the room's `match` state, which everyone draws. A rematch starts when both players ask, and X alternates every round. If the host leaves, the SDK hands hosting to the next player and the game continues from the room state. A late joiner asks the host to resend the state. If the mode was picked in the site's lobby, that mode is played; otherwise the host's choice.

## License

[MIT](LICENSE) · Copyright (c) 2026 Çağan Turgut (CaYaDev).
The Geist font is by Vercel and licensed under the SIL Open Font License 1.1 (`game/assets/fonts/OFL-Geist.txt`).
