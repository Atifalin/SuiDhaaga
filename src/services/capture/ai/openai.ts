import { buildPrompt, RECEIPT_SCHEMA_STRICT } from './prompt';
import { postprocessReceipt } from './postprocess';
import { checkResponse, networkError } from './http';
import type { AiProvider } from './types';

export function openAiBody(model: string, prompt: string, mimeType: string, base64: string) {
  return {
    model,
    temperature: 0.1,
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'receipt', strict: true, schema: RECEIPT_SCHEMA_STRICT },
    },
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64}` } },
        ],
      },
    ],
  };
}

export const openaiProvider: AiProvider = {
  id: 'openai',
  name: 'OpenAI',
  keyUrl: 'https://platform.openai.com/api-keys',
  docsUrl: 'https://platform.openai.com/docs',
  defaultModel: 'gpt-5-mini',
  keyPlaceholder: 'sk-…',

  async parseImage({ apiKey, model, base64, mimeType, categoryNames, signal }) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(openAiBody(model, buildPrompt(categoryNames), mimeType, base64)),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const text: string | undefined = json?.choices?.[0]?.message?.content;
    if (!text) return null;
    return postprocessReceipt(text, categoryNames);
  },

  async testKey({ apiKey, model, signal }) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        signal,
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          max_completion_tokens: 16,
          messages: [{ role: 'user', content: 'Reply with the word ok' }],
        }),
      });
      await checkResponse(res);
    } catch (e) {
      networkError(e);
    }
  },
};
