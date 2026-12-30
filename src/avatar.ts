import { sceneryIDs } from './sceneGraph.ts'
import { Box3, Euler, Matrix4, Mesh, Quaternion, Vector3 } from 'three'
import { camera, clamp, roles, round, zero } from './project.ts'
import type { Project, V3 } from './project.ts'
import { defaults, patterns, readPose, setView, writePose } from './mccag/index.js'
import type { Rig } from './mccag/index.js'
import names from './mccag/names.json' with { type: 'json' }
import { editStyle, getStyle, getFace, newFace, newStyle } from './styleData.ts'
import type { Stage } from './stage.ts'

export const avatarNames = names.viewNames
export const poseBanks = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8],
  [9, 10, 11, 12, 13, 14],
  [15, 16, 17, 18, 19, 20],
  [21, 22, 23],
]
export const looks = [
  ['晴空贴纸', 6, 1, 12, 1, 1, '#92c7ff', '#edf7ff', -1],
  ['樱花信纸', 21, 8, 9, 2, 7, '#ffbdd6', '#ffe9ec', 1],
  ['星月徽章', 1, 3, 10, 1, 1, '#313682', '#8b8ff3', 3],
  ['薄荷方糖', 17, 2, 14, 4, 1, '#76e3d1', '#d3ffec', -2],
  ['漫画冲刺', 10, 0, 14, 6, 9, '#fe9840', '#ffcd68', -3],
  ['像素爱心', 20, 4, 9, 5, 6, '#ff90b8', '#ffdcec', -2],
  ['光影侧颜', 22, 7, 0, 0, 4, '#273152', '#ff9667', -2],
  ['雪国明信片', 18, 2, 10, 3, 3, '#9eb8ff', '#cdeeff', 6],
  ['复古相册', 5, 9, 6, 0, 4, '#fecc7e', '#d77d78', 11],
  ['糖果派对', 16, 1, 14, 7, 6, '#afa8fe', '#ffe8f9', -3],
  ['夜间剪影', 23, 2, 5, 1, 5, '#1a224c', '#635cae', -2],
  ['草原冒险', 13, 0, 10, 0, 1, '#b8eee2', '#f3ffe2', 0],
] as const
export const angles = [
  ['正面', 0, 0, 0, 'full'],
  ['左侧脸', -36, 9, 0, 'half'],
  ['右侧脸', 36, 7, 0, 'half'],
  ['低角度', 23, -18, 0, 'full'],
  ['俯拍', -25, 35, 0, 'half'],
  ['特写', -12, 5, -6, 'face'],
  ['动态斜角', 33, 14, 15, 'full'],
  ['背面', 168, 7, 0, 'full'],
] as const
export type Crop = 'full' | 'half' | 'face'
export function hasPlayer(p: Project) {
  return p.parts.some((n) => n.role === 'player') && p.parts.some((n) => n.role === 'head')
}
const rad = Math.PI / 180
function rotation(v: number[]) {
  return new Quaternion().setFromEuler(new Euler(v[0] * rad, v[1] * rad, v[2] * rad, 'ZYX'))
}
const euler = (q: Quaternion) => {
  const e = new Euler().setFromQuaternion(q, 'ZYX')
  return [round(e.x / rad), round(e.y / rad), round(e.z / rad)] as V3
}
const reflect = (a: number[]): V3 => [-a[0], a[1], -a[2]]
export function mountRig(p: Project, o: Rig, prefix = '', slim = p.slim) {
  const byId = new Map(p.parts.map((n) => [n.id, n]))
  const body = o.bodyScale / 100,
    torso = rotation(reflect(o.body))
  const root = byId.get(prefix + 'player')
  if (root && !root.locked && !prefix) root.rot = zero()
  for (const role of roles) {
    const n = byId.get(prefix + role)
    if (!n || n.locked) continue
    const scale = o[`${role}Scale`] / 100
    const side = role[0] === 'l' ? 1 : -1,
      arm = role[1] === 'a'
    const upper = arm || role === 'head'
    const offset: V3 = arm
      ? [side * (4 * body + (slim ? 1.5 : 2) * scale), 10 * body, 0]
      : [0, 12 * body, 0]
    const v = new Vector3(...offset).applyQuaternion(torso)
    n.pos = upper
      ? [round(v.x), round(v.y + 12), round(v.z)]
      : [role === 'body' ? 0 : round(side * body * 2), 12, 0]
    n.scale = [scale, scale, scale]
    n.linked = true
    if (role !== 'head' && role !== 'body') n.bend = clamp(o[role][3], 0, 155)
    const local = reflect(o[role])
    n.rot = upper ? euler(torso.clone().multiply(rotation(local))) : local
  }
}
export function applyRig(p: Project, o: Rig, index = -1) {
  mountRig(p, o)
  delete p.still
  p.pose = avatarNames[index] ?? '自定义姿势'
  p.camera = {
    ...camera(),
    frame: '1:1',
    kind: 'ortho',
    yaw: clamp(-o.model[1], -180, 180),
    pitch: clamp(-o.model[0], -89, 89),
    roll: clamp(o.model[2], -180, 180),
  }
  const f = editStyle(p)
  f.preset = index
  f.onlyHead = o.onlyHead
  p.world.grid = false
  return o.onlyHead ? 'face' : o.portrait ? 'half' : 'full'
}
export function presetRig(index: number) {
  const o = defaults('rig')
  setView(o, index)
  return o
}
export function changePose(p: Project, index: number, withView = false) {
  const rig = presetRig(index)
  if (withView) return applyRig(p, rig, index)
  const root = p.parts.find((n) => n.role === 'player')
  if (root?.locked) throw Error('请先解锁角色')
  const rotation = root?.rot
  mountRig(p, rig)
  if (root && rotation) root.rot = rotation
  delete p.still
  p.pose = avatarNames[index]
  editStyle(p).preset = index
  return 'full' as const
}
export function posterFields(p: Project) {
  const { caption, subtitle, captionSize, captionColor, captionX, captionY, banner, bannerColor } =
    getStyle(p)
  return { caption, subtitle, captionSize, captionColor, captionX, captionY, banner, bannerColor }
}
export function applyLook(p: Project, index: number, styleOnly = false): Crop {
  const [, view, shape, outlineWidth, ornament, filter, top, bottom, bg] = looks[index]
  const { quality } = getStyle(p)
  p.photo = {
    ...newStyle(),
    ...posterFields(p),
    onlyHead: styleOnly && getStyle(p).onlyHead,
    shape,
    outlineWidth,
    ornament,
    filter,
    border: shape ? 13 : 0,
    maskSize: shape ? 95 : 100,
    quality,
  }
  Object.assign(p.world, {
    top,
    bottom,
    angle: 0,
    bgX: 0,
    bgY: 0,
    bgScale: 100,
    scenery: Math.max(bg, 0),
    grid: false,
    ground: false,
    sky: bg >= 0 ? 'pixels' : bg === -1 ? 'sky' : bg === -3 ? 'rays' : 'radial',
  })
  if (index === 2 || index === 10) {
    p.photo.glow = 38
    p.photo.vignette = 45
  }
  if (styleOnly || !hasPlayer(p)) return 'full'
  return changePose(p, view, true)
}
export function anglePose(p: Project, index: number): Crop {
  const [, yaw, pitch, roll, crop] = angles[index]
  Object.assign(p.camera, { yaw, pitch, roll, x: 0, y: 0 })
  return p.photo?.onlyHead ? 'face' : hasPlayer(p) ? crop : 'full'
}

