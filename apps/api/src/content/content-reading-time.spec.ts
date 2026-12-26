import { calculateReadingTime } from './content-reading-time';

describe('calculateReadingTime', () => {
  function createBody(text: string) {
    return {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text }],
        },
      ],
    };
  }

  it('returns null for an empty document', () => {
    expect(
      calculateReadingTime({
        type: 'doc',
        content: [],
      }),
    ).toBeNull();
  });

  it('returns null when the document contains only whitespace', () => {
    expect(calculateReadingTime(createBody('   \n  '))).toBeNull();
  });

  it('calculates one minute for a short text', () => {
    expect(calculateReadingTime(createBody('Привет, мир!'))).toBe(1);
  });

  it('calculates one minute for exactly 200 words', () => {
    const text = Array(200).fill('слово').join(' ');

    expect(calculateReadingTime(createBody(text))).toBe(1);
  });

  it('rounds reading time up', () => {
    const text = Array(201).fill('слово').join(' ');

    expect(calculateReadingTime(createBody(text))).toBe(2);
  });

  it('calculates eight minutes for 1500 words', () => {
    const text = Array(1500).fill('слово').join(' ');

    expect(calculateReadingTime(createBody(text))).toBe(8);
  });

  it('counts text in nested Tiptap nodes', () => {
    const body = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          content: [{ type: 'text', text: 'Заголовок' }],
        },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Первый абзац' },
            { type: 'text', text: 'Второй абзац' },
          ],
        },
      ],
    };

    expect(calculateReadingTime(body)).toBe(1);
  });

  it('does not count text in attributes', () => {
    const body = {
      type: 'doc',
      content: [
        {
          type: 'image',
          attrs: {
            alt: 'Это не должно учитываться',
          },
        },
      ],
    };

    expect(calculateReadingTime(body)).toBeNull();
  });

  it('counts Russian and English words', () => {
    const body = createBody('Разработка Nuxt 4 для web-приложений');

    expect(calculateReadingTime(body)).toBe(1);
  });
});
