/**
 * Pure TypeScript QR Code generator (byte mode, ECC Level M, versions 1-10)
 * Allows rendering high-contrast vector and canvas QR codes with zero external dependencies.
 */

interface QRMatrix {
  size: number;
  modules: Uint8Array[];
  version: number;
  mask: number;
}

export const QR = (() => {
  const ECB: Record<number, number[]> = {
    1: [10, 1, 16, 0, 0],
    2: [16, 1, 28, 0, 0],
    3: [26, 1, 44, 0, 0],
    4: [18, 2, 32, 0, 0],
    5: [24, 2, 43, 0, 0],
    6: [16, 4, 27, 0, 0],
    7: [18, 4, 31, 0, 0],
    8: [22, 2, 38, 2, 39],
    9: [22, 3, 36, 2, 37],
    10: [26, 4, 43, 1, 44],
  };

  const ALIGN: Record<number, number[]> = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
    7: [6, 22, 38],
    8: [6, 24, 42],
    9: [6, 26, 46],
    10: [6, 28, 50],
  };

  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);

  (() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
      EXP[i] = EXP[i - 255];
    }
  })();

  const mul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

  function genPoly(deg: number): number[] {
    let p = [1];
    for (let i = 0; i < deg; i++) {
      const q = new Array(p.length + 1).fill(0);
      for (let j = 0; j < p.length; j++) {
        q[j] ^= mul(p[j], 1);
        q[j + 1] ^= mul(p[j], EXP[i]);
      }
      p = q;
    }
    return p;
  }

  function ecc(data: number[], deg: number): number[] {
    const g = genPoly(deg);
    const res = new Array(deg).fill(0);
    for (const b of data) {
      const f = b ^ res[0];
      res.shift();
      res.push(0);
      for (let i = 0; i < deg; i++) {
        res[i] ^= mul(g[i + 1], f);
      }
    }
    return res;
  }

  function encode(text: string): QRMatrix {
    const bytes = Array.from(new TextEncoder().encode(text));
    let version = 0;
    for (let v = 1; v <= 10; v++) {
      const [, g1, d1, g2, d2] = ECB[v];
      const cci = v < 10 ? 8 : 16;
      if (4 + cci + bytes.length * 8 <= (g1 * d1 + g2 * d2) * 8) {
        version = v;
        break;
      }
    }
    if (!version) throw new Error('QR payload exceeds buffer capacity');
    const [ecPerBlock, g1, d1, g2, d2] = ECB[version];
    const totalData = g1 * d1 + g2 * d2;
    const cci = version < 10 ? 8 : 16;

    const bits: number[] = [];
    const push = (val: number, len: number) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    push(0b0100, 4);
    push(bytes.length, cci);
    for (const b of bytes) push(b, 8);
    for (let i = 0; i < 4 && bits.length < totalData * 8; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);

    const dataCw: number[] = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      dataCw.push(b);
    }
    for (let pad = 0xec; dataCw.length < totalData; pad = pad === 0xec ? 0x11 : 0xec) {
      dataCw.push(pad);
    }

    const blocks: number[][] = [];
    const eccBlocks: number[][] = [];
    let off = 0;
    for (let i = 0; i < g1 + g2; i++) {
      const len = i < g1 ? d1 : d2;
      const blk = dataCw.slice(off, off + len);
      off += len;
      blocks.push(blk);
      eccBlocks.push(ecc(blk, ecPerBlock));
    }

    const finalCw: number[] = [];
    const maxD = Math.max(d1, d2);
    for (let i = 0; i < maxD; i++) {
      for (const b of blocks) {
        if (i < b.length) finalCw.push(b[i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const b of eccBlocks) {
        finalCw.push(b[i]);
      }
    }

    const size = version * 4 + 17;
    const mod = Array.from({ length: size }, () => new Uint8Array(size));
    const fn = Array.from({ length: size }, () => new Uint8Array(size));

    const setF = (x: number, y: number, dark: boolean) => {
      if (x >= 0 && y >= 0 && x < size && y < size) {
        mod[y][x] = dark ? 1 : 0;
        fn[y][x] = 1;
      }
    };

    const finder = (cx: number, cy: number) => {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const d = Math.max(Math.abs(dx), Math.abs(dy));
          setF(cx + dx, cy + dy, d !== 2 && d !== 4);
        }
      }
    };

    finder(3, 3);
    finder(size - 4, 3);
    finder(3, size - 4);

    for (let i = 8; i < size - 8; i++) {
      setF(6, i, i % 2 === 0);
      setF(i, 6, i % 2 === 0);
    }

    const cs = ALIGN[version];
    for (const cy of cs) {
      for (const cx of cs) {
        if ((cx === 6 && cy === 6) || (cx === 6 && cy === size - 7) || (cx === size - 7 && cy === 6)) continue;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            setF(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
          }
        }
      }
    }

    for (let i = 0; i <= 8; i++) {
      setF(8, i, false);
      setF(i, 8, false);
    }
    for (let i = 0; i < 8; i++) {
      setF(size - 1 - i, 8, false);
      setF(8, size - 1 - i, false);
    }
    setF(8, size - 8, true);

    if (version >= 7) {
      let rem = version;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const vb = (version << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = ((vb >>> i) & 1) === 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setF(a, b, bit);
        setF(b, a, bit);
      }
    }

    let bi = 0;
    const totalBits = finalCw.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const up = ((right + 1) & 2) === 0;
          const y = up ? size - 1 - vert : vert;
          if (fn[y][x]) continue;
          mod[y][x] = bi < totalBits ? ((finalCw[bi >>> 3] >>> (7 - (bi & 7))) & 1) : 0;
          bi++;
        }
      }
    }

    const M = [
      (x: number, y: number) => (x + y) % 2 === 0,
      (_x: number, y: number) => y % 2 === 0,
      (x: number, _y: number) => x % 3 === 0,
      (x: number, y: number) => (x + y) % 3 === 0,
      (x: number, y: number) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
      (x: number, y: number) => ((x * y) % 2) + ((x * y) % 3) === 0,
      (x: number, y: number) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
      (x: number, y: number) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
    ];

    const applyMask = (m: number) => {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (!fn[y][x] && M[m](x, y)) mod[y][x] ^= 1;
        }
      }
    };

    const drawFormat = (m: number) => {
      const data = (0b00 << 3) | m;
      let rem = data;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const f = ((data << 10) | rem) ^ 0x5412;
      const bit = (i: number) => ((f >>> i) & 1) === 1;

      for (let i = 0; i <= 5; i++) setF(8, i, bit(i));
      setF(8, 7, bit(6));
      setF(8, 8, bit(7));
      setF(7, 8, bit(8));
      for (let i = 9; i < 15; i++) setF(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) setF(8, size - 15 + i, bit(i));
      setF(8, size - 8, true);
    };

    const penalty = () => {
      let s = 0;
      for (let y = 0; y < size; y++) {
        let r = 1;
        for (let x = 1; x < size; x++) {
          if (mod[y][x] === mod[y][x - 1]) {
            r++;
            if (r === 5) s += 3;
            else if (r > 5) s++;
          } else r = 1;
        }
      }
      for (let x = 0; x < size; x++) {
        let r = 1;
        for (let y = 1; y < size; y++) {
          if (mod[y][x] === mod[y - 1][x]) {
            r++;
            if (r === 5) s += 3;
            else if (r > 5) s++;
          } else r = 1;
        }
      }
      for (let y = 0; y < size - 1; y++) {
        for (let x = 0; x < size - 1; x++) {
          const v = mod[y][x];
          if (v === mod[y][x + 1] && v === mod[y + 1][x] && v === mod[y + 1][x + 1]) s += 3;
        }
      }
      const pat = [1, 0, 1, 1, 1, 0, 1];
      const chk = (get: (i: number) => number) => {
        for (let i = 0; i + 7 <= size; i++) {
          let ok = true;
          for (let k = 0; k < 7; k++) {
            if (get(i + k) !== pat[k]) {
              ok = false;
              break;
            }
          }
          if (!ok) continue;
          let b = true,
            a = true;
          for (let k = 1; k <= 4; k++) {
            if (i - k < 0 || get(i - k) !== 0) {
              b = false;
              break;
            }
          }
          for (let k = 7; k < 11; k++) {
            if (i + k >= size || get(i + k) !== 0) {
              a = false;
              break;
            }
          }
          if (b || a) s += 40;
        }
      };
      for (let y = 0; y < size; y++) chk((i) => mod[y][i]);
      for (let x = 0; x < size; x++) chk((i) => mod[i][x]);

      let dark = 0;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) dark += mod[y][x];
      }
      s += Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10;
      return s;
    };

    let best = 0;
    let bs = Infinity;
    for (let m = 0; m < 8; m++) {
      applyMask(m);
      drawFormat(m);
      const p = penalty();
      if (p < bs) {
        bs = p;
        best = m;
      }
      applyMask(m);
    }
    applyMask(best);
    drawFormat(best);

    return { size, modules: mod, version, mask: best };
  }

  function renderToCanvas(canvas: HTMLCanvasElement, text: string, targetSize = 172) {
    try {
      const qrData = encode(text);
      const { size, modules } = qrData;
      const quiet = 2;
      const totalModules = size + quiet * 2;
      const pixelSize = Math.max(2, Math.floor(targetSize / totalModules));
      const finalDim = pixelSize * totalModules;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);

      canvas.width = finalDim * dpr;
      canvas.height = finalDim * dpr;
      canvas.style.width = `${finalDim}px`;
      canvas.style.height = `${finalDim}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, finalDim, finalDim);

      ctx.fillStyle = '#090D16';
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if (modules[y][x]) {
            ctx.fillRect((x + quiet) * pixelSize, (y + quiet) * pixelSize, pixelSize, pixelSize);
          }
        }
      }
    } catch {
      // In case of error fallback
    }
  }

  return { encode, renderToCanvas };
})();
