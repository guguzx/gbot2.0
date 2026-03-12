import { applyCors } from './_lib/cors.js';
import { ethers } from 'ethers';

export default async function handler(req, res) {
  applyCors(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { address } = req.body || {};
  if (!address) {
    return res.status(400).json({ error: 'Missing address' });
  }
  if (!ethers.isAddress(address)) {
    return res.status(400).json({ error: 'Invalid address' });
  }

  return res.status(200).json({
    success: true,
    isWhitelisted: true,
    whitelistBypassed: true
  });
}