// Project the corners of each visible mesh onto the camera plane. Hidden armor, empty
// transparent space and editor helpers must never participate in a composition.
export function autoFrame(stage: Stage, p: Project, crop: Crop = 'full', fill = 0.86) {
  const c = p.camera
  const [w, h] = c.frame === '自由' ? [1, 1] : c.frame.split(':').map(Number)
  c.x = c.y = 0
  c.zoom = 100
  stage.fit()
  stage.lens(c, w, h)
  const head = crop !== 'full' ? stage.model.nodes.get('head') : undefined
  const root = head ?? stage.model.root
  const skip = hasPlayer(p) && !head ? sceneryIDs(p) : undefined
  const inv = new Matrix4().makeRotationFromQuaternion(stage.cam.quaternion.clone().invert())
  const box = new Box3(),
    local = new Box3()
  root.traverseVisible((obj) => {
    if (!(obj instanceof Mesh) || obj.userData.decorative || skip?.has(obj.userData.id)) return
    const g = obj.geometry
    if (!g.boundingBox) g.computeBoundingBox()
    if (!g.boundingBox) return
    local.copy(g.boundingBox).applyMatrix4(new Matrix4().multiplyMatrices(inv, obj.matrixWorld))
    box.union(local)
  })
  if (box.isEmpty()) {
    stage.remember(p)
    return
  }
  const point = box.getCenter(new Vector3()),
    size = box.getSize(new Vector3())
  if (head && crop === 'half' && !p.photo?.onlyHead) {
    const height = Math.max(size.y * 1.58, Math.min(size.y * 2.2, stage.span * 0.58))
    point.y = box.max.y - height * 0.47
    size.y = height
    size.x = Math.max(size.x, height * 0.74)
  }
  const radius = Math.max(0.01, Math.max(size.y, (size.x * h) / w) * Math.min(1, w / h))
  const shape = p.photo?.shape ?? 0
  const pad =
    ([1, 0.8, 0.98, 0.75, 0.65, 0.55, 0.57, 0.82, 0.94, 0.84][shape] * (p.photo?.maskSize ?? 100)) / 100
  if (crop === 'full' && p.photo?.banner && p.photo.caption) {
    const position = p.photo.captionY
    if (position > 70 || position < 30) {
      fill *= 0.78
      point.y += radius * (position > 70 ? -0.1 : 0.1)
    }
  }
  stage.center.copy(point.applyQuaternion(stage.cam.quaternion))
  stage.span = Math.max(0.1, (radius * (c.kind === 'perspective' ? 1.055 : 1)) / (fill * 1.34 * pad))
  stage.remember(p)
}

