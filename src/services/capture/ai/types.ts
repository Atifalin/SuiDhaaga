export type AiProviderId = 'gemini' | 'openai' | 'anthropic' | 'openrouter' | 'mistral';

export interface AiReceipt {
  amount: number | null;
  currency: string;
  merchant: string | null;
  transactionDate: string | null;
  cardLastFour: string | null;
  isCredit: boolean;
  suggestedCategory: string | null;
  confidence: number;
}

export interface AiParseArgs {
  apiKey: string;
  model: string;
  base64: string;
  mimeType: string;
  categoryNames: string[];
  signal: AbortSignal;
}

export interface AiTestArgs {
  apiKey: string;
  model: string;
  signal: AbortSignal;
}

export interface AiProvider {
  id: AiProviderId;
  name: string;
  keyUrl: string;
  docsUrl: string;
  defaultModel: string;
  keyPlaceholder: string;
  parseImage(args: AiParseArgs): Promise<AiReceipt | null>;
  testKey(args: AiTestArgs): Promise<void>;
}
