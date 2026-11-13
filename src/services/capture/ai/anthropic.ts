import { buildPrompt, RECEIPT_SCHEMA_STRICT } from './prompt';
import { postprocessReceipt } from './postprocess';
import { checkResponse, networkError } from './http';
import type { AiProvider } from './types';

export const anthropicProvider: AiProvider = {
  id: 'anthropic',
  name: 'Anthropic',
  keyUrl: 'https://console.anthropic.com/settings/keys',
  docsUrl: 'https://platform.claude.com/docs',
  defaultModel: 'claude-haiku-5-5',
  keyPlaceholder: 'sk-ant-…',

  async parseImage({ apiKey, model, base64, mimeType, categoryNames, signal }) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal,
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: mimeType, data: base64 } },
              { type: 'text', text: buildPrompt(categoryNames) },
            ],
          },
        ],
        tools: [
          {
            name: 'record_receipt',
            description: 'Record the extracted receipt fields.',
            input_schema: RECEIPT_SCHEMA_STRICT,
          },
        ],
        tool_choice: { type: 'tool', name: 'record_receipt' },
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const toolUse = (json?.content as any[] | undefined)?.find((b) => b?.type === 'tool_use' && b?.name === 'record_receipt');
    if (!toolUse?.input) return null;
    return postprocessReceipt(JSON.stringify(toolUse.input), categoryNames);
  },

  async testKey({ apiKey, model, signal }) {
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal,
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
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
