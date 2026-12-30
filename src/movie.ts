// A single, silent, constant-rate video track. WebCodecs supplies encoded
// access units. We keep only compressed samples, never a sequence of bitmaps.
type Bytes = Uint8Array<ArrayBuffer>
export interface Packet {
  data: Bytes
  key: boolean
  timestamp: number
}
export interface Movie {
  width: number
  height: number
  fps: number
  packets: Packet[]
}
const u8 = (...bytes: number[]) => new Uint8Array(bytes)
const u16 = (n: number) => u8(n >>> 8, n)
const u24 = (n: number) => u8(n >>> 16, n >>> 8, n)
const u32 = (n: number) => u8(n >>> 24, n >>> 16, n >>> 8, n)
const str = (s: string) => new TextEncoder().encode(s)
const bytes = (items: Bytes[]) => items.reduce((n, b) => n + b.length, 0)
function join(...items: Bytes[]) {
  const result = new Uint8Array(bytes(items))
  let start = 0
  for (const b of items) {
    result.set(b, start)
    start += b.length
  }
  return result
}
const box = (tag: string, ...items: Bytes[]) => join(u32(bytes(items) + 8), str(tag), ...items)
const full = (tag: string, flags: number, ...items: Bytes[]) => box(tag, u32(flags), ...items)
const fixed = (n: number) => u32(n * 65536)
const pad = (size: number) => new Uint8Array(size)
function matrix() {
  return join(fixed(1), pad(12), fixed(1), pad(12), u32(0x40000000))
}
export function mp4({ width, height, fps, packets }: Movie, avcC: Bytes) {
  const count = packets.length
  if (!count || !packets[0].key || avcC.length < 7) throw Error('缺少 H.264 关键帧或编码参数')
  const ftyp = box('ftyp', str('isom'), u32(512), str('isomiso2avc1mp41'))
  const mvhd = full(
    'mvhd',
    0,
    pad(8),
    u32(fps),
    u32(count),
    fixed(1),
    u16(256),
    pad(10),
    matrix(),
    pad(24),
    u32(2),
  )
  const tkhd = full(
    'tkhd',
    7,
    pad(8),
    u32(1),
    pad(4),
    u32(count),
    pad(16),
    matrix(),
    fixed(width),
    fixed(height),
  )
  const mdhd = full('mdhd', 0, pad(8), u32(fps), u32(count), u16(0x55c4), pad(2))
  const hdlr = full('hdlr', 0, pad(4), str('vide'), pad(12), str('MCCAG 3D\0'))
  const vmhd = full('vmhd', 1, pad(8))
  const dinf = box('dinf', full('dref', 0, u32(1), full('url ', 1)))
  const avc1 = box(
    'avc1',
    pad(6),
    u16(1),
    pad(16),
    u16(width),
    u16(height),
    fixed(72),
    fixed(72),
    pad(4),
    u16(1),
    pad(32),
    u16(24),
    u16(65535),
    box('avcC', avcC),
  )
  const stsd = full('stsd', 0, u32(1), avc1)
  const stts = full('stts', 0, u32(1), u32(count), u32(1))
  const stsc = full('stsc', 0, u32(1), u32(1), u32(count), u32(1))
  const stsz = full('stsz', 0, pad(4), u32(count), ...packets.map((p) => u32(p.data.length)))
  const stco = full('stco', 0, u32(1), u32(ftyp.length + 8))
  const keys = packets.flatMap((p, i) => (p.key ? [u32(i + 1)] : []))
  const stss = full('stss', 0, u32(keys.length), ...keys)
  // Some hardware encoders emit reordered B-frames even in realtime mode.
  // Offset presentation times to preserve the original timeline.
  const deltas = packets.map((p, i) => Math.round((p.timestamp * fps) / 1e6) - i)
  const ctts = deltas.some(Boolean)
    ? full('ctts', 0x01000000, u32(count), ...deltas.map((n) => join(u32(1), u32(n))))
    : pad(0)
  const stbl = box('stbl', stsd, stts, ctts, stsc, stsz, stco, stss)
  const trak = box('trak', tkhd, box('mdia', mdhd, hdlr, box('minf', vmhd, dinf, stbl)))
  const payload = packets.map((p) => p.data)
  return new Blob([ftyp, u32(bytes(payload) + 8), str('mdat'), ...payload, box('moov', mvhd, trak)], {
    type: 'video/mp4',
  })
}

// EBML variable-size unsigned integers reserve the all-ones value.
function size(n: number) {
  if (n < 127) return u8(128 + n)
  if (n < 16383) return u16(16384 + n)
  if (n < 2097151) return u24(2097152 + n)
  if (n < 268435455) return u32(268435456 + n)
  return join(u8(8), u32(n))
}
const uint = (n: number) => (n < 256 ? u8(n) : n < 65536 ? u16(n) : n < 16777216 ? u24(n) : u32(n))
function real(n: number) {
  const f = new DataView(new ArrayBuffer(8))
  f.setFloat64(0, n)
  return new Uint8Array(f.buffer)
}
const elem = (id: number, ...items: Bytes[]) => join(uint(id), size(bytes(items)), ...items)
export function webm({ width, height, fps, packets }: Movie) {
  if (!packets[0]?.key) throw Error('缺少 VP9 关键帧')
  const head = elem(
    0x1a45dfa3,
    elem(0x4286, u8(1)),
    elem(0x42f7, u8(1)),
    elem(0x42f2, u8(4)),
    elem(0x42f3, u8(8)),
    elem(0x4282, str('webm')),
    elem(0x4287, u8(4)),
    elem(0x4285, u8(2)),
  )
  const info = elem(
    0x1549a966,
    elem(0x2ad7b1, uint(1000000)),
    elem(0x4489, real((packets.length * 1000) / fps)),
    elem(0x4d80, str('MCCAG 3D')),
    elem(0x5741, str('MCCAG 3D')),
  )
  const tracks = elem(
    0x1654ae6b,
    elem(
      0xae,
      elem(0xd7, u8(1)),
      elem(0x73c5, u8(1)),
      elem(0x83, u8(1)),
      elem(0x86, str('V_VP9')),
      elem(0x23e383, uint(Math.round(1e9 / fps))),
      elem(0xe0, elem(0xb0, uint(width)), elem(0xba, uint(height))),
    ),
  )
  const clusters: Bytes[] = [],
    cues: Bytes[] = []
  let offset = info.length + tracks.length
  let i = 0
  while (i < packets.length) {
    const start = Math.round(packets[i].timestamp / 1000)
    const parts = [elem(0xe7, uint(start))]
    cues.push(
      elem(0xbb, elem(0xb3, uint(start)), elem(0xb7, elem(0xf7, u8(1)), elem(0xf1, uint(offset)))),
    )
    do {
      const p = packets[i++]
      const time = Math.round(p.timestamp / 1000) - start
      if (time < 0 || time > 32767) throw Error('视频时间戳异常')
      parts.push(u8(0xa3), size(p.data.length + 4), u8(0x81), u16(time), u8(p.key ? 128 : 0), p.data)
    } while (i < packets.length && !packets[i].key)
    const prefix = join(u32(0x1f43b675), size(bytes(parts)))
    clusters.push(prefix, ...parts)
    offset += prefix.length + bytes(parts)
  }
  const cueList = elem(0x1c53bb6b, ...cues)
  return new Blob(
    [head, u32(0x18538067), size(offset + cueList.length), info, tracks, ...clusters, cueList],
    { type: 'video/webm' },
  )
}
