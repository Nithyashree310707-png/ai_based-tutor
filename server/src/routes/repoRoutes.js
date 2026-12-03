import { Router } from 'express';
import { parseGitHubUrl } from '../utils/githubUrl.js';
import { importGitHubRepo } from '../services/githubService.js';

/**
 * Express router for repository import and inspection endpoints.
 */
export function createRepoRouter({ importRepo = importGitHubRepo } = {}) {
  const router = Router();

  router.post('/import', async (req, res, next) => {
    try {
      const { url } = req.body ?? {};
      const { owner, repo } = parseGitHubUrl(url);
      const data = await importRepo(owner, repo);

      res.status(200).json({
        status: 'ok',
        ...data,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
