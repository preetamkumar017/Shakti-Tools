/**
 * Minimal test-only PDF writer (Helvetica text at absolute positions).
 * Optional RC4-40 "Standard" encryption (PDF 1.4, R2) to test password handling.
 * Not used by the app.
 */
import { createHash } from 'node:crypto';

const PAD = Buffer.from('28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A', 'hex');

function rc4(key, data) {
  const s = Array.from({ length: 256 }, (_, i) => i);
  let j = 0;
  for (let i = 0; i < 256; i++) {
    j = (j + s[i] + key[i % key.length]) & 255;
    [s[i], s[j]] = [s[j], s[i]];
  }
  const out = Buffer.alloc(data.length);
  let i = 0; j = 0;
  for (let k = 0; k < data.length; k++) {
    i = (i + 1) & 255;
    j = (j + s[i]) & 255;
    [s[i], s[j]] = [s[j], s[i]];
    out[k] = data[k] ^ s[(s[i] + s[j]) & 255];
  }
  return out;
}

const md5 = (...parts) => createHash('md5').update(Buffer.concat(parts)).digest();
const padPw = (pw) => Buffer.concat([Buffer.from(pw, 'latin1'), PAD]).subarray(0, 32);

function escapePdfString(s) {
  return s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/**
 * @param {Array<{items:Array<{str,x,y,h}>}>} pages
 * @param {{ userPassword?:string, ownerPassword?:string, noText?:boolean }} [opts]
 * @returns {Uint8Array}
 */
export function writePdf(pages, opts = {}) {
  const objects = []; // index = objNum - 1 ; value = { dict, stream? }
  const add = (o) => { objects.push(o); return objects.length; };

  const catalog = add(null);
  const pagesObj = add(null);
  const font = add({ dict: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>' });

  const pageNums = [];
  // MediaBox large enough for the content (real statements are often wider/taller than A4)
  let maxX = 595, maxY = 842;
  for (const p of pages) for (const it of p.items) { maxX = Math.max(maxX, it.x + (it.w || 0) + 20); maxY = Math.max(maxY, it.y + 20); }
  const box = `[0 0 ${Math.ceil(maxX)} ${Math.ceil(maxY)}]`;
  for (const p of pages) {
    let content = '';
    if (opts.noText) {
      content = '0.2 0.2 0.2 rg 40 400 500 300 re f\n';
    } else {
      for (const it of p.items) {
        content += `BT /F1 ${it.h || 8} Tf 1 0 0 1 ${it.x.toFixed(2)} ${it.y.toFixed(2)} Tm (${escapePdfString(it.str)}) Tj ET\n`;
      }
    }
    const contentNum = add({ dict: null, stream: Buffer.from(content, 'latin1') });
    const pageNum = add({ dict: `<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox ${box} /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${contentNum} 0 R >>` });
    pageNums.push(pageNum);
  }
  objects[catalog - 1] = { dict: `<< /Type /Catalog /Pages ${pagesObj} 0 R >>` };
  objects[pagesObj - 1] = { dict: `<< /Type /Pages /Kids [${pageNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageNums.length} >>` };

  const fileId = md5(Buffer.from('shakti-tools-synthetic-' + pages.length));
  let encryptNum = null;
  let fileKey = null;
  if (opts.userPassword !== undefined) {
    const P = -44; // print allowed, standard R2 permissions
    const ownerKey = md5(padPw(opts.ownerPassword || opts.userPassword + '-owner')).subarray(0, 5);
    const O = rc4(ownerKey, padPw(opts.userPassword));
    const pBuf = Buffer.alloc(4); pBuf.writeInt32LE(P);
    fileKey = md5(padPw(opts.userPassword), O, pBuf, fileId).subarray(0, 5);
    const U = rc4(fileKey, PAD);
    encryptNum = add({ dict: `<< /Filter /Standard /V 1 /R 2 /O <${O.toString('hex')}> /U <${U.toString('hex')}> /P ${P} >>`, noEncrypt: true });
  }

  const chunks = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')];
  let offset = chunks[0].length;
  const offsets = [];
  objects.forEach((o, idx) => {
    const num = idx + 1;
    offsets.push(offset);
    let body;
    if (o.stream) {
      let data = o.stream;
      if (fileKey && !o.noEncrypt) {
        const n = Buffer.alloc(5);
        n.writeUIntLE(num, 0, 3); n.writeUIntLE(0, 3, 2);
        const objKey = md5(fileKey, n).subarray(0, Math.min(fileKey.length + 5, 16));
        data = rc4(objKey, data);
      }
      body = Buffer.concat([Buffer.from(`${num} 0 obj\n<< /Length ${data.length} >>\nstream\n`, 'latin1'), data, Buffer.from('\nendstream\nendobj\n', 'latin1')]);
    } else {
      body = Buffer.from(`${num} 0 obj\n${o.dict}\nendobj\n`, 'latin1');
    }
    chunks.push(body);
    offset += body.length;
  });

  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) xref += `${String(off).padStart(10, '0')} 00000 n \n`;
  const idHex = fileId.toString('hex');
  xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /ID [<${idHex}> <${idHex}>]${encryptNum ? ` /Encrypt ${encryptNum} 0 R` : ''} >>\nstartxref\n${offset}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, 'latin1'));
  return new Uint8Array(Buffer.concat(chunks));
}
