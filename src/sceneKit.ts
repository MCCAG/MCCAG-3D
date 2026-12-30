import { node, zero } from './project.ts'
import type { Part, V3 } from './project.ts'

// One player stands 32 units tall. Props rest on local y=0 so they can be moved
// independently or shared as ordinary .mcmodel files.
export class Builder {
  list: Part[] = []
  root: Part
  parent: string
  constructor(name: string, kind: 'set' | 'prop') {
    this.root = node(name, null, { setPiece: kind })
    this.parent = this.root.id
    this.list.push(this.root)
  }
  group(name: string, at: V3, yaw: number, build: (b: Builder) => void) {
    const before = this.parent
    const n = node(name, before, { pos: at, rot: [0, yaw, 0] })
    this.list.push(n)
    this.parent = n.id
    build(this)
    this.parent = before
    return n
  }
  box(name: string, color: string, at: V3, size: V3, rot: V3 = zero(), emission = 0) {
    const piece = node(name, this.parent, {
      kind: 'cube',
      color,
      pos: at,
      size,
      rot,
      ...(emission ? { emission } : {}),
    })
    this.list.push(piece)
    return piece
  }
  lamp(name: string, color: string, at: V3, power = 420, distance = 44) {
    const light = node(name, this.parent, { pos: at, lamp: { color, power, distance } })
    this.list.push(light)
    return light
  }
}
export type BuilderFn = (b: Builder) => void
export const timber = '#8f5349',
  bark = '#543344',
  gold = '#ffc670',
  ivory = '#fff1ce',
  pine = '#336066'
