// ============================================================================
// Cadence Clinical · Podium Source — Browser Document Text & Table Extractor
// Supports .docx (native ZIP/XML inflate), .txt/.md/.json, and basic .pdf text
// ============================================================================

window.PS_DOC = (function () {
  async function inflateRaw(compressedBytes) {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(compressedBytes);
    writer.close();
    const reader = ds.readable.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.byteLength;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  }

  async function extractDocxText(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Invalid .docx file.');
    const count = view.getUint16(eocd + 10, true);
    let ptr = view.getUint32(eocd + 16, true);
    const dec = new TextDecoder('utf-8');

    for (let e = 0; e < count; e++) {
      if (view.getUint32(ptr, true) !== 0x02014b50) break;
      const comp = view.getUint16(ptr + 10, true);
      const compSize = view.getUint32(ptr + 20, true);
      const nameLen = view.getUint16(ptr + 28, true);
      const extraLen = view.getUint16(ptr + 30, true);
      const commLen = view.getUint16(ptr + 32, true);
      const lhOff = view.getUint32(ptr + 42, true);
      const name = dec.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
      ptr += 46 + nameLen + extraLen + commLen;

      if (name === 'word/document.xml') {
        const lfName = view.getUint16(lhOff + 26, true);
        const lfExtra = view.getUint16(lhOff + 28, true);
        const slice = bytes.subarray(lhOff + 30 + lfName + lfExtra, lhOff + 30 + lfName + lfExtra + compSize);
        const xml = comp === 8 ? dec.decode(await inflateRaw(slice)) : dec.decode(slice);
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        const paras = [];
        const pNodes = doc.getElementsByTagName('w:p');
        for (let i = 0; i < pNodes.length; i++) {
          const tNodes = pNodes[i].getElementsByTagName('w:t');
          let line = '';
          for (let j = 0; j < tNodes.length; j++) line += tNodes[j].textContent || '';
          if (line.trim()) paras.push(line.trim());
        }
        return paras.join('\n');
      }
    }
    return '';
  }

  function extractPdfReadableStrings(arrayBuffer) {
    const raw = new TextDecoder('latin1').decode(new Uint8Array(arrayBuffer));
    const matches = raw.match(/\(([^()\\]{4,200})\)/g) || [];
    const cleaned = matches
      .map((m) => m.slice(1, -1).replace(/[^\x20-\x7E]/g, ' ').trim())
      .filter((s) => /[a-zA-Z]{3,}/.test(s));
    return cleaned.slice(0, 1500).join(' ');
  }

  async function extractFileContent(file) {
    const name = (file.name || '').toLowerCase();
    const buf = await file.arrayBuffer();
    let text = '';
    if (name.endsWith('.docx')) {
      text = await extractDocxText(buf);
    } else if (name.endsWith('.pdf')) {
      text = extractPdfReadableStrings(buf);
    } else {
      text = new TextDecoder('utf-8').decode(new Uint8Array(buf));
    }
    return {
      fileName: file.name,
      fileSize: file.size,
      extractedChars: text.length,
      excerpt: text.slice(0, 65000)
    };
  }

  return { extractFileContent };
})();
