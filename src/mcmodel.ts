import { toLocal } from './accessory.ts'
import { blank, sub, uid, transform } from './project.ts'
import type { Part, Project, Texture, FaceMap, Clip } from './project.ts'
import { checkProject, fileLimit } from './storage.ts'
import {
  credit,
  encodeFile,
  headerFor,
  readHeader,
  sourceOf,
  uniqueSources,
  validAuthor,
} from './provenance.ts'
import { selectionRoots } from './grouping.ts'
import { samplePart } from './actions.ts'

export type ModelData = Pick<Project, 'parts' | 'textures' | 'pose' | 'slim' | 'relief'>
export type Sample = { clip: Clip; time: number }

// Copy only model fields. No scene, file-system paths, timeline or unused textures.
function copyPart(n: Part, frame?: Sample): Part {
  const { id, name, parent, kind, hidden, locked, center, size, inflate, color, role, origins } = n
  const faces: FaceMap = {}
  for (const [key, f] of Object.entries(n.faces)) {
    if (!f) continue
    const { uv, texture, off, rotation } = f
    faces[key as keyof FaceMap] = {
      uv: [...uv],
      ...(texture ? { texture } : {}),
      ...(off !== undefined ? { off } : {}),
      ...(rotation !== undefined ? { rotation } : {}),
    }
  }
  return {
    id,
    name,
    parent,
    kind,
    hidden,
    locked,
    center: [...center],
    size: [...size],
    inflate,
    color,
    faces,
    ...(role ? { role } : {}),
    ...(n.figure ? { figure: true } : {}),
    ...(n.setPiece ? { setPiece: n.setPiece } : {}),
    ...(n.primitive ? { primitive: { kind: n.primitive.kind, segments: n.primitive.segments } } : {}),
    ...(n.lamp
      ? {
          lamp: {
            color: n.lamp.color,
            power: n.lamp.power,
            distance: n.lamp.distance,
            ...(n.lamp.kind ? { kind: n.lamp.kind } : {}),
            ...(n.lamp.width !== undefined ? { width: n.lamp.width } : {}),
            ...(n.lamp.height !== undefined ? { height: n.lamp.height } : {}),
            ...(n.lamp.angle !== undefined ? { angle: n.lamp.angle } : {}),
            ...(n.lamp.softness !== undefined ? { softness: n.lamp.softness } : {}),
          },
        }
      : {}),
    ...(n.emissionColor ? { emissionColor: n.emissionColor } : {}),
    ...(n.emission !== undefined ? { emission: n.emission } : {}),
    ...(n.mount !== undefined ? { mount: n.mount } : {}),
    ...(n.bend !== undefined ? { bend: n.bend } : {}),
    ...(n.linked !== undefined ? { linked: n.linked } : {}),
    ...(n.wear
      ? { wear: { slot: n.wear.slot, choice: n.wear.choice, ...(n.wear.grip ? { grip: true } : {}) } }
      : {}),
    ...(origins?.length ? { origins: uniqueSources(origins) } : {}),
    ...(frame ? samplePart(n, frame.clip, frame.time) : transform(n)),
  }
}
function usedTextures(parts: Part[], all: Texture[]) {
  const used = new Set(parts.flatMap((n) => Object.values(n.faces).map((f) => f.texture)))
  return all.filter((t) => used.has(t.id)).map(({ id, name, w, h, src }) => ({ id, name, w, h, src }))
}
// Each instance owns its nodes and textures, even when mounting the same file twice.
function makeInstance(parts: Part[], textures: Texture[]) {
  const ids = new Map(parts.map((n) => [n.id, uid()]))
  const tex = new Map(textures.map((t) => [t.id, uid()]))
  for (const n of parts) {
    n.id = ids.get(n.id)!
    n.parent = n.parent ? ids.get(n.parent)! : null
    delete n.role
    for (const f of Object.values(n.faces)) if (f.texture) f.texture = tex.get(f.texture)!
  }
  for (const t of textures) t.id = tex.get(t.id)!
}

