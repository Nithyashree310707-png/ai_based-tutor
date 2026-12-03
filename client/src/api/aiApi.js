/**
 * Calls the backend /api/ai/overview endpoint via the Vite dev proxy
 * to generate a grounded project overview and important entry-point files.
 */
export async function generateProjectOverview({ repo, tree, readme }, signal) {
  const response = await fetch('/api/ai/overview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repo, tree, readme }),
    signal,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || data?.status !== 'ok') {
    throw new Error(data?.message || `Failed to generate overview (HTTP ${response.status}).`);
  }

  return data.overview;
}
