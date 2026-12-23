// ============================================================================
// Cadence Clinical · Podium Source — Browser Document Text, Table & Scan Extractor
// Supports:
//  1. Searchable / FlateDecode PDFs via Mozilla PDF.js (line- & table-aware)
//  2. Scanned Image-Only PDFs via automatic PDF.js Canvas -> JPEG Vision pages
//  3. Word (.docx) via native ZIP/XML DecompressionStream
//  4. Plain text / Markdown / JSON (.txt, .md, .json)
// ============================================================================

window.PS_DOC = (function () {
  const PDFJS_CDN_MAIN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  const PDFJS_CDN_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  let _pdfJsPromise = null;

  function ensurePdfJsLoaded() {
    if (typeof window === 'undefined') return Promise.resolve(null);
    if (window.pdfjsLib) {
      if (!window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_CDN_WORKER;
      }
      return Promise.resolve(window.pdfjsLib);
    }
    if (_pdfJsPromise) return _pdfJsPromise;

    _pdfJsPromise = new Promise((resolve) => {
      if (typeof document === 'undefined') {
        resolve(null);
        return;
      }
      const script = document.createElement('script');
      script.src = PDFJS_CDN_MAIN;
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        if (window.pdfjsLib) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_CDN_WORKER;
          resolve(window.pdfjsLib);
        } else {
          resolve(null);
        }
      };
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
    return _pdfJsPromise;
  }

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

  // Reconstruct structured visual lines from PDF.js text items so tables (SoA, Synopsis) stay aligned
  function formatPdfPageItemsToText(items) {
    if (!Array.isArray(items) || items.length === 0) return '';
    const rows = new Map();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const str = String(it && it.str != null ? it.str : '');
      if (!str.trim()) continue;
      const tr = Array.isArray(it.transform) ? it.transform : [1, 0, 0, 1, 0, 0];
      const x = Number(tr[4] || 0);
      const yBucket = Math.round(Number(tr[5] || 0) / 3.5) * 3.5;
      if (!rows.has(yBucket)) rows.set(yBucket, []);
      rows.get(yBucket).push({ x, str: str.trim() });
    }

    const sortedY = Array.from(rows.keys()).sort((a, b) => b - a);
    const lines = [];
    for (const y of sortedY) {
      const segs = rows.get(y).sort((a, b) => a.x - b.x);
      let line = '';
      let prevX = null;
      for (const seg of segs) {
        if (prevX !== null) {
          line += seg.x - prevX > 28 ? '  |  ' : ' ';
        }
        line += seg.str;
        prevX = seg.x + seg.str.length * 4.5;
      }
      if (line.trim()) lines.push(line.trim());
    }
    return lines.join('\n');
  }

  // Build an intelligent 72k-char excerpt that preserves Title/Synopsis AND high-value later sections (SoA, Eligibility, Sample Size, RSI)
  function buildSmartProtocolExcerpt(pageEntries, maxChars) {
    const fullJoined = pageEntries.map((p) => `[Page ${p.page}]\n${p.text}`).join('\n\n');
    if (fullJoined.length <= maxChars) return fullJoined;

    const frontBudget = Math.floor(maxChars * 0.48);
    let front = '';
    let lastFrontPage = 0;
    for (const p of pageEntries) {
      const chunk = `[Page ${p.page}]\n${p.text}\n\n`;
      if (front.length + chunk.length > frontBudget && front.length > 4000) break;
      front += chunk;
      lastFrontPage = p.page;
    }

    const highValueRegex = /schedule of (activities|assessments|events)|time and events|inclusion criteria|exclusion criteria|primary (endpoint|objective)|estimand|sample size|randomiz|stratification|study design|investigational product|dosing|reference safety information|serious adverse/i;
    const remainingBudget = maxChars - front.length - 120;
    let selectedTail = '';
    for (const p of pageEntries) {
      if (p.page <= lastFrontPage) continue;
      if (highValueRegex.test(p.text)) {
        const chunk = `[Page ${p.page}]\n${p.text}\n\n`;
        if (selectedTail.length + chunk.length <= remainingBudget) {
          selectedTail += chunk;
        }
      }
    }

    if (selectedTail.length < remainingBudget * 0.5) {
      for (const p of pageEntries) {
        if (p.page <= lastFrontPage) continue;
        const tag = `[Page ${p.page}]\n`;
        if (selectedTail.includes(tag)) continue;
        const chunk = `${tag}${p.text}\n\n`;
        if (selectedTail.length + chunk.length > remainingBudget) break;
        selectedTail += chunk;
      }
    }

    return `${front}\n--- [ADDITIONAL HIGH-VALUE PROTOCOL / USDM SECTIONS] ---\n\n${selectedTail}`.slice(0, maxChars);
  }

  async function extractPdfViaPdfJs(arrayBuffer, onProgress) {
    const pdfjs = await ensurePdfJsLoaded();
    if (!pdfjs) {
      throw new Error('PDF.js engine could not be loaded. Check internet connection and retry.');
    }

    // Clone buffer because PDF.js worker transfers ArrayBuffer ownership
    const copy = new Uint8Array(arrayBuffer.byteLength);
    copy.set(new Uint8Array(arrayBuffer));

    const loadingTask = pdfjs.getDocument({ data: copy });
    const pdfDoc = await loadingTask.promise;
    const pageCount = pdfDoc.numPages || 1;
    const maxPagesToScan = Math.min(pageCount, 150);

    const pageEntries = [];
    let totalReadableChars = 0;

    for (let p = 1; p <= maxPagesToScan; p++) {
      if (onProgress && (p === 1 || p % 10 === 0 || p === maxPagesToScan)) {
        onProgress(`Decoding PDF text & tables (Page ${p} of ${maxPagesToScan})...`);
      }
      const page = await pdfDoc.getPage(p);
      const tc = await page.getTextContent();
      const pageText = formatPdfPageItemsToText(tc.items || []);
      const alphaCount = (pageText.match(/[A-Za-z0-9]/g) || []).length;
      totalReadableChars += alphaCount;
      if (pageText.trim()) {
        pageEntries.push({ page: p, text: pageText });
      }
    }

    const isImageOnlyScan = totalReadableChars < 200;
    const pageImages = [];

    // Fallback for scanned image-only PDFs (no embedded text layer): rasterize up to 8 key pages for Claude Opus 5.5 Vision!
    if (isImageOnlyScan && typeof document !== 'undefined') {
      const candidatePages = [];
      for (let p = 1; p <= Math.min(pageCount, 8); p++) candidatePages.push(p);
      let totalB64Bytes = 0;

      for (const pNum of candidatePages) {
        if (onProgress) {
          onProgress(`Scanned PDF detected — rendering Page ${pNum} for Claude Opus 5.5 Vision OCR...`);
        }
        try {
          const page = await pdfDoc.getPage(pNum);
          const baseVp = page.getViewport({ scale: 1 });
          const scale = Math.min(1.45, 960 / Math.max(baseVp.width, 1));
          const vp = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(vp.width);
          canvas.height = Math.round(vp.height);
          const ctx = canvas.getContext('2d');
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          const dataUrl = canvas.toDataURL('image/jpeg', 0.74);
          const b64 = dataUrl.split(',')[1] || '';
          if (b64.length > 100 && totalB64Bytes + b64.length < 3400000) {
            pageImages.push({ pageNumber: pNum, mediaType: 'image/jpeg', base64: b64 });
            totalB64Bytes += b64.length;
          }
        } catch (_e) { /* skip page render error */ }
      }
    }

    const fullText = pageEntries.map((p) => `[Page ${p.page}]\n${p.text}`).join('\n\n');
    const smartExcerpt = buildSmartProtocolExcerpt(pageEntries, 72000);

    return {
      fullTextLength: fullText.length,
      excerpt: smartExcerpt,
      previewSnippet: fullText.replace(/\s+/g, ' ').trim().slice(0, 320),
      pageCount,
      scannedPagesRead: maxPagesToScan,
      isImageOnlyScan,
      pageImages,
    };
  }

  async function extractFileContent(file) {
    const name = (file.name || '').toLowerCase();
    const busyApi = window.PS_API;
    const busyId = busyApi && busyApi.beginBusy ? busyApi.beginBusy(`Reading ${file.name}...`) : null;

    try {
      const buf = await file.arrayBuffer();

      if (name.endsWith('.pdf')) {
        const pdfRes = await extractPdfViaPdfJs(buf, (msg) => {
          if (busyId !== null && busyApi && busyApi.beginBusy) {
            const lbl = document.getElementById('busy-label');
            if (lbl) lbl.textContent = msg;
          }
        });
        return {
          fileName: file.name,
          fileSize: file.size,
          pageCount: pdfRes.pageCount,
          extractedChars: pdfRes.fullTextLength,
          excerpt: pdfRes.excerpt,
          previewSnippet: pdfRes.previewSnippet,
          isImageOnlyScan: pdfRes.isImageOnlyScan,
          pageImages: pdfRes.pageImages,
        };
      }

      let text = '';
      if (name.endsWith('.docx')) {
        text = await extractDocxText(buf);
      } else {
        text = new TextDecoder('utf-8').decode(new Uint8Array(buf));
      }

      return {
        fileName: file.name,
        fileSize: file.size,
        pageCount: null,
        extractedChars: text.length,
        excerpt: text.slice(0, 72000),
        previewSnippet: text.replace(/\s+/g, ' ').trim().slice(0, 320),
        isImageOnlyScan: false,
        pageImages: [],
      };
    } finally {
      if (busyId !== null && busyApi && busyApi.endBusy) {
        busyApi.endBusy(busyId);
      }
    }
  }

  return { extractFileContent };
})();