export function rigOf(p: Project): Rig {
  const o = defaults('rig'),
    f = getStyle(p),
    c = p.camera,
    w = p.world
  const torso = rotation(p.parts.find((n) => n.id === 'body')?.rot ?? zero()).invert()
  for (const id of roles) {
    const n = p.parts.find((t) => t.id === id)
    if (!n) continue
    const angles = reflect(
      id === 'head' || id[1] === 'a' ? euler(torso.clone().multiply(rotation(n.rot))) : n.rot,
    )
    if (id === 'head' || id === 'body') o[id] = angles
    else o[id] = [...angles, n.bend ?? 0]
    o[`${id}Scale`] = clamp(round(n.scale[0] * 100), 25, 200)
  }
  const outer = p.parts.find((n) => n.id === 'head-outer')
  Object.assign(o, getFace(p), {
    view: Math.max(0, f.preset),
    portrait: f.preset >= 21,
    model: [-c.pitch, -c.yaw, c.roll],
    onlyHead: f.onlyHead,
    arms: p.slim ? 'slim' : 'wide',
    layer: !outer || outer.hidden ? 'off' : outer.inflate < 0.1 ? 'flat' : 'raised',
    coat: p.parts.some((n) => n.id === 'body-outer' && !n.hidden),
    colors: [w.top, w.bottom],
    shape: w.sky === 'clear' ? 'clear' : f.shape === 1 ? 'circle' : 'square',
    bgStyle:
      w.sky === 'pixels'
        ? 'pattern'
        : w.sky === 'solid'
          ? 'solid'
          : w.sky === 'radial'
            ? 'radial'
            : 'gradient',
    scale: c.zoom,
    dx: c.x,
    dy: c.y,
    ambientColor: w.ambientColor ?? '#ffffff',
    ambient: Math.round(w.ambient * 0.67),
    light: Math.round(w.intensity * 0.46),
    lightColor: w.lightColor,
    sun: w.azimuth,
    elevation: w.altitude,
    floor: w.ground !== false,
    floorColor: w.groundColor ?? '#d7e4ff',
    shadows: w.shadow,
    angle: w.angle ?? 0,
    bgScale: w.bgScale ?? 100,
    pattern: patterns[w.scenery ?? 0],
    voxelLayer: p.relief !== false,
    quality: f.quality,
    outlineWidth: f.outlineWidth,
    outlineColor: f.outlineColor,
    vignette: f.vignette,
    count: w.rays ?? 16,
  })
  for (const n of p.parts)
    if (n.wear) {
      const { slot, choice } = n.wear
      if (slot === 'ra' || slot === 'la') {
        o[`${slot}Item`] = Number(choice)
        o[`${slot}Visible`] = !n.hidden
        o[`${slot}Grip`] = n.wear.grip ?? false
        o[`${slot}ItemScale`] = Math.round(n.scale[0] * 100)
        const [x, y, z] = reflect(n.rot)
        o[`${slot}ItemX`] = x
        o[`${slot}ItemY`] = y
        o[`${slot}ItemZ`] = z
      } else if (['helmet', 'chestplate', 'boots', 'leggings'].includes(slot))
        Reflect.set(o, slot, choice)
    }
  return o
}
export function poseText(p: Project) {
  return writePose(rigOf(p))
}
export function readRig(input: string) {
  try {
    return readPose(input.trim())
  } catch {
    throw Error('请使用 MCCAG 原站导出的 3D 姿势文件或完整离线分享码')
  }
}
export function importLook(p: Project, o: Rig): Crop {
  const crop = applyRig(p, o, o.view)
  p.face = newFace()
  for (const k of Object.keys(p.face)) Reflect.set(p.face, k, Reflect.get(o, k))
  Object.assign(p.world, {
    sky: o.shape === 'clear' ? 'clear' : o.bgStyle === 'pattern' ? 'pixels' : o.bgStyle,
    top: o.colors[0],
    bottom: o.colors.at(-1),
    angle: o.angle,
    bgScale: o.bgScale,
    bgX: 0,
    bgY: 0,
    rays: clamp(o.count, 2, 64),
    scenery: Math.max(0, patterns.indexOf(o.pattern)),
    shadow: o.shadows,
    ambientColor: o.ambientColor,
    groundColor: o.floorColor,
    ground: o.floor,
    ambient: clamp(Math.round(o.ambient / 0.67), 0, 200),
    lightColor: o.lightColor,
    intensity: clamp(Math.round(o.light / 0.46), 0, 250),
    azimuth: o.sun,
    altitude: clamp(o.elevation, 0, 90),
  })
  Object.assign(editStyle(p), {
    shape: o.shape === 'circle' ? 1 : 0,
    outlineWidth: clamp(o.outlineWidth, 0, 50),
    outlineColor: o.outlineColor,
    quality: o.quality,
    vignette: o.vignette,
  })
  p.relief = o.voxelLayer
  setLayer(p, o.layer, o.coat)
  return crop
}
export function setLayer(p: Project, mode: string, coat = true) {
  for (const n of p.parts)
    if (n.role?.endsWith('-outer') && !n.role.includes('_')) {
      n.hidden = mode === 'off' || (!coat && n.role !== 'head-outer')
      n.inflate = mode === 'flat' ? 0.015 : n.role === 'head-outer' ? 0.5 : 0.25
    }
}
