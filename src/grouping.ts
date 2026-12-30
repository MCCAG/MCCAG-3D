import { node, round, sub, vec, zero } from './project.ts'
import { find, locked, reparent } from './actions.ts'
import type { Project } from './project.ts'

// Keep parent and child selections from applying a transform twice.
export function selectionRoots(p: Project, ids: Iterable<string>) {
  const chosen = new Set(ids)
  const roots: string[] = []
  for (const id of chosen) {
    const n = find(p, id)
    if (!n) continue
    let ancestor = n.parent
    while (ancestor && !chosen.has(ancestor)) ancestor = find(p, ancestor)?.parent || null
    if (!ancestor) roots.push(id)
  }
  return roots
}
export function groupParts(p: Project, ids: string[]) {
  if (p.parts.length >= 1024) throw Error('部件数量达到上限')
  const selected = selectionRoots(p, ids).map((id) => find(p, id)!)
  if (!selected.length) throw Error('请选择要组合的部件')
  if (selected.some((n) => locked(p, n))) throw Error('请先解锁要组合的部件')
  const parent = selected[0].parent
  if (selected.some((n) => n.parent !== parent)) {
    if (selected.some((n) => p.clips.some((clip) => clip.tracks[n.id]?.length)))
      throw Error('带动画的部件请先放到同一分组')
  }
  const common = selected.every((n) => n.parent === parent)
  const pos = common
    ? vec((i) => round(selected.reduce((sum, n) => sum + n.pos[i], 0) / selected.length))
    : zero()
  const group = node(
    '组合 ' + (p.parts.filter((n) => n.kind === 'group' && !n.role).length + 1),
    common ? parent : null,
    { pos },
  )
  p.parts.splice(p.parts.indexOf(selected[0]), 0, group)
  for (const n of selected) {
    if (common) {
      n.pos = sub(n.pos, pos)
      n.parent = group.id
      for (const clip of p.clips) for (const k of clip.tracks[n.id] || []) k.pos = sub(k.pos, pos)
    } else reparent(p, n.id, group.id)
  }
  return group.id
}
export function ungroup(p: Project, id: string) {
  const group = find(p, id)
  if (group?.kind !== 'group' || group.role) throw Error('只可解散自行添加的分组')
  if (locked(p, group)) throw Error('请先解锁分组')
  const children = p.parts.filter((n) => n.parent === id)
  const tracks = p.clips.some(
    (c) => c.tracks[id]?.length || children.some((n) => c.tracks[n.id]?.length),
  )
  if (
    (tracks && !group.rot.every((t) => t === 0)) ||
    (tracks && !group.scale.every((t) => t === 1)) ||
    p.clips.some((c) => c.tracks[id]?.length)
  )
    throw Error('此分组包含动画变换，请在解除分组前移除相关关键帧')
  for (const n of children) {
    reparent(p, n.id, group.parent)
    if (tracks)
      for (const clip of p.clips)
        for (const k of clip.tracks[n.id] || []) k.pos = vec((i) => round(k.pos[i] + group.pos[i]))
  }
  for (const clip of p.clips) delete clip.tracks[id]
  p.parts = p.parts.filter((n) => n.id !== id)
  return children[0]?.id || group.parent || p.parts[0]?.id || ''
}
