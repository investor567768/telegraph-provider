// Keccak-256, as Ethereum uses it: for address checksums and ENS names. Node's sha3-256 pads differently, so it cannot be used.
const RC = [1n, 0x8082n, 0x800000000000808an, 0x8000000080008000n, 0x808bn, 0x80000001n, 0x8000000080008081n, 0x8000000000008009n, 0x8an, 0x88n, 0x80008009n, 0x8000000an, 0x8000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n, 0x800an, 0x800000008000000an, 0x8000000080008081n, 0x8000000000008080n, 0x80000001n, 0x8000000080008008n];
const ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14].map(BigInt);
const M = (1n << 64n) - 1n, rol = (x, n) => n ? ((x << n) | (x >> (64n - n))) & M : x;
export function keccak256(input) {
  const data = Buffer.from(input), size = (Math.floor(data.length / 136) + 1) * 136, b = Buffer.alloc(size);
  data.copy(b); b[data.length] = 1; b[size - 1] |= 0x80;
  const s = new Array(25).fill(0n);
  for (let o = 0; o < size; o += 136) {
    for (let i = 0; i < 17; i++) s[i] ^= b.readBigUInt64LE(o + i * 8);
    for (const rc of RC) {
      const c = [0, 1, 2, 3, 4].map(x => s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20]);
      for (let x = 0; x < 5; x++) { const d = c[(x + 4) % 5] ^ rol(c[(x + 1) % 5], 1n); for (let y = 0; y < 25; y += 5) s[x + y] ^= d; }
      const t = new Array(25);
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) t[y + 5 * ((2 * x + 3 * y) % 5)] = rol(s[x + 5 * y], ROT[x + 5 * y]);
      for (let y = 0; y < 25; y += 5) for (let x = 0; x < 5; x++) s[x + y] = t[x + y] ^ (~t[(x + 1) % 5 + y] & M & t[(x + 2) % 5 + y]);
      s[0] ^= rc;
    }
  }
  const out = Buffer.alloc(32); for (let i = 0; i < 4; i++) out.writeBigUInt64LE(s[i], i * 8); return out;
}
export function checksum(address) {
  const a = address.toLowerCase().slice(2), h = keccak256(a).toString('hex');
  return '0x' + [...a].map((c, i) => parseInt(h[i], 16) > 7 ? c.toUpperCase() : c).join('');
}
export function namehash(name) {
  let node = Buffer.alloc(32); for (const l of name.split('.').reverse()) node = keccak256(Buffer.concat([node, keccak256(l)])); return '0x' + node.toString('hex');
}
