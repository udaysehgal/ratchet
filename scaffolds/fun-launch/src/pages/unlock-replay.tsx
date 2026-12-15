import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import Page from '@/components/ui/Page/Page';
import {
  CANDLE_SECONDS,
  REPLAY_CASES,
  REPLAY_WINDOW_SECONDS,
  summarizeReplay,
  type ReplayCase,
  type ReplayMarket,
} from '@/lib/unlock-replay';

const iso = (at: number) => new Date(at * 1000).toISOString();
const utc = (at: number) => iso(at).slice(0, 19).replace('T', ' ') + ' UTC';
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumSignificantDigits: 4,
});
const compact = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumSignificantDigits: 3,
});
const eventType = { unlock: 'Scheduled unlock', claim: 'Team claim', sale: 'Verified sale' };
const eventColor = { unlock: 'text-amber', claim: 'text-sky-400', sale: 'text-rose' };

async function loadMarket(id: string, signal?: AbortSignal): Promise<ReplayMarket> {
  const response = await fetch(`/api/unlock-replay/${id}`, { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'Market data could not be loaded.');
  return data;
}

function MarketChart({ replay, market }: { replay: ReplayCase; market: ReplayMarket }) {
  const { candles } = market;
  const start = replay.focus - REPLAY_WINDOW_SECONDS;
  const end = replay.focus + REPLAY_WINDOW_SECONDS;
  const min = Math.min(...candles.map(({ close }) => close));
  const max = Math.max(...candles.map(({ close }) => close));
  const maxVolume = Math.max(...candles.map(({ volume }) => volume));
  const x = (at: number) => 12 + ((at - start) / (end - start)) * 736;
  const y = (close: number) => (max === min ? 98 : 162 - ((close - min) / (max - min)) * 128);

  const path = candles
    .map(({ at, close }, i) => {
      const previous = candles[i - 1];
      const command = previous && at - previous.at === CANDLE_SECONDS ? 'L' : 'M';
      return `${command}${x(at + CANDLE_SECONDS / 2)},${y(close)}`;
    })
    .join(' ');

  return (
    <figure className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-400">
        <span>5-minute closes · USD</span>
        <span className="num">
          {usd.format(min)} – {usd.format(max)}
        </span>
      </div>
      <svg
        viewBox="0 0 760 240"
        role="img"
        aria-label="Five-minute CoinGecko price closes and volume. Numbered markers correspond to the events listed below."
        className="mt-2 w-full overflow-visible"
      >
        <g className="text-neutral-800" stroke="currentColor">
          {[34, 98, 162, 226].map((at) => (
            <line key={at} x1={12} x2={748} y1={at} y2={at} />
          ))}
        </g>
        <g className="text-neutral-500" fill="currentColor" opacity={0.55}>
          {candles.map(({ at, volume }) => {
            const height = maxVolume > 0 ? (volume / maxVolume) * 48 : 0;
            return <rect key={at} x={x(at)} y={226 - height} width={2} height={height} />;
          })}
        </g>
        <g className="text-primary" stroke="currentColor" fill="currentColor">
          <path d={path} fill="none" strokeWidth={2} />
          {candles.map(({ at, close }) => (
            <circle key={at} cx={x(at + CANDLE_SECONDS / 2)} cy={y(close)} r={1.4} />
          ))}
        </g>
        {replay.events.map((event, index) => (
          <g key={event.href} className={eventColor[event.type]} fill="currentColor">
            <line
              x1={x(event.at)}
              x2={x(event.at)}
              y1={34}
              y2={226}
              stroke="currentColor"
              strokeDasharray="3 4"
            />
            <circle cx={x(event.at)} cy={8 + index * 18} r={8} />
            <text
              x={x(event.at)}
              y={11 + index * 18}
              textAnchor="middle"
              fill="#111"
              fontWeight={700}
              fontSize={9}
            >
              {index + 1}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="grid grid-cols-3 gap-2 text-xs text-neutral-400">
        <time dateTime={iso(start)}>{utc(start).slice(11, 16)} UTC</time>
        <time dateTime={iso(replay.focus)} className="text-center">
          {utc(replay.focus).slice(11, 16)} UTC
        </time>
        <time dateTime={iso(end)} className="text-right">
          {utc(end).slice(11, 16)} UTC
        </time>
      </figcaption>
      <p className="mt-3 text-xs text-neutral-400">
        The lower bars show reported pool volume. Gaps indicate missing candles.
      </p>
    </figure>
  );
}

function MarketPanel({ replay }: { replay: ReplayCase }) {
  const { data, error, isLoading, isFetching, refetch } = useQuery(
    ['unlock-replay', replay.id],
    ({ signal }) => loadMarket(replay.id, signal),
    { retry: false, staleTime: 60 * 60_000 }
  );
  const metrics = data?.candles.length ? summarizeReplay(data.candles, replay.focus) : null;

  return (
    <section className="panel p-5 sm:p-7" aria-labelledby="market-heading">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="market-heading" className="text-xl font-semibold">
            Market around the event
          </h2>
          <p className="mt-1 text-sm text-neutral-400">
            Six hours before and after {replay.id === 'chrl' ? 'the claim' : 'the sale'}
          </p>
        </div>
        <a href="https://www.coingecko.com/en/api" className="text-xs text-primary hover:underline">
          Data provided by CoinGecko
        </a>
      </div>

      {isLoading && (
        <p role="status" className="mt-6 text-sm text-neutral-400">
          Loading market history…
        </p>
      )}
      {error instanceof Error && (
        <div className="mt-6 rounded-xl border border-neutral-850 p-4 text-sm" role="status">
          <p>{error.message}</p>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="mt-2 text-primary hover:underline"
          >
            {isFetching ? 'Retrying…' : 'Retry market data'}
          </button>
        </div>
      )}
      {data?.pool && (
        <p className="mt-4 text-sm text-neutral-400">
          {replay.pool ? 'Graduation pool · ' : 'Reference pool · '}
          <a
            href={`https://www.geckoterminal.com/solana/pools/${data.pool}`}
            className="text-primary hover:underline"
          >
            {data.poolName ?? data.pool}
          </a>
          {!replay.pool && (
            <span className="block text-xs">
              The reference pool shows market activity for this mint. The sale transaction shows the
              execution venue.
            </span>
          )}
        </p>
      )}
      {data && !metrics && (
        <p role="status" className="mt-5 text-sm text-neutral-400">
          {data.pool
            ? 'CoinGecko returned no candles in this event window.'
            : 'CoinGecko returned no reference pool that existed at the event time.'}
        </p>
      )}
      {data && metrics && (
        <>
          <dl className="mt-6 grid gap-4 rounded-xl border border-neutral-850 p-4 sm:grid-cols-3">
            {[
              [
                'Change across window',
                metrics.priceChange === null
                  ? 'Unavailable'
                  : `${metrics.priceChange > 0 ? '+' : ''}${metrics.priceChange.toFixed(2)}%`,
              ],
              [
                'Reported volume before',
                metrics.beforeVolume === null
                  ? 'Unavailable'
                  : compact.format(metrics.beforeVolume),
              ],
              [
                'Reported volume after',
                metrics.afterVolume === null ? 'Unavailable' : compact.format(metrics.afterVolume),
              ],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-neutral-400">{label}</dt>
                <dd className="num mt-1 text-lg">{value}</dd>
              </div>
            ))}
          </dl>
          <MarketChart replay={replay} market={data} />
          <p className="mt-3 text-xs leading-relaxed text-neutral-400">
            The return compares the last available close before the event with the last available
            close after it. Totals use complete candles on each side. The timeline shows timing, and
            other trades may explain the move.
          </p>
        </>
      )}
    </section>
  );
}

export default function UnlockReplayPage() {
  const { query } = useRouter();
  const replay = REPLAY_CASES.find(({ id }) => id === query.case) ?? REPLAY_CASES[0]!;
  return (
    <Page>
      <Head>
        <title>Unlock Replay - Ratchet</title>
      </Head>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-7 py-10 md:py-14">
        <header>
          <Link href="/unlocks" className="text-sm text-primary hover:underline">
            ← Unlock radar
          </Link>
          <h1 className="display mt-4 text-4xl md:text-6xl">Unlock Replay</h1>
          <p className="mt-3 max-w-2xl text-neutral-400 md:text-lg">
            See how Solana markets traded around documented Meteora team unlocks, claims, and sales.
          </p>
        </header>

        <nav aria-label="Replay cases" className="flex flex-wrap gap-2">
          {REPLAY_CASES.map(({ id, title }) => (
            <Link
              key={id}
              href={{ pathname: '/unlock-replay', query: { case: id } }}
              shallow
              aria-current={id === replay.id ? 'page' : undefined}
              className={`rounded-lg border px-3 py-2 text-sm focus-visible:outline-primary ${id === replay.id ? 'border-primary text-primary' : 'border-neutral-850 text-neutral-300 hover:text-foreground'}`}
            >
              {title}
            </Link>
          ))}
        </nav>

        <MarketPanel replay={replay} />

        <section className="panel p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">Solana evidence</h2>
            <a
              href={`https://solscan.io/token/${replay.mint}`}
              className="text-sm text-primary hover:underline"
            >
              Token mint ↗
            </a>
          </div>
          <ol className="mt-3">
            {replay.events.map((event, index) => (
              <li key={event.href} className="flex gap-3 border-t border-neutral-850 py-3">
                <span
                  className={`num mt-0.5 shrink-0 text-sm ${eventColor[event.type]}`}
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`text-xs font-medium ${eventColor[event.type]}`}>
                    {eventType[event.type]}
                  </p>
                  <p className="mt-0.5 text-sm font-medium">{event.label}</p>
                  <time
                    dateTime={iso(event.at)}
                    className="num mt-1 block text-xs text-neutral-400"
                  >
                    {utc(event.at)}
                  </time>
                </div>
                <a
                  href={event.href}
                  className="shrink-0 self-center text-sm text-primary hover:underline"
                  aria-label={`View ${eventType[event.type].toLowerCase()} evidence on Solscan`}
                >
                  Solscan ↗
                </a>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </Page>
  );
}
