import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseGitHubUrl } from '../src/utils/githubUrl.js';
import { importGitHubRepo } from '../src/services/githubService.js';
import { createApp } from '../src/app.js';

function jsonResponse(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name) => headers[name.toLowerCase()] ?? null,
    },
    json: async () => body,
  };
}

async function withTestServer(options, run) {
  const app = createApp(options);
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

describe('parseGitHubUrl', () => {
  it('parses standard GitHub repository URLs', () => {
    assert.deepEqual(parseGitHubUrl('https://github.com/expressjs/express'), {
      owner: 'expressjs',
      repo: 'express',
    });
  });

  it('handles trailing slashes, .git suffix, and subpaths', () => {
    assert.deepEqual(parseGitHubUrl('  https://github.com/facebook/react.git/  '), {
      owner: 'facebook',
      repo: 'react',
    });
    assert.deepEqual(parseGitHubUrl('https://github.com/vitejs/vite/tree/main'), {
      owner: 'vitejs',
      repo: 'vite',
    });
  });

  it('rejects empty, non-GitHub, or incomplete URLs', () => {
    assert.throws(() => parseGitHubUrl(''), { code: 'INVALID_GITHUB_URL', status: 400 });
    assert.throws(() => parseGitHubUrl('not-a-url'), { code: 'INVALID_GITHUB_URL', status: 400 });
    assert.throws(() => parseGitHubUrl('https://gitlab.com/org/repo'), {
      code: 'INVALID_GITHUB_URL',
      status: 400,
    });
    assert.throws(() => parseGitHubUrl('https://github.com/expressjs'), {
      code: 'INVALID_GITHUB_URL',
      status: 400,
    });
  });
});

describe('importGitHubRepo', () => {
  it('fetches repo metadata, recursive tree, and decoded README', async () => {
    const readmeText = '# Demo Repo\n\nHello CodeSage!';
    const fakeFetch = async (url) => {
      if (url === 'https://api.github.com/repos/octocat/hello-world') {
        return jsonResponse(200, {
          name: 'hello-world',
          full_name: 'octocat/hello-world',
          description: 'My first repository',
          default_branch: 'main',
          html_url: 'https://github.com/octocat/hello-world',
          stargazers_count: 42,
          language: 'JavaScript',
          private: false,
          owner: { login: 'octocat' },
        });
      }
      if (url === 'https://api.github.com/repos/octocat/hello-world/git/trees/main?recursive=1') {
        return jsonResponse(200, {
          truncated: false,
          tree: [
            { path: 'src', type: 'tree' },
            { path: 'src/index.js', type: 'blob', size: 120 },
            { path: 'README.md', type: 'blob', size: 28 },
          ],
        });
      }
      if (url === 'https://api.github.com/repos/octocat/hello-world/readme') {
        return jsonResponse(200, {
          name: 'README.md',
          path: 'README.md',
          encoding: 'base64',
          content: Buffer.from(readmeText, 'utf8').toString('base64'),
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const result = await importGitHubRepo('octocat', 'hello-world', { fetchFn: fakeFetch });

    assert.equal(result.repo.fullName, 'octocat/hello-world');
    assert.equal(result.repo.defaultBranch, 'main');
    assert.equal(result.tree.length, 3);
    assert.equal(result.treeTruncated, false);
    assert.deepEqual(result.readme, {
      found: true,
      name: 'README.md',
      path: 'README.md',
      content: readmeText,
    });
  });

  it('handles repositories without a README gracefully', async () => {
    const fakeFetch = async (url) => {
      if (url.endsWith('/repos/octocat/no-readme')) {
        return jsonResponse(200, {
          name: 'no-readme',
          full_name: 'octocat/no-readme',
          default_branch: 'main',
          private: false,
        });
      }
      if (url.includes('/git/trees/')) {
        return jsonResponse(200, { truncated: false, tree: [] });
      }
      if (url.endsWith('/readme')) {
        return jsonResponse(404, { message: 'Not Found' });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const result = await importGitHubRepo('octocat', 'no-readme', { fetchFn: fakeFetch });
    assert.deepEqual(result.readme, {
      found: false,
      name: null,
      path: null,
      content: '',
    });
  });

  it('maps 404 repository responses to REPO_NOT_FOUND', async () => {
    const fakeFetch = async () => jsonResponse(404, { message: 'Not Found' });

    await assert.rejects(
      () => importGitHubRepo('octocat', 'missing', { fetchFn: fakeFetch }),
      { status: 404, code: 'REPO_NOT_FOUND' }
    );
  });

  it('maps GitHub 403 rate-limit responses to 429 GITHUB_RATE_LIMIT', async () => {
    const fakeFetch = async () =>
      jsonResponse(403, { message: 'API rate limit exceeded' }, { 'x-ratelimit-remaining': '0' });

    await assert.rejects(
      () => importGitHubRepo('octocat', 'hello-world', { fetchFn: fakeFetch }),
      { status: 429, code: 'GITHUB_RATE_LIMIT' }
    );
  });
});

describe('POST /api/repos/import', () => {
  it('returns 400 INVALID_GITHUB_URL for invalid URLs', async () => {
    await withTestServer({}, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/repos/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://example.com/not-github' }),
      });

      assert.equal(response.status, 400);
      const body = await response.json();
      assert.equal(body.status, 'error');
      assert.equal(body.code, 'INVALID_GITHUB_URL');
    });
  });

  it('returns 200 with repository data on valid import', async () => {
    const stubImportRepo = async (owner, repo) => ({
      repo: {
        owner,
        name: repo,
        fullName: `${owner}/${repo}`,
        description: 'Stub repo',
        defaultBranch: 'main',
        htmlUrl: `https://github.com/${owner}/${repo}`,
        stars: 10,
        language: 'JavaScript',
      },
      tree: [{ path: 'index.js', type: 'blob', size: 42 }],
      treeTruncated: false,
      readme: { found: true, name: 'README.md', path: 'README.md', content: '# Stub' },
    });

    await withTestServer({ importRepo: stubImportRepo }, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/repos/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://github.com/octocat/demo' }),
      });

      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.status, 'ok');
      assert.equal(body.repo.fullName, 'octocat/demo');
      assert.equal(body.tree.length, 1);
      assert.equal(body.readme.content, '# Stub');
    });
  });

  it('exposes user-friendly error message for upstream 502 errors', async () => {
    const failingImportRepo = async () => {
      const { createHttpError } = await import('../src/utils/httpError.js');
      throw createHttpError(
        502,
        'GITHUB_NETWORK_ERROR',
        'Could not reach GitHub API. Check your internet connection and try again.'
      );
    };

    await withTestServer({ importRepo: failingImportRepo }, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/repos/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://github.com/octocat/demo' }),
      });

      assert.equal(response.status, 502);
      const body = await response.json();
      assert.equal(body.code, 'GITHUB_NETWORK_ERROR');
      assert.match(body.message, /Could not reach GitHub API/);
    });
  });
});