export function lantern(b: Builder) {
  b.box('底座', bark, [0, 1, 0], [8, 2, 8])
  b.box('灯柱', timber, [0, 6, 0], [3, 9, 3])
  b.box('托盘', bark, [0, 10, 0], [7, 1, 7])
  b.box('灯芯', gold, [0, 13.5, 0], [5, 6, 5], zero(), 120)
  for (const x of [-1, 1])
    for (const z of [-1, 1]) b.box('灯棱', timber, [x * 2.7, 13.5, z * 2.7], [0.7, 6, 0.7])
  b.box('灯帽', bark, [0, 17, 0], [8, 1.5, 8])
  b.box('压顶', timber, [0, 18.5, 0], [5, 1.5, 5])
  b.lamp('暖灯', '#ffb057', [0, 13.5, 0], 320, 32)
}
export function cherry(b: Builder) {
  b.box('树干', bark, [0, 15, 0], [6, 30, 6])
  b.box('枝桠', timber, [-6, 24, 0], [14, 5, 5], [0, 0, -20])
  b.box('侧枝', bark, [8, 28, 0], [18, 5, 5], [0, 0, 28])
  b.box('侧枝', bark, [0, 26, 7], [5, 5, 15], [-24, 0, 0])
  const colors = ['#e47399', '#ff99b1', '#ffb6bf', '#ffd0d1', '#ffafc9']
  for (const [i, [x, y, z, w, h, d]] of [
    [-9, 28, -2, 24, 8, 23],
    [11, 32, -4, 20, 10, 20],
    [-4, 33, 9, 27, 9, 14],
    [-11, 36, 0, 21, 11, 21],
    [6, 39, -1, 24, 11, 23],
    [-4, 45, -1, 23, 6, 18],
    [12, 31, 11, 9, 9, 7],
    [-16, 24, 2, 6, 6, 9],
    [-8, 30, 16, 7, 9, 7],
    [5, 37, 15, 7, 6, 6],
    [15, 38, 7, 7, 8, 7],
    [-16, 42, -4, 8, 5, 10],
  ].entries())
    b.box('樱花', colors[[0, 1, 1, 2, 2, 3, 4, 1, 2, 3, 4, 4][i]], [x, y, z], [w, h, d])
}
export function fir(b: Builder) {
  b.box('树干', '#744a50', [0, 9, 0], [5, 18, 5])
  for (let i = 0; i < 4; i++) {
    const w = 25 - i * 6,
      y = 12 + i * 8
    b.box('松针', ['#255460', '#2c6768', '#4c8a83', '#69a897'][i], [0, y, 0], [w, 8, w])
    b.box('落雪', '#e3f5ff', [0, y + 4.8, 0], [w + 0.5, 2.5, w + 0.5])
  }
}
export function dais(b: Builder) {
  b.box('底边', '#7991d8', [0, 0.5, 0], [24, 1, 24])
  b.box('台身', '#afccff', [0, 2, 0], [23, 3, 23])
  b.box('灯带', '#fefbff', [0, 3.3, 0], [23.25, 0.5, 23.25], zero(), 80)
  b.box('台面', '#f8fbff', [0, 4.5, 0], [24, 2, 24])
}
export function bench(b: Builder) {
  for (const x of [-11, 11]) {
    for (const z of [-3, 3]) b.box('椅腿', bark, [x, 4, z], [2, 8, 2])
    b.box('靠背架', bark, [x, 12, -3.6], [2, 14, 2], [-7, 0, 0])
  }
  for (const z of [-3, 0, 3]) b.box('椅面', '#d78658', [0, 8.5, z], [29, 1.5, 2.8])
  for (const y of [13, 16.5])
    b.box('靠背', '#eb9862', [0, y, -3.5 - (y - 13) * 0.15], [29, 3, 1.5], [-7, 0, 0])
}
export function flowerpot(b: Builder) {
  b.box('花盆', '#c76048', [0, 2, 0], [5, 4, 5])
  b.box('盆沿', '#ff9a6e', [0, 4, 0], [6, 1, 6])
  b.box('泥土', bark, [0, 4.6, 0], [5, 0.4, 5])
  for (const [x, y, z, r] of [
    [-0.5, 7, 0, 15],
    [1, 7.8, 1, -20],
    [0, 8, -1, 0],
  ])
    b.box('绿叶', r === 15 ? '#54ac7a' : '#94cc68', [x, y, z], [1.6, 6, 2], [0, 0, r])
  b.box('花朵', '#ffde59', [0, 11.5, -1], [4, 3, 3])
  b.box('花蕊', '#fa8947', [0, 11.5, 0.6], [1.5, 1.5, 0.5])
}
export function books(b: Builder) {
  for (let i = 0; i < 3; i++)
    b.group('书本', [0, i * 2, 0], [12, -8, 4][i], (g) => {
      const color = ['#bf505e', '#5a9596', '#665084'][i]
      g.box('书页', ivory, [0.2, 1, 0], [6.6, 1.6, 8.6])
      for (const y of [0.12, 1.88]) g.box('封面', color, [0, y, 0], [7.5, 0.24, 9])
      g.box('书脊', color, [-3.5, 1, 0], [0.7, 2, 9])
    })
}
export function crate(b: Builder) {
  b.box('木箱', '#ad6642', [0, 6, 0], [12, 12, 12])
  for (const y of [1, 11]) b.box('包边', timber, [0, y, 0], [12.5, 2, 12.5])
  for (const x of [-5, 5]) b.box('支架', '#e7a467', [x, 6, 0], [2, 12, 12.8])
  b.box('斜撑', '#e1a777', [0, 6, 6.4], [13, 1.7, 0.7], [0, 0, 45])
}
export function bonfire(b: Builder) {
  for (const k of [-1, 1]) {
    b.box('木柴', timber, [0, 1, k * 3], [15, 2, 2], [0, 8, 0])
    b.box('木柴', bark, [k * 4, 2.5, 0], [2, 2, 11], [0, -10, 0])
    b.box('外焰', '#fc612e', [k * 2.8, 6, 0], [3, 8, 5], [0, 0, k * 10], 65)
  }
  b.box('火焰', '#ffb928', [0, 8, 0], [4, 12, 4], zero(), 95)
  b.box('火心', '#ffee88', [0, 6, 2.2], [3, 6, 3], zero(), 110)
  b.box('火星', gold, [3, 15, 0], [1.6, 1.6, 1.6], zero(), 110)
  b.box('火星', gold, [-1, 18, 0], [1, 1, 1], zero(), 110)
  b.lamp('火光', '#ff8532', [0, 8, 0], 850, 54)
}
export function table(b: Builder) {
  for (const x of [-11, 11]) for (const z of [-5, 5]) b.box('桌腿', bark, [x, 6, z], [2, 12, 2])
  b.box('桌沿', timber, [0, 11, 0], [25, 2, 12])
  b.box('桌面', '#e49969', [0, 13, 0], [28, 2, 15])
}
export function parcel(b: Builder) {
  b.box('礼盒', '#d84767', [0, 5, 0], [11, 10, 11])
  b.box('盒盖', '#f16085', [0, 9, 0], [12, 2.5, 12])
  b.box('缎带', gold, [0, 5.3, 0], [2, 10.6, 12.2])
  b.box('缎带', gold, [0, 5.3, 0], [12.2, 10.6, 2])
  for (const s of [-1, 1]) b.box('蝴蝶结', gold, [s * 2, 12, 0], [4, 2.6, 3], [0, 0, s * 24])
}
export function star(b: Builder) {
  for (const [x, y, w, h] of [
    [0, 15, 3, 5],
    [0, 11, 17, 4],
    [0, 8, 11, 4],
    [-4.5, 4, 4, 5],
    [4.5, 4, 4, 5],
  ]) {
    b.box('星光', '#ffd15e', [x, y, 0], [w, h, 3], zero(), 38)
  }
}
export const props: { name: string; build: BuilderFn }[] = [
  { name: '展示台', build: dais },
  { name: '木长椅', build: bench },
  { name: '石灯笼', build: lantern },
  { name: '小花盆', build: flowerpot },
  { name: '樱花树', build: cherry },
  { name: '覆雪松', build: fir },
  { name: '篝火', build: bonfire },
  { name: '包边木箱', build: crate },
  { name: '木桌', build: table },
  { name: '一摞书', build: books },
  { name: '礼物盒', build: parcel },
  { name: '像素星星', build: star },
]
export function makeProp(index: number) {
  const item = props[index]
  if (!item) throw Error('请选择道具')
  const b = new Builder(item.name, 'prop')
  item.build(b)
  return b.list
}
