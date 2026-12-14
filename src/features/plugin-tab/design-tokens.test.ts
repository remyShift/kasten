import { describe, expect, it } from 'vitest';
import { typefacesOf } from './design-tokens';

const BASE = 'http://127.0.0.1:3141/';

describe('typefacesOf', () => {
  it("gives each of Kasten's own font faces with the address of its file, read from its stylesheet's", () => {
    const faces = typefacesOf(
      [
        {
          family: "'Space Grotesk'",
          src: 'url("../media/abc.woff2") format("woff2")',
          sheetUrl: 'http://127.0.0.1:3141/_next/static/chunks/app.css',
          weight: '500',
          style: 'normal',
          unicodeRange: 'U+0000-00FF',
        },
      ],
      BASE,
    );
    expect(faces).toEqual([
      {
        family: 'Space Grotesk',
        url: 'http://127.0.0.1:3141/_next/static/media/abc.woff2',
        weight: '500',
        style: 'normal',
        unicodeRange: 'U+0000-00FF',
      },
    ]);
  });

  it('leaves out a face whose file Kasten does not serve, which the frame could not load', () => {
    const faces = typefacesOf(
      [
        {
          family: 'Remote',
          src: 'url(https://fonts.example/x.woff2)',
          sheetUrl: BASE,
          weight: '',
          style: '',
          unicodeRange: '',
        },
        { family: 'Local', src: 'local("Helvetica")', sheetUrl: BASE, weight: '', style: '', unicodeRange: '' },
      ],
      BASE,
    );
    expect(faces).toEqual([]);
  });
});
