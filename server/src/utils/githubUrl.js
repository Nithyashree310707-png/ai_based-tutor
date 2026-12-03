import { createHttpError } from './httpError.js';

const GITHUB_HOSTS = new Set(['github.com', 'www.github.com']);
const VALID_SEGMENT = /^[A-Za-z0-9._-]+$/;

/**
 * Validates and extracts { owner, repo } from a public GitHub repository URL.
 * Accepts standard URLs like https://github.com/owner/repo, with optional
 * trailing slashes, ".git" suffix, or subpaths like /tree/main.
 */
export function parseGitHubUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw createHttpError(400, 'INVALID_GITHUB_URL', 'Please enter a GitHub repository URL.');
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw createHttpError(
      400,
      'INVALID_GITHUB_URL',
      'Invalid URL format. Example: https://github.com/owner/repository'
    );
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw createHttpError(
      400,
      'INVALID_GITHUB_URL',
      'Repository URL must start with http:// or https://.'
    );
  }

  if (!GITHUB_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw createHttpError(
      400,
      'INVALID_GITHUB_URL',
      'Only public github.com repository URLs are supported.'
    );
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length < 2) {
    throw createHttpError(
      400,
      'INVALID_GITHUB_URL',
      'URL must include both owner and repository name (e.g. https://github.com/owner/repo).'
    );
  }

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, '');

  if (
    !VALID_SEGMENT.test(owner) ||
    !VALID_SEGMENT.test(repo) ||
    owner === '.' ||
    owner === '..' ||
    repo === '.' ||
    repo === '..'
  ) {
    throw createHttpError(
      400,
      'INVALID_GITHUB_URL',
      'Invalid GitHub owner or repository name in URL.'
    );
  }

  return { owner, repo };
}
