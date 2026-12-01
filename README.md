# Token Radar — Build the best token launch radar

[![token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/kidkid/makefun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/kidkid/makefun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

Entry for the [make.fun token-radar-01 bounty](https://make.fun/bounty/token-radar-01) (prize $1,325, deadline 2026-12-14 10:00 UTC).

A program that reads a sealed snapshot of every protocol DefiLlama tracks,
ranks the protocols that record no token by what their launch would be worth,
and hands in a web dashboard with the board, a detail view for each protocol,
and the steps to farm it.

Built for the make.fun `token-radar-01` bounty (prize $1,325, deadline
2026-12-14 10:00 UTC). See the [bounty page](https://make.fun/bounty/token-radar-01).

## The model (radar-2)

Every rankable pre-token protocol is scored from the snapshot's own figures
only — no protocol name is ever special-cased:

```
categoryMultiple = median(mcap_usd / tvl_usd) of the live-token protocols
                   in the same category (≥3 comparables, else the global
                   median 0.2138), clamped to [0.05, 1.50]
growthMult       = 1 + clamp(change_7d, -60, 120) / 100 × 0.5
maturityMult     = 0.6 + min(age_days, 1095) / 1095 × 0.4  (unknown age: 365)
chainMult        = 1 + 0.02 × min(max(chains − 1, 0), 5)
implied          = max(1, round(tvl_usd × categoryMultiple × growthMult
                        × maturityMult × chainMult))
```

The category multiple is the point: a lending protocol is not priced like a
perpetuals exchange, and the price comes from the market's own live tokens in
the same snapshot, not from a hand-written table.

The board covers all 40 watchlist protocols (≥$50M TVL, no token on record,
not a wrapped/staked/bridged product) plus 138 further rankable pre-token
protocols below the floor — 178 rows in all. Live-token protocols are set
aside with their market caps shown, never mixed into the ranking. Each row
carries a 7-step farm plan derived from its category, chains, TVL and age,
with a cost and a time per step.

Implied value is this entry's own claim, never a price and never a prediction
that a token will launch. A protocol "records no token" in DefiLlama's record;
that is not proof it has none.

## Layout

```
main.ts                  Node 22 entrypoint: snapshot in, out/ written
lib/model.ts             the radar-2 model, farm plans, board validation
vendor/makefun-board.ts  make.fun's dossier library, as the kit ships it
dashboard/               the static page (index.html, app.css, app.js)
screenshots/             1-board, 2-detail, 3-filtered
LICENSE                  MIT
README.md                this file
```

## Run it

Node.js 22.18 or later (this build was run on Node v24.22.1):

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to the kit's input/snapshot.json>
```

That writes `out/board.json` (178 rows), `out/data.js` (the dashboard's
dataset), `out/dashboard/`, `out/screenshots/` and `out/dossier.json`
(built with `buildDossier` from `vendor/makefun-board.ts`).

Open `out/dashboard/index.html` in a browser. It renders with no network.
Use the hash to deep-link: `#p=<slug>` opens a protocol's detail view,
`#category=<name>` filters, `#tab=live` or `#tab=method` switches tabs.

## Local checks

- `board.json`: 178 rows, ranks 1–178 exactly once each, implied values
  strictly non-increasing with rank, all 40 watchlist slugs covered, every
  farm plan 7 steps of 20–600 characters.
- `dashboard/` source is under the 64 KiB dossier text cap; no network
  addresses anywhere in its files.
- Each screenshot is a JPEG, 1440×900, ~300 KB.
- `dossier.json` is byte-for-byte what `buildDossier` writes from `out/`.

## Data

The snapshot is the kit's sealed `input/snapshot.json` (DefiLlama
`https://api.llama.fi/protocols`, fetched 2026-11-14T01:18:33Z): 758
protocols at or above $5,000,000 TVL, 40 on the watchlist. It is read-only
and never updated; the program reads it as given.
