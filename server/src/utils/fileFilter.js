import { createHttpError } from './httpError.js';

export const MAX_FILE_SIZE_BYTES = 200 * 1024;

const VALID_REPO_SEGMENT = /^[A-Za-z0-9._-]+$/;

const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.bmp',
  '.pdf',
  '.zip',
  '.tar',
  '.gz',
  '.7z',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.otf',
  '.mp3',
  '.mp4',
  '.wav',
  '.avi',
  '.mov',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.bin',
  '.lockb',
  '.pyc',
  '.class',
  '.jar',
]);

/**
 * Validates query parameters for fetching a single repository file and blocks
 * empty or path-traversal segments.
 */
export function validateRepoFileParams({ owner, repo, path }) {
  const cleanOwner = typeof owner === 'string' ? owner.trim() : '';
  const cleanRepo = typeof repo === 'string' ? repo.trim() : '';
  const cleanPath = typeof path === 'string' ? path.trim() : '';

  if (
    !cleanOwner ||
    !cleanRepo ||
    !VALID_REPO_SEGMENT.test(cleanOwner) ||
    !VALID_REPO_SEGMENT.test(cleanRepo) ||
    cleanOwner === '.' ||
    cleanOwner === '..' ||
    cleanRepo === '.' ||
    cleanRepo === '..'
  ) {
    throw createHttpError(400, 'INVALID_REPO_PARAMS', 'Valid owner and repo parameters are required.');
  }

  if (!cleanPath) {
    throw createHttpError(400, 'INVALID_FILE_PATH', 'A non-empty file path is required.');
  }

  const segments = cleanPath.split('/');
  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) {
    throw createHttpError(400, 'INVALID_FILE_PATH', 'File path contains invalid segments.');
  }

  return {
    owner: cleanOwner,
    repo: cleanRepo,
    path: segments.join('/'),
  };
}

export function isLikelyBinaryExtension(filePath) {
  const fileName = filePath.split('/').pop() || '';
  const dotIndex = fileName.lastIndexOf('.');
  if (dotIndex <= 0) {
    return false;
  }
  const ext = fileName.slice(dotIndex).toLowerCase();
  return BINARY_EXTENSIONS.has(ext);
}

export function containsNullByte(buffer) {
  return Buffer.isBuffer(buffer) && buffer.includes(0);
}
