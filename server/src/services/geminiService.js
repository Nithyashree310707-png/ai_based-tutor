import { createHttpError } from '../utils/httpError.js';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

function stripMarkdownCodeFence(text) {
  const trimmed = text.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

/**
 * Calls Gemini's generateContent REST endpoint and parses a structured JSON response.
 */
export async function generateJsonWithGemini({
  systemInstruction,
  prompt,
  contents,
  responseSchema,
  temperature = 0.2,
  thinkingBudget,
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
  fetchFn = fetch,
}) {
  if (typeof apiKey !== 'string' || !apiKey.trim()) {
    throw createHttpError(
      503,
      'GEMINI_NOT_CONFIGURED',
      'Gemini API key is not configured. Add GEMINI_API_KEY to server/.env and restart the backend.'
    );
  }

  const cleanModel = (typeof model === 'string' && model.trim()) || DEFAULT_GEMINI_MODEL;
  const url = `${GEMINI_API_BASE}/${encodeURIComponent(cleanModel)}:generateContent`;

  const resolvedContents = Array.isArray(contents) && contents.length > 0
    ? contents
    : [{ role: 'user', parts: [{ text: prompt }] }];

  const generationConfig = {
    temperature,
    responseMimeType: 'application/json',
    ...(responseSchema ? { responseSchema } : {}),
  };

  // Only Gemini 2.5 models accept numeric thinkingBudget=0; newer Gemini 3.5+ models reject it.
  if (Number.isInteger(thinkingBudget) && /^gemini-2\.5-/i.test(cleanModel)) {
    generationConfig.thinkingConfig = { thinkingBudget };
  }

  const payload = {
    contents: resolvedContents,
    generationConfig,
  };

  if (systemInstruction) {
    payload.system_instruction = { parts: [{ text: systemInstruction }] };
  }

  let response;
  try {
    response = await fetchFn(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim(),
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw createHttpError(
      502,
      'GEMINI_NETWORK_ERROR',
      'Could not reach Gemini API. Check your internet connection and try again.'
    );
  }

  if (!response.ok) {
    let apiMessage = '';
    try {
      const errBody = await response.json();
      apiMessage = errBody?.error?.message || '';
    } catch {
      apiMessage = '';
    }

    if (response.status === 429) {
      throw createHttpError(
        429,
        'GEMINI_RATE_LIMIT',
        'Gemini API rate limit exceeded. Please wait a moment and try again.'
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw createHttpError(
        502,
        'GEMINI_AUTH_ERROR',
        'Gemini API rejected the configured GEMINI_API_KEY. Check server/.env.'
      );
    }

    throw createHttpError(
      502,
      'GEMINI_API_ERROR',
      apiMessage ? `Gemini API error: ${apiMessage}` : `Gemini API returned HTTP ${response.status}.`
    );
  }

  const data = await response.json();
  const parts = data?.candidates?.[0]?.content?.parts;
  const rawText = Array.isArray(parts)
    ? parts
        .filter((part) => !part?.thought)
        .map((part) => part?.text || '')
        .join('')
    : '';

  if (!rawText.trim()) {
    throw createHttpError(
      502,
      'GEMINI_EMPTY_RESPONSE',
      'Gemini returned an empty response. Please try again.'
    );
  }

  try {
    return JSON.parse(stripMarkdownCodeFence(rawText));
  } catch {
    throw createHttpError(
      502,
      'GEMINI_INVALID_RESPONSE',
      'Gemini returned an unexpected non-JSON format. Please try again.'
    );
  }
}
