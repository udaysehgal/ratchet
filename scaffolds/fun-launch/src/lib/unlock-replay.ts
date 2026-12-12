type ReplayEvent = {
  type: 'unlock' | 'claim' | 'sale';
  at: number;
  label: string;
  href: string;
};

export type ReplayCase = {
  id: string;
  title: string;
  mint: string;
  pool?: string;
  focus: number;
  events: ReplayEvent[];
};

const account = (address: string) => `https://solscan.io/account/${address}`;
const transaction = (signature: string) => `https://solscan.io/tx/${signature}`;
const chrlClaim = Date.parse('2026-10-11T19:31:20Z') / 1000;

// CHRL comes from docs/EVIDENCE.md. The other events come from the Meteora Lock
// escrow and transaction evidence in docs/evidence/unlock-{study,counterfactual}.json.
export const REPLAY_CASES: ReplayCase[] = [
  {
    id: 'chrl',
    title: 'CHRL · Team claim',
    mint: 'CrUN9NbRPTFeVJqeh8ytqDgAKUGHp3CN1pVXZeMKifx5',
    pool: 'BTjz62LaGnREgPDCugdK1JpPYsAvPLTQM6JnrgioWEbf',
    focus: chrlClaim,
    events: [
      {
        type: 'claim',
        at: chrlClaim,
        label: 'Creator claims 19 million vested team tokens',
        href: transaction(
          '3wzFtSMR8qBxUgk3fi51fjT71HJrYH9FWXrTPV1mZAUDyXCVXi9CNMRCuK8Aj4V4erDJEvLefPwf7WTV6NXxfjUg'
        ),
      },
    ],
  },
  {
    id: 'wfeu',
    title: 'wFeu…brrr · Team sale',
    mint: 'wFeucThJrw6ziJiUm4gVAGYfcrAiFQgU3Kunykobrrr',
    focus: 1776386695,
    events: [
      {
        type: 'unlock',
        at: 1776386171,
        label: 'Team allocation reaches its scheduled cliff',
        href: account('7ehjmuLvbDNc5ZLo3JxnvzpUwprbRNmAbHhYtVKDG2fV'),
      },
      {
        type: 'sale',
        at: 1776386695,
        label: 'Team wallet sells 90 million tokens',
        href: transaction(
          '3rZngS23VbStjfTA5wV8JUw1GCGpbpXKxirYG937vsA9jZLD3pkRk44jgh8HNoGQzDjoeNg34W8WEFfL39ffWNLe'
        ),
      },
    ],
  },
  {
    id: 'gtjb',
    title: 'GTjB…goat · Team sale',
    mint: 'GTjBDhfgLfinqk19imhaiwpjV2Zn2Um7fbeUcdtygoat',
    focus: 1774459955,
    events: [
      {
        type: 'unlock',
        at: 1774459842,
        label: 'Team allocation reaches its scheduled cliff',
        href: account('Bbghv2xTDV4g1485EhvENG5z7ALHUpiUkb2FWPHUbjMr'),
      },
      {
        type: 'sale',
        at: 1774459955,
        label: 'Team wallet sells 815.9 million tokens',
        href: transaction(
          'zH64NDF7yoe2kfv6avQSAFPXR4vz45ete5j8VU2njtbednhyLTFxT3f7Mbs2gYsAgwUXAThGrqtGiEQEeTaQ6Cr'
        ),
      },
    ],
  },
];

export const REPLAY_WINDOW_SECONDS = 6 * 60 * 60;
export const CANDLE_SECONDS = 5 * 60;

export type ReplayCandle = {
  at: number;
  close: number;
  volume: number;
};

export type ReplayMarket = {
  pool: string | null;
  poolName: string | null;
  candles: ReplayCandle[];
};

export function summarizeReplay(candles: ReplayCandle[], focus: number) {
  const start = focus - REPLAY_WINDOW_SECONDS;
  const end = focus + REPLAY_WINDOW_SECONDS;
  const before = candles.filter(({ at }) => at >= start && at + CANDLE_SECONDS <= focus);
  const after = candles.filter(({ at }) => at >= focus && at + CANDLE_SECONDS <= end);
  const baseline = before.at(-1);
  const latest = after.at(-1);
  return {
    priceChange: baseline && latest ? (latest.close / baseline.close - 1) * 100 : null,
    beforeVolume: before.length ? before.reduce((sum, candle) => sum + candle.volume, 0) : null,
    afterVolume: after.length ? after.reduce((sum, candle) => sum + candle.volume, 0) : null,
  };
}
