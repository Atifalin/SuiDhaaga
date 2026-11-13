import { describe, it, expect, vi, beforeEach } from 'vitest';
import { geminiProvider } from '../gemini';
import { openaiProvider } from '../openai';
import { anthropicProvider } from '../anthropic';
import { openrouterProvider } from '../openrouter';
import { mistralProvider } from '../mistral';
import { postprocessReceipt } from '../postprocess';

const CATEGORIES = ['Food', 'Groceries', 'Other'];
const RECEIPT = {
  amount: 2450,
  currency: 'INR',
  merchant: 'DMart Avenue',
  transactionDate: '2026-11-13',
  cardLastFour: '8749',
  isCredit: false,
  suggestedCategory: 'Groceries',
  confidence: 0.9,
};
const ARGS = {
  apiKey: 'KEY',
  model: 'M',
  base64: 'AAAA',
  mimeType: 'image/png',
  categoryNames: CATEGORIES,
  signal: new AbortController().signal,
};

function mockFetch(payload: any, status = 200) {
  const fetchMock = vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
    text: async () => JSON.stringify(payload),
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => vi.unstubAllGlobals());

describe('providers', () => {
  it('gemini: URL, auth header, parses receipt', async () => {
    const f = mockFetch({ candidates: [{ content: { parts: [{ text: JSON.stringify(RECEIPT) }] } }] });
    const r = await geminiProvider.parseImage(ARGS);
    const [url, init] = f.mock.calls[0] as any;
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/M:generateContent');
    expect(init.headers['x-goog-api-key']).toBe('KEY');
    expect(r?.merchant).toBe('DMart Avenue');
    expect(r?.suggestedCategory).toBe('Groceries');
  });

  it('openai: URL, Bearer header, parses receipt', async () => {
    const f = mockFetch({ choices: [{ message: { content: JSON.stringify(RECEIPT) } }] });
    const r = await openaiProvider.parseImage(ARGS);
    const [url, init] = f.mock.calls[0] as any;
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer KEY');
    expect(JSON.parse(init.body).response_format.json_schema.name).toBe('receipt');
    expect(r?.amount).toBe(2450);
  });

  it('anthropic: URL, x-api-key header, reads tool_use input', async () => {
    const f = mockFetch({ content: [{ type: 'tool_use', name: 'record_receipt', input: RECEIPT }] });
    const r = await anthropicProvider.parseImage(ARGS);
    const [url, init] = f.mock.calls[0] as any;
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(init.headers['x-api-key']).toBe('KEY');
    expect(init.headers['anthropic-version']).toBe('2023-06-01');
    expect(JSON.parse(init.body).tool_choice).toEqual({ type: 'tool', name: 'record_receipt' });
    expect(r?.cardLastFour).toBe('8749');
  });

  it('openrouter: URL, Bearer + referer headers, parses receipt', async () => {
    const f = mockFetch({ choices: [{ message: { content: JSON.stringify(RECEIPT) } }] });
    const r = await openrouterProvider.parseImage(ARGS);
    const [url, init] = f.mock.calls[0] as any;
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer KEY');
    expect(init.headers['HTTP-Referer']).toBe('https://github.com/Atifalin/SuiDhaaga');
    expect(init.headers['X-Title']).toBe('SuiDhaaga');
    expect(r?.merchant).toBe('DMart Avenue');
  });

  it('openrouter: falls back to first {...} block in prose', async () => {
    mockFetch({ choices: [{ message: { content: `Here is the data:\n${JSON.stringify(RECEIPT)}\nDone.` } }] });
    const r = await openrouterProvider.parseImage(ARGS);
    expect(r?.amount).toBe(2450);
    expect(r?.merchant).toBe('DMart Avenue');
  });

  it('mistral: URL, Bearer header, parses receipt', async () => {
    const f = mockFetch({ choices: [{ message: { content: JSON.stringify(RECEIPT) } }] });
    const r = await mistralProvider.parseImage(ARGS);
    const [url, init] = f.mock.calls[0] as any;
    expect(url).toBe('https://api.mistral.ai/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer KEY');
    expect(JSON.parse(init.body).response_format).toEqual({ type: 'json_object' });
    expect(r?.amount).toBe(2450);
  });
});

describe('testKey error mapping', () => {
  it.each([401, 403])('status %i -> Invalid key', async (status) => {
    mockFetch({}, status);
    await expect(
      openaiProvider.testKey({ apiKey: 'K', model: 'M', signal: new AbortController().signal })
    ).rejects.toThrow('Invalid key');
  });
  it('429 -> Rate limited', async () => {
    mockFetch({}, 429);
    await expect(
      geminiProvider.testKey({ apiKey: 'K', model: 'M', signal: new AbortController().signal })
    ).rejects.toThrow('Rate limited / no credit');
  });
  it('network error -> No connection', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed'); }));
    await expect(
      mistralProvider.testKey({ apiKey: 'K', model: 'M', signal: new AbortController().signal })
    ).rejects.toThrow('No connection');
  });
});

describe('postprocessReceipt', () => {
  it('unknown category -> Other', () => {
    const r = postprocessReceipt(JSON.stringify({ ...RECEIPT, suggestedCategory: 'Zebra' }), CATEGORIES);
    expect(r?.suggestedCategory).toBe('Other');
  });
  it('strips 12+ digit runs from raw text before parsing', () => {
    const r = postprocessReceipt(
      JSON.stringify({ ...RECEIPT, merchant: 'Pay 1234567890123456 shop' }),
      CATEGORIES
    );
    expect(r?.merchant).not.toContain('1234567890123456');
  });
  it('bad last4 -> null', () => {
    expect(postprocessReceipt(JSON.stringify({ ...RECEIPT, cardLastFour: '874' }), CATEGORIES)?.cardLastFour).toBeNull();
    expect(postprocessReceipt(JSON.stringify({ ...RECEIPT, cardLastFour: 'xx-8749' }), CATEGORIES)?.cardLastFour).toBeNull();
  });
  it('non-positive amount -> null', () => {
    expect(postprocessReceipt(JSON.stringify({ ...RECEIPT, amount: 0 }), CATEGORIES)?.amount).toBeNull();
    expect(postprocessReceipt(JSON.stringify({ ...RECEIPT, amount: -5 }), CATEGORIES)?.amount).toBeNull();
  });
});
