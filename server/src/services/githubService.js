import { createHttpError } from '../utils/httpError.js';
import {
  MAX_FILE_SIZE_BYTES,
  containsNullByte,
  isLikelyBinaryExtension,
} from '../utils/fileFilter.js';

const GITHUB_API_BASE = 'https://api.github.com';

function buildGitHubHeaders(token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'CodeSage-App',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  if (typeof token === 'string' && token.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }

  return headers;
}

async function fetchGitHub(url, fetchFn, headers) {
  try {
    return await fetchFn(url, { headers });
  } catch {
    throw createHttpError(
      502,
      'GITHUB_NETWORK_ERROR',
      'Could not reach GitHub API. Check your internet connection and try again.'
    );
  }
}

async function parseErrorMessage(response) {
  try {
    const body = await response.json();
    return body?.message || '';
  } catch {
    return '';
  }
}

function isRateLimitResponse(response, message) {
  if (response.status === 429) {
    return true;
  }
  if (response.status === 403) {
    const remaining = response.headers?.get?.('x-ratelimit-remaining');
    if (remaining === '0' || /rate limit/i.test(message)) {
      return true;
    }
  }
  return false;
}

async function throwGitHubApiError(response, notFoundError) {
  const apiMessage = await parseErrorMessage(response);

  if (response.status === 404 && notFoundError) {
    throw notFoundError;
  }

  if (isRateLimitResponse(response, apiMessage)) {
    throw createHttpError(
      429,
      'GITHUB_RATE_LIMIT',
      'GitHub API rate limit exceeded. Wait a few minutes or add GITHUB_TOKEN to server/.env.'
    );
  }

  throw createHttpError(
    502,
    'GITHUB_API_ERROR',
    apiMessage ? `GitHub API error: ${apiMessage}` : `GitHub API returned HTTP ${response.status}.`
  );
}

async function fetchGitHubJson(url, { fetchFn, headers, notFoundError }) {
  const response = await fetchGitHub(url, fetchFn, headers);

  if (response.ok) {
    return response.json();
  }

  await throwGitHubApiError(response, notFoundError);
}

async function fetchReadme(owner, repo, { fetchFn, headers }) {
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme`;
  const response = await fetchGitHub(url, fetchFn, headers);

  // Repositories without a README are valid; return a structured empty state.
  if (response.status === 404) {
    return { found: false, name: null, path: null, content: '' };
  }

  if (!response.ok) {
    await throwGitHubApiError(response);
  }

  const data = await response.json();
  const content =
    typeof data.content === 'string' && data.encoding === 'base64'
      ? Buffer.from(data.content, 'base64').toString('utf8')
      : '';

  return {
    found: true,
    name: data.name || 'README',
    path: data.path || data.name || 'README',
    content,
  };
}

async function fetchTree(owner, repo, branch, { fetchFn, headers }) {
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`;
  const response = await fetchGitHub(url, fetchFn, headers);

  // GitHub returns 409 for completely empty repositories with no commits yet.
  if (response.status === 409) {
    return { entries: [], truncated: false };
  }

  if (!response.ok) {
    await throwGitHubApiError(response);
  }

  const data = await response.json();
  const rawTree = Array.isArray(data.tree) ? data.tree : [];

  const entries = rawTree
    .filter((item) => item.type === 'tree' || item.type === 'blob')
    .map((item) => ({
      path: item.path,
      type: item.type,
      size: item.type === 'blob' ? item.size ?? 0 : null,
    }));

  return {
    entries,
    truncated: Boolean(data.truncated),
  };
}

/**
 * Fetches repository metadata, recursive file structure, and README content
 * from the GitHub REST API for a public repository.
 */
export async function importGitHubRepo(
  owner,
  repo,
  { fetchFn = fetch, token = process.env.GITHUB_TOKEN } = {}
) {
  const headers = buildGitHubHeaders(token);
  const repoUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  const repoData = await fetchGitHubJson(repoUrl, {
    fetchFn,
    headers,
    notFoundError: createHttpError(
      404,
      'REPO_NOT_FOUND',
      `Repository "${owner}/${repo}" was not found or is private.`
    ),
  });

  if (repoData.private) {
    throw createHttpError(
      403,
      'PRIVATE_REPO_UNSUPPORTED',
      'Only public GitHub repositories are supported.'
    );
  }

  const defaultBranch = repoData.default_branch || 'main';
  const [treeResult, readme] = await Promise.all([
    fetchTree(owner, repo, defaultBranch, { fetchFn, headers }),
    fetchReadme(owner, repo, { fetchFn, headers }),
  ]);

  return {
    repo: {
      owner: repoData.owner?.login || owner,
      name: repoData.name || repo,
      fullName: repoData.full_name || `${owner}/${repo}`,
      description: repoData.description || '',
      defaultBranch,
      htmlUrl: repoData.html_url || `https://github.com/${owner}/${repo}`,
      stars: repoData.stargazers_count ?? 0,
      language: repoData.language || null,
    },
    tree: treeResult.entries,
    treeTruncated: treeResult.truncated,
    readme,
  };
}

/**
 * Fetches a single file's content from GitHub while guarding against directories,
 * binary files, and oversized files.
 */
export async function fetchGitHubFile(
  owner,
  repo,
  filePath,
  { ref, fetchFn = fetch, token = process.env.GITHUB_TOKEN } = {}
) {
  const headers = buildGitHubHeaders(token);
  const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
  const refQuery = ref ? `?ref=${encodeURIComponent(ref)}` : '';
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}${refQuery}`;

  const data = await fetchGitHubJson(url, {
    fetchFn,
    headers,
    notFoundError: createHttpError(
      404,
      'FILE_NOT_FOUND',
      `File "${filePath}" was not found in "${owner}/${repo}".`
    ),
  });

  if (Array.isArray(data) || data.type === 'dir') {
    throw createHttpError(400, 'PATH_IS_DIRECTORY', 'Selected path is a directory, not a file.');
  }

  const resolvedPath = data.path || filePath;
  const name = data.name || resolvedPath.split('/').pop() || resolvedPath;
  const size = data.size ?? 0;

  if (isLikelyBinaryExtension(resolvedPath)) {
    return {
      path: resolvedPath,
      name,
      size,
      isBinary: true,
      tooLarge: false,
      content: '',
    };
  }

  if (size > MAX_FILE_SIZE_BYTES) {
    return {
      path: resolvedPath,
      name,
      size,
      isBinary: false,
      tooLarge: true,
      maxBytes: MAX_FILE_SIZE_BYTES,
      content: '',
    };
  }

  if (typeof data.content !== 'string' || data.encoding !== 'base64') {
    return {
      path: resolvedPath,
      name,
      size,
      isBinary: false,
      tooLarge: true,
      maxBytes: MAX_FILE_SIZE_BYTES,
      content: '',
    };
  }

  const buffer = Buffer.from(data.content, 'base64');
  if (containsNullByte(buffer)) {
    return {
      path: resolvedPath,
      name,
      size: size || buffer.length,
      isBinary: true,
      tooLarge: false,
      content: '',
    };
  }

  return {
    path: resolvedPath,
    name,
    size,
    isBinary: false,
    tooLarge: false,
    content: buffer.toString('utf8'),
  };
}
