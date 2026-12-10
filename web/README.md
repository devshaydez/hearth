# Hearth: frontend prototype

Hearth is a vault that pays your bills from the earnings on your savings and never touches the savings. This is the interactive frontend for the Gnome Tavern hackathon (Gno.land Onyx testnet). Everything is simulated, testnet only.

## Run
- Open `index.html`, or `npx serve .`. Deploys to Vercel as a static site. `standalone/hearth.html` is the same app in one file.
- Config: `config.js` (Telegram bot name). See `.env.example` for the real env vars.

## What is inside
- Landing page with live proof, how it works, trust, examples, demo video, honest limits, FAQ.
- App: Position (charts), Orders (add, edit, pause, cancel), Mandate and Guard, Payees (accept, rename, remove), Activity and status (feed, keeper, on-chain check, alerts), Settings (Telegram).
- States: empty, loading, pending, error, "Live data unavailable", wrong network, no GNOT, GnoSwap halt, stale keeper, Guard fired, behind and at risk, declined and renamed payees.
- Motion: staged page entrance, scroll reveals, count-up figures, modal in and out, toasts, row slide-ins, Tick progress. Everything is off under reduced motion.
- A simulated keeper runs a Tick every 15 simulated minutes. Demo controls sit at the bottom of every screen.

## Folders
`src/` app code · `tokens/` colour and type tokens · `production/` types and chain interface for the TypeScript build · `design/` earlier design canvas files (landing, system, Position) · `reference/` the brief and both reference images · `docs/` demo script.

Fonts: Pixelify Sans and Hanken Grotesk (both open licence) load from Google Fonts.

## Links
Live prototype: https://claude.ai/artifact/GM9Zk4MJdtcH75wnpPJN9L
Design canvas (the files in design/ open in this viewer, not on their own): https://claude.ai/artifact/AVF5gmTEkGisoz9LG6GHke

## Layout checks
Tested in a real browser at 21 widths from 320 to 1920 across every screen and every dialog: no horizontal scroll, no clipped text, no overlaps. Tablet widths (761 to 1180) collapse the grids to two columns.
