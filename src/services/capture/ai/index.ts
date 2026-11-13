import * as FileSystem from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { getDatabase } from '@/src/database/database';
import { getSetting } from '@/src/database/queries/settings';
import { getAllCategories } from '@/src/database/queries/categories';
import { geminiProvider } from './gemini';
import { openaiProvider } from './openai';
import { anthropicProvider } from './anthropic';
import { openrouterProvider } from './openrouter';
import { mistralProvider } from './mistral';
import type { AiProvider, AiProviderId, AiReceipt } from './types';

export type { AiProvider, AiProviderId, AiReceipt } from './types';

export const AI_PROVIDERS: AiProvider[] = [
  geminiProvider,
  openaiProvider,
  anthropicProvider,
  openrouterProvider,
  mistralProvider,
];

const KEY_PREFIX = 'ai_key_';
const LEGACY_GEMINI_KEY = 'gemini_api_key';
const TIMEOUT_MS = 30_000;

export function getProvider(id: AiProviderId): AiProvider {
  return AI_PROVIDERS.find((p) => p.id === id) ?? geminiProvider;
}

export async function getApiKey(providerId: AiProviderId): Promise<string | null> {
  try {
    const key = await SecureStore.getItemAsync(`${KEY_PREFIX}${providerId}`);
    if (key) return key;
    if (providerId === 'gemini') {
      const legacy = await SecureStore.getItemAsync(LEGACY_GEMINI_KEY);
      if (legacy) {
        await SecureStore.setItemAsync(`${KEY_PREFIX}gemini`, legacy);
        await SecureStore.deleteItemAsync(LEGACY_GEMINI_KEY);
        return legacy;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function setApiKey(providerId: AiProviderId, key: string | null): Promise<void> {
  if (key) {
    await SecureStore.setItemAsync(`${KEY_PREFIX}${providerId}`, key);
  } else {
    await SecureStore.deleteItemAsync(`${KEY_PREFIX}${providerId}`);
  }
}

export async function getProviderKeys(): Promise<Partial<Record<AiProviderId, boolean>>> {
  const out: Partial<Record<AiProviderId, boolean>> = {};
  for (const p of AI_PROVIDERS) {
    out[p.id] = !!(await getApiKey(p.id));
  }
  return out;
}

export async function getSelectedProviderId(): Promise<AiProviderId> {
  const db = await getDatabase();
  const stored = await getSetting(db, 'aiProvider');
  return (AI_PROVIDERS.find((p) => p.id === stored)?.id ?? 'gemini') as AiProviderId;
}

export async function getModelFor(providerId: AiProviderId): Promise<string> {
  const db = await getDatabase();
  const provider = getProvider(providerId);
  const stored = (await getSetting(db, `aiModel_${providerId}`))
    ?? (providerId === 'gemini' ? await getSetting(db, 'geminiModel') : null);
  return stored || provider.defaultModel;
}

export interface AiParseOutcome {
  receipt: AiReceipt;
  providerId: AiProviderId;
  providerName: string;
  model: string;
}

export async function parseWithSelectedProvider(imageUri: string): Promise<AiParseOutcome | null> {
  const db = await getDatabase();
  const enabled = (await getSetting(db, 'cloudParsingEnabled')) === 'true';
  if (!enabled) return null;

  const providerId = await getSelectedProviderId();
  const apiKey = await getApiKey(providerId);
  if (!apiKey) return null;

  const provider = getProvider(providerId);
  const model = await getModelFor(providerId);

  let base64: string;
  try {
    base64 = await new FileSystem.File(imageUri).base64();
  } catch (error) {
    console.warn('AI assist: could not read image', error);
    return null;
  }
  const ext = (/\.(\w+)(?:\?|$)/.exec(imageUri)?.[1] || 'jpg').toLowerCase();
  const mimeType = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

  const categories = await getAllCategories(db);
  const categoryNames = categories.map((c) => c.name);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const receipt = await provider.parseImage({
      apiKey, model, base64, mimeType, categoryNames, signal: controller.signal,
    });
    if (!receipt) return null;
    const byName = receipt.suggestedCategory
      ? categories.find((c) => c.name.toLowerCase() === receipt.suggestedCategory!.toLowerCase())
      : undefined;
    receipt.suggestedCategory = (byName ?? categories.find((c) => c.name.toLowerCase() === 'other'))?.id ?? 'other';
    return { receipt, providerId, providerName: provider.name, model };
  } catch (error) {
    console.warn(`${provider.name} parse failed:`, (error as Error)?.message ?? error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
