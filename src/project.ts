import type { VideoSettings } from './videoData.ts'
import type { RenderSpec } from './renderData.ts'
import type { Recipe } from './deliveryData.ts'
import type { PhotoSettings, FaceSettings } from './styleData.ts'
export type V3 = [number, number, number]
export type UV = [number, number, number, number]
export const faces = ['east', 'west', 'up', 'down', 'south', 'north'] as const
export type Side = (typeof faces)[number]
export interface Surface {
  uv: UV
  texture?: string
  rotation?: number
  off?: boolean
}
export type FaceMap = Partial<Record<Side, Surface>>
export interface Texture {
  id: string
  name: string
  w: number
  h: number
  src: string
}
export interface Transform {
  pos: V3
  rot: V3
  scale: V3
}
export interface ProjectIdentity {
  projectId: string
  createdAt: string
  author?: string
}
export interface ModelIdentity {
  modelId: string
  sourceProjectId: string
  author?: string
}
export interface ModelSource extends ModelIdentity {
  name: string
  version?: string
  savedAt?: string
}
export const shapeNames = {
  sphere: '球体',
  cylinder: '圆柱',
  cone: '圆锥',
  torus: '圆环',
  disc: '圆面',
  plane: '平面',
  capsule: '胶囊',
  tube: '空心管',
} as const
export type Shape = keyof typeof shapeNames
export interface Primitive {
  kind: Shape
  segments: number
}
export const lampNames = { point: '点光源', area: '面光源', spot: '聚光灯', sun: '平行光' } as const
export type LightKind = keyof typeof lampNames
export interface Lamp {
  kind?: LightKind
  color: string
  power: number
  distance: number
  width?: number
  height?: number
  angle?: number
  softness?: number
}
export interface Part extends Transform {
  id: string
  name: string
  parent: string | null
  kind: 'group' | 'cube'
  hidden: boolean
  locked: boolean
  center: V3
  size: V3
  inflate: number
  color: string
  faces: FaceMap
  role?: string
  origins?: ModelSource[]
  bend?: number
  wear?: { slot: string; choice: string; grip?: boolean }
  mount?: number
  linked?: boolean
  setPiece?: 'set' | 'prop'
  figure?: true
  emission?: number
  emissionColor?: string
  primitive?: Primitive
  lamp?: Lamp
}
export interface CameraState {
  kind: 'perspective' | 'ortho'
  fov: number
  roll: number
  yaw: number
  pitch: number
  zoom: number
  x: number
  y: number
  lens: number
  frame: string
}
export interface World {
  lighting?: boolean
  sky: 'sky' | 'clear' | 'gradient' | 'solid' | 'image' | 'rays' | 'pixels' | 'radial'
  angle?: number
  bgScale?: number
  bgX?: number
  bgY?: number
  scenery?: number
  rays?: number
  ambientColor?: string
  groundColor?: string
  ground?: boolean
  top: string
  bottom: string
  background?: string
  grid: boolean
  shadow: boolean
  clouds: boolean
  intensity: number
  ambient: number
  azimuth: number
  altitude: number
  lightColor: string
}
export interface Key extends Transform {
  time: number
  ease: 'linear' | 'smooth' | 'step'
}
export interface Clip {
  id: string
  name: string
  duration: number
  tracks: Record<string, Key[]>
  video?: VideoSettings
  camera?: CameraTrack
  output?: OutputSettings
}
export interface Framing {
  center: V3
  span: number
  floor: number
}
export interface CameraView {
  camera: CameraState
  framing: Framing
}
export interface Shot extends CameraView {
  name: string
}
export interface CameraKey extends CameraView {
  time: number
  ease: Key['ease']
}
export interface CameraTrack {
  base: CameraView
  keys: CameraKey[]
}
export const exportSizes = {
  png: [256, 512, 1024, 1536, 2048, 3072, 4096],
  sheet: [256, 512, 1024, 1536, 2048, 3072, 4096],
  gif: [256, 384, 512, 768],
}
export const frameRates = [8, 12, 20, 24]
export interface OutputSettings {
  format: keyof typeof exportSizes
  size: number
  fps: number
  alpha: boolean
  stand: boolean
}
export interface Project {
  v: 1
  name: string
  identity: ProjectIdentity
  output?: OutputSettings
  render?: RenderSpec
  shots?: Shot[]
  relief?: boolean
  framing?: Framing
  still?: { id: string; time: number; returnTo?: CameraView }
  parts: Part[]
  textures: Texture[]
  camera: CameraState
  delivery?: Recipe
  photo?: PhotoSettings
  face?: FaceSettings
  world: World
  clips: Clip[]
  pose: string
  slim: boolean
}
export const uid = (): string => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  return Array.from(
    bytes,
    (v, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + v.toString(16).padStart(2, '0'),
  ).join('')
}
export const zero = (): V3 => [0, 0, 0]
export const one = (): V3 => [1, 1, 1]
export const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n))
export const round = (n: number) => Math.round(n * 1000) / 1000
export const vec = (f: (i: number) => number): V3 => [f(0), f(1), f(2)]
export const add = (a: V3, b: V3) => vec((i) => round(a[i] + b[i]))
export const sub = (a: V3, b: V3) => vec((i) => round(a[i] - b[i]))
export const transform = (part: Transform): Transform => ({
  pos: [...part.pos],
  rot: [...part.rot],
  scale: [...part.scale],
})
export function node(name: string, parent: string | null = null, options: Partial<Part> = {}): Part {
  return {
    id: uid(),
    name,
    parent,
    kind: 'group',
    pos: zero(),
    rot: zero(),
    scale: one(),
    hidden: false,
    locked: false,
    center: zero(),
    size: [4, 4, 4],
    inflate: 0,
    color: '#a6cbfc',
    faces: {},
    ...options,
  }
}
export function camera(): CameraState {
  return {
    kind: 'perspective',
    fov: 33,
    roll: 0,
    yaw: 25,
    pitch: 14,
    zoom: 100,
    x: 0,
    y: 0,
    lens: 0,
    frame: '自由',
  }
}
export function world(): World {
  return {
    sky: 'sky',
    top: '#a3cfff',
    bottom: '#f6faff',
    grid: true,
    shadow: true,
    clouds: true,
    intensity: 108,
    ambient: 100,
    azimuth: -37,
    altitude: 50,
    lightColor: '#fff6ea',
  }
}
export function emptyClip(name = '动作 1'): Clip {
  return { id: uid(), name, duration: 2, tracks: {} }
}
export function newIdentity(): ProjectIdentity {
  return { projectId: uid(), createdAt: new Date().toISOString() }
}
export function blank(): Project {
  return {
    v: 1,
    identity: newIdentity(),
    relief: true,
    name: '未命名作品',
    parts: [],
    textures: [],
    camera: camera(),
    world: world(),
    clips: [emptyClip()],
    pose: '',
    slim: false,
  }
}
export function boxUV(id: string, u: number, v: number, [w, h, d]: V3, mirror = false): FaceMap {
  const r = (x: number, y: number, a: number, b: number): Surface => ({
    texture: id,
    uv: [u + x, v + y, u + x + a, v + y + b],
  })
  const m: FaceMap = {
    east: r(d + w, d, d, h),
    west: r(0, d, d, h),
    up: r(d, 0, w, d),
    down: r(d + w, d, w, -d),
    south: r(d, d, w, h),
    north: r(d + w + d, d, w, h),
  }
  if (mirror) {
    ;[m.east, m.west] = [m.west, m.east]
    for (const f of Object.values(m)) {
      const [a, b, c, e] = f.uv
      f.uv = [c, b, a, e]
    }
  }
  return m
}
export const roles = ['head', 'body', 'ra', 'la', 'rl', 'll'] as const
export const titles = ['头部', '身体', '右臂', '左臂', '右腿', '左腿']
export const skinOf = (project: Project) => project.textures.find((t) => t.id === 'skin')
export function skinParts(slim = false, old = false, opaqueHat = false) {
  const arm = slim ? 3 : 4
  const root = node('玩家模型', null, { role: 'player', id: 'player' })
  const list = [root]
  const make = (
    i: number,
    pos: V3,
    size: V3,
    center: V3,
    u: number,
    v: number,
    o: number,
    p: number,
    mirror = false,
  ) => {
    const role = roles[i]
    const pivot = node(titles[i], root.id, { id: role, pos, role })
    list.push(pivot)
    list.push(
      node(titles[i] + '内层', role, {
        id: role + '-base',
        kind: 'cube',
        size,
        center,
        faces: boxUV('skin', u, v, size, mirror),
        role: role + '-base',
        color: '#ffffff',
      }),
    )
    if (i === 0 ? !opaqueHat : !old)
      list.push(
        node(titles[i] + '外层', role, {
          id: role + '-outer',
          kind: 'cube',
          size: [...size],
          center: [...center],
          faces: boxUV('skin', o, p, size),
          inflate: i === 0 ? 0.5 : 0.25,
          role: role + '-outer',
          color: '#ffffff',
        }),
      )
  }
  make(0, [0, 24, 0], [8, 8, 8], [0, 4, 0], 0, 0, 32, 0)
  make(1, [0, 12, 0], [8, 12, 4], [0, 6, 0], 16, 16, 16, 32)
  make(2, [-4 - arm / 2, 22, 0], [arm, 12, 4], [0, -4, 0], 40, 16, 40, 32)
  make(3, [4 + arm / 2, 22, 0], [arm, 12, 4], [0, -4, 0], old ? 40 : 32, old ? 16 : 48, 48, 48, old)
  make(4, [-2, 12, 0], [4, 12, 4], [0, -6, 0], 0, 16, 0, 32)
  make(5, [2, 12, 0], [4, 12, 4], [0, -6, 0], old ? 0 : 16, old ? 16 : 48, 0, 48, old)
  return list
}
export const presets = [
  {
    name: '挥手',
    angles: [
      [0, 5, -9],
      [0, 0, 0],
      [-143, -11, 36],
      [-21, 4, 22],
      [-6, 7, -6],
      [34, 3, 12],
    ],
    head: 1.28,
  },
  {
    name: '站立',
    angles: [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, -4],
      [0, 0, 4],
      [0, 0, -2],
      [0, 0, 2],
    ],
    head: 1,
  },
  {
    name: '奔跑',
    angles: [
      [4, 15, -3],
      [12, -12, 0],
      [-61, 7, -15],
      [52, 8, 13],
      [51, 3, -4],
      [-48, 5, 6],
    ],
    head: 1.07,
  },
  {
    name: '坐姿',
    angles: [
      [6, 14, -8],
      [0, 0, 0],
      [-29, 0, -12],
      [-22, 0, 15],
      [-86, -9, 0],
      [-87, 9, 0],
    ],
    head: 1.25,
  },
  {
    name: '比心',
    angles: [
      [4, 20, 14],
      [1, 0, 0],
      [-68, -22, 29],
      [-68, 22, -29],
      [7, -9, -5],
      [-7, 2, 5],
    ],
    head: 1.32,
  },
  {
    name: '跳跃',
    angles: [
      [-5, 18, -10],
      [0, 0, 5],
      [-155, 0, 39],
      [-155, 0, -39],
      [-36, 3, -22],
      [36, 1, 14],
    ],
    head: 1.35,
  },
  {
    name: '思考',
    angles: [
      [13, 9, -10],
      [2, 0, -3],
      [-137, 13, 16],
      [-1, 0, 8],
      [2, 0, -4],
      [-8, 0, 9],
    ],
    head: 1.22,
  },
  {
    name: '飞行',
    angles: [
      [-46, 8, -8],
      [0, 0, 0],
      [39, 0, -18],
      [-148, 0, 12],
      [25, 0, -9],
      [16, 0, 12],
    ],
    head: 1.15,
  },
] as const
export function pose(project: Project, index: number) {
  const preset = presets[index]
  const restore = project.parts.some((n) => n.linked)
  const original = restore ? skinParts(project.slim) : []
  if (project.photo) {
    project.photo.onlyHead = false
    project.photo.preset = -1
  }
  for (const [i, role] of roles.entries()) {
    const part = project.parts.find((n) => n.role === role)
    if (!part) continue
    if (part.linked) {
      part.pos = [...original.find((n) => n.role === role)!.pos]
      part.scale = one()
      delete part.linked
    }
    delete part.bend
    part.rot = [...preset.angles[i]]
    if (role === 'head') part.scale = [preset.head, preset.head, preset.head]
  }
  const player = project.parts.find((n) => n.role === 'player')
  if (player) player.rot = index === 7 ? [48, 0, 6] : [0, 0, 0]
  project.pose = preset.name
}
export function example(src: string, slim = false) {
  const p = blank()
  p.name = '晴空物语'
  p.textures = [{ id: 'skin', name: '示例皮肤.png', w: 64, h: 64, src }]
  p.parts = skinParts(slim)
  p.slim = slim
  pose(p, 0)
  return p
}
export function descendants(list: Part[], id: string) {
  const ids = new Set([id])
  for (let i = 0; i < list.length; i++) {
    const count = ids.size
    for (const p of list) if (p.parent && ids.has(p.parent)) ids.add(p.id)
    if (count === ids.size) break
  }
  return ids
}
