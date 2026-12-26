// PNG text chunks. The diagram definition travels inside exported PNGs as UTF-8 `iTXt` chunks
// (the plain `tEXt` chunk is Latin-1 only, which would corrupt non-ASCII diagram text).

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
export const DEFINITION_KEYWORD = 'Diagrammable-Definition';

let crcTable;
function crc32(bytes) {
    if (!crcTable) {
        crcTable = new Uint32Array(256);
        for (let n = 0; n < 256; n++) {
            let c = n;
            for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
            crcTable[n] = c >>> 0;
        }
    }
    let crc = 0xffffffff;
    for (const b of bytes) crc = crcTable[(crc ^ b) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
}

export const isPng = (bytes) => SIGNATURE.every((b, i) => bytes[i] === b);

const latin1 = (text) => Uint8Array.from(text, (ch) => ch.charCodeAt(0) & 0xff);

function makeChunk(type, data) {
    const chunk = new Uint8Array(12 + data.length);
    const view = new DataView(chunk.buffer);
    view.setUint32(0, data.length);
    chunk.set(latin1(type), 4);
    chunk.set(data, 8);
    view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
    return chunk;
}

function makeITXt(keyword, text) {
    const key = latin1(keyword);
    const body = new TextEncoder().encode(text);
    // keyword, NUL, compression flag 0, method 0, empty language tag, NUL, empty translated keyword, NUL, text
    const data = new Uint8Array(key.length + 5 + body.length);
    data.set(key, 0);
    data.set(body, key.length + 5);
    return makeChunk('iTXt', data);
}

/** Walks the chunks of a PNG, calling `visit(type, dataStart, dataEnd, chunkStart)`. */
function eachChunk(bytes, visit) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let pos = 8;
    while (pos + 12 <= bytes.length) {
        const length = view.getUint32(pos);
        if (pos + 12 + length > bytes.length) return; // truncated chunk: not trustworthy
        const type = String.fromCharCode(...bytes.subarray(pos + 4, pos + 8));
        if (visit(type, pos + 8, pos + 8 + length, pos) === false) return;
        pos += 12 + length;
    }
}

/** Returns a copy of the PNG with one UTF-8 text chunk per entry, placed before IEND. */
export function embedPngText(png, entries) {
    if (!isPng(png)) throw new Error('Not a PNG image.');
    let iend = -1;
    eachChunk(png, (type, _s, _e, start) => {
        if (type === 'IEND') iend = start;
        return type !== 'IEND';
    });
    if (iend === -1) throw new Error('PNG has no IEND chunk.');
    const chunks = Object.entries(entries).map(([k, v]) => makeITXt(k, v));
    const out = new Uint8Array(png.length + chunks.reduce((n, c) => n + c.length, 0));
    out.set(png.subarray(0, iend), 0);
    let pos = iend;
    for (const chunk of chunks) {
        out.set(chunk, pos);
        pos += chunk.length;
    }
    out.set(png.subarray(iend), pos);
    return out;
}

/** Reads the uncompressed UTF-8 text chunk with this keyword, or null. */
export function readPngText(png, keyword) {
    if (!isPng(png)) return null;
    let found = null;
    eachChunk(png, (type, start, end) => {
        if (type !== 'iTXt') return true;
        const data = png.subarray(start, end);
        const nul = data.indexOf(0);
        // A keyword is 1 to 79 bytes and NUL-ended; anything else is a malformed chunk.
        if (nul < 1 || nul > 79) return true;
        const name = String.fromCharCode(...data.subarray(0, nul));
        if (name !== keyword || data[nul + 1] !== 0) return true;
        // skip compression method, then language tag and translated keyword (each NUL-ended)
        let p = nul + 3;
        p = data.indexOf(0, p) + 1;
        if (p === 0) return true;
        p = data.indexOf(0, p) + 1;
        if (p === 0) return true;
        found = new TextDecoder().decode(data.subarray(p));
        return false;
    });
    return found;
}
