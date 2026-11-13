import { buildPrompt, RECEIPT_SCHEMA } from './prompt';
import { postprocessReceipt } from './postprocess';
import { checkResponse, networkError } from './http';
import type { AiProvider } from './types';

export const geminiProvider: AiProvider = {
  id: 'gemini',
  name: 'Gemini',
  keyUrl: 'https://aistudio.google.com/app/apikey',
  docsUrl: 'https://ai.google.dev/gemini-api/docs',
  defaultModel: 'gemini-3.5-flash',
  keyPlaceholder: 'AIza…',

  async parseImage({ apiKey, model, base64, mimeType, categoryNames, signal }) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        signal,
        headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: buildPrompt(categoryNames) }, { inline_data: { mime_type: mimeType, data: base64 } }] }],
          generationConfig: { temperature: 0.1, responseMimeType: 'application/json', responseSchema: RECEIPT_SCHEMA },
        }),
      }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const text: string | undefined = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    return postprocessReceipt(text, categoryNames);
  },

  async testKey({ apiKey, model, signal }) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          signal,
          headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: 'Reply with the word ok' }] }], generationConfig: { temperature: 0 } }),
        }
      );
      await checkResponse(res);
    } catch (e) {
      networkError(e);
    }
  },
};
