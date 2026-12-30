import { removeBranch } from './accessory.ts'
import { sceneryIDs } from './sceneGraph.ts'
import { applySkin, analyzeSkin, imageFile } from './images.ts'
import { example, skinOf, transform, uid, camera, world } from './project.ts'
import type { Project, Framing, CameraView, OutputSettings, World } from './project.ts'
import { checkProject, snapshot } from './storage.ts'
import { hasPlayer, rigOf } from './avatar.ts'
import { clearGear, changeGear, prepareGear } from './gear.ts'
import type { Recipe } from './deliveryData.ts'
import { deliveryDefaults } from './deliveryData.ts'

// Rebuild nested records as well as the outer project so imported extensions can't
// accidentally carry over client names or embedded images to a shared template.
function clean<T extends object>(base: T, source: T, optional: (keyof T)[] = []) {
  const list = [...(Object.keys(base) as (keyof T)[]), ...optional]
  for (const key of list) if (source[key] !== undefined) base[key] = source[key]
  return base
}
const framing = ({ center, span, floor }: Framing): Framing => ({ center: [...center], span, floor })
const view = (v: CameraView) => ({ camera: clean(camera(), v.camera), framing: framing(v.framing) })
const output = ({ format, size, fps, alpha, stand }: OutputSettings) => ({
  format,
  size,
  fps,
  alpha,
  stand,
})
const optional: (keyof World)[] = [
  'angle',
  'bgScale',
  'bgX',
  'bgY',
  'scenery',
  'rays',
  'ambientColor',
  'groundColor',
  'ground',
  'lighting',
]
export interface AssetChoice {
  background: boolean
  accessories: boolean
  credits: boolean
  sets?: boolean
}
export function reusable(
  source: Project,
  defaultSkin: string,
  name: string,
  keep: AssetChoice,
  r?: Recipe,
) {
  if (!hasPlayer(source) || !skinOf(source)) throw Error('换肤模板需要标准玩家骨骼，请先导入皮肤')
  const p = example(defaultSkin, source.slim)
  p.name = name.trim().slice(0, 72) || '新模板'
  p.pose = ''
  p.camera = clean(camera(), source.camera)
  p.world = clean(world(), source.world, keep.background ? [...optional, 'background'] : optional)
  if (!keep.background) {
    delete p.world.background
    if (p.world.sky === 'image') p.world.sky = 'gradient'
  }
  if (source.photo) {
    p.photo = { ...source.photo }
    if (!keep.credits) {
      p.photo.caption = ''
      p.photo.subtitle = ''
    }
  }
  if (source.face) p.face = { ...source.face }
  p.relief = source.relief
  p.delivery = structuredClone(r ?? source.delivery ?? deliveryDefaults())
  if (!keep.credits) {
    p.delivery.signature = ''
    p.delivery.tag = ''
  }
  if (source.framing) p.framing = framing(source.framing)
  if (source.render) p.render = { ...source.render }
  if (source.output) p.output = output(source.output)
  p.shots = source.shots?.map((shot, i) => ({ ...view(shot), name: '机位 ' + (i + 1) }))
  for (const item of p.parts) {
    const n = source.parts.find((t) => t.id === item.id && t.role === item.role)
    if (!n) {
      item.hidden = true
      continue
    }
    Object.assign(item, transform(n), { hidden: n.hidden, bend: n.bend, linked: n.linked })
    if (item.kind === 'cube') {
      item.inflate = n.inflate
      if (n.emission !== undefined) item.emission = n.emission
      if (n.emissionColor) item.emissionColor = n.emissionColor
    }
  }
  const allowed = new Set(p.parts.map((n) => n.id))
  if (keep.accessories || keep.sets) {
    const ids = sceneryIDs(source)
    for (const n of source.parts) if (n.lamp) ids.add(n.id)
    const linked = source.parts.filter(
      (n) => !n.role && !n.figure && (ids.has(n.id) ? keep.sets : keep.accessories),
    )
    for (let i = 0; i < 64; i++) {
      const length = allowed.size
      for (const n of linked) if (!n.parent || allowed.has(n.parent)) allowed.add(n.id)
      if (length === allowed.size) break
    }
    const parts = structuredClone(linked.filter((n) => allowed.has(n.id)))
    const needed = new Set<string>()
    for (const n of parts) {
      for (const face of Object.values(n.faces))
        if (face.texture && face.texture !== 'skin') needed.add(face.texture)
    }
    p.parts.push(...parts)
    p.textures.push(...source.textures.filter((t) => needed.has(t.id)).map((t) => ({ ...t })))
  }
  p.clips = source.clips.map((clip, i) => {
    const tracks = Object.fromEntries(
      Object.entries(clip.tracks)
        .filter(([key]) => allowed.has(key))
        .map(([key, keys]) => [key, keys.map((k) => ({ ...transform(k), time: k.time, ease: k.ease }))]),
    )
    return {
      id: uid(),
      name: '动作 ' + (i + 1),
      duration: clip.duration,
      tracks,
      ...(clip.camera
        ? {
            camera: {
              base: view(clip.camera.base),
              keys: clip.camera.keys.map((k) => ({ ...view(k), time: k.time, ease: k.ease })),
            },
          }
        : {}),
      ...(clip.video
        ? {
            video: {
              fps: clip.video.fps,
              quality: clip.video.quality,
              format: clip.video.format,
              resolution: clip.video.resolution,
            },
          }
        : {}),
      ...(clip.output ? { output: output(clip.output) } : {}),
    }
  })
  const still = source.still
  if (still) {
    const idx = source.clips.findIndex((c) => c.id === still.id)
    if (idx >= 0)
      p.still = {
        id: p.clips[idx].id,
        time: still.time,
        ...(still.returnTo ? { returnTo: view(still.returnTo) } : {}),
      }
  }
  return checkProject(p)
}
export interface Character {
  src: string
  name: string
  slim: boolean
  old: boolean
  opaqueHat: boolean
}
export async function readCharacter(file: File): Promise<Character> {
  const { src } = await imageFile(file, 'skin')
  return { src, name: file.name, ...(await analyzeSkin(src)) }
}
export function dressCharacter(template: Project, skin: Character) {
  const p = snapshot(template)
  applySkin(p, skin.src, skin.name, skin)
  p.name = skin.name.replace(/\.png$/i, '').slice(0, 80)
  return checkProject(p)
}
export async function defaultWear(source: Project, p: Project) {
  if (!source.parts.some((n) => n.wear)) return
  const options = rigOf(source)
  await prepareGear(options)
  clearGear(p)
  changeGear(p, options)
  checkProject(p)
}

export function batchCharacter(template: Project, skin: Character, keepGroup = false, keepText = false) {
  const p = dressCharacter(template, skin)
  if (!keepGroup)
    for (const n of p.parts) if (n.role === 'guest_player' || n.figure) removeBranch(p, n.id)
  if (!keepText && p.photo) {
    p.photo.caption = ''
    p.photo.subtitle = ''
    p.photo.banner = 0
  }
  return p
}
