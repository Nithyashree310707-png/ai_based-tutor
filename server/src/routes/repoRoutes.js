import { Router } from 'express';
import { parseGitHubUrl } from '../utils/githubUrl.js';
import { validateRepoFileParams } from '../utils/fileFilter.js';
import { fetchGitHubFile, importGitHubRepo } from '../services/githubService.js';

/**
 * Express router for repository import and inspection endpoints.
 */
export function createRepoRouter({
  importRepo = importGitHubRepo,
  fetchFile = fetchGitHubFile,
} = {}) {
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

  router.get('/file', async (req, res, next) => {
    try {
      const { owner, repo, path } = validateRepoFileParams({
        owner: req.query.owner,
        repo: req.query.repo,
        path: req.query.path,
      });
      const ref =
        typeof req.query.ref === 'string' && req.query.ref.trim()
          ? req.query.ref.trim()
          : undefined;

      const file = await fetchFile(owner, repo, path, { ref });

      res.status(200).json({
        status: 'ok',
        file,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
