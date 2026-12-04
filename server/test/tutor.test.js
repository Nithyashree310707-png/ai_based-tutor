import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { generateTutorReply, normalizeTutorReply } from '../src/services/tutorService.js';
import { buildTutorContents, MAX_TUTOR_HISTORY, MAX_TUTOR_TREE_PATHS } from '../src/utils/tutorContext.js';
import { createHttpError } from '../src/utils/httpError.js';

async function withServer(app, fn) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

test('POST /api/tutor rejects missing repo or treePaths with 400 INVALID_TUTOR_INPUT', async () => {
  const app = createApp();
  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/tutor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repo: { owner: 'octo' } }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.code, 'INVALID_TUTOR_INPUT');
  });
});

test('POST /api/tutor passes through Gemini error codes', async () => {
  const app = createApp({
    createTutorReply: async () => {
      throw createHttpError(429, 'GEMINI_RATE_LIMIT', 'Rate limit exceeded');
    },
  });
  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/tutor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repo: { owner: 'octo', name: 'demo' },
        treePaths: ['src/index.js'],
      }),
    });
    assert.equal(res.status, 429);
    const body = await res.json();
    assert.equal(body.code, 'GEMINI_RATE_LIMIT');
  });
});

test('buildTutorContents enforces bounds and maps tutor role to model', () => {
  const longTree = Array.from({ length: MAX_TUTOR_TREE_PATHS + 30 }, (_, i) => `file-${i}.js`);
  const longHistory = Array.from({ length: MAX_TUTOR_HISTORY + 5 }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'tutor',
    text: `msg-${i}-` + 'x'.repeat(2000),
  }));

  const contents = buildTutorContents({
    repo: { owner: 'octo', name: 'demo', fullName: 'octo/demo' },
    treePaths: longTree,
    currentFile: { path: 'file-0.js', content: 'a\nb\nc' },
    history: longHistory,
  });

  assert.ok(contents.length <= MAX_TUTOR_HISTORY + 1);
  assert.ok(contents.some((c) => c.role === 'model'));
  assert.ok(contents.some((c) => c.parts[0].text.includes(`(${MAX_TUTOR_TREE_PATHS} shown of ${longTree.length})`)));
  assert.ok(contents.some((c) => c.parts[0].text.includes('1: a\n2: b\n3: c')));
});

test('normalizeTutorReply filters hallucinated citations, clamps lines, dedupes concepts, and falls back on empty question', () => {
  const normalized = normalizeTutorReply(
    {
      message: 'Check line 2.',
      question: '   ',
      citations: [
        { path: 'src/app.js', startLine: 2, endLine: 999 },
        { path: 'src/fake.js', startLine: 1, endLine: 2 },
      ],
      concepts: ['routing', 'routing', 'express'],
    },
    {
      treePaths: ['src/app.js'],
      currentFile: { path: 'src/app.js', content: 'line1\nline2\nline3' },
    }
  );

  assert.equal(normalized.citations.length, 1);
  assert.deepEqual(normalized.citations[0], { path: 'src/app.js', startLine: 2, endLine: 3 });
  assert.deepEqual(normalized.concepts, ['routing', 'express']);
  assert.ok(normalized.question.length > 0);
});

test('generateTutorReply calls generateJson with contents and returns normalized reply', async () => {
  let capturedArgs = null;
  const reply = await generateTutorReply(
    {
      repo: { owner: 'octo', name: 'demo' },
      treePaths: ['index.js'],
      currentFile: { path: 'index.js', content: 'console.log(1);' },
      history: [],
    },
    {
      generateJson: async (args) => {
        capturedArgs = args;
        return {
          message: 'Welcome!',
          question: 'What does line 1 log?',
          citations: [{ path: 'index.js', startLine: 1, endLine: 1 }],
          concepts: ['logging'],
        };
      },
    }
  );

  assert.ok(Array.isArray(capturedArgs.contents));
  assert.equal(capturedArgs.thinkingBudget, 0);
  assert.equal(reply.question, 'What does line 1 log?');
  assert.equal(reply.citations[0].path, 'index.js');
});

