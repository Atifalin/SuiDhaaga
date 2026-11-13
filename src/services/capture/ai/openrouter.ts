import { buildPrompt } from './prompt';
import { extractJsonBlock, postprocessReceipt } from './postprocess';
import { openAiBody } from './openai';
import { checkResponse, networkError } from './http';
import type { AiProvider } from './types';

const HEADERS_EXTRA = {
  'HTTP-Referer': 'https://github.com/Atifalin/SuiDhaaga',
  'X-Title': 'SuiDhaaga',
};

export const openrouterProvider: AiProvider = {
  id: 'openrouter',
  name: 'OpenRouter',
  keyUrl: 'https://openrouter.ai/keys',
  docsUrl: 'https://openrouter.ai/docs',
  defaultModel: 'google/gemini-3.5-flash',
  keyPlaceholder: 'sk-or-…',

  async parseImage({ apiKey, model, base64, mimeType, categoryNames, signal }) {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', ...HEADERS_EXTRA },
      body: JSON.stringify(openAiBody(model, buildPrompt(categoryNames), mimeType, base64)),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const text: string | undefined = json?.choices?.[0]?.message?.content;
    if (!text) return null;
    const direct = postprocessReceipt(text, categoryNames);
    if (direct) return direct;
    const block = extractJsonBlock(text);
    return block ? postprocessReceipt(block, categoryNames) : null;
  },

  async testKey({ apiKey, model, signal }) {
    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal,
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', ...HEADERS_EXTRA },
        body: JSON.stringify({
          model,
          max_tokens: 16,
          messages: [{ role: 'user', content: 'Reply with the word ok' }],
        }),
      });
      await checkResponse(res);
    } catch (e) {
      networkError(e);
    }
  },
};
