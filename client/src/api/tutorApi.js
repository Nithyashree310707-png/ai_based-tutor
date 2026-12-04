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