test('POST /api/tutor rejects invalid hintLevel when mode is hint', async () => {
  const app = createApp();
  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/tutor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repo: { owner: 'octo', name: 'demo' },
        treePaths: ['index.js'],
        mode: 'hint',
        hintLevel: 4,
      }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.code, 'INVALID_TUTOR_INPUT');
  });
});

test('buildTutorContents builds distinct hint prompts and level 1 excludes explanation instruction', () => {
  const base = {
    repo: { owner: 'octo', name: 'demo' },
    treePaths: ['index.js'],
    history: [{ role: 'tutor', text: 'What does line 1 do?' }],
    mode: 'hint',
  };
  const l1 = buildTutorContents({ ...base, hintLevel: 1 });
  const l3 = buildTutorContents({ ...base, hintLevel: 3 });
  const l1Text = l1[l1.length - 1].parts[0].text;
  const l3Text = l3[l3.length - 1].parts[0].text;

  assert.ok(l1Text.includes('HINT LEVEL 1 (NUDGE)'));
  assert.ok(!l1Text.includes('POINTED EXPLANATION'));
  assert.ok(l3Text.includes('HINT LEVEL 3 (POINTED EXPLANATION)'));
});

test('normalizeTutorReply normalizes bad/missing evaluation verdict to not_an_answer', () => {
  const normalized = normalizeTutorReply(
    {
      message: 'Good try.',
      question: 'What next?',
      citations: [],
      concepts: [],
      evaluation: { verdict: 'unknown_verdict', misconceptions: ['  bad assumption  ', 123], explanation: '  Because X  ' },
    },
    { treePaths: ['index.js'] }
  );

  assert.equal(normalized.evaluation.verdict, 'not_an_answer');
  assert.deepEqual(normalized.evaluation.misconceptions, ['bad assumption']);
  assert.equal(normalized.evaluation.explanation, 'Because X');
});

test('POST /api/tutor/summary rejects empty learner activity with 400 NO_SESSION_ACTIVITY without calling Gemini', async () => {
  let called = false;
  const app = createApp({
    createTutorSummary: async () => {
      called = true;
      return {};
    },
  });
  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/tutor/summary`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repo: { owner: 'octo', name: 'demo' },
        history: [{ role: 'tutor', text: 'Welcome! What does line 1 do?' }],
      }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.code, 'NO_SESSION_ACTIVITY');
    assert.equal(called, false);
  });
});

test('POST /api/tutor/summary returns grounded filesInspected and drops hallucinated nextSteps paths', async () => {
  const app = createApp({
    createTutorSummary: async (input) => {
      const { normalizeTutorSummary } = await import('../src/services/tutorService.js');
      return normalizeTutorSummary(
        {
          overview: 'You reviewed the entry point.',
          conceptsCovered: [{ concept: 'routing', note: 'Explored Express router' }],
          misconceptionsAddressed: [],
          nextSteps: [
            { suggestion: 'Read routes', path: 'src/routes.js' },
            { suggestion: 'Read fake', path: 'src/nonexistent.js' },
          ],
        },
        { exploredPaths: input.exploredPaths, treePaths: input.treePaths }
      );
    },
  });

  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/tutor/summary`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repo: { owner: 'octo', name: 'demo' },
        history: [
          { role: 'tutor', text: 'What does index.js do?' },
          { role: 'user', text: 'It starts the server.' },
        ],
        exploredPaths: ['src/index.js'],
        treePaths: ['src/index.js', 'src/routes.js'],
      }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.summary.filesInspected, ['src/index.js']);
    assert.equal(body.summary.nextSteps[0].path, 'src/routes.js');
    assert.equal(body.summary.nextSteps[1].path, undefined);
  });
});
