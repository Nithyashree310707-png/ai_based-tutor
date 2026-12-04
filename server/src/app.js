import express from 'express';
import { createRepoRouter } from './routes/repoRoutes.js';
import { createAiRouter } from './routes/aiRoutes.js';
import { createTutorRouter } from './routes/tutorRoutes.js';

/**
 * Creates and configures the Express application without starting the HTTP listener.
 * Separating app creation from server startup allows automated tests to bind to an
 * ephemeral port cleanly.
 */
export function createApp({ importRepo, fetchFile, createOverview, createTutorReply, createTutorSummary } = {}) {
  const app = express();

  app.use(express.json({ limit: '2mb' }));

  // Basic health check endpoint used by the frontend proxy check and smoke tests.
  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'codesage-server',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/repos', createRepoRouter({ importRepo, fetchFile }));
  app.use('/api/ai', createAiRouter({ createOverview }));
  app.use('/api/tutor', createTutorRouter({ createTutorReply, createTutorSummary }));

  // Consistent JSON 404 handler for any unmatched route.
  app.use((req, res) => {
    res.status(404).json({
      status: 'error',
      code: 'NOT_FOUND',
      message: `Route not found: ${req.method} ${req.originalUrl}`,
    });
  });

  // Consistent global JSON error handler (handles malformed JSON and unexpected errors).
  app.use((err, _req, res, _next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({
        status: 'error',
        code: 'INVALID_JSON',
        message: 'Request body contains invalid JSON.',
      });
    }

    const statusCode = Number.isInteger(err.status) ? err.status : 500;
    const isServerError = statusCode >= 500;
    const shouldExpose = Boolean(err.expose) || !isServerError;

    if (isServerError && !err.expose) {
      console.error('Unhandled server error:', err);
    }

    return res.status(statusCode).json({
      status: 'error',
      code: err.code || (isServerError ? 'INTERNAL_SERVER_ERROR' : 'BAD_REQUEST'),
      message: shouldExpose ? err.message : 'An unexpected server error occurred.',
    });
  });

  return app;
}
