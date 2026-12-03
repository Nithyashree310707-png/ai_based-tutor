import { Router } from 'express';
import { createHttpError } from '../utils/httpError.js';
import { generateRepoOverview } from '../services/overviewService.js';

/**
 * Express router for AI-powered repository analysis endpoints.
 */
export function createAiRouter({ createOverview = generateRepoOverview } = {}) {
  const router = Router();

  router.post('/overview', async (req, res, next) => {
    try {
      const { repo, tree, readme } = req.body ?? {};

      if (!repo?.owner || !repo?.name || !Array.isArray(tree)) {
        throw createHttpError(
          400,
          'INVALID_OVERVIEW_INPUT',
          'Repository metadata (owner, name) and file tree array are required.'
        );
      }

      const overview = await createOverview({ repo, tree, readme });

      res.status(200).json({
        status: 'ok',
        overview,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
