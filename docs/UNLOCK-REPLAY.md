# Unlock Replay

Ratchet's Analytics, Data & Media entry for the CoinGecko Long Tail hackathon focuses on what
markets did around documented Meteora team events. A replay gives a researcher a shareable event
timeline, a price and volume window, and direct links to the public evidence.

## What was built during the hackathon

- A wallet-free replay page at `/unlock-replay`, linked from Ratchet's existing unlock radar.
- Three curated cases from Ratchet's October mainnet evidence and unlock study, with separate
  labels for scheduled cliffs, claims, and verified DEX sales.
- A server-side CoinGecko integration that lets the user compare the six hours before and after
  the claim or sale. Requests are limited to the curated cases and cached for one hour.

## Run it

1. Use Node 22.12+ and pnpm 10. From the repo root run `pnpm install --frozen-lockfile`.
2. Copy `scaffolds/fun-launch/.env.example` to `scaffolds/fun-launch/.env.local`.
3. Set `COINGECKO_API_KEY` to a Pro API key, including a hackathon Analyst key. Keep it in server
   configuration. The replay uses Solana mainnet evidence independently of the app's network setting.
4. Run `pnpm --dir scaffolds/fun-launch dev` and open `http://localhost:3000/unlock-replay`.
   A selected case can be shared, for example `/unlock-replay?case=wfeu`.

## How CoinGecko API is used

The server fetches five-minute pool candles in USD using CoinGecko's Solana Onchain API.
CHRL uses the documented Meteora DAMM v2 pool. The two study cases use the first pool in
CoinGecko's ranked token pools that was created before the sale. The page labels these as
reference pools. The transaction link carries the evidence of the sale itself.

Price comparison uses the last complete close before the event and the last complete close
after. Volume totals sum complete candles on each side. The candle containing an event is
excluded from the comparison if it spans both sides. The chart preserves gaps and the page
shows when either side lacks data. The comparison describes market activity around an event.

## How Solana is used

The replay cites Solana mainnet token mints, Meteora Lock escrows and verified transactions.
CHRL's claim comes from the [mainnet evidence](EVIDENCE.md). The other cases use the cliff
timestamps and team sale signatures from the [unlock study](UNLOCK-STUDY.md). The original
research and the existing unlock radar underpin the new replay.

## Plan for submission

1. Confirm candle coverage and pool selection for every case with the actual Analyst key. Pick
   demo cases with useful data on both sides and verify their Solscan evidence. Record any gaps.
2. Run the full Ratchet app locally and verify the shared links and mobile layout. Deploy a
   public preview using a server environment variable for the key.
3. Record a demo under three minutes showing the event marker, the market comparison, and a
   click through to the transaction. Capture two to four screenshots or GIFs for the README.
4. Submit the public repo, app and demo links to Analytics, Data & Media by Dec 15.
