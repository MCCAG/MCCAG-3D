import { validVideo } from './videoData.ts'
import { validRender, validRatio } from './renderData.ts'
import { validRecipe } from './deliveryData.ts'
import { validStyles, mounts, slots } from './styleData.ts'
import type { Project, CameraState, Framing } from './project.ts'
import { uid, faces, newIdentity, exportSizes, frameRates, shapeNames, lampNames } from './project.ts'
import { credit, encodeFile, headerFor, readHeader, validIdentity, validOrigins } from './provenance.ts'
import type { Workspace } from './session.ts'
export const fileLimit = 32 * 1024 * 1024
export function safeName(title: string) {
  return (
    title
      .trim()
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
      .replace(/[. ]+$/, '')
      .slice(0, 72) || 'MCCAG-3D'
  )
}
export function saveFile(data: Blob | string, filename: string, mime = 'application/json') {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
export function parseData(text: string) {
  if (text.length > fileLimit || new Blob([text]).size > fileLimit)
    throw Error('文件超过 32 MB，请先压缩贴图')
  try {
    return JSON.parse(text.replace(/^\uFEFF/, '')) as unknown
  } catch {
    throw Error('无法读取 JSON，请重新导出未压缩的工程文件')
  }
}
export function pngSize(src: string) {
  if (!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(src) || src.length > fileLimit)
    throw Error('贴图需要为嵌入的 PNG')
  const header = atob(src.slice(22, 54))
  const bytes = Uint8Array.from(header, (c) => c.charCodeAt(0))
  if (bytes.length !== 24 || header.slice(1, 4) !== 'PNG' || header.slice(12, 16) !== 'IHDR')
    throw Error('PNG 头部数据无效')
  const data = new DataView(bytes.buffer)
  const w = data.getUint32(16),
    h = data.getUint32(20)
  if (!w || !h || w > 4096 || h > 4096) throw Error('贴图边长需要在 1 到 4096 像素内')
  return { w, h }
}
export function checkProject(value: unknown): Project {
  function check(valid: unknown, field = '文件'): asserts valid {
    if (!valid) throw Error('无法读取工程，请检查' + field)
  }
  const meta = readHeader(value)
  if (meta && meta.format !== 'mccag3d') throw Error('请将 .mcmodel 作为模型打开')
  const p = value as Project
  const id = (v: string) =>
    typeof v === 'string' && /^[A-Za-z0-9_-]{1,95}$/.test(v) && !(v in Object.prototype)
  const label = (v: string) => typeof v === 'string' && v.length <= 160
  const num = (x: number, min = -100000, max = 100000) => Number.isFinite(x) && x >= min && x <= max
  const vector = (v: number[], n = 3, min = -100000, max = 100000) =>
    Array.isArray(v) && v.length === n && v.every((x) => num(x, min, max))
  const hex = (s: string) => typeof s === 'string' && /^#[a-f0-9]{6}$/i.test(s)
  const transform = (n: Project['parts'][number] | Project['clips'][number]['tracks'][string][number]) =>
    vector(n.pos) && vector(n.rot) && vector(n.scale, 3, 0.001, 1000)
  check(
    p &&
      p.v === 1 &&
      label(p.name) &&
      Array.isArray(p.parts) &&
      p.parts.length <= 1024 &&
      Array.isArray(p.textures) &&
      p.textures.length <= 64,
    '版本或部件数量',
  )
  // Original 0.1 projects and local drafts predate the file header.
  if (!meta && p.identity === undefined) p.identity = newIdentity()
  check(validIdentity(p.identity), '工程来源')
  const checkOutput = (out: Project['output']) => {
    if (out !== undefined)
      check(
        out &&
          typeof out.format === 'string' &&
          Object.hasOwn(exportSizes, out.format) &&
          exportSizes[out.format].includes(out.size) &&
          frameRates.includes(out.fps) &&
          typeof out.stand === 'boolean' &&
          typeof out.alpha === 'boolean',
        '出图设置',
      )
  }
  checkOutput(p.output)
  check(validRender(p.render), '渲染设置')
  check(validRecipe(p.delivery), '套图设置')
  check(validStyles(p), '摄影效果或表情')
  check(
    label(p.pose) &&
      typeof p.slim === 'boolean' &&
      (p.relief === undefined || typeof p.relief === 'boolean'),
    '模型设置',
  )
  const textures = new Set<string>()
  let pixels = 0
  for (const t of p.textures) {
    check(
      t &&
        id(t.id) &&
        !textures.has(t.id) &&
        label(t.name) &&
        num(t.w, 1, 4096) &&
        num(t.h, 1, 4096) &&
        typeof t.src === 'string',
      '贴图',
    )
    const { w, h } = pngSize(t.src)
    pixels += w * h
    check(pixels <= 32 * 1024 * 1024, '贴图总像素数量')
    textures.add(t.id)
  }
  let meshBudget = 0
  const parents = new Map<string, string | null>()
  for (const n of p.parts) {
    check(
      n &&
        id(n.id) &&
        !parents.has(n.id) &&
        label(n.name) &&
        ['cube', 'group'].includes(n.kind) &&
        transform(n) &&
        vector(n.center) &&
        vector(n.size, 3, 0, 16384) &&
        num(n.inflate, -8192, 8192) &&
        hex(n.color),
      '部件',
    )
    check(
      [n.hidden, n.locked].every((x) => typeof x === 'boolean') && (!n.role || id(n.role)),
      '部件属性',
    )
    if (n.primitive !== undefined) {
      const g = n.primitive
      check(
        n.kind === 'cube' &&
          g &&
          Object.hasOwn(shapeNames, g.kind) &&
          Number.isInteger(g.segments) &&
          num(g.segments, 3, 96),
        '基础形状',
      )
      meshBudget += g.segments * g.segments
      check(meshBudget <= 1600000, '曲面分段过多，请减少分段数')
    }
    if (n.lamp) {
      const l = n.lamp
      check(
        n.kind === 'group' &&
          (l.kind === undefined || Object.hasOwn(lampNames, l.kind)) &&
          (l.width === undefined || num(l.width, 0.1, 500)) &&
          (l.height === undefined || num(l.height, 0.1, 500)) &&
          (l.angle === undefined || num(l.angle, 1, 89)) &&
          (l.softness === undefined || num(l.softness, 0, 100)),
        '灯光参数',
      )
    }
    check(
      (n.figure === undefined || n.figure === true) &&
        (n.setPiece === undefined || ['set', 'prop'].includes(n.setPiece)) &&
        (n.emissionColor === undefined || hex(n.emissionColor)) &&
        (n.emission === undefined || num(n.emission, 0, 250)) &&
        (n.lamp === undefined ||
          (n.lamp && hex(n.lamp.color) && num(n.lamp.power, 0, 4000) && num(n.lamp.distance, 1, 500))),
      '场景与光源',
    )
    check(
      (n.bend === undefined || num(n.bend, 0, 155)) &&
        (n.mount === undefined || (Number.isInteger(n.mount) && num(n.mount, 0, mounts.length - 1))) &&
        (n.linked === undefined || typeof n.linked === 'boolean') &&
        (n.wear === undefined ||
          (n.wear &&
            slots.includes(n.wear.slot) &&
            id(n.wear.choice) &&
            (n.wear.grip === undefined || typeof n.wear.grip === 'boolean'))),
      '关节与配件',
    )
    check(n.origins === undefined || validOrigins(n.origins), '模型来源')
    check(n.faces && typeof n.faces === 'object' && !Array.isArray(n.faces), '方块面')
    for (const [name, f] of Object.entries(n.faces)) {
      check(
        faces.some((k) => k === name) &&
          f &&
          vector(f.uv, 4) &&
          (!f.texture || textures.has(f.texture)) &&
          (f.off === undefined || typeof f.off === 'boolean') &&
          (!f.rotation || [90, 180, 270].includes(f.rotation)),
        'UV 映射',
      )
    }
    check(n.parent === null || id(n.parent), '上级分组')
    parents.set(n.id, n.parent)
  }
  for (const n of p.parts) {
    let parent = n.parent,
      depth = 0
    while (parent) {
      check(parents.has(parent) && parent !== n.id && depth++ < 64, '场景层级')
      parent = parents.get(parent)!
    }
  }
  const validFrame = (v: Framing) => v && vector(v.center) && num(v.span, 0.001, 1000000) && num(v.floor)
  if (p.framing) check(validFrame(p.framing), '取景')
  if (p.still) check(id(p.still.id) && num(p.still.time, 0, 600), '定格位置')
  const c = p.camera,
    w = p.world
  check(p.parts.filter((n) => n.lamp).length <= 8, '局部灯超过 8 盏')
  const validCamera = (c: CameraState) =>
    c &&
    ['perspective', 'ortho'].includes(c.kind) &&
    num(c.fov, 10, 115) &&
    num(c.zoom, 20, 300) &&
    num(c.lens, -100, 100) &&
    num(c.x) &&
    num(c.y) &&
    num(c.pitch, -89, 89) &&
    num(c.yaw, -180, 180) &&
    num(c.roll, -180, 180) &&
    validRatio(c.frame)
  check(validCamera(c), '镜头')
  if (p.still?.returnTo)
    check(validCamera(p.still.returnTo.camera) && validFrame(p.still.returnTo.framing), '定格前机位')
  if (p.shots)
    check(
      Array.isArray(p.shots) &&
        p.shots.length <= 12 &&
        p.shots.every(
          (shot) => shot && label(shot.name) && validFrame(shot.framing) && validCamera(shot.camera),
        ),
      '收藏机位',
    )
  check(
    w &&
      ['sky', 'gradient', 'solid', 'image', 'clear', 'pixels', 'rays', 'radial'].includes(w.sky) &&
      (w.lighting === undefined || typeof w.lighting === 'boolean') &&
      [w.grid, w.shadow, w.clouds].every((x) => typeof x === 'boolean') &&
      hex(w.top) &&
      hex(w.bottom) &&
      hex(w.lightColor) &&
      num(w.intensity, 0, 250) &&
      num(w.ambient, 0, 200) &&
      num(w.azimuth, -180, 180) &&
      num(w.altitude, -90, 90),
    '环境',
  )
  if (w.background) pngSize(w.background)
  check(Array.isArray(p.clips) && p.clips.length > 0 && p.clips.length <= 128, '动画')
  const clipIds = new Set<string>()
  for (const clip of p.clips) {
    check(
      clip &&
        id(clip.id) &&
        !clipIds.has(clip.id) &&
        label(clip.name) &&
        num(clip.duration, 0.05, 600) &&
        clip.tracks &&
        typeof clip.tracks === 'object' &&
        !Array.isArray(clip.tracks),
      '动画片段',
    )
    clipIds.add(clip.id)
    checkOutput(clip.output)
    if (clip.video !== undefined) check(validVideo(clip.video), '视频设置')
    if (clip.camera !== undefined) {
      const track = clip.camera
      check(
        track &&
          track.base &&
          validCamera(track.base.camera) &&
          validFrame(track.base.framing) &&
          Array.isArray(track.keys) &&
          track.keys.length <= 4000,
        '镜头轨道',
      )
      let previous = -1
      for (const k of track.keys) {
        check(
          k &&
            num(k.time, 0, clip.duration) &&
            k.time > previous &&
            ['step', 'linear', 'smooth'].includes(k.ease) &&
            validCamera(k.camera) &&
            k.camera.frame === track.base.camera.frame &&
            validFrame(k.framing),
          '镜头关键帧',
        )
        previous = k.time
      }
    }
    for (const [key, track] of Object.entries(clip.tracks)) {
      check(parents.has(key) && Array.isArray(track) && track.length <= 4000, '动画轨道')
      let prev = -1
      for (const k of track) {
        check(
          k &&
            transform(k) &&
            num(k.time, 0, clip.duration) &&
            k.time > prev &&
            ['step', 'linear', 'smooth'].includes(k.ease),
          '关键帧',
        )
        prev = k.time
      }
    }
  }
  return p
}
function content(p: Project) {
  const { v, parts, textures, pose, slim, relief, clips, camera, world, shots, framing, still } = p
  return {
    v,
    pose,
    slim,
    ...(relief !== undefined ? { relief } : {}),
    ...(p.render ? { render: p.render } : {}),
    ...(p.delivery ? { delivery: p.delivery } : {}),
    ...(p.photo ? { photo: p.photo } : {}),
    ...(p.face ? { face: p.face } : {}),
    ...(p.output ? { output: p.output } : {}),
    camera,
    ...(framing ? { framing } : {}),
    ...(shots ? { shots } : {}),
    ...(still ? { still } : {}),
    parts,
    clips,
    textures,
    world,
  }
}
export function readProject(data: unknown) {
  const p = checkProject(data)
  const { projectId, createdAt, author } = p.identity
  const project: Project = {
    name: p.name,
    identity: { projectId, createdAt, ...credit(author) },
    ...content(p),
  }
  return { project, workspace: (data as { workspace?: unknown }).workspace }
}
export function projectJSON(p: Project, workspace?: Workspace) {
  checkProject(p)
  const { projectId, createdAt, author } = p.identity
  const header = headerFor('mccag3d', p.name, { projectId, createdAt, ...credit(author) }, p.parts)
  return encodeFile(header, { workspace, ...content(p) }, fileLimit)
}
// Texture strings are immutable. Keep them shared across camera-only undo steps.
export function snapshot(p: Project): Project {
  const { textures, world, ...state } = p
  return { ...structuredClone(state), world: { ...world }, textures: textures.map((t) => ({ ...t })) }
}
function identical(a: Project, b: Project) {
  if (
    a.world.background !== b.world.background ||
    a.textures.length !== b.textures.length ||
    a.textures.some((t, i) => t.src !== b.textures[i].src)
  )
    return false
  const withoutMedia = (key: string, value: unknown) =>
    key === 'src' || key === 'background' ? undefined : value
  return JSON.stringify(a, withoutMedia) === JSON.stringify(b, withoutMedia)
}
export class History {
  undo: Project[] = []
  redo: Project[] = []
  before?: Project
  begin(p: Project) {
    this.before ??= snapshot(p)
  }
  commit(p: Project) {
    const last = this.before
    this.before = undefined
    if (!last || identical(last, p)) return false
    this.undo.push(last)
    this.redo = []
    if (this.undo.length > 52) this.undo.shift()
    const seen = new Set<string>()
    let bytes = 0
    for (let i = this.undo.length - 1; i >= 0; i--) {
      const snap = this.undo[i]
      for (const src of [snap.world.background, ...snap.textures.map((t) => t.src)]) {
        if (src && !seen.has(src)) {
          bytes += src.length
          seen.add(src)
        }
      }
      if (bytes > 64 * 1024 * 1024) {
        this.undo.splice(0, i + 1)
        break
      }
    }
    return true
  }
  cancel() {
    const p = this.before
    this.before = undefined
    return p
  }
  travel(p: Project, back: boolean) {
    this.before = undefined
    const source = back ? this.undo : this.redo,
      dest = back ? this.redo : this.undo
    const next = source.pop()
    if (next) dest.push(snapshot(p))
    return next
  }
}
let database: Promise<IDBDatabase> | undefined
export function openDB() {
  if (!database)
    database = new Promise((resolve, reject) => {
      const req = indexedDB.open('mccag-3d', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('draft')
      req.onerror = () => reject(req.error)
      req.onsuccess = () => resolve(req.result)
    })
  return database
}

type Draft = Project & { workspace?: Workspace }
export interface DraftInfo {
  key: string
  name: string
  updated: number
  current?: boolean
}
const lastKey = 'mccag3d.draft'
const documentKeys = new Map<string, string>()
let activeKey = ''
// Older versions kept a single record. Keep it readable in both versions.
const draftRecord = (key: string) => (key === 'legacy' ? 'latest' : 'doc-' + key)

// A duplicated tab inherits sessionStorage. Only a reload may resume writing
// to that slot. Independent tabs and freshly opened files get their own slot.
function reloadKey() {
  try {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    if (nav?.type === 'reload') return sessionStorage.getItem(lastKey)
    sessionStorage.removeItem(lastKey)
    return null
  } catch {
    return null
  }
}
function rememberKey(key: string) {
  activeKey = key
  try {
    sessionStorage.setItem(lastKey, key)
  } catch {}
}
function readValue<T>(db: IDBDatabase, key: string) {
  return new Promise<T | undefined>((resolve, reject) => {
    const read = db.transaction('draft', 'readonly').objectStore('draft').get(key)
    read.onsuccess = () => resolve(read.result)
    read.onerror = () => reject(read.error)
  })
}
export async function recentDrafts() {
  const db = await openDB()
  return new Promise<DraftInfo[]>((resolve, reject) => {
    const req = db
      .transaction('draft', 'readonly')
      .objectStore('draft')
      .getAll(IDBKeyRange.bound('info-', 'info-\uffff'))
    req.onsuccess = () =>
      resolve(
        (req.result as DraftInfo[])
          .map((d) => ({ ...d, current: d.key === activeKey }))
          .sort((a, b) => b.updated - a.updated),
      )
    req.onerror = () => reject(req.error)
  })
}
export async function getDraft(key?: string): Promise<Draft | undefined> {
  const db = await openDB()
  if (key) return readValue<Draft>(db, draftRecord(key))
  const reload = reloadKey()
  if (reload) {
    const restored = await readValue<Draft>(db, 'doc-' + reload)
    if (restored) {
      documentKeys.set(restored.identity.projectId, reload)
      rememberKey(reload)
      return restored
    }
  }
  const latest = (await recentDrafts())[0]
  if (latest) {
    activeKey = latest.key
    return readValue<Draft>(db, draftRecord(latest.key))
  }
  const old = await readValue<Draft>(db, 'latest')
  if (old) {
    activeKey = 'legacy'
    // Index only the name. The first edit is written to an independent record.
    try {
      const store = db.transaction('draft', 'readwrite').objectStore('draft')
      store.put({ key: 'legacy', name: old.name, updated: Date.now() }, 'info-legacy')
    } catch {} // Loading the existing draft must also work when storage is full.
  }
  return old
}
export function forkDraft(p: Project) {
  documentKeys.set(p.identity.projectId, uid())
}
export async function putDraft(p: Project, workspace: Workspace) {
  const id = p.identity.projectId
  if (!documentKeys.has(id)) forkDraft(p)
  const key = documentKeys.get(id)!
  const db = await openDB()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('draft', 'readwrite'),
      store = tx.objectStore('draft')
    tx.oncomplete = () => {
      rememberKey(key)
      resolve()
    }
    tx.onabort = () => reject(tx.error)
    tx.onerror = () => reject(tx.error)
    store.put({ ...p, workspace }, 'doc-' + key)
    store.put({ key, name: p.name, updated: Date.now() }, 'info-' + key)
  })
}
export async function removeDraft(key: string) {
  if (!key || key === activeKey) throw Error('请先切换工程')
  const db = await openDB()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('draft', 'readwrite'),
      store = tx.objectStore('draft')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    tx.onerror = () => reject(tx.error)
    store.delete('info-' + key)
    store.delete(draftRecord(key))
  })
}
