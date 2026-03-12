import { applyCors } from './_lib/cors.js';
import { verifyChallengeSignature } from './_lib/challenge.js';

export default async function handler(req, res) {
  applyCors(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { address, signature, challengeId } = req.body || {};

  if (!address || !signature || !challengeId) {
    return res.status(400).json({ error: 'Missing required parameters' });
  }

  try {
    await verifyChallengeSignature({
      address,
      action: 'verify-wallet:login',
      signature,
      challengeId,
      payload: {}
    });

    return res.status(200).json({
      success: true,
      address,
      whitelistBypassed: true
    });
  } catch (error) {
    console.error('verify-wallet error:', error);
    return res.status(401).json({ error: error.message || 'Verification failed' });
  }
}
