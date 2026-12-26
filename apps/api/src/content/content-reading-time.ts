const WORDS_PER_MINUTE = 200;

function collectText(node: unknown, parts: string[]): void {
  if (Array.isArray(node)) {
    for (const item of node) {
      collectText(item, parts);
    }
    return;
  }

  if (node === null || typeof node !== 'object') {
    return;
  }

  const record = node as Record<string, unknown>;

  if (record.type === 'text' && typeof record.text === 'string') {
    parts.push(record.text);
  }

  if (Array.isArray(record.content)) {
    collectText(record.content, parts);
  }
}

export function calculateReadingTime(body: unknown): number | null {
  const textParts: string[] = [];

  collectText(body, textParts);

  const text = textParts.join(' ').trim();

  if (!text) {
    return null;
  }

  const words = text.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu);

  const wordCount = words?.length ?? 0;

  if (wordCount === 0) {
    return null;
  }

  return Math.max(1, Math.ceil(wordCount / WORDS_PER_MINUTE));
}
