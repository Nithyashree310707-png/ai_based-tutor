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

      if (mode !== 'chat' && mode !== 'hint') {
        throw createHttpError(
          400,
          'INVALID_TUTOR_INPUT',
          'mode must be "chat" or "hint".'
        );
      }

      if (mode === 'hint' && ![1, 2, 3].includes(hintLevel)) {
        throw createHttpError(
          400,
          'INVALID_TUTOR_INPUT',
          'hintLevel must be 1, 2, or 3 when mode is "hint".'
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
