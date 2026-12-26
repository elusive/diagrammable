import { describe, expect, it } from 'vitest';
import { DEFINITION_KEYWORD, embedPngText, isPng, readPngText } from './png-text';

// A valid 1x1 PNG.
const PNG = Uint8Array.from(
    atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    ),
    (c) => c.charCodeAt(0)
);

describe('png text chunks', () => {
    it('round-trips a definition, including non-ASCII text and line breaks', () => {
        const text = 'graph TD\n    A[Café ☕] --> B["日本語"]\n';
        const out = embedPngText(PNG, { [DEFINITION_KEYWORD]: text });
        expect(isPng(out)).toBe(true);
        expect(readPngText(out, DEFINITION_KEYWORD)).toBe(text);
    });

    it('keeps the image data and still ends with IEND', () => {
        const out = embedPngText(PNG, { A: 'one', B: 'two' });
        const tail = Array.from(out.subarray(-12));
        expect(tail.slice(4, 8)).toEqual([0x49, 0x45, 0x4e, 0x44]);
        expect(readPngText(out, 'A')).toBe('one');
        expect(readPngText(out, 'B')).toBe('two');
        // original header and pixel chunk are untouched
        expect(Array.from(out.subarray(0, 33))).toEqual(Array.from(PNG.subarray(0, 33)));
    });

    it('writes valid CRCs (checked against the known IEND CRC and a recomputation)', () => {
        const out = embedPngText(PNG, { K: 'v' });
        expect(Array.from(out.subarray(-4))).toEqual([0xae, 0x42, 0x60, 0x82]);
        // iTXt chunk sits right after the 33-byte signature+IHDR and the IDAT chunk
        const view = new DataView(out.buffer);
        let pos = 8;
        while (pos < out.length) {
            const length = view.getUint32(pos);
            const type = String.fromCharCode(...out.subarray(pos + 4, pos + 8));
            if (type === 'iTXt') {
                let crc = 0xffffffff;
                for (const b of out.subarray(pos + 4, pos + 8 + length)) {
                    crc ^= b;
                    for (let k = 0; k < 8; k++)
                        crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
                }
                expect(view.getUint32(pos + 8 + length)).toBe((crc ^ 0xffffffff) >>> 0);
            }
            pos += 12 + length;
        }
    });

    it('returns null for a missing keyword or a non-PNG, and refuses to embed in a non-PNG', () => {
        expect(readPngText(PNG, 'Nope')).toBeNull();
        expect(readPngText(new Uint8Array([1, 2, 3]), 'A')).toBeNull();
        expect(() => embedPngText(new Uint8Array([1, 2, 3]), { A: 'b' })).toThrow(/Not a PNG/);
    });

    it('skips a malformed text chunk with no keyword end, even a large one', () => {
        const data = new Uint8Array(200000).fill(0x41);
        const chunk = new Uint8Array(12 + data.length);
        new DataView(chunk.buffer).setUint32(0, data.length);
        chunk.set([0x69, 0x54, 0x58, 0x74], 4); // iTXt
        chunk.set(data, 8);
        const iend = PNG.length - 12;
        const png = new Uint8Array(PNG.length + chunk.length);
        png.set(PNG.subarray(0, iend));
        png.set(chunk, iend);
        png.set(PNG.subarray(iend), iend + chunk.length);
        expect(readPngText(png, DEFINITION_KEYWORD)).toBeNull();
    });
});
