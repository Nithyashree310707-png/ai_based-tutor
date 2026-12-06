import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeAndGroundOverview,
  selectImportantCandidatePaths,
} from '../src/utils/repoContext.js';
import { generateJsonWithGemini } from '../src/services/geminiService.js';
import { generateRepoOverview } from '../src/services/overviewService.js';
import { createApp } from '../src/app.js';

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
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

describe('repoContext helpers', () => {
  it('prioritizes shallow manifests and entry files while skipping lockfiles and binaries', () => {
    const tree = [
      { path: 'package-lock.json', type: 'blob', size: 12000 },
      { path: 'assets/logo.png', type: 'blob', size: 4000 },
      { path: 'examples/nested/package.json', type: 'blob', size: 300 },
      { path: 'src/index.js', type: 'blob', size: 500 },
      { path: 'package.json', type: 'blob', size: 800 },
      { path: 'index.html', type: 'blob', size: 400 },
    ];

    const selected = selectImportantCandidatePaths(tree, 5);
    assert.equal(selected[0], 'package.json');
    assert.ok(selected.includes('index.html'));
    assert.ok(selected.includes('src/index.js'));
    assert.ok(!selected.includes('package-lock.json'));
    assert.ok(!selected.includes('assets/logo.png'));
  });

  it('filters out hallucinated file paths not present in repository tree', () => {
    const tree = [
      { path: 'package.json', type: 'blob', size: 400 },
      { path: 'src/index.js', type: 'blob', size: 200 },
      { path: 'src', type: 'tree', size: null },
    ];

    const grounded = normalizeAndGroundOverview(
      {
        summary: '  A demo project.  ',
        techStack: ['Node.js', 'Express', 'Node.js'],
        architecture: 'Single entry server.',
        importantFiles: [
          { path: 'src/index.js', role: 'Entry point', reason: 'Starts the app.' },
          { path: 'src/invented-file.js', role: 'Fake', reason: 'Does not exist.' },
          { path: 'src', role: 'Directory', reason: 'Directories are not openable files.' },
        ],
      },
      tree
    );

    assert.equal(grounded.summary, 'A demo project.');
    assert.deepEqual(grounded.techStack, ['Node.js', 'Express']);
    assert.deepEqual(grounded.importantFiles, [
      { path: 'src/index.js', role: 'Entry point', reason: 'Starts the app.' },
    ]);
  });
});

describe('generateJsonWithGemini', () => {
  it('throws 503 GEMINI_NOT_CONFIGURED when API key is missing', async () => {
    await assert.rejects(
      () => generateJsonWithGemini({ prompt: 'Hello', apiKey: '' }),
      { status: 503, code: 'GEMINI_NOT_CONFIGURED' }
    );
  });

  it('parses JSON response from Gemini and maps 429 rate limits', async () => {
    const result = await generateJsonWithGemini({
      prompt: 'Summarize',
      apiKey: 'test-key',
      fetchFn: async () =>
        jsonResponse(200, {
          candidates: [
            {
              content: {
                parts: [{ text: '```json\n{"summary":"Test summary"}\n```' }],
              },
            },
          ],
        }),
    });
    assert.deepEqual(result, { summary: 'Test summary' });

    await assert.rejects(
      () =>
        generateJsonWithGemini({
          prompt: 'Summarize',
          apiKey: 'test-key',
          fetchFn: async () => jsonResponse(429, { error: { message: 'Quota exceeded' } }),
        }),
      { status: 429, code: 'GEMINI_RATE_LIMIT' }
    );
  });

  it('omits thinkingConfig for gemini-3.5-flash-lite and includes it for gemini-2.5-*', async () => {
    const capturedBodies = [];
    const fakeFetch = async (_url, init) => {
      capturedBodies.push(JSON.parse(init.body));
      return jsonResponse(200, {
        candidates: [{ content: { parts: [{ thought: true, text: 'hidden' }, { text: '{"ok":true}' }] } }],
      });
    };

    const resDefault = await generateJsonWithGemini({
      prompt: 'Ping',
      apiKey: 'test-key',
      thinkingBudget: 0,
      model: 'gemini-3.5-flash-lite',
      fetchFn: fakeFetch,
    });
    assert.deepEqual(resDefault, { ok: true });
    assert.equal(capturedBodies[0].generationConfig.thinkingConfig, undefined);

    await generateJsonWithGemini({
      prompt: 'Ping',
      apiKey: 'test-key',
      thinkingBudget: 0,
      model: 'gemini-2.5-flash',
      fetchFn: fakeFetch,
    });
    assert.deepEqual(capturedBodies[1].generationConfig.thinkingConfig, { thinkingBudget: 0 });
  });
});

describe('generateRepoOverview', () => {
  it('fetches candidate key files, grounds importantFiles, and lists analyzedFiles', async () => {
    const tree = [
      { path: 'package.json', type: 'blob', size: 120 },
      { path: 'src/index.js', type: 'blob', size: 90 },
    ];

    const fakeFetchFile = async (_owner, _repo, filePath) => ({
      path: filePath,
      name: filePath.split('/').pop(),
      size: 100,
      isBinary: false,
      tooLarge: false,
      content: filePath === 'package.json' ? '{"name":"demo"}' : 'console.log("hi");',
    });

    const fakeGenerateJson = async ({ prompt }) => {
      assert.match(prompt, /"name":"demo"/);
      return {
        summary: 'Demo CLI app.',
        techStack: ['Node.js'],
        architecture: 'Single entrypoint in src/index.js.',
        importantFiles: [
          { path: 'src/index.js', role: 'Entry point', reason: 'Runs the app.' },
          { path: 'fake/ghost.js', role: 'Ghost', reason: 'Should be filtered out.' },
        ],
      };
    };

    const overview = await generateRepoOverview(
      {
        repo: { owner: 'octocat', name: 'demo', fullName: 'octocat/demo', defaultBranch: 'main' },
        tree,
        readme: { found: true, content: '# Demo' },
      },
      { fetchFile: fakeFetchFile, generateJson: fakeGenerateJson }
    );

    assert.equal(overview.summary, 'Demo CLI app.');
    assert.deepEqual(overview.importantFiles, [
      { path: 'src/index.js', role: 'Entry point', reason: 'Runs the app.' },
    ]);
    assert.deepEqual(overview.analyzedFiles, ['package.json', 'src/index.js']);
  });
});

describe('POST /api/ai/overview', () => {
  it('returns 400 INVALID_OVERVIEW_INPUT for missing repo or tree', async () => {
    await withTestServer({}, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/ai/overview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repo: { owner: 'octocat' } }),
      });

      assert.equal(response.status, 400);
      const body = await response.json();
      assert.equal(body.code, 'INVALID_OVERVIEW_INPUT');
    });
  });

  it('returns 200 with grounded overview on valid input', async () => {
    const stubCreateOverview = async () => ({
      summary: 'Express web framework.',
      techStack: ['JavaScript', 'Node.js'],
      architecture: 'Router and middleware pipeline.',
      importantFiles: [
        { path: 'package.json', role: 'Manifest', reason: 'Defines dependencies and scripts.' },
      ],
      analyzedFiles: ['package.json'],
    });

    await withTestServer({ createOverview: stubCreateOverview }, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/ai/overview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repo: { owner: 'expressjs', name: 'express', defaultBranch: 'master' },
          tree: [{ path: 'package.json', type: 'blob', size: 500 }],
          readme: { found: true, content: '# Express' },
        }),
      });

      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.status, 'ok');
      assert.equal(body.overview.summary, 'Express web framework.');
      assert.equal(body.overview.importantFiles[0].path, 'package.json');
    });
  });
});
