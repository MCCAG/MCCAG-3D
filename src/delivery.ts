import { hideScenery } from './sceneGraph.ts'
import { zipSync } from 'three/examples/jsm/libs/fflate.module.js'
import { GIFEncoder, quantize, applyPalette } from './vendor/gifenc.js'
import { canvas, still, syncScene, tick } from './capture.ts'
import { hasMotion, sampleCamera } from './cameraMotion.ts'
import { drawSheet } from './sheet.ts'
import { autoFrame, hasPlayer } from './avatar.ts'
import { maskPath } from './frameArt.ts'
import { editStyle } from './styleData.ts'
import { waveClip } from './actions.ts'
import type { Clip, Project, CameraView } from './project.ts'
import { clamp } from './project.ts'
import { snapshot, safeName } from './storage.ts'
import { labels, sizes } from './deliveryData.ts'
import type { Product, Recipe } from './deliveryData.ts'
import type { Stage } from './stage.ts'
import { png } from './output.ts'

export type FrameOverride = { adjust: number; x: number; y: number }
export const neutral = (): FrameOverride => ({ adjust: 100, x: 0, y: 0 })
export function motion(p: Project, r: Recipe) {
  const clip = p.clips[r.clip] ?? p.clips[0]
  if (r.animation === 0 && hasMotion(clip)) return { clip, mode: 0 }
  if (r.animation !== 2 && hasPlayer(p)) return { clip: waveClip(p), mode: 1 }
  const orbit: Clip = { id: 'orbit', name: '环绕展示', duration: 2.5, tracks: {} }
  return { clip: orbit, mode: 2 }
}
export function dimensions4(p: Project, r: Recipe, type: Product, preview = 0, freeRatio = 1) {
  const long = preview || sizes[type][r.draft ? 0 : r.scale]
  if (type === 'sheet') return [long, Math.round(long * 0.4)] as const
  if (type !== 'gif') return [long, long] as const
  const { mode, clip } = motion(p, r)
  const frame = mode === 0 ? (clip.camera?.base.camera.frame ?? p.camera.frame) : '1:1'
  const [w, h] = frame === '自由' ? [freeRatio, 1] : frame.split(':').map(Number)
  return [Math.round(long * Math.min(1, w / h)), Math.round(long * Math.min(1, h / w))] as const
}
function background(p: Project, r: Recipe) {
  if (!r.sky) return
  const world = p.world
  const choices = ['sky', 'sky', 'pixels', 'pixels', 'gradient', 'solid', 'clear'] as const
  const [top, bottom] =
    r.sky === 4 ? ['#96eadc', '#eeffdb'] : r.sky === 5 ? ['#ffffff', '#ffffff'] : ['#a3cfff', '#f6faff']
  Object.assign(world, {
    sky: choices[r.sky],
    scenery: r.sky === 2 ? 3 : 1,
    top,
    bottom,
    bgX: 0,
    bgY: 0,
    bgScale: 100,
    angle: 0,
    clouds: true,
  })
}
export function branding(c: HTMLCanvasElement, r: Recipe, type: Product, photo?: Project['photo']) {
  if (type === 'full' && !r.draft) return
  const label = [r.draft ? '看稿' : '', r.signature.trim()].filter(Boolean).join(' · ')
  if (!label) return
  const g = c.getContext('2d')!,
    w = c.width,
    h = c.height
  const u = Math.min(w, h)
  g.save()
  const mask =
    type === 'avatar' && photo && (photo.shape || photo.maskSize !== 100 || photo.maskX || photo.maskY)
      ? photo
      : undefined
  if (mask) g.clip(maskPath(mask, w, h))
  g.fillStyle = 'white'
  g.font = 'bold ' + u * 0.034 + 'px "Microsoft YaHei",sans-serif'
  g.textBaseline = 'middle'
  if (r.draft) {
    g.textAlign = 'center'
    g.translate(w / 2, h / 2)
    g.rotate(-0.37)
    g.globalAlpha = 0.5
    g.shadowColor = '#111b34'
    g.shadowBlur = u * 0.009
    for (let y = -2; y <= 2; y++)
      for (let x = -2; x <= 2; x++) g.fillText(label || '看稿', x * w * 0.41, y * h * 0.245, w * 0.32)
  } else {
    g.textAlign = 'right'
    g.shadowBlur = u * 0.01
    g.shadowColor = '#0b173c'
    if (mask) {
      const narrow = [3, 4, 5, 6].includes(mask.shape)
      const d = mask.maskSize / 100
      const midX = w * (0.5 + mask.maskX / 100)
      const bottom = h * (0.5 + mask.maskY / 100 + (narrow ? 0.22 : 0.36) * d)
      g.textAlign = 'center'
      g.fillText(label, midX, bottom, w * (narrow ? 0.34 : 0.55) * d)
    } else g.fillText(label, w * 0.964, h * 0.945, w * 0.68)
  }
  g.restore()
}
export function outputName(root: string, type: Product, r: Recipe, player = true) {
  const label = type === 'avatar' && !player ? '全景' : labels[type]
  const suffix = type === 'gif' ? '.gif' : '.png'
  const clean = safeName(root).slice(0, 45)
  const tag = r.tag.trim() ? safeName(r.tag.trim()) + '-' : ''
  const file = r.naming === 0 ? clean + '-' + label : r.naming === 1 ? label + '-' + clean : label
  return tag + file + (r.draft ? '-看稿' : '') + suffix
}
export function uniqueFolder(raw: string, used: Set<string>) {
  let root = safeName(safeName(raw).normalize('NFC').slice(0, 50))
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(root)) root = '_' + root
  let name = root
  for (let n = 2; used.has(name.toLowerCase()); n++) name = root + '-' + n
  used.add(name.toLowerCase())
  return name
}

