# ♞ Free Chess Game Review

Because paying just to find out you hung your queen on move 12 is tragic.

**Free Chess Game Review** adds a **Free Review** button right beside Chess.com's **Game Review** button on finished games and sends your game straight to a free analyzer — zero copy-pasting PGNs, zero hassle.

---

## 📸 Screenshots

| In-Game Result Modal | Extension Settings |
| :---: | :---: |
| ![Chess.com Game Review Button](assets/chesscom-button.png) | ![Extension Popup](assets/popup.png) |

---

## ✨ Features

- **Right Where You Need It**: Appears next to Chess.com's **Game Review** button in the game-over modal and post-game panel (and stays out of your way everywhere else).
- **1-Click Seamless Import**: Extracts the game's PGN automatically and launches your chosen analyzer:
  - **Chessigma** (`chessigma.com`) — Instant API upload, opens your review directly
  - **Lumichess** (`lumichess.com`) — Auto-pastes PGN & starts Stockfish review
  - **ChessRank** (`chessrank.org`) — Auto-pastes PGN & runs local Stockfish analysis
- **Customizable**: Switch platforms or toggle opening in a new tab anytime from the extension popup.

---

## 🚀 Install (Chrome / Edge / Brave)

1. Clone or download this repo.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select this folder.
5. Finish a game on Chess.com and click **Free Review**!

---

## 🛠️ Tech Stack

- Chrome Extension **Manifest V3**
- Vanilla JS + CSS (no build step, no bloat)
- Chess.com PGN extraction + platform-specific auto-importers
