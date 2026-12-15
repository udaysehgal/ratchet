import type { NextApiRequest, NextApiResponse } from 'next';
import { REPLAY_CASES } from '@/lib/unlock-replay';
import { getReplayMarket, ReplayMarketError } from '@/server/unlock-replay';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const replay = REPLAY_CASES.find(({ id }) => id === req.query.caseId);
  if (!replay) return res.status(404).json({ error: 'Replay case not found.' });

  try {
    const data = await getReplayMarket(replay);
    res.setHeader('Cache-Control', 'public, s-maxage=3600');
    return res.status(200).json(data);
  } catch (error) {
    if (error instanceof ReplayMarketError)
      return res.status(error.status).json({ error: error.message });
    return res.status(502).json({ error: 'CoinGecko market data is temporarily unavailable.' });
  }
}
