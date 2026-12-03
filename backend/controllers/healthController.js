import * as healthService from '../services/healthService.js';

export async function getHealth(req, res) {
  const health = await healthService.checkHealth();
  res.status(health.db ? 200 : 503).json(health);
}
