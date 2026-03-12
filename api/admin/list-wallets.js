import { ethers } from 'ethers';
import { applyCors } from '../_lib/cors.js';
import { verifyChallengeSignature } from '../_lib/challenge.js';
import { getWhitelist } from '../_lib/whitelist.js';

const ADMIN_WALLET = (process.env.ADMIN_WALLET || '').toLowerCase();

export default async function handler(req, res) {
  applyCors(req, res);

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { adminAddress, signature, challengeId } = req.body || {};

  if (!adminAddress || !signature || !challengeId) {
    return res.status(400).json({ error: 'Missing required parameters' });
  }

  try {
    if (!ADMIN_WALLET) {
      return res.status(500).json({ error: 'ADMIN_WALLET is not configured' });
    }

    if (!ethers.isAddress(adminAddress)) {
      return res.status(400).json({ error: 'Invalid admin wallet address' });
    }

    await verifyChallengeSignature({
      address: adminAddress,
      action: 'admin:list-wallets',
      signature,
      challengeId,
      payload: {}
    });

    if (adminAddress.toLowerCase() !== ADMIN_WALLET) {
      return res.status(403).json({ error: 'Admin permission required' });
    }

    const whitelist = getWhitelist();

    return res.status(200).json({
      success: true,
      whitelist,
      count: whitelist.length
    });
  } catch (error) {
    console.error('list-wallets error:', error);
    return res.status(401).json({ error: error.message || 'Operation failed' });
  }
}
