import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_FILE_SIZE_BYTES,
  containsNullByte,
  isLikelyBinaryExtension,
  validateRepoFileParams,
} from '../src/utils/fileFilter.js';
import { fetchGitHubFile } from '../src/services/githubService.js';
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

describe('fileFilter helpers', () => {
  it('validates clean owner, repo, and nested file path', () => {
    assert.deepEqual(
      validateRepoFileParams({ owner: ' expressjs ', repo: 'express', path: ' lib/express.js ' }),
      { owner: 'expressjs', repo: 'express', path: 'lib/express.js' }
    );
  });

  it('rejects missing params and path traversal attempts', () => {
    assert.throws(() => validateRepoFileParams({ owner: '', repo: 'demo', path: 'a.js' }), {
      code: 'INVALID_REPO_PARAMS',
      status: 400,
    });
    assert.throws(() => validateRepoFileParams({ owner: 'octocat', repo: 'demo', path: '' }), {
      code: 'INVALID_FILE_PATH',
      status: 400,
    });
    assert.throws(
      () => validateRepoFileParams({ owner: 'octocat', repo: 'demo', path: 'src/../secret.txt' }),
      { code: 'INVALID_FILE_PATH', status: 400 }
    );
  });

  it('detects binary file extensions and null bytes', () => {
    assert.equal(isLikelyBinaryExtension('assets/logo.PNG'), true);
    assert.equal(isLikelyBinaryExtension('src/index.js'), false);
    assert.equal(isLikelyBinaryExtension('assets/icon.svg'), false);
    assert.equal(containsNullByte(Buffer.from([0x41, 0x00, 0x42])), true);
    assert.equal(containsNullByte(Buffer.from('console.log("ok")', 'utf8')), false);
  });
});

describe('fetchGitHubFile', () => {
  it('fetches and decodes a UTF-8 text file with ref parameter', async () => {
    const source = 'export const answer = 42;\n';
    let requestedUrl = '';

    const fakeFetch = async (url) => {
      requestedUrl = url;
      return jsonResponse(200, {
        type: 'file',
        name: 'answer.js',
        path: 'src/my file/answer.js',
        size: Buffer.byteLength(source, 'utf8'),
        encoding: 'base64',
        content: Buffer.from(source, 'utf8').toString('base64'),
      });
    };

    const file = await fetchGitHubFile('octocat', 'demo', 'src/my file/answer.js', {
      ref: 'main',
      fetchFn: fakeFetch,
    });

    assert.equal(
      requestedUrl,
      'https://api.github.com/repos/octocat/demo/contents/src/my%20file/answer.js?ref=main'
    );
    assert.equal(file.isBinary, false);
    assert.equal(file.tooLarge, false);
    assert.equal(file.content, source);
  });

  it('flags binary files by extension or null bytes without garbled text', async () => {
    const imageFile = await fetchGitHubFile('octocat', 'demo', 'assets/logo.png', {
      fetchFn: async () => jsonResponse(200, { type: 'file', name: 'logo.png', path: 'assets/logo.png', size: 512 }),
    });
    assert.equal(imageFile.isBinary, true);
    assert.equal(imageFile.content, '');

    const nullByteFile = await fetchGitHubFile('octocat', 'demo', 'data/blob.dat', {
      fetchFn: async () =>
        jsonResponse(200, {
          type: 'file',
          name: 'blob.dat',
          path: 'data/blob.dat',
          size: 3,
          encoding: 'base64',
          content: Buffer.from([0x61, 0x00, 0x62]).toString('base64'),
        }),
    });
    assert.equal(nullByteFile.isBinary, true);
    assert.equal(nullByteFile.content, '');
  });

  it('flags oversized files cleanly without decoding huge payloads', async () => {
    const file = await fetchGitHubFile('octocat', 'demo', 'dist/bundle.js', {
      fetchFn: async () =>
        jsonResponse(200, {
          type: 'file',
          name: 'bundle.js',
          path: 'dist/bundle.js',
          size: MAX_FILE_SIZE_BYTES + 1,
        }),
    });

    assert.equal(file.tooLarge, true);
    assert.equal(file.maxBytes, MAX_FILE_SIZE_BYTES);
    assert.equal(file.content, '');
  });

  it('rejects directory paths and maps 404 / 429 responses', async () => {
    await assert.rejects(
      () =>
        fetchGitHubFile('octocat', 'demo', 'src', {
          fetchFn: async () => jsonResponse(200, [{ name: 'index.js', type: 'file' }]),
        }),
      { status: 400, code: 'PATH_IS_DIRECTORY' }
    );

    await assert.rejects(
      () =>
        fetchGitHubFile('octocat', 'demo', 'missing.js', {
          fetchFn: async () => jsonResponse(404, { message: 'Not Found' }),
        }),
      { status: 404, code: 'FILE_NOT_FOUND' }
    );

    await assert.rejects(
      () =>
        fetchGitHubFile('octocat', 'demo', 'index.js', {
          fetchFn: async () =>
            jsonResponse(403, { message: 'API rate limit exceeded' }, { 'x-ratelimit-remaining': '0' }),
        }),
      { status: 429, code: 'GITHUB_RATE_LIMIT' }
    );
  });
});

describe('GET /api/repos/file', () => {
  it('returns 400 for invalid query parameters', async () => {
    await withTestServer({}, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/repos/file?owner=octocat&repo=demo&path=../bad`);
      assert.equal(response.status, 400);
      const body = await response.json();
      assert.equal(body.code, 'INVALID_FILE_PATH');
    });
  });

  it('returns 200 with file metadata and source content', async () => {
    const stubFetchFile = async (_owner, _repo, filePath) => ({
      path: filePath,
      name: 'index.js',
      size: 25,
      isBinary: false,
      tooLarge: false,
      content: 'console.log("CodeSage");\n',
    });

    await withTestServer({ fetchFile: stubFetchFile }, async (baseUrl) => {
      const response = await fetch(
        `${baseUrl}/api/repos/file?owner=octocat&repo=demo&path=src/index.js&ref=main`
      );
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.status, 'ok');
      assert.equal(body.file.path, 'src/index.js');
      assert.equal(body.file.content, 'console.log("CodeSage");\n');
    });
  });
});
