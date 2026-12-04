import { truncateText } from './repoContext.js';

export const MAX_TUTOR_HISTORY = 10;
export const MAX_TUTOR_MESSAGE_CHARS = 1500;
export const MAX_TUTOR_FILE_CHARS = 12000;
export const MAX_TUTOR_TREE_PATHS = 150;
export const MAX_TUTOR_README_CHARS = 2000;

export const TUTOR_SYSTEM_INSTRUCTION = `You are CodeSage, a Socratic tutor for beginner developers learning THIS repository.
Ask exactly one question per turn. Never lecture or dump the full answer; guide the learner to reason from the code.
Always reference real file paths and line numbers from the provided code and invite the learner to look at them.
Use only the provided code, README and path list; never invent files, functions, behavior, or dependencies; when the provided code doesn't support a conclusion, say so and ask the learner to open the relevant file.
Keep replies short (message <= ~120 words). Stay continuous with the history; don't repeat earlier questions.
If the learner seems lost, simplify, don't give the answer away.
Opening turn (empty history): greet in one sentence and ask one concrete, answerable question about the file in view or the suggested starting file.`;

export function formatNumberedCode(content, maxChars = MAX_TUTOR_FILE_CHARS) {
  if (typeof content !== 'string' || !content.trim()) {
    return '';
  }
  const truncated = truncateText(content, maxChars);
  const lines = truncated.split(/\r?\n/);
  return lines.map((line, idx) => `${idx + 1}: ${line}`).join('\n');
}

export function buildTutorContextBlock({
  repo,
  treePaths = [],
  readmeExcerpt = '',
  overviewFiles = [],
  currentFile = null,
  exploredPaths = [],
}) {
  const cappedTree = treePaths.slice(0, MAX_TUTOR_TREE_PATHS);
  const parts = [
    `Repository: ${repo.fullName || `${repo.owner}/${repo.name}`}`,
    repo.language ? `Primary language: ${repo.language}` : null,
    repo.description ? `Description: ${truncateText(repo.description, 300)}` : null,
    `Repository paths (${cappedTree.length} shown of ${treePaths.length}):\n${cappedTree.join('\n')}`,
  ].filter(Boolean);

  if (readmeExcerpt) {
    parts.push(`README excerpt:\n${truncateText(readmeExcerpt, MAX_TUTOR_README_CHARS)}`);
  }

  if (Array.isArray(overviewFiles) && overviewFiles.length > 0) {
    const formatted = overviewFiles
      .slice(0, 10)
      .map((f) => `- ${f.path}${f.role ? ` (${f.role})` : ''}`)
      .join('\n');
    parts.push(`Overview key files:\n${formatted}`);
  }

  if (Array.isArray(exploredPaths) && exploredPaths.length > 0) {
    parts.push(`Explored files so far:\n${exploredPaths.slice(0, 30).join('\n')}`);
  }

  if (currentFile?.path) {
    const numbered = formatNumberedCode(currentFile.content || '');
    parts.push(
      `Current file in view: ${currentFile.path}\n\`\`\`\n${numbered || '(empty file)'}\n\`\`\``
    );
  } else {
    parts.push('Current file in view: None selected yet.');
  }

  return parts.join('\n\n');
}

export function buildTutorContents({
  repo,
  treePaths,
  readmeExcerpt,
  overviewFiles,
  currentFile,
  exploredPaths,
  history = [],
}) {
  const contextBlock = buildTutorContextBlock({
    repo,
    treePaths,
    readmeExcerpt,
    overviewFiles,
    currentFile,
    exploredPaths,
  });

  const boundedHistory = Array.isArray(history)
    ? history.slice(-MAX_TUTOR_HISTORY)
    : [];

  if (boundedHistory.length === 0) {
    return [
      {
        role: 'user',
        parts: [
          {
            text: `${contextBlock}\n\nStart the Socratic tutoring session with a one-sentence greeting and one concrete, answerable question.`,
          },
        ],
      },
    ];
  }

  const contents = boundedHistory.map((item, index) => {
    const role = item.role === 'tutor' ? 'model' : 'user';
    const text = truncateText(String(item.text || ''), MAX_TUTOR_MESSAGE_CHARS);
    if (index === 0 && role === 'user') {
      return { role, parts: [{ text: `${contextBlock}\n\nLearner: ${text}` }] };
    }
    return { role, parts: [{ text }] };
  });

  if (contents[0].role !== 'user') {
    contents.unshift({
      role: 'user',
      parts: [{ text: `${contextBlock}\n\nContinue the tutoring session.` }],
    });
  } else if (contents.length > 1) {
    const lastIdx = contents.length - 1;
    if (contents[lastIdx].role === 'user') {
      contents[lastIdx] = {
        role: 'user',
        parts: [{ text: `[Updated workspace context]\n${contextBlock}\n\nLearner: ${contents[lastIdx].parts[0].text}` }],
      };
    }
  }

  return contents;
}
