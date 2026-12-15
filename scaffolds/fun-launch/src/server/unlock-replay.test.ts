import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CANDLE_SECONDS,
  REPLAY_CASES,
  REPLAY_WINDOW_SECONDS,
  summarizeReplay,
} from '@/lib/unlock-replay';
import { getReplayMarket } from './unlock-replay';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Unlock Replay', () => {
  it('uses case-specific historical data and coalesces concurrent requests', async () => {
    const replay = REPLAY_CASES[0]!;
    const edge = Math.floor(replay.focus / CANDLE_SECONDS) * CANDLE_SECONDS;
    const row = (at: number, close: number, volume: number) => [
      at,
      close,
      close,
      close,
      close,
      volume,
    ];
    const upstream = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        data: {
          attributes: {
            ohlcv_list: [
              row(edge + CANDLE_SECONDS, 3, 20),
              row(edge, 2.5, 500),
              row(edge - CANDLE_SECONDS, 2, 10),
              row(edge - REPLAY_WINDOW_SECONDS, 1, 99),
            ],
          },
        },
      })
    );
    vi.stubGlobal('fetch', upstream);
    vi.stubEnv('COINGECKO_API_KEY', 'test-key');

    const [first, second] = await Promise.all([getReplayMarket(replay), getReplayMarket(replay)]);
    expect(first).toEqual(second);
    expect(upstream).toHaveBeenCalledTimes(1);
    const [url, options] = upstream.mock.calls[0]!;
    expect(String(url)).toContain(`/pools/${replay.pool}/ohlcv/minute?`);
    expect(new URL(String(url)).searchParams.get('before_timestamp')).toBe(
      String(replay.focus + REPLAY_WINDOW_SECONDS - 1)
    );
    expect(options?.headers).toEqual({ 'x-cg-pro-api-key': 'test-key' });
    expect(first.candles.map(({ at }) => at)).toEqual([
      edge - CANDLE_SECONDS,
      edge,
      edge + CANDLE_SECONDS,
    ]);
    expect(summarizeReplay(first.candles, replay.focus)).toEqual({
      priceChange: 50,
      beforeVolume: 10,
      afterVolume: 20,
    });
  });

  it('keeps a one-sided observation and the price comparison distinct', () => {
    const focus = 300_000;
    expect(summarizeReplay([{ at: focus, close: 2, volume: 3 }], focus)).toEqual({
      priceChange: null,
      beforeVolume: null,
      afterVolume: 3,
    });
  });

  it('picks a reference pool that already existed at the sale time', async () => {
    const replay = REPLAY_CASES[1]!;
    const oldPool = REPLAY_CASES[0]!.pool!;
    const pool = (address: string, time: number) => ({
      attributes: { address, name: 'Pool', pool_created_at: new Date(time * 1000).toISOString() },
    });
    const upstream = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: [pool(replay.mint, replay.focus + 1), pool(oldPool, replay.focus - 1)],
        })
      )
      .mockResolvedValueOnce(Response.json({ data: { attributes: { ohlcv_list: [] } } }));
    vi.stubGlobal('fetch', upstream);
    vi.stubEnv('COINGECKO_API_KEY', 'test-key');

    await expect(getReplayMarket(replay)).resolves.toEqual({
      pool: oldPool,
      poolName: 'Pool',
      candles: [],
    });
    expect(String(upstream.mock.calls[0]![0])).toContain(`/tokens/${replay.mint}/pools`);
    expect(String(upstream.mock.calls[1]![0])).toContain(`/pools/${oldPool}/ohlcv/minute`);
  });
});
