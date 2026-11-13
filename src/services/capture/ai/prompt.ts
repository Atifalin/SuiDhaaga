export function buildPrompt(categoryNames: string[]): string {
  return [
    'You are parsing a payment app screenshot or receipt image for a personal expense tracker.',
    'Extract the transaction fields as JSON. Rules:',
    '- amount: the transaction amount as a positive number (no currency symbol, no commas).',
    '- currency: ISO code, e.g. INR.',
    '- merchant: the merchant or payee name.',
    '- transactionDate: ISO date YYYY-MM-DD if visible, else null.',
    '- cardLastFour: ONLY the last 4 digits of the card if shown (e.g. from "Card ••1234"), else null. Never output more than 4 digits.',
    '- isCredit: true if this is a refund, cashback or card payment received.',
    `- suggestedCategory: pick exactly one of: ${categoryNames.join(', ')}.`,
    '- confidence: 0 to 1.',
  ].join('\n');
}

export const RECEIPT_SCHEMA = {
  type: 'object',
  properties: {
    amount: { type: 'number', nullable: true },
    currency: { type: 'string', nullable: true },
    merchant: { type: 'string', nullable: true },
    transactionDate: { type: 'string', nullable: true },
    cardLastFour: { type: 'string', nullable: true },
    isCredit: { type: 'boolean' },
    suggestedCategory: { type: 'string', nullable: true },
    confidence: { type: 'number' },
  },
};

// OpenAI-style strict json_schema requires `required` + closed object.
export const RECEIPT_SCHEMA_STRICT = {
  type: 'object',
  properties: RECEIPT_SCHEMA.properties,
  required: ['amount', 'currency', 'merchant', 'transactionDate', 'cardLastFour', 'isCredit', 'suggestedCategory', 'confidence'],
  additionalProperties: false,
};
