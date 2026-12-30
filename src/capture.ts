import { applyLight, lenses } from './photoPresets.ts'
import { editStyle } from './styleData.ts'
import { camera, pose } from './project.ts'
import { hideScenery } from './sceneGraph.ts'
import { Stage } from './stage.ts'
import { samplePart } from './actions.ts'
import { place } from './mesh.ts'
import { updateBends } from './joints.ts'
import type { Project, Clip } from './project.ts'
import { anglePose, applyLook, autoFrame, changePose } from './avatar.ts'
import { patternTile, patterns } from './mccag/index.js'

// All non-editor renders share a single queued WebGL context, never the live editing scene.
let surface: Stage | undefined
let queue: Promise<unknown> = Promise.resolve()
export const tick = () => new Promise<void>((r) => setTimeout(r, 0))
export const canvas = () => document.createElement('canvas')
export function capture<T>(job: (stage: Stage) => Promise<T>): Promise<T> {
  const result = queue.then(() => job((surface ??= new Stage(canvas()))))
  queue = result.catch(() => undefined)
  return result
}
export function syncScene(stage: Stage, p: Project, clip?: Clip, t = 0) {
  const model = stage.model
  if (clip) {
    for (const n of p.parts) {
      const obj = model.nodes.get(n.id)
      if (!obj) continue
      obj.visible = !n.hidden
      place(obj, samplePart(n, clip, t))
    }
    updateBends(p.parts, model.cubes, model.nodes)
    model.root.updateMatrixWorld(true)
  } else model.refresh(p.parts)
  if (p.photo?.onlyHead) model.headOnly(p.parts)
}
export function still(stage: Stage, p: Project) {
  syncScene(
    stage,
    p,
    p.clips.find((c) => c.id === p.still?.id),
    p.still?.time,
  )
}
export function setupThumb(stage: Stage, initial: Project, type: string, index: number) {
  const p = structuredClone(initial)
  if (type === 'pose') {
    p.camera = camera()
    p.photo = undefined
    delete p.still
    for (const n of p.parts) if (!n.parent && n.id !== 'player') n.hidden = true
    p.world.sky = 'clear'
    p.world.shadow = false
    pose(p, index)
    still(stage, p)
    autoFrame(stage, p, 'full', 0.8)
  } else if (type === 'view' || type === 'look' || type === 'angle') {
    const crop =
      type === 'view'
        ? changePose(p, index, true)
        : type === 'look'
          ? applyLook(p, index)
          : anglePose(p, index)
    if (type === 'view') {
      hideScenery(p)
      for (const n of p.parts) if (n.role === 'guest_player') n.hidden = true
      p.photo = {
        ...p.photo!,
        shape: 0,
        maskSize: 100,
        maskX: 0,
        maskY: 0,
        outlineWidth: 0,
        filter: 0,
        ornament: 0,
        border: 0,
        glow: 0,
        caption: '',
        subtitle: '',
      }
      p.world.sky = 'clear'
      p.world.shadow = false
    }
    still(stage, p)
    autoFrame(stage, p, crop)
  } else {
    if (type === 'light') applyLight(p.world, index)
    if (type === 'filter' || type === 'ornament') editStyle(p)[type] = index
    if (type === 'posterStyle') {
      const f = editStyle(p)
      f.banner = index
      f.captionY = index === 4 ? 18 : 85
      f.caption ||= p.name.slice(0, 60)
    }
    if (type === 'lens') {
      const { kind, lens, fov } = lenses[index]
      Object.assign(p.camera, { kind, lens, fov })
    }
    if (p.framing) stage.useFraming(p.framing)
    still(stage, p)
  }
  return p
}
let thumbKey = '',
  images: string[] = []
const cache = new Map<string, string>()
export function queueThumbs(p: Project, root: HTMLElement) {
  for (const el of root.querySelectorAll<HTMLImageElement>('img[data-land]'))
    el.src = patternTile(patterns[Number(el.dataset.land)]).toDataURL()
  const all = [...root.querySelectorAll<HTMLImageElement>('img[data-sample]')]
  if (!all.length) return
  const key = JSON.stringify([
    p.parts,
    p.face,
    p.camera,
    p.photo,
    { ...p.world, background: undefined },
    p.slim,
    p.relief,
    p.still,
    p.framing,
    p.name,
  ])
  const refs = p.textures.map((t) => t.src).concat(p.world.background ?? '')
  if (thumbKey !== key || images.length !== refs.length || refs.some((v, i) => images[i] !== v)) {
    cache.clear()
    thumbKey = key
    images = refs
  }
  const pending = all.filter((el) => {
    const k = el.dataset.sample!
    if (!cache.has(k)) return true
    el.src = cache.get(k)!
    return false
  })
  if (!pending.length) return
  const raw = structuredClone(p)
  void capture(async (stage) => {
    if (!pending[0].isConnected) return
    await stage.load(raw)
    const dest = canvas()
    for (const img of pending) {
      if (!img.isConnected || key !== thumbKey) return
      const k = img.dataset.sample!
      const [type, value] = k.split(':')
      const sample = setupThumb(stage, raw, type, Number(value))
      const [u, v] =
        ['look', 'pose', 'view'].includes(type) || sample.camera.frame === '自由'
          ? [1, 1]
          : sample.camera.frame.split(':').map(Number)
      stage.draw(sample, 176 * Math.min(1, u / v), 176 * Math.min(1, v / u), false, dest)
      img.src = dest.toDataURL()
      cache.set(k, img.src)
      await tick()
    }
  }).catch(() => {
    for (const e of pending) if (!e.src) e.hidden = true
  })
}
