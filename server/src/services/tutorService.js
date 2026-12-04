import { generateJsonWithGemini } from './geminiService.js';
import { buildTutorContents, TUTOR_SYSTEM_INSTRUCTION } from '../utils/tutorContext.js';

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
  },
  required: ['message', 'question', 'citations', 'concepts'],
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

  return { message, question, citations, concepts };
}

export async function generateTutorReply(
  { repo, treePaths, readmeExcerpt, overviewFiles, currentFile, exploredPaths, history },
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
