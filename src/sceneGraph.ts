import { Box3, Mesh, Vector3 } from 'three'
import { round } from './project.ts'
import type { Project, Part } from './project.ts'
import type { Stage } from './stage.ts'
import { find, locked, removeNode } from './actions.ts'

export function sceneryIDs(p: Project, includeProps = true) {
  const roots = p.parts.filter((n) => n.setPiece === 'set' || (includeProps && n.setPiece === 'prop'))
  const ids = new Set(roots.map((n) => n.id))
  if (!ids.size) return ids
  for (let i = 0; i < 64; i++) {
    const last = ids.size
    for (const n of p.parts) if (n.parent && ids.has(n.parent)) ids.add(n.id)
    if (ids.size === last) break
  }
  return ids
}
export const hasSet = (p: Project) => p.parts.some((n) => !!n.setPiece && !n.hidden)
export const setRoot = (p: Project) => p.parts.find((n) => n.setPiece === 'set' && !n.hidden)
export function hideScenery(p: Project) {
  for (const part of p.parts) if (part.setPiece) part.hidden = true
}
export function replaceSet(p: Project, parts: Part[], keep = false) {
  const active = setRoot(p)
  if (active) {
    if (locked(p, active)) throw Error('请先解锁当前布景')
    if (keep) active.hidden = true
    else {
      const textures = new Set(p.parts.flatMap((n) => Object.values(n.faces).map((f) => f.texture)))
      removeNode(p, active.id)
      const used = new Set(p.parts.flatMap((n) => Object.values(n.faces).map((f) => f.texture)))
      p.textures = p.textures.filter((t) => t.id === 'skin' || !textures.has(t.id) || used.has(t.id))
    }
  }
  if (p.parts.length + parts.length > 1024) throw Error('部件数量会超过 1024 个，请先减少其他布景或道具')
  p.parts.push(...parts)
}
export function visibleBox(stage: Stage, id: string) {
  const obj = stage.model.nodes.get(id)
  const box = new Box3()
  if (obj) {
    obj.updateWorldMatrix(true, true)
    obj.traverseVisible((c) => {
      if (c instanceof Mesh) box.expandByObject(c, true)
    })
  }
  return box
}
export function floorObject(stage: Stage, p: Project, id: string, y = 0) {
  const n = find(p, id)
  const obj = stage.model.nodes.get(id)
  if (!n || !obj?.parent || locked(p, n)) return false
  const box = visibleBox(stage, n.id)
  if (box.isEmpty()) return false
  const point = obj.getWorldPosition(new Vector3())
  point.y += y - box.min.y
  n.pos = obj.parent.worldToLocal(point).toArray().map(round) as Part['pos']
  return true
}
export function arrangeRoot(p: Project, id: string) {
  let n = find(p, id)
  while (n?.parent && !n.setPiece) {
    const parent = find(p, n.parent)
    if (!parent || parent.setPiece === 'set') break
    n = parent
  }
  return n
}
export function sceneLayer(p: Project, layer: string, selected = '') {
  if (layer === 'all') return
  if (layer === 'subject') {
    hideScenery(p)
    return
  }
  if (layer === 'set') {
    for (const n of p.parts) if (!n.parent && !n.setPiece) n.hidden = true
    return
  }
  if (layer !== 'part' || !find(p, selected)) throw Error('请先选择要渲染的分组或部件')
  const path = new Set<string>()
  let parent = find(p, selected)
  while (parent) {
    path.add(parent.id)
    parent = find(p, parent.parent)
  }
  for (const n of p.parts) {
    if (path.has(n.id)) n.hidden = false
    else if (!n.parent || (path.has(n.parent) && n.parent !== selected)) n.hidden = true
  }
}
