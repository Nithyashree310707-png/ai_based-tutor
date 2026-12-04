import { generateJsonWithGemini } from './geminiService.js';
import {
  buildSummaryPrompt,
  buildTutorContents,
  SUMMARY_SYSTEM_INSTRUCTION,
  TUTOR_SYSTEM_INSTRUCTION,
} from '../utils/tutorContext.js';

const TUTOR_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    message: { type: 'STRING' },
    question: { type: 'STRING' },
    citations: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          path: { type: 'STRING' },
          startLine: { type: 'INTEGER' },
          endLine: { type: 'INTEGER' },
        },
        required: ['path'],
      },
    },
    concepts: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    evaluation: {
      type: 'OBJECT',
      properties: {
        verdict: { type: 'STRING' },
        misconceptions: {
          type: 'ARRAY',
          items: { type: 'STRING' },
        },
        explanation: { type: 'STRING' },
      },
      required: ['verdict', 'misconceptions', 'explanation'],
    },
  },
  required: ['message', 'question', 'citations', 'concepts', 'evaluation'],
};

const FALLBACK_QUESTION = 'What do you think this part of the code is responsible for?';

export function normalizeTutorReply(raw, { treePaths = [], currentFile = null } = {}) {
  const validPaths = new Set(treePaths);
  const currentLineCount = currentFile?.content
    ? currentFile.content.split(/\r?\n/).length
    : 0;

  const message = typeof raw?.message === 'string' && raw.message.trim()
    ? raw.message.trim()
    : 'Let us look closely at the code in view.';

  const question = typeof raw?.question === 'string' && raw.question.trim()
    ? raw.question.trim()
    : FALLBACK_QUESTION;

  const rawCitations = Array.isArray(raw?.citations) ? raw.citations : [];
  const citations = [];
  for (const c of rawCitations) {
    if (!c || typeof c.path !== 'string' || !validPaths.has(c.path)) {
      continue;
    }
    const item = { path: c.path };
    if (Number.isInteger(c.startLine) && c.startLine >= 1) {
      let start = c.startLine;
      if (currentFile?.path === c.path && currentLineCount > 0) {
        start = Math.min(start, currentLineCount);
      }
      item.startLine = start;
      if (Number.isInteger(c.endLine) && c.endLine >= start) {
        let end = c.endLine;
        if (currentFile?.path === c.path && currentLineCount > 0) {
          end = Math.min(end, currentLineCount);
        }
        item.endLine = end;
      }
    }
    citations.push(item);
  }

  const rawConcepts = Array.isArray(raw?.concepts) ? raw.concepts : [];
  const concepts = Array.from(
    new Set(
      rawConcepts
        .filter((c) => typeof c === 'string' && c.trim())
        .map((c) => c.trim())
    )
  ).slice(0, 5);

const VALID_VERDICTS = new Set(['correct', 'partial', 'incorrect', 'not_an_answer']);

  const rawEval = raw?.evaluation;
  const verdict = VALID_VERDICTS.has(rawEval?.verdict) ? rawEval.verdict : 'not_an_answer';
  const misconceptions = Array.isArray(rawEval?.misconceptions)
    ? rawEval.misconceptions.filter((m) => typeof m === 'string' && m.trim()).map((m) => m.trim())
    : [];
  const explanation = typeof rawEval?.explanation === 'string' ? rawEval.explanation.trim() : '';

  return {
    message,
    question,
    citations,
    concepts,
    evaluation: { verdict, misconceptions, explanation },
  };
}

export async function generateTutorReply(
  { repo, treePaths, readmeExcerpt, overviewFiles, currentFile, exploredPaths, history, mode = 'chat', hintLevel },
  { generateJson = generateJsonWithGemini } = {}
) {
  const contents = buildTutorContents({
    repo,
    treePaths,
    readmeExcerpt,
    overviewFiles,
    currentFile,
    exploredPaths,
    history,
    mode,
    hintLevel,
  });

  const raw = await generateJson({
    systemInstruction: TUTOR_SYSTEM_INSTRUCTION,
    contents,
    responseSchema: TUTOR_RESPONSE_SCHEMA,
    temperature: 0.4,
    thinkingBudget: 0,
  });

  return normalizeTutorReply(raw, { treePaths, currentFile });
}

const SUMMARY_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    overview: { type: 'STRING' },
    conceptsCovered: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          concept: { type: 'STRING' },
          note: { type: 'STRING' },
        },
        required: ['concept', 'note'],
      },
    },
    misconceptionsAddressed: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    nextSteps: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          suggestion: { type: 'STRING' },
          path: { type: 'STRING' },
        },
        required: ['suggestion'],
      },
    },
  },
  required: ['overview', 'conceptsCovered', 'misconceptionsAddressed', 'nextSteps'],
};

export function normalizeTutorSummary(raw, { exploredPaths = [], treePaths = [] } = {}) {
  const validTree = new Set(treePaths);
  const filesInspected = Array.from(
    new Set(
      (Array.isArray(exploredPaths) ? exploredPaths : [])
        .filter((p) => typeof p === 'string' && p.trim())
        .map((p) => p.trim())
    )
  ).slice(0, 50);

  const overview = typeof raw?.overview === 'string' && raw.overview.trim()
    ? raw.overview.trim()
    : 'You explored this repository through guided Socratic questions.';

  const conceptsCovered = Array.isArray(raw?.conceptsCovered)
    ? raw.conceptsCovered
        .filter((c) => c && typeof c.concept === 'string' && c.concept.trim())
        .map((c) => ({
          concept: c.concept.trim(),
          note: typeof c.note === 'string' ? c.note.trim() : '',
        }))
    : [];

  const misconceptionsAddressed = Array.isArray(raw?.misconceptionsAddressed)
    ? raw.misconceptionsAddressed
        .filter((m) => typeof m === 'string' && m.trim())
        .map((m) => m.trim())
    : [];

  const nextSteps = Array.isArray(raw?.nextSteps)
    ? raw.nextSteps
        .filter((s) => s && typeof s.suggestion === 'string' && s.suggestion.trim())
        .map((s) => {
          const item = { suggestion: s.suggestion.trim() };
          if (typeof s.path === 'string' && validTree.has(s.path.trim())) {
            item.path = s.path.trim();
          }
          return item;
        })
    : [];

  return {
    overview,
    filesInspected,
    conceptsCovered,
    misconceptionsAddressed,
    nextSteps,
  };
}

export async function generateTutorSummary(
  { repo, history, exploredPaths, concepts, hintsUsedCount, verdictCounts, treePaths },
  { generateJson = generateJsonWithGemini } = {}
) {
  const prompt = buildSummaryPrompt({
    repo,
    history,
    exploredPaths,
    concepts,
    hintsUsedCount,
    verdictCounts,
  });

  const raw = await generateJson({
    systemInstruction: SUMMARY_SYSTEM_INSTRUCTION,
    prompt,
    responseSchema: SUMMARY_RESPONSE_SCHEMA,
    temperature: 0.2,
    thinkingBudget: 0,
  });

  return normalizeTutorSummary(raw, { exploredPaths, treePaths });
}
