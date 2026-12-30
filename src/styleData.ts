import type { Project } from './project.ts'
import { expressions } from './mccag/index.js'

export const shapes = [
  '方形',
  '圆形',
  '圆角',
  '六边形',
  '爱心',
  '星形',
  '菱形',
  '拱门',
  '邮票',
  '像素框',
]
export const filters = ['原色', '清透', '暖阳', '冷调', '胶片', '黑白', '糖果', '柔光', '暮色', '高反差']
export const ornaments = ['无', '星光', '樱花', '雪花', '泡泡', '爱心', '漫画线', '彩纸']
export const scenery = [
  '草原',
  '落樱',
  '晴空',
  '星夜',
  '沙漠',
  '群山',
  '初雪',
  '村庄',
  '下界',
  '末地',
  '丛林',
  '木屋',
]
export const styleFields = {
  preset: [-1, 80],
  shape: [0, shapes.length - 1],
  maskSize: [45, 100],
  maskX: [-40, 40],
  maskY: [-40, 40],
  rounding: [0, 50],
  border: [0, 55],
  outlineWidth: [0, 50],
  glow: [0, 70],
  filter: [0, filters.length - 1],
  brightness: [30, 180],
  contrast: [30, 180],
  saturation: [0, 220],
  vignette: [0, 100],
  ornament: [0, ornaments.length - 1],
  density: [0, 100],
  captionSize: [2, 18],
  captionX: [0, 100],
  captionY: [5, 97],
  banner: [0, 4],
  layout: [0, 4],
  quality: [0, 2],
} as const
export function newStyle() {
  return {
    preset: -1,
    shape: 0,
    maskSize: 100,
    maskX: 0,
    maskY: 0,
    rounding: 20,
    border: 0,
    borderColor: '#ffffff',
    outlineWidth: 0,
    outlineColor: '#ffffff',
    glow: 0,
    glowColor: '#9ad7ff',
    filter: 0,
    brightness: 100,
    contrast: 100,
    saturation: 100,
    vignette: 0,
    ornament: 0,
    density: 45,
    onlyHead: false,
    caption: '',
    subtitle: '',
    captionSize: 7,
    captionColor: '#ffffff',
    captionX: 50,
    captionY: 85,
    banner: 0,
    bannerColor: '#233d71',
    layout: 0,
    quality: 1,
  }
}
export type PhotoSettings = ReturnType<typeof newStyle>
export const getStyle = (p: Project) => p.photo ?? newStyle()
export const editStyle = (p: Project) => (p.photo ??= newStyle())
export function newFace() {
  return {
    expression: 'none',
    faceX: 0,
    faceY: 0,
    faceScale: 100,
    faceCover: true,
    faceManual: false,
    faceColor: '#ffe1c4',
    browColor: '',
    pupilColor: '',
    scleraColor: '',
  }
}
export type FaceSettings = ReturnType<typeof newFace>
export const getFace = (p: Project) => p.face ?? newFace()
export const editFace = (p: Project) => (p.face ??= newFace())
export const mounts = [
  '头顶',
  '面部',
  '背部',
  '左手',
  '右手',
  '胸前',
  '腰间',
  '左肩',
  '右肩',
  '独立模型',
]
export const slots = ['helmet', 'chestplate', 'leggings', 'boots', 'ra', 'la']
const hex = (color: unknown) => typeof color === 'string' && /^#[\da-f]{6}$/i.test(color)
function valid(v: unknown, min: number, max: number) {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
}
function validateShape(obj: object, base: object, checkField: (key: string, value: unknown) => boolean) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false
  return (
    Object.keys(obj).every((key) => Object.hasOwn(base, key)) &&
    Object.entries(base).every(([k, x]) => {
      const v = Reflect.get(obj, k)
      return typeof v === typeof x && (typeof v === 'boolean' || checkField(k, v))
    })
  )
}
export function validStyles(p: Project) {
  const f = p.photo,
    face = p.face,
    w = p.world
  if (
    f !== undefined &&
    !validateShape(f, newStyle(), (k, v) => {
      if (k === 'caption' || k === 'subtitle') return typeof v === 'string' && v.length <= 90
      if (k.endsWith('Color')) return hex(v)
      const [min, max] = styleFields[k as keyof typeof styleFields]
      return (
        valid(v, min, max) &&
        (!['preset', 'shape', 'ornament', 'filter', 'layout', 'banner', 'quality'].includes(k) ||
          Number.isInteger(v))
      )
    })
  )
    return false
  if (
    face !== undefined &&
    !validateShape(face, newFace(), (k, v) => {
      if (k === 'expression') return expressions.includes(String(v))
      if (k.endsWith('Color')) return hex(v) || (k !== 'faceColor' && v === '')
      return k === 'faceScale' ? valid(v, 55, 125) : valid(v, -100, 100)
    })
  )
    return false
  if (!w) return false
  for (const k of ['ambientColor', 'groundColor'] as const)
    if (w[k] !== undefined && !hex(w[k])) return false
  for (const [k, low, high] of [
    ['angle', -360, 360],
    ['bgScale', 25, 400],
    ['bgX', -100, 100],
    ['bgY', -100, 100],
    ['rays', 2, 64],
    ['scenery', 0, scenery.length - 1],
  ] as const)
    if (w[k] !== undefined && !valid(w[k], low, high)) return false
  return (
    (w.ground === undefined || typeof w.ground === 'boolean') &&
    (w.scenery === undefined || Number.isInteger(w.scenery))
  )
}
