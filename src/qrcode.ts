// Gerador QR Code (ISO/IEC 18004, modo Byte, correção M, versões 1 a 4 — até 62 bytes UTF-8).
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
}
const gfMul = (a: number, b: number) =>
  a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];

function rsCompute(data: Uint8Array, ecCount: number): Uint8Array {
  let gen = [1];
  for (let i = 0; i < ecCount; i++) {
    const next = new Array<number>(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], GF_EXP[i]);
    }
    gen = next;
  }
  const rem = new Uint8Array(ecCount);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let i = 0; i < ecCount; i++) rem[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  return rem;
}

// Versões 1..4 nível M: [totalDataCodewords, ecPerBlock, blocks, alignmentPos]
const VERSIONS: [number, number, number, number[]][] = [
  [16, 10, 1, []],
  [28, 16, 1, [6, 18]],
  [44, 26, 1, [6, 22]],
  [64, 18, 2, [6, 26]],
];

function bchFormat(mask: number): number {
  // ECC M = 00 -> 5 bits = (0b00 << 3) | mask = mask
  const data = mask & 7;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  let version = 0;
  for (let v = 0; v < VERSIONS.length; v++) {
    // 4 bits mode + 8 bits len + 8*bytes.length <= totalData * 8
    if (bytes.length + 2 <= VERSIONS[v][0]) {
      version = v + 1;
      break;
    }
  }
  if (!version) throw Error("Código muito longo para etiqueta QR.");

  const [dataCap, ecPerBlock, blocks, align] = VERSIONS[version - 1];
  const size = 17 + 4 * version;

  // Empacota bits: modo byte (0100), comprimento (8 bits), dados, terminador e padding
  const bits: number[] = [];
  const push = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, 8);
  for (const b of bytes) push(b, 8);
  const maxBits = dataCap * 8;
  push(0, Math.min(4, maxBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const dataBytes = new Uint8Array(dataCap);
  for (let i = 0; i < bits.length / 8; i++) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i * 8 + j];
    dataBytes[i] = val;
  }
  const pad = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < dataCap; i++, p ^= 1)
    dataBytes[i] = pad[p];

  // Divide em blocos e intercala dados + EC
  const blockLen = dataCap / blocks;
  const dBlocks: Uint8Array[] = [];
  const eBlocks: Uint8Array[] = [];
  for (let b = 0; b < blocks; b++) {
    const slice = dataBytes.subarray(b * blockLen, (b + 1) * blockLen);
    dBlocks.push(slice);
    eBlocks.push(rsCompute(slice, ecPerBlock));
  }
  const codewords: number[] = [];
  for (let i = 0; i < blockLen; i++)
    for (let b = 0; b < blocks; b++) codewords.push(dBlocks[b][i]);
  for (let i = 0; i < ecPerBlock; i++)
    for (let b = 0; b < blocks; b++) codewords.push(eBlocks[b][i]);

  const grid = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const fn = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const setFn = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      grid[r][c] = dark;
      fn[r][c] = true;
    }
  };

  // Finder patterns + separators
  for (const [fr, fc] of [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ]) {
    for (let dr = -1; dr <= 7; dr++)
      for (let dc = -1; dc <= 7; dc++) {
        const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        setFn(fr + dr, fc + dc, dist !== 2 && dist !== 4);
      }
  }
  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }
  // Alignment patterns
  for (const r of align)
    for (const c of align) {
      if (fn[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++)
        for (let dc = -2; dc <= 2; dc++)
          setFn(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
    }
  // Dark module + reserve format info
  setFn(size - 8, 8, true);
  for (let i = 0; i <= 8; i++) {
    if (!fn[8][i]) fn[8][i] = true;
    if (!fn[i][8]) fn[i][8] = true;
  }
  for (let i = size - 8; i < size; i++) {
    if (!fn[8][i]) fn[8][i] = true;
    if (!fn[i][8]) fn[i][8] = true;
  }

  // Place data bits in zigzag
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const upward = ((right + 1) & 2) === 0;
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (fn[r][c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          dark = ((codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        grid[r][c] = dark;
      }
    }
  }

  // Apply mask 0 ((r + c) % 2 === 0) — simples e confiável para etiquetas curtas
  const mask = 0;
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++)
      if (!fn[r][c] && (r + c) % 2 === 0) grid[r][c] = !grid[r][c];

  // Format bits
  const fmt = bchFormat(mask);
  const bit = (i: number) => ((fmt >> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) grid[8][i] = bit(14 - i);
  grid[8][7] = bit(8);
  grid[8][8] = bit(7);
  grid[7][8] = bit(6);
  for (let i = 9; i < 15; i++) grid[14 - i][8] = bit(14 - i);
  for (let i = 0; i < 8; i++) grid[8][size - 1 - i] = bit(i);
  for (let i = 8; i < 15; i++) grid[size - 15 + i][8] = bit(i);
  grid[size - 8][8] = true;

  return grid;
}

export function qrSvgMarkup(text: string, quiet = 4): string {
  const matrix = encodeQrMatrix(text);
  const n = matrix.length;
  const full = n + quiet * 2;
  const paths: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) paths.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges"><rect width="${full}" height="${full}" fill="#ffffff"/><path fill="#111111" d="${paths.join("")}"/></svg>`;
}

export function qrSvgDataUrl(text: string): string {
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(qrSvgMarkup(text));
}

export function animalQrPayload(tag: string): string {
  return "agroleite:tag:" + tag.trim();
}

export function parseScannedAnimalCode(raw: string): string {
  const value = raw.trim();
  if (!value) return "";
  const prefix = /^agroleite:(?:tag|brinco):(.+)$/i.exec(value);
  if (prefix) return prefix[1].trim();
  try {
    const url = new URL(value);
    const param =
      url.searchParams.get("brinco") ||
      url.searchParams.get("tag") ||
      url.searchParams.get("animal");
    if (param) return param.trim();
  } catch {
    /* Não é URL, usa o código lido diretamente. */
  }
  return value;
}
