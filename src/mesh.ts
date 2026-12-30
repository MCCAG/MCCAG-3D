import { lightSurface, makeLamp } from './lighting.ts'
import type { LocalLight } from './lighting.ts'
import { shapeGeometry, shapeUV } from './shapes.ts'
import type { BufferGeometry } from 'three'
import { ExpressionLayer } from './faceLayer.ts'
import { limbType, articulated, updateBends } from './joints.ts'
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshLambertMaterial,
  NearestFilter,
  SRGBColorSpace,
} from 'three'
import { relief } from './relief.ts'
import { faces, vec } from './project.ts'
import type { Part, Project, Texture, Transform, V3 } from './project.ts'
export const rad = Math.PI / 180
export async function imageOf(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}
export class PaintSurface {
  meta: Texture
  canvas = document.createElement('canvas')
  ctx = this.canvas.getContext('2d', { willReadFrequently: true })!
  texture = new CanvasTexture(this.canvas)
  constructor(meta: Texture, image: HTMLImageElement) {
    this.meta = { ...meta }
    this.canvas.width = image.width
    this.canvas.height = image.height
    this.ctx.drawImage(image, 0, 0)
    this.texture.colorSpace = SRGBColorSpace
    this.texture.magFilter = this.texture.minFilter = NearestFilter
    this.texture.generateMipmaps = false
    this.texture.needsUpdate = true
  }
}
export function place(group: Group, t: Transform) {
  group.position.set(...t.pos)
  group.rotation.set(t.rot[0] * rad, t.rot[1] * rad, t.rot[2] * rad, 'ZYX')
  group.scale.set(...t.scale)
}
export function setUV(box: BufferGeometry, n: Part, tiles: Map<string, PaintSurface>) {
  if (!(box instanceof BoxGeometry)) {
    const uv = box.getAttribute('uv'),
      base = (box.userData.originUV ??= uv.clone())
    const tx = tiles.get(n.faces.south?.texture || '')
    if (!tx) return
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = shapeUV(base.getX(i), base.getY(i), n)
      uv.setXY(i, u / tx.meta.w, 1 - v / tx.meta.h)
    }
    uv.needsUpdate = true
    return
  }
  if (box.parameters.heightSegments > 1) {
    const flat = new BoxGeometry()
    setUV(flat, n, tiles)
    const bent = articulated(flat, [1, 1, 1])
    const uv = box.getAttribute('uv')
    uv.array.set(bent.getAttribute('uv').array)
    uv.needsUpdate = true
    flat.dispose()
    bent.dispose()
    return
  }
  const uv = box.getAttribute('uv')
  faces.forEach((side, i) => {
    const f = n.faces[side]
    if (!f) return
    const tx = tiles.get(f.texture || '')
    const w = tx?.meta.w || 1,
      h = tx?.meta.h || 1
    const [x0, y0, x1, y1] = f.uv
    const points = [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ]
    const r = Math.round((f.rotation || 0) / 90)
    ;[0, 1, 3, 2].forEach((j, k) => {
      const [x, y] = points[(j + 4 - r) % 4]
      uv.setXY(i * 4 + k, x / w, 1 - y / h)
    })
  })
  uv.needsUpdate = true
}
export class Model {
  root = new Group()
  nodes = new Map<string, Group>()
  tiles = new Map<string, PaintSurface>()
  cubes = new Map<string, Mesh<BufferGeometry, MeshLambertMaterial[]>>()
  lamps = new Map<string, LocalLight>()
  emissive = new Map<MeshLambertMaterial, number>()
  materials = new Map<string, MeshLambertMaterial>()
  walls: Mesh[] = []
  overlay = new ExpressionLayer()
  expression(face?: Project['face']) {
    this.overlay.apply(this, face)
  }
  headOnly(parts: Part[]) {
    if (!this.nodes.has('head')) return
    for (const n of parts)
      if ((n.parent === 'player' && n.id !== 'head') || (!n.parent && n.id !== 'player')) {
        const group = this.nodes.get(n.id)
        if (group) group.visible = false
      }
  }
  reliefEnabled = true
  generation = 0
  beforeRebuild?: () => void
  async load(project: Project) {
    const generation = ++this.generation
    const loaded = await Promise.all(
      project.textures.map(async (t) => {
        const cached = this.tiles.get(t.id)
        if (cached?.meta.src === t.src && cached.meta.w === t.w && cached.meta.h === t.h) return cached
        return new PaintSurface(t, await imageOf(t.src))
      }),
    )
    if (generation !== this.generation) return false
    for (const tile of this.tiles.values()) if (!loaded.includes(tile)) tile.texture.dispose()
    this.tiles = new Map(loaded.map((t) => [t.meta.id, t]))
    this.reliefEnabled = project.relief !== false
    this.build(project.parts)
    return true
  }
  material(color: string, id?: string, hidden = false, emission = 0, tint?: string) {
    const tile = this.tiles.get(id || '')
    const key =
      (hidden ? 'hidden' : tile ? 'map:' + id : color) +
      (emission ? '~' + emission + color + (tint || '') : '')
    let mat = this.materials.get(key)
    if (!mat) {
      mat = new MeshLambertMaterial({
        map: tile?.texture || null,
        color: tile ? '#ffffff' : new Color(color),
        emissive: emission ? new Color(tint ?? (tile ? '#ffffff' : color)) : 0x000000,
        emissiveMap: emission && tile ? tile.texture : null,
        emissiveIntensity: emission / 100,
        alphaTest: 0.26,
        visible: !hidden,
        side: DoubleSide,
      })
      lightSurface(mat)
      if (emission) this.emissive.set(mat, emission / 100)
      this.materials.set(key, mat)
    }
    return mat
  }
  // A lighting slider only changes surface properties. Keep the geometry,
  // skin relief and animation skeleton intact for the duration of a drag.
  updateEmission(parts: Part[]) {
    for (const n of parts) {
      const mesh = this.cubes.get(n.id)
      if (!mesh) continue
      mesh.material = faces.map((side) =>
        this.material(n.color, n.faces[side]?.texture, n.faces[side]?.off, n.emission, n.emissionColor),
      )
      for (const wall of mesh.children)
        if (wall instanceof Mesh && wall.userData.decorative)
          wall.material = this.material(n.color, 'skin', false, n.emission, n.emissionColor)
    }
    const live = new Set(
      [...this.cubes.values(), ...this.walls].flatMap((mesh) =>
        Array.isArray(mesh.material) ? mesh.material : [mesh.material],
      ),
    )
    for (const [key, mat] of this.materials) {
      if (!live.has(mat)) {
        this.materials.delete(key)
        this.emissive.delete(mat)
        mat.dispose()
      }
    }
  }
  build(parts: Part[]) {
    this.beforeRebuild?.()
    this.overlay.clear()
    const joints = new Set(parts.filter((n) => limbType(n)).map((n) => n.id))
    for (const wall of this.walls) wall.geometry.dispose()
    this.walls = []
    const skin = this.tiles.get('skin')
    const alpha =
      this.reliefEnabled && skin
        ? skin.ctx.getImageData(0, 0, skin.canvas.width, skin.canvas.height).data
        : undefined
    for (const mat of this.materials.values()) mat.dispose()
    for (const obj of this.cubes.values()) obj.geometry.dispose()
    this.root.clear()
    this.materials.clear()
    this.lamps.clear()
    this.emissive.clear()
    this.nodes.clear()
    this.cubes.clear()
    let lamps = 0
    for (const n of parts) {
      const group = new Group()
      this.nodes.set(n.id, group)
      group.userData.id = n.id
      group.name = n.name
      group.visible = !n.hidden
      place(group, n)
      if (n.lamp && lamps++ < 8) {
        const light = makeLamp(n.lamp)
        group.add(light)
        this.lamps.set(n.id, light)
      }
      if (n.kind === 'cube') {
        const size: V3 = vec((i) => Math.max(0.001, n.size[i] + n.inflate * 2))
        const box = n.primitive ? shapeGeometry(n) : new BoxGeometry(...size)
        setUV(box, n, this.tiles)
        const materials = faces.map((s) =>
          this.material(n.color, n.faces[s]?.texture, n.faces[s]?.off, n.emission, n.emissionColor),
        )
        const jointed =
          box instanceof BoxGeometry &&
          joints.has(n.parent || '') &&
          !!(n.role || n.wear) &&
          n.size[1] >= 6
        if (!n.primitive && !jointed && materials.every((m) => m === materials[0])) {
          box.clearGroups()
          box.addGroup(0, 36, 0)
        }
        const mesh = new Mesh(jointed ? articulated(box, size) : box, materials)
        mesh.userData.jointed = jointed
        this.cubes.set(n.id, mesh)
        mesh.userData.id = n.id
        mesh.position.set(...n.center)
        mesh.castShadow = mesh.receiveShadow = true
        group.add(mesh)
        if (box instanceof BoxGeometry && skin && alpha && n.role?.endsWith('-outer') && n.inflate > 0) {
          const geometry = relief(n, box, skin, alpha)
          if (geometry) {
            const wall = new Mesh(
              geometry,
              this.material(n.color, 'skin', false, n.emission, n.emissionColor),
            )
            wall.userData.decorative = true
            wall.castShadow = wall.receiveShadow = true
            this.walls.push(wall)
            mesh.add(wall)
          }
        }
        if (jointed) box.dispose()
      }
    }
    for (const n of parts) (this.nodes.get(n.parent || '') || this.root).add(this.nodes.get(n.id)!)
    updateBends(parts, this.cubes, this.nodes)
    this.root.updateMatrixWorld(true)
  }
  refresh(parts: Part[]) {
    for (const n of parts) {
      const group = this.nodes.get(n.id)
      if (!group) continue
      place(group, n)
      group.visible = !n.hidden
    }
    updateBends(parts, this.cubes, this.nodes)
    this.root.updateMatrixWorld(true)
  }
}
