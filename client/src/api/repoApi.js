/**
 * Calls the backend /api/repos/import endpoint via the Vite dev proxy
 * to fetch a public GitHub repository's metadata, file tree, and README.
 */
export async function importRepository(url) {
  const response = await fetch('/api/repos/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || data?.status !== 'ok') {
    throw new Error(data?.message || `Failed to import repository (HTTP ${response.status}).`);
  }

  return data;
}

/**
 * Fetches a single file's content from the backend /api/repos/file endpoint.
 */
export async function fetchRepoFile({ owner, repo, path, ref }, signal) {
  const params = new URLSearchParams({ owner, repo, path });
  if (ref) {
    params.set('ref', ref);
  }

  const response = await fetch(`/api/repos/file?${params.toString()}`, { signal });
  const data = await response.json().catch(() => null);

  if (!response.ok || data?.status !== 'ok') {
    throw new Error(data?.message || `Failed to load file (HTTP ${response.status}).`);
  }

  return data.file;
}
