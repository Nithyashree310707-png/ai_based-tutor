export async function sendTutorTurn(payload, signal) {
  const response = await fetch('/api/tutor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || data?.status !== 'ok') {
    const err = new Error(data?.message || `Tutor request failed (HTTP ${response.status}).`);
    err.code = data?.code || 'TUTOR_REQUEST_ERROR';
    throw err;
  }

  return data.reply;
}

export async function fetchTutorSummary(payload, signal) {
  const response = await fetch('/api/tutor/summary', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || data?.status !== 'ok') {
    const err = new Error(data?.message || `Summary request failed (HTTP ${response.status}).`);
    err.code = data?.code || 'SUMMARY_REQUEST_ERROR';
    throw err;
  }

  return data.summary;
}

export function formatFriendlyApiError(err, fallback) {
  switch (err?.code) {
    case 'GEMINI_NOT_CONFIGURED':
      return 'Gemini API key is not configured. Add GEMINI_API_KEY to server/.env and restart the server.';
    case 'GEMINI_RATE_LIMIT':
      return 'Gemini rate limit reached. Please wait a moment and retry.';
    case 'GEMINI_NETWORK_ERROR':
      return 'Could not reach Gemini. Check your internet connection and retry.';
    case 'GITHUB_RATE_LIMIT':
      return 'GitHub API rate limit reached. Wait a few minutes or try again later.';
    case 'REPO_NOT_FOUND':
      return 'Repository not found. Make sure it is a public GitHub repository URL.';
    default:
      return err?.message || fallback;
  }
}
