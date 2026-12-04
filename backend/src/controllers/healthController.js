import { healthService as defaultHealthService } from '../services/healthService.js';
import { logger } from '../utils/logger.js';

/**
 * Creates HTTP handlers for health check endpoints.
 */
export function createHealthController(service = defaultHealthService) {
  return {
    async getHealth(_req, res) {
      try {
        const result = await service.checkHealth();
        res.status(200).json(result);
      } catch (err) {
        logger.error('Health check failed', { err });
        res.status(500).json({
          ok: false,
          engine: 'postgresql',
          error: err.message
        });
      }
    }
  };
}
