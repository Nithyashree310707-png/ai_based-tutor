import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

/**
 * Starts the Express app on an OS-assigned free port, executes the test callback,
 * and ensures the HTTP server closes afterward.
 */
async function withTestServer(run) {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    await run(baseUrl);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

describe('Express server Milestone 1', () => {
  it('GET /api/health returns 200 with service status JSON', async () => {
    await withTestServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/health`);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type') ?? '', /application\/json/);

      const body = await response.json();
      assert.equal(body.status, 'ok');
      assert.equal(body.service, 'codesage-server');
      assert.ok(!Number.isNaN(Date.parse(body.timestamp)), 'timestamp should be a valid ISO date');
    });
  });

  it('returns consistent JSON 404 error for unknown routes', async () => {
    await withTestServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/unknown-route`);
      assert.equal(response.status, 404);
      assert.match(response.headers.get('content-type') ?? '', /application\/json/);

      const body = await response.json();
      assert.deepEqual(body, {
        status: 'error',
        code: 'NOT_FOUND',
        message: 'Route not found: GET /api/unknown-route',
      });
    });
  });

  it('returns consistent JSON 400 error for malformed JSON bodies', async () => {
    await withTestServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/health`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid-json',
      });
      assert.equal(response.status, 400);
      assert.match(response.headers.get('content-type') ?? '', /application\/json/);

      const body = await response.json();
      assert.deepEqual(body, {
        status: 'error',
        code: 'INVALID_JSON',
        message: 'Request body contains invalid JSON.',
      });
    });
  });
});
