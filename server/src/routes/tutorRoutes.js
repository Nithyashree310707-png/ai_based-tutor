import { Router } from 'express';
import { createHttpError } from '../utils/httpError.js';
import { generateTutorReply } from '../services/tutorService.js';

export function createTutorRouter({ createTutorReply = generateTutorReply } = {}) {
  const router = Router();

  router.post('/', async (req, res, next) => {
    try {
      const {
        repo,
        treePaths,
        readmeExcerpt,
        overviewFiles,
        currentFile,
        exploredPaths,
        history,
        mode = 'chat',
        hintLevel,
      } = req.body ?? {};

      if (!repo?.owner || !repo?.name || !Array.isArray(treePaths)) {
        throw createHttpError(
          400,
          'INVALID_TUTOR_INPUT',
          'Repository metadata (owner, name) and treePaths array are required.'
        );
      }

      if (history !== undefined && !Array.isArray(history)) {
        throw createHttpError(
          400,
          'INVALID_TUTOR_INPUT',
          'history must be an array.'
        );
      }

      const reply = await createTutorReply({
        repo,
        treePaths,
        readmeExcerpt,
        overviewFiles,
        currentFile,
        exploredPaths: Array.isArray(exploredPaths) ? exploredPaths : [],
        history: Array.isArray(history) ? history : [],
        mode,
        hintLevel,
      });

      res.status(200).json({
        status: 'ok',
        reply,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
