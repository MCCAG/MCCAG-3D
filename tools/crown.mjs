import { deflateSync } from 'node:zlib'

// Original wearable example. A single palette texture keeps it editable in Blockbench.
function atlas(colors) {
  const uint = (n) => {
    const bytes = Buffer.alloc(4)
    bytes.writeUInt32BE(n >>> 0)
    return bytes
  }
  function chunk(type, bytes) {
    const data = Buffer.concat([Buffer.from(type), bytes])
    let crc = -1
    for (const byte of data) {
      crc ^= byte
      for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1
    }
    return Buffer.concat([uint(bytes.length), data, uint(crc ^ -1)])
  }
  const pixels = []
  for (let y = 0; y < 32; y++) {
    pixels.push(0)
    for (let x = 0; x < 32; x++) {
      const rgb = colors[(y >> 3) * 4 + (x >> 3)]
      for (const value of [rgb >> 16, (rgb >> 8) & 255, rgb & 255]) pixels.push(value)
      pixels.push(255)
    }
  }
  const header = Buffer.concat([uint(32), uint(32), Buffer.from([8, 6, 0, 0, 0])])
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.from(pixels))),
    chunk('IEND', Buffer.alloc(0)),
  ])
  return 'data:image/png;base64,' + png.toString('base64')
}
export function crown() {
  const palette = [
    0xffc250, 0xffe58a, 0xcf773a, 0xfff2c4, 0x5175df, 0x9ee7ff, 0x36c8e7, 0x3355a0, 0xfffbf7, 0xe2ecff,
    0xb0c7fb, 0x94a8db, 0x204677, 0xfa989b, 0xed6085, 0xffd3d4,
  ]
  let k = 0
  const id = () => '52974702-1ae7-4bf1-a028-' + String(++k).padStart(12, '0')
  const groups = [],
    elements = []
  const group = (name, origin = [0, 0, 0]) => {
    const uuid = id()
    groups.push({ name, uuid, origin, rotation: [0, 0, 0], type: 'group', visibility: true })
    return { uuid, children: [] }
  }
  const root = group('星翼王冠'),
    base = group('金色底座'),
    gem = group('天空石', [0, 2.4, 3.1])
  root.children.push(base, gem)
  function cube(parent, name, xyz, size, c, turn = 0) {
    const uuid = id()
    const faces = {}
    for (const side of ['east', 'west', 'up', 'down', 'north', 'south']) {
      const x = (c % 4) * 8,
        y = Math.floor(c / 4) * 8
      faces[side] = { uv: [x, y, x + 8, y + 8], texture: 0 }
    }
    elements.push({
      uuid,
      type: 'cube',
      name,
      box_uv: false,
      origin: xyz,
      rotation: [0, 0, turn],
      from: xyz.map((x, i) => x - size[i] / 2),
      to: xyz.map((x, i) => x + size[i] / 2),
      faces,
    })
    parent.children.push(uuid)
  }
  cube(base, '冠沿', [0, 0.55, 0], [6.25, 0.6, 5.8], 2)
  cube(base, '冠圈', [0, 1, 0], [6.55, 0.78, 6], 0)
  cube(base, '蓝丝绒', [0, 1.48, 0], [6.08, 0.44, 5.56], 4)
  cube(base, '镶边', [0, 1.76, 0], [6.34, 0.23, 5.76], 1)
  for (const sign of [-1, 1]) {
    const side = group(sign < 0 ? '左翼' : '右翼', [sign * 3, 1.3, 0])
    root.children.push(side)
    cube(base, '冠尖', [sign * 2.64, 2.14, 2.4], [0.82, 1.25, 0.82], 0, -sign * 11)
    cube(base, '星珠', [sign * 2.88, 2.95, 2.4], [0.65, 0.65, 0.65], 3, 45)
    cube(base, '点金', [sign * 1.57, 1.47, 3.04], [0.32, 0.32, 0.3], 3, 45)
    cube(base, '侧面宝石', [sign * 3.22, 1.23, 0.16], [0.46, 1, 1], 5, 0)
    cube(side, '翼根', [sign * 3.56, 1.12, 0.4], [1.17, 0.8, 1.48], 10)
    cube(side, '翼尖', [sign * 4.52, 1.77, 0.42], [2.55, 0.76, 1.25], 8, -sign * -19)
    cube(side, '羽毛', [sign * 4.22, 1.13, 0.38], [2.12, 0.52, 1.05], 9, sign * 12)
    cube(side, '羽梢', [sign * 5.56, 2.36, 0.42], [0.67, 0.64, 1.25], 8, sign * 19)
  }
  cube(gem, '宝石金托', [0, 2.12, 2.99], [2.09, 2.09, 0.8], 0, 45)
  cube(gem, '浅金边缘', [0, 2.12, 3.29], [1.85, 1.85, 0.5], 1, 45)
  cube(gem, '深色切面', [0, 2.12, 3.57], [1.44, 1.44, 0.32], 7, 45)
  cube(gem, '天空石', [0, 2.19, 3.75], [1.21, 1.21, 0.23], 6, 45)
  cube(gem, '蓝色折射', [0.16, 2.36, 3.91], [0.72, 0.72, 0.14], 5, 45)
  cube(gem, '高光', [-0.26, 2.42, 4], [0.27, 0.27, 0.12], 8, 0)
  cube(gem, '顶部星珠', [0, 3.82, 3.05], [0.52, 0.52, 0.52], 3, 45)
  return {
    meta: { format_version: '5.0', model_format: 'free', box_uv: false },
    name: '星翼王冠',
    resolution: { width: 32, height: 32 },
    outliner: [root],
    groups,
    elements,
    textures: [
      {
        name: '星翼调色板.png',
        id: '0',
        uuid: id(),
        source: atlas(palette),
        uv_width: 32,
        uv_height: 32,
        internal: true,
        mode: 'bitmap',
      },
    ],
  }
}
