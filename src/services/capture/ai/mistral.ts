import { buildPrompt, RECEIPT_SCHEMA_STRICT } from './prompt';
import { postprocessReceipt } from './postprocess';
import { checkResponse, networkError } from './http';
import type { AiProvider } from './types';

export const mistralProvider: AiProvider = {
  id: 'mistral',
  name: 'Mistral',
  keyUrl: 'https://console.mistral.ai/api-keys',
  docsUrl: 'https://docs.mistral.ai',
  defaultModel: 'mistral-small-latest',
  keyPlaceholder: '…',

  async parseImage({ apiKey, model, base64, mimeType, categoryNames, signal }) {
    const prompt = `${buildPrompt(categoryNames)}\n\nRespond with a single JSON object matching this schema: ${JSON.stringify(RECEIPT_SCHEMA_STRICT)}`;
    const res = await fetch('https://api.mistral.ai/v1/chat/completions', {
      method: 'POST',
      signal,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: `data:${mimeType};base64,${base64}` },
            ],
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const text: string | undefined = json?.choices?.[0]?.message?.content;
    if (!text) return null;
    return postprocessReceipt(text, categoryNames);
  },

  async testKey({ apiKey, model, signal }) {
    try {
      const res = await fetch('https://api.mistral.ai/v1/chat/completions', {
        method: 'POST',
        signal,
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          max_tokens: 8,
          messages: [{ role: 'user', content: 'Reply with the word ok' }],
        }),
      });
      await checkResponse(res);
    } catch (e) {
      networkError(e);
    }
  },
};
