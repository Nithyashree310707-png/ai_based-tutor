import { MAX_FILE_SIZE_BYTES, isLikelyBinaryExtension } from './fileFilter.js';

export const MAX_KEY_FILES = 5;
export const MAX_KEY_FILE_CHARS = 5000;
export const MAX_README_CHARS = 4000;
export const MAX_TREE_PATHS = 250;

const MANIFEST_NAMES = new Set([
  'package.json',
  'pyproject.toml',
  'requirements.txt',
  'setup.py',
  'go.mod',
  'cargo.toml',
  'pom.xml',
  'build.gradle',
  'gemfile',
  'composer.json',
  'makefile',
  'dockerfile',
  'docker-compose.yml',
  'docker-compose.yaml',
]);

const ENTRY_BASENAMES = new Set([
  'index.html',
  'vite.config.js',
  'vite.config.ts',
  'next.config.js',
  'next.config.mjs',
  'tsconfig.json',
  'main.js',
  'main.jsx',
  'main.ts',
  'main.tsx',
  'main.py',
  'main.go',
  'main.rs',
  'index.js',
  'index.jsx',
  'index.ts',
  'index.tsx',
  'app.js',
  'app.jsx',
  'app.ts',
  'app.tsx',
  'app.py',
  'server.js',
  'server.ts',
  'manage.py',
]);

const LOCKFILE_NAMES = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'poetry.lock',
  'cargo.lock',
  'gemfile.lock',
]);

function scoreCandidatePath(filePath) {
  const normalized = filePath.toLowerCase();
  const segments = normalized.split('/');
  const fileName = segments[segments.length - 1];
  const depth = segments.length - 1;

  if (LOCKFILE_NAMES.has(fileName) || isLikelyBinaryExtension(filePath)) {
    return null;
  }

  // Prefer root-level manifests, then shallow entry files, then other shallow source/config files.
  if (MANIFEST_NAMES.has(fileName)) {
    return depth * 10 + 1;
  }
  if (ENTRY_BASENAMES.has(fileName) && depth <= 3) {
    return depth * 10 + 2;
  }
  return null;
}

/**
 * Selects up to `limit` real key configuration or entry-point files from a repo tree
 * so the AI overview is grounded in actual source files.
 */
export function selectImportantCandidatePaths(tree, limit = MAX_KEY_FILES) {
  if (!Array.isArray(tree)) {
    return [];
  }

  const scored = [];
  for (const entry of tree) {
    if (entry?.type !== 'blob' || typeof entry.path !== 'string') {
      continue;
    }
    if (typeof entry.size === 'number' && entry.size > MAX_FILE_SIZE_BYTES) {
      continue;
    }
    const score = scoreCandidatePath(entry.path);
    if (score !== null) {
      scored.push({ path: entry.path, score });
    }
  }

  scored.sort((a, b) => a.score - b.score || a.path.localeCompare(b.path));
  return scored.slice(0, limit).map((item) => item.path);
}

export function truncateText(text, maxChars) {
  if (typeof text !== 'string') {
    return '';
  }
  if (text.length <= maxChars) {
    return text;
  }
  return `${text.slice(0, maxChars)}\n... [truncated]`;
}

/**
 * Builds the grounded prompt passed to Gemini for generating a project overview.
 */
export function buildOverviewPrompt({ repo, tree, readme, keyFiles }) {
  const blobPaths = (Array.isArray(tree) ? tree : [])
    .filter((entry) => entry?.type === 'blob' && typeof entry.path === 'string')
    .map((entry) => entry.path);

  const listedPaths = blobPaths.slice(0, MAX_TREE_PATHS);
  const remainingCount = Math.max(0, blobPaths.length - listedPaths.length);

  const readmeSection = readme?.found && readme.content
    ? truncateText(readme.content, MAX_README_CHARS)
    : '(No README found in this repository.)';

  const keyFilesSection =
    keyFiles.length > 0
      ? keyFiles
          .map(
            (file) =>
              `--- FILE: ${file.path} ---\n${truncateText(file.content, MAX_KEY_FILE_CHARS)}`
          )
          .join('\n\n')
      : '(No key configuration or entry files could be loaded.)';

  return [
    `Repository: ${repo.fullName || `${repo.owner}/${repo.name}`}`,
    `Description: ${repo.description || 'None provided'}`,
    `Primary Language: ${repo.language || 'Unknown'}`,
    `Default Branch: ${repo.defaultBranch || 'main'}`,
    '',
    `File Paths (${blobPaths.length} total files${remainingCount > 0 ? `, showing first ${listedPaths.length}` : ''}):`,
    listedPaths.join('\n'),
    '',
    'README Excerpt:',
    readmeSection,
    '',
    'Key Repository Files:',
    keyFilesSection,
    '',
    'Task: Produce a beginner-friendly JSON overview of this repository.',
    'Rules:',
    '1. Base every claim strictly on the repository metadata, README, file list, and key file contents above.',
    '2. Never invent file paths, symbols, or dependencies that do not appear above.',
    '3. For importantFiles, every "path" MUST match an exact file path from the File Paths list above.',
  ].join('\n');
}

/**
 * Normalizes Gemini's JSON overview and filters out any importantFiles paths
 * that do not exist in the repository's actual file tree.
 */
export function normalizeAndGroundOverview(rawOverview, tree) {
  const validBlobPaths = new Set(
    (Array.isArray(tree) ? tree : [])
      .filter((entry) => entry?.type === 'blob' && typeof entry.path === 'string')
      .map((entry) => entry.path)
  );

  const summary =
    typeof rawOverview?.summary === 'string' && rawOverview.summary.trim()
      ? rawOverview.summary.trim()
      : 'No summary was generated for this repository.';

  const architecture =
    typeof rawOverview?.architecture === 'string' && rawOverview.architecture.trim()
      ? rawOverview.architecture.trim()
      : 'Architecture details were not provided.';

  const techStack = Array.isArray(rawOverview?.techStack)
    ? Array.from(
        new Set(
          rawOverview.techStack
            .filter((item) => typeof item === 'string' && item.trim())
            .map((item) => item.trim())
        )
      ).slice(0, 12)
    : [];

  const seenPaths = new Set();
  const importantFiles = [];

  if (Array.isArray(rawOverview?.importantFiles)) {
    for (const item of rawOverview.importantFiles) {
      const filePath = typeof item?.path === 'string' ? item.path.trim() : '';
      if (!filePath || !validBlobPaths.has(filePath) || seenPaths.has(filePath)) {
        continue;
      }
      seenPaths.add(filePath);
      importantFiles.push({
        path: filePath,
        role:
          typeof item.role === 'string' && item.role.trim()
            ? item.role.trim()
            : 'Key project file',
        reason:
          typeof item.reason === 'string' && item.reason.trim()
            ? item.reason.trim()
            : 'Referenced in repository structure.',
      });
      if (importantFiles.length >= 8) {
        break;
      }
    }
  }

  return {
    summary,
    techStack,
    architecture,
    importantFiles,
  };
}