export function modelData(p: Project, selection?: string[], frame?: Sample): ModelData {
  const byId = new Map(p.parts.map((n) => [n.id, n]))
  const roots = selection
    ? selectionRoots(p, selection).map((id) => byId.get(id)!)
    : p.parts.filter((n) => !n.parent)
  if (!roots.length) throw Error('请先选择一个模型或分组')
  const ids = new Set(roots.map((n) => n.id))
  const selected = (n: Part) => {
    let parent: Part | undefined = n
    while (parent) {
      if (ids.has(parent.id)) return true
      parent = parent.parent ? byId.get(parent.parent) : undefined
    }
    return false
  }
  const parts = p.parts.filter(selected).map((n) => copyPart(n, frame))
  if (selection) {
    const same = roots.every((n) => n.parent === roots[0].parent)
    // Siblings stay in parent space. Different branches retain just the transforms
    // connecting them, without copying the geometry of unselected siblings.
    const helpers = new Map<string, Part>()
    for (const root of parts.filter((n) => ids.has(n.id))) {
      let parent = root.parent ? byId.get(root.parent) : undefined
      if (same) {
        if (root.mount !== undefined && root.parent) toLocal(root, root.mount)
        else if (parent?.role === 'head') root.pos = sub(root.pos, [0, 8, 0])
        root.parent = null
      }
      while (parent) {
        if (same && parent.origins?.length)
          root.origins = uniqueSources([...(root.origins ?? []), ...parent.origins])
        if (!same && !helpers.has(parent.id)) {
          const anchor = copyPart(parent, frame)
          anchor.kind = 'group'
          anchor.faces = {}
          delete anchor.role
          helpers.set(parent.id, anchor)
        }
        parent = parent.parent ? byId.get(parent.parent) : undefined
      }
    }
    parts.unshift(...[...helpers.values()].reverse())
  }
  const textures = usedTextures(parts, p.textures)
  const player = parts.some((n) => n.role === 'player')
  if (!player && (selection || parts.some((n) => n.role) || textures.some((t) => t.id === 'skin')))
    makeInstance(parts, textures)
  return {
    parts,
    textures,
    pose: player && !frame ? p.pose : '',
    slim: player && p.slim,
    relief: p.relief ?? true,
  }
}
export function modelJSON(p: Project, data: ModelData, name = p.name, author = p.identity.author) {
  if (!validAuthor(author ?? '')) throw Error('请检查署名，最多 64 个字符')
  if (!name.trim() || name.trim().length > 160) throw Error('请输入模型名称')
  const { parts, textures, pose, slim, relief } = data
  if (!parts.some((n) => n.kind === 'cube')) throw Error('没有可保存的模型部件')
  checkProject({ ...blank(), name, parts, textures, pose, slim, relief })
  const identity = { modelId: uid(), sourceProjectId: p.identity.projectId, ...credit(author) }
  const header = headerFor('mcmodel', name.trim(), identity, parts)
  return encodeFile(header, { pose, slim, relief, parts, textures }, fileLimit)
}
export function readModel(data: unknown, append = false): Project {
  const header = readHeader(data)
  if (header?.format !== 'mcmodel') throw Error('请选择 .mcmodel 模型文件')
  const { parts, textures, pose, slim, relief } = data as ModelData
  const p = checkProject({ ...blank(), name: header.name, parts, textures, pose, slim, relief })
  if (!p.parts.some((n) => n.kind === 'cube')) throw Error('模型中没有可用的部件')
  p.parts = p.parts.map((n) => copyPart(n))
  p.textures = usedTextures(p.parts, p.textures)
  const source = {
    ...sourceOf(header.name, header.identity),
    savedAt: header.savedAt,
    version: header.generator.version,
  }
  for (const n of p.parts) {
    if (!n.parent) n.origins = uniqueSources([source, ...(n.origins ?? [])])
  }
  if (append) makeInstance(p.parts, p.textures)
  return p
}
