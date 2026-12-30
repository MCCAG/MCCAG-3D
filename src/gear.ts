import { itemName } from './inventory.ts'
import { Euler, Matrix4, Vector3 } from 'three'
import type { Project, Part, V3, FaceMap, Side } from './project.ts'
import { node, roles, round, uid, vec } from './project.ts'
import {
  armorLayers,
  headwear,
  equipment,
  heldItem,
  setArmor,
  setItems,
  firstItem,
  lastItem,
} from './mccag/index.js'
import type { Rig, Slot } from './mccag/index.js'
import names from './mccag/names.json' with { type: 'json' }
import { imageOf } from './mesh.ts'
import { extrude, fromPixels, pixelOptions, removeBranch } from './accessory.ts'
import { slots } from './styleData.ts'
export type Hand = 'ra' | 'la'

let gearAtlas: HTMLImageElement | undefined, handAtlas: HTMLImageElement | undefined
export async function prepareGear(o: Rig) {
  if (!gearAtlas && slots.slice(0, 4).some((key) => o[key as Slot] !== 'none')) {
    gearAtlas = await imageOf('./Equipment.png')
    setArmor(gearAtlas)
  }
  if (!handAtlas && (o.raItem !== 'none' || o.laItem !== 'none')) {
    handAtlas = await imageOf('./Items.png')
    setItems(handAtlas)
  }
}
export const gearName = (choice: string) => names.armorNames[equipment.indexOf(choice)] || '无'
export const worn = (p: Project, slot: string) => p.parts.find((n) => n.wear?.slot === slot)
const sides: Record<Side, string> = {
  south: 'front',
  north: 'back',
  east: 'left',
  west: 'right',
  up: 'top',
  down: 'bottom',
}

// Each slot keeps a tiny independent atlas. Removing a sleeve never deletes another
// garment's texture or the user's own attachments.
function dress(p: Project, slot: Slot, o: Rig) {
  const choice = o[slot]
  if (choice === 'none') return
  const name = gearName(choice)
  const tex = document.createElement('canvas')
  tex.width = 64
  tex.height = 64
  const g = tex.getContext('2d')!
  let row = 0
  const id = uid()
  const garments: Record<Slot, string[]> = {
    helmet: ['head'],
    chestplate: ['body', 'ra', 'la'],
    leggings: ['body', 'rl', 'll'],
    boots: ['rl', 'll'],
  }
  for (const part of garments[slot]) {
    const base = p.parts.find((n) => n.id === part + '-base')
    if (!base) continue
    const layer = armorLayers(part, o)[
      (slot === 'leggings' && part === 'body') || slot === 'boots' ? 1 : 0
    ]
    const hood = slot === 'helmet' ? headwear(choice) : []
    if (!layer && !hood.length) continue
    const wear = { slot, choice }
    if (layer) {
      const faces: FaceMap = {}
      let u = 0
      for (const [key, origin] of Object.entries(sides)) {
        const face = layer.faces[origin]
        const { width: w, height: h } = face
        g.drawImage(face, u, row)
        faces[key as Side] = { texture: id, uv: [u, row, u + w, row + h] }
        u += w
      }
      row += 14
      p.parts.push(
        node(name + ' · ' + base.name.replace('内层', ''), part, {
          kind: 'cube',
          center: [...base.center],
          size: [...base.size],
          inflate: layer.inflate,
          faces,
          wear,
        }),
      )
    }
    if (hood.length) {
      const root = node(name, part, { wear })
      p.parts.push(root)
      for (const [i, bit] of hood.entries()) {
        const rgba = bit.texture.getContext('2d')!.getImageData(0, 0, 1, 1).data
        const color = '#' + [...rgba.slice(0, 3)].map((t) => t.toString(16).padStart(2, '0')).join('')
        const [x, y, z] = bit.offset,
          [a, b, c] = bit.angles
        p.parts.push(
          node(name + ' ' + (i + 1), root.id, {
            kind: 'cube',
            pos: [x, -y, z],
            rot: [-a, b, -c],
            size: [...bit.size],
            color,
          }),
        )
      }
    }
  }
  if (row) p.textures.push({ id, name: name + '-' + slot + '.png', src: tex.toDataURL(), w: 64, h: 64 })
}
function hold(p: Project, hand: Hand, o: Rig) {
  const index = o[`${hand}Item`]
  if (index === 'none') return
  if (!Number.isInteger(index) || index < firstItem || index > lastItem) throw Error('找不到手持物')
  const grip = o[`${hand}Grip`]
  const held = heldItem(index, hand === 'ra' ? -1 : 1, grip, p.slim ? 3 : 4)
  if (!held) throw Error('请重新选择手持物')
  const { origin, image, position } = held
  const stamp = fromPixels(image, (hand === 'ra' ? '右手' : '左手') + ' · ' + itemName(index))
  const { parts, root, texture } = extrude(stamp, {
    ...pixelOptions(9),
    width: Math.max(image.width, image.height),
    depth: 1,
  })
  const invert = ([x, y, z]: V3): V3 => [x, -y, z]
  const start = new Vector3(...invert(position([0, 0, 0])))
  const axis = (v: V3) => new Vector3(...invert(position(v))).sub(start)
  const basis = [axis([1, 0, 0]), axis([0, -1, 0]), axis([0, 0, 1])]
  root.scale = vec((k) => round(basis[k].length()))
  for (const v of basis) v.normalize()
  if (basis[0].clone().cross(basis[1]).dot(basis[2]) < 0) basis[2].negate()
  const e = new Euler().setFromRotationMatrix(
    new Matrix4().makeBasis(basis[0], basis[1], basis[2]),
    'ZYX',
  )
  root.rot = vec((k) => round(([e.x, e.y, e.z][k] * 180) / Math.PI))
  root.pos = start.toArray()
  delete root.mount
  const scale = o[`${hand}ItemScale`] / 100
  const palm = node(stamp.name, hand, {
    pos: [origin[0], -4 - origin[1], origin[2]],
    rot: [-o[`${hand}ItemX`], o[`${hand}ItemY`], -o[`${hand}ItemZ`]],
    scale: [scale, scale, scale],
    wear: { slot: hand, choice: String(index), grip },
    hidden: !o[`${hand}Visible`],
  })
  root.parent = palm.id
  root.name = '握持方向'
  p.parts.push(palm, ...parts)
  p.textures.push(texture)
}
export function changeGear(p: Project, o: Rig, change = slots) {
  for (const n of [...p.parts]) if (n.wear && change.includes(n.wear.slot)) removeBranch(p, n.id)
  for (const slot of change) {
    if (slot === 'ra' || slot === 'la') hold(p, slot, o)
    else dress(p, slot as Slot, o)
  }
}
export function clearGear(p: Project, only = slots) {
  for (const n of [...p.parts]) if (n.wear && only.includes(n.wear.slot)) removeBranch(p, n.id)
}
export function updateHeld(n: Part, key: string, value: number | boolean) {
  if (!n.wear) return
  if (key === 'visible') n.hidden = !value
  else if (key === 'size') n.scale = vec(() => Number(value) / 100)
  else if (['0', '1', '2'].includes(key)) n.rot[Number(key)] = Number(value)
}
export const isBone = (v: string) => roles.some((id) => id === v)
