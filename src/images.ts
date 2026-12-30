import { Euler, Vector3 } from 'three'
import { imageOf } from './mesh.ts'
import type { Project, Texture } from './project.ts'
import { add, skinParts, uid, pose, zero } from './project.ts'
import { pngSize } from './storage.ts'

export async function imageFile(file: File, kind: 'skin' | 'texture' | 'background') {
  if (file.size > 16 * 1024 * 1024) throw Error('单张图片请控制在 16 MB 以内')
  if (!file.size) throw Error('文件是空的')
  const url = URL.createObjectURL(file)
  try {
    const head = new Uint8Array(await file.slice(0, 12).arrayBuffer())
    const png = head[0] === 137 && head[1] === 80 && head[2] === 78 && head[3] === 71
    const jpeg = head[0] === 255 && head[1] === 216
    const webp = head[0] === 82 && head[8] === 87 && head[9] === 69
    if (!png && !(kind === 'background' && (jpeg || webp)))
      throw Error(kind === 'background' ? '请使用 PNG、JPG 或 WebP 背景' : '请使用 PNG 贴图')
    const im = await imageOf(url)
    const w = im.width,
      h = im.height
    if (kind === 'skin' && (w < 64 || w > 1024 || w % 64 || (w !== h && w !== 2 * h)))
      throw Error('皮肤须为 64×64、64×32 或等比例高清 PNG，宽度最大 1024')
    if (w > 4096 || h > 4096) throw Error('图片任一边请控制在 4096 像素以内')
    const canvas = document.createElement('canvas')
    const ratio = kind === 'background' ? Math.min(1, 2304 / Math.max(w, h)) : 1
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(im, 0, 0, canvas.width, canvas.height)
    const src = canvas.toDataURL()
    if (src.length > 24 * 1024 * 1024) throw Error('图片太大，请降低分辨率')
    return { src, w, h, ctx }
  } finally {
    URL.revokeObjectURL(url)
  }
}
export async function analyzeSkin(src: string) {
  const { w, h } = pngSize(src)
  const k = w / 64
  if (!Number.isInteger(k) || w > 1024 || !(w === h || w === 2 * h)) throw Error('皮肤尺寸不正确')
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(await imageOf(src), 0, 0)
  const clear = (x: number, y: number, width: number, height: number, opaque = false) => {
    const data = ctx.getImageData(x * k, y * k, width * k, height * k).data
    for (let a = 3; a < data.length; a += 4) if (opaque ? data[a] < 128 : data[a] > 20) return false
    return true
  }
  const old = w !== h
  if (clear(8, 8, 8, 8) && clear(40, 8, 8, 8)) throw Error('找不到皮肤正面，请检查 PNG 布局')
  return {
    slim:
      !old &&
      (clear(54, 20, 2, 12) || clear(46, 52, 2, 12) || (clear(50, 16, 2, 4) && clear(42, 48, 2, 4))),
    old,
    opaqueHat: old && clear(32, 0, 32, 16, true),
  }
}
export function applySkin(
  p: Project,
  src: string,
  name: string,
  traits: { slim: boolean; old: boolean; opaqueHat: boolean },
) {
  const texture: Texture = { id: 'skin', name: name.slice(0, 110), w: 64, h: traits.old ? 32 : 64, src }
  const old = p.textures.findIndex((t) => t.id === 'skin')
  if (old < 0) p.textures.unshift(texture)
  else p.textures[old] = texture
  const switchWidth = p.slim !== traits.slim
  p.slim = traits.slim
  const parts = skinParts(traits.slim, traits.old, traits.opaqueHat)
  const player = p.parts.find((n) => n.role === 'player')
  if (!player) {
    p.parts.unshift(...parts)
    pose(p, 0)
  } else {
    for (const part of parts) {
      const found = p.parts.find((n) => n.role === part.role)
      if (found) {
        if (found.kind === 'cube') {
          found.faces = part.faces
          if (part.id.startsWith('ra-') || part.id.startsWith('la-')) found.size[0] = part.size[0]
        } else if (switchWidth && (found.id === 'ra' || found.id === 'la')) {
          const [x, y, z] = found.linked ? (p.parts.find((n) => n.id === 'body')?.rot ?? zero()) : zero()
          const rad = Math.PI / 180
          // Only compensate the change of shoulder width. Keep offsets, poses and keyed rotations.
          const delta = new Vector3(
            (found.id === 'ra' ? -1 : 1) * (traits.slim ? -0.5 : 0.5) * found.scale[0],
            0,
            0,
          )
            .applyEuler(new Euler(x * rad, y * rad, z * rad, 'ZYX'))
            .toArray()
          found.pos = add(found.pos, delta)
          for (const clip of p.clips)
            for (const key of clip.tracks[found.id] ?? []) key.pos = add(key.pos, delta)
        }
      } else p.parts.push(part)
    }
    for (const n of p.parts)
      if (n.wear?.slot === 'chestplate' && (n.parent === 'la' || n.parent === 'ra'))
        n.size[0] = traits.slim ? 3 : 4
    const lost = p.parts.filter(
      (n) => n.role?.endsWith('-outer') && !n.role.includes('_') && !parts.some((t) => t.id === n.id),
    )
    p.parts = p.parts.filter((n) => !lost.includes(n))
    for (const clip of p.clips) for (const n of lost) delete clip.tracks[n.id]
  }
}
export function blankTexture(name: string, width: number, height: number, color?: string): Texture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  if (color) {
    ctx.fillStyle = color
    ctx.fillRect(0, 0, width, height)
  }
  return { id: uid(), name, w: width, h: height, src: canvas.toDataURL() }
}
