import { applyCors } from '../_lib/cors.js';
import { issueChallenge } from '../_lib/challenge.js';

const ALLOWED_ACTIONS = new Set([
  'verify-wallet:login',
  'admin:list-wallets',
  'admin:add-wallet',
  'admin:remove-wallet'
]);

export default async function handler(req, res) {
  applyCors(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { address, action, payload } = req.body || {};

  if (!ALLOWED_ACTIONS.has(action)) {
    return res.status(400).json({ error: 'Unsupported action' });
  }

  try {
    const challenge = issueChallenge({
      address,
      action,
      payload: payload || {}
    });

    return res.status(200).json({
      success: true,
      ...challenge
    });
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Failed to create challenge' });
  }
}

