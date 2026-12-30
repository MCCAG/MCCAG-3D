import { lightSurface } from './lighting.ts'
import { faceBox, shiftFace } from './mccag/index.js'
import type { Studio } from './studio.ts'
import { $ } from './ui.ts'
import { CanvasTexture, NearestFilter, SRGBColorSpace, MeshLambertMaterial, DoubleSide } from 'three'
import type { Model } from './mesh.ts'
import type { FaceSettings } from './styleData.ts'
import { withExpression } from './mccag/index.js'

function cut(src: HTMLCanvasElement, x: number) {
  const dst = document.createElement('canvas')
  const s = src.width / 64
  dst.width = dst.height = 8 * s
  dst.getContext('2d')!.drawImage(src, x * s, 8 * s, 8 * s, 8 * s, 0, 0, 8 * s, 8 * s)
  return dst
}
export class ExpressionLayer {
  key = ''
  restore: (() => void)[] = []
  clear() {
    for (const reset of this.restore) reset()
    this.restore = []
    this.key = ''
  }
  apply(model: Model, face?: FaceSettings) {
    const key =
      face && face.expression !== 'none'
        ? JSON.stringify(face) + String(model.nodes.get('head-outer')?.visible)
        : ''
    if (key === this.key) return
    this.clear()
    const skin = model.tiles.get('skin')?.canvas
    if (!key || !skin || !face) return
    this.key = key
    const base = cut(skin, 8),
      outer = model.nodes.get('head-outer')?.visible ? cut(skin, 40) : null
    const flat = cut(skin, 8)
    if (outer) flat.getContext('2d')!.drawImage(outer, 0, 0)
    const result = withExpression({ base, outer, flat }, face)
    for (const layer of ['base', 'outer'] as const) {
      const cube = model.cubes.get('head-' + layer)
      const pixels = result[layer]
      if (!cube || !pixels || !cube.material[4].visible) continue
      const map = new CanvasTexture(pixels)
      map.magFilter = map.minFilter = NearestFilter
      map.generateMipmaps = false
      map.colorSpace = SRGBColorSpace
      const old = cube.material[4]
      const emission = model.emissive.get(old) ?? 0
      const mat = lightSurface(
        new MeshLambertMaterial({
          map,
          alphaTest: 0.26,
          side: DoubleSide,
          emissive: old.emissive,
          emissiveMap: emission ? map : null,
          emissiveIntensity: emission,
        }),
      )
      if (emission) model.emissive.set(mat, emission)
      mat.userData.expression = true
      const box = cube.geometry,
        groups = box.groups.slice(),
        uv = box.getAttribute('uv')
      const saved = uv.array.slice(32, 40)
      this.restore.push(() => {
        cube.material[4] = old
        box.groups = groups
        uv.array.set(saved, 32)
        uv.needsUpdate = true
        model.emissive.delete(mat)
        mat.dispose()
        map.dispose()
      })
      cube.material[4] = mat
      box.clearGroups()
      for (let i = 0; i < 6; i++) box.addGroup(i * 6, 6, i)
      uv.array.set([0, 1, 1, 1, 0, 0, 1, 0], 32)
      uv.needsUpdate = true
    }
  }
}

export function attachFaceEdit(a: Studio) {
  const preview = $<HTMLCanvasElement>('expressionEdit4')
  const skin = a.stage.model.tiles.get('skin')?.canvas
  const face = a.p.face
  if (!preview || !skin || !face) return
  const g = preview.getContext('2d')!
  const base = cut(skin, 8),
    outer = a.stage.model.nodes.get('head-outer')?.visible ? cut(skin, 40) : null,
    flat = cut(skin, 8)
  if (outer) flat.getContext('2d')!.drawImage(outer, 0, 0)
  const draw = () => {
    const front = withExpression({ base, outer, flat }, face)
    g.clearRect(0, 0, 192, 192)
    g.imageSmoothingEnabled = false
    g.drawImage(front.base, 0, 0, 192, 192)
    if (front.outer) g.drawImage(front.outer, 0, 0, 192, 192)
  }
  preview.onpointerdown = (e) => {
    if (e.button !== 0) return
    const box = faceBox(face)
    a.begin()
    preview.setPointerCapture(e.pointerId)
    preview.onpointermove = (t) => {
      shiftFace(
        face,
        box.x + (t.clientX - e.clientX) / preview.clientWidth,
        box.y + (t.clientY - e.clientY) / preview.clientHeight,
      )
      draw()
      a.invalidate()
    }
    preview.onlostpointercapture = () => {
      preview.onpointermove = null
      a.finish()
      a.props(true)
    }
  }
  draw()
}
