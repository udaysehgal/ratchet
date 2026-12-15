import { z } from 'zod';
import {
  CANDLE_SECONDS,
  REPLAY_WINDOW_SECONDS,
  type ReplayCase,
  type ReplayMarket,
} from '@/lib/unlock-replay';

const API_ROOT = 'https://pro-api.coingecko.com/api/v3/onchain/networks/solana';
const CACHE_TTL = 60 * 60_000;
const poolAddress = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
const poolsResponse = z.object({
  data: z.array(
    z.object({
      attributes: z.object({
        address: poolAddress,
        name: z.string(),
        pool_created_at: z.string().nullish(),
      }),
    })
  ),
});
const candlesResponse = z.object({
  data: z.object({
    attributes: z.object({
      ohlcv_list: z.array(
        z.tuple([
          z.number().int(),
          z.number(),
          z.number(),
          z.number(),
          z.number().finite().positive(),
          z.number().finite().nonnegative(),
        ])
      ),
    }),
  }),
});

export class ReplayMarketError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

async function coinGecko(path: string, key: string) {
  const response = await fetch(`${API_ROOT}${path}`, {
    headers: { 'x-cg-pro-api-key': key },
    signal: AbortSignal.timeout(5_000),
  });
  if (response.status === 404) return null;
  if (response.status === 429)
    throw new ReplayMarketError(503, 'CoinGecko is rate limiting requests. Try again shortly.');
  if (!response.ok)
    throw new ReplayMarketError(502, 'CoinGecko market data is temporarily unavailable.');
  return response.json();
}

async function fetchReplayMarket(replay: ReplayCase, key: string): Promise<ReplayMarket> {
  const { focus, mint } = replay;
  const start = focus - REPLAY_WINDOW_SECONDS;
  const end = focus + REPLAY_WINDOW_SECONDS;
  let pool = replay.pool ?? null;
  let poolName = pool ? 'CHRL / SOL · Meteora DAMM v2' : null;

  if (!pool) {
    const response = await coinGecko(`/tokens/${mint}/pools`, key);
    const reference =
      response &&
      poolsResponse
        .parse(response)
        .data.find(
          ({ attributes }) =>
            attributes.pool_created_at && Date.parse(attributes.pool_created_at) / 1000 <= focus
        );
    pool = reference?.attributes.address ?? null;
    poolName = reference?.attributes.name ?? null;
  }
  if (!pool) return { pool, poolName, candles: [] };

  const query = new URLSearchParams({
    aggregate: String(CANDLE_SECONDS / 60),
    before_timestamp: String(end - 1),
    limit: String(Math.ceil((end - start) / CANDLE_SECONDS)),
    currency: 'usd',
    token: mint,
  });
  const response = await coinGecko(`/pools/${pool}/ohlcv/minute?${query}`, key);
  const rows = response ? candlesResponse.parse(response).data.attributes.ohlcv_list : [];
  const candles = rows
    .filter(([at]) => at >= start && at + CANDLE_SECONDS <= end)
    .map(([at, , , , close, volume]) => ({ at, close, volume }))
    .sort((a, b) => a.at - b.at);
  return { pool, poolName, candles };
}

const cache = new Map<string, { expiresAt: number; result: Promise<ReplayMarket> }>();

export function getReplayMarket(replay: ReplayCase): Promise<ReplayMarket> {
  const key = process.env.COINGECKO_API_KEY?.trim();
  if (!key)
    throw new ReplayMarketError(
      503,
      'CoinGecko market data is unavailable until the server is configured.'
    );

  const cached = cache.get(replay.id);
  if (cached && cached.expiresAt > Date.now()) return cached.result;

  const entry = {
    expiresAt: Date.now() + CACHE_TTL,
    result: fetchReplayMarket(replay, key).catch((error: unknown) => {
      cache.delete(replay.id);
      throw error;
    }),
  };
  cache.set(replay.id, entry);
  return entry.result;
}