function override(view: CameraView, setting: FrameOverride) {
  view.camera.zoom = clamp((view.camera.zoom * setting.adjust) / 100, 20, 300)
  view.camera.x += setting.x
  view.camera.y += setting.y
}
export function prepareProduct(
  stage: Stage,
  source: Project,
  r: Recipe,
  type: Product,
  setting = neutral(),
) {
  const p = snapshot(source)
  if (source.framing) stage.useFraming(source.framing)
  background(p, r)
  p.world.grid = false
  if (type === 'full' || type === 'sheet' || type === 'gif') {
    delete p.photo
    p.world.ground = false
    if (type === 'full') p.world.sky = 'clear'
    if (hasPlayer(p) && (type === 'full' || type === 'sheet')) hideScenery(p)
  }
  if (type === 'avatar') {
    if (r.round) {
      const f = editStyle(p)
      f.shape = 1
      f.maskSize = 100
      f.maskX = 0
      f.maskY = 0
    }
    if (r.frame === 'head' && hasPlayer(p)) editStyle(p).onlyHead = true
    p.world.ground = false
  }
  const animate = type === 'gif' ? motion(p, r) : undefined
  if (!animate || animate.mode > 0) p.camera.frame = '1:1'
  if (animate) syncScene(stage, p, animate.clip)
  else still(stage, p)
  if (type !== 'sheet' && !(type === 'avatar' && r.frame === 'photo') && animate?.mode !== 0) {
    if (type === 'avatar' && hasPlayer(p)) {
      p.camera.lens = 0
      p.camera.kind = 'ortho'
      autoFrame(stage, p, 'face', 0.8)
    } else {
      const orbit = animate?.mode === 2
      if (orbit) {
        stage.fit()
        const size = stage.bounds().getSize(stage.center.clone())
        stage.span = Math.max(Math.hypot(size.x, size.z), size.y, 1)
        p.camera.zoom = 90
        p.camera.x = p.camera.y = 0
        p.camera.lens = 0
        p.camera.kind = 'ortho'
        p.camera.pitch = 11
        stage.remember(p)
      } else autoFrame(stage, p, 'full', animate?.mode === 1 ? 0.76 : 0.86)
    }
  }
  const view = { camera: p.camera, framing: stage.framing() }
  override(view, setting)
  const original = p.camera.yaw
  const duration = animate?.clip.duration ?? 0
  return {
    p,
    duration,
    draw: (output: HTMLCanvasElement, w: number, h: number, t = 0) => {
      if (type === 'sheet') {
        const temp = snapshot(p)
        drawSheet({ stage, syncModel: () => still(stage, p) }, temp, w, h, true, output)
      } else if (animate) {
        const { clip, mode } = animate
        syncScene(stage, p, clip, t)
        const current = clip.camera ? sampleCamera(clip.camera, t) : view
        if (clip.camera) override(current, setting)
        if (mode === 2) current.camera.yaw = original + (360 * t) / duration
        stage.draw(
          { ...p, camera: current.camera },
          w,
          h,
          false,
          output,
          current.framing,
          clip.camera?.base.framing,
        )
      } else stage.draw(p, w, h, false, output, view.framing)
      branding(output, r, type, p.photo)
    },
  }
}
export interface JobControl {
  stop: () => boolean
  progress: (i: number, total: number) => void
}
export async function productBlob(
  stage: Stage,
  p: Project,
  r: Recipe,
  type: Product,
  setting: FrameOverride,
  control: JobControl,
  freeRatio = 1,
) {
  const target = prepareProduct(stage, p, r, type, setting)
  const output = canvas()
  const [w, h] = dimensions4(p, r, type, 0, freeRatio)
  if (Math.max(w, h) > stage.renderer.capabilities.maxTextureSize)
    throw Error('设备不支持此分辨率，请调低一档')
  if (type !== 'gif') {
    target.draw(output, w, h)
    const blob = await png(output)
    control.progress(1, 1)
    return blob
  }
  const duration = target.duration
  const count = Math.max(1, Math.ceil(duration * r.fps))
  if (count > 360) throw Error('动图超过 360 帧，请降低帧率、缩短片段或切换到环绕展示')
  const stream = GIFEncoder()
  const alpha = target.p.world.sky === 'clear'
  const g = output.getContext('2d', { willReadFrequently: true })!
  for (let i = 0; i < count; i++) {
    if (control.stop()) return
    target.draw(output, w, h, (duration * i) / count)
    const data = g.getImageData(0, 0, w, h).data
    const palette = quantize(data, alpha ? 255 : 256),
      indexed = applyPalette(data, palette)
    if (alpha) {
      palette.unshift([0, 0, 0])
      for (let j = 0; j < indexed.length; j++) indexed[j] = data[4 * j + 3] < 94 ? 0 : indexed[j] + 1
    }
    const unit = (duration * 100) / count
    const delay = Math.max(20, (Math.round((i + 1) * unit) - Math.round(i * unit)) * 10)
    stream.writeFrame(indexed, w, h, {
      palette,
      delay,
      repeat: 0,
      transparent: alpha,
      transparentIndex: 0,
      dispose: 2,
    })
    control.progress(i + 1, count)
    await tick()
  }
  stream.finish()
  return new Blob([stream.bytes()], { type: 'image/gif' })
}

export interface Download {
  path: string
  blob: Blob
}
export async function zipGroup(files: Download[]) {
  const entries: Record<string, Uint8Array> = Object.create(null)
  for (const file of files) {
    if (
      !file.path ||
      file.path.split('/').some((x) => !x || x === '.' || x === '..') ||
      file.path.includes('\\') ||
      file.path.includes(':') ||
      file.path in entries
    )
      throw Error('请检查交付文件名')
    entries[file.path] = new Uint8Array(await file.blob.arrayBuffer())
  }
  return new Blob([zipSync(entries, { level: 0 }).slice().buffer], { type: 'application/zip' })
}
export function splitPacks(files: Download[], max = 48 * 1024 * 1024) {
  let bytes = 0
  const result: Download[][] = []
  for (const f of files) {
    if (!result.length || bytes + f.blob.size > max) {
      result.push([])
      bytes = 0
    }
    result.at(-1)!.push(f)
    bytes += f.blob.size
  }
  return result
}
