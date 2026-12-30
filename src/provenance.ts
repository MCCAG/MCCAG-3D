import pkg from '../package.json' with { type: 'json' }
import type { ModelIdentity, ModelSource, Part, ProjectIdentity } from './project.ts'

export const generator = {
  name: 'MCCAG 3D',
  website: 'https://3d.mccag.cn/',
  version: pkg.version,
}
export type NativeFormat = 'mccag3d' | 'mcmodel'
type Identity = { mccag3d: ProjectIdentity; mcmodel: ModelIdentity }
export interface FileHeader<K extends NativeFormat> {
  format: K
  formatVersion: 1
  generator: typeof generator
  name: string
  identity: Identity[K]
  savedAt: string
  sources: ModelSource[]
}
export type NativeHeader = FileHeader<'mccag3d'> | FileHeader<'mcmodel'>

export const validAuthor = (val: unknown): val is string =>
  typeof val === 'string' && val.length <= 64 && !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(val)
const uuid = (val: unknown) =>
  typeof val === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val)
const date = (val: unknown) =>
  typeof val === 'string' &&
  val.length === 24 &&
  Number.isFinite(Date.parse(val)) &&
  new Date(val).toISOString() === val
const title = (name: unknown) => typeof name === 'string' && name.length <= 160
export function validIdentity(x: ProjectIdentity) {
  return (
    !!x && uuid(x.projectId) && date(x.createdAt) && (x.author === undefined || validAuthor(x.author))
  )
}
function validModel(x: ModelIdentity) {
  return (
    !!x &&
    uuid(x.modelId) &&
    uuid(x.sourceProjectId) &&
    (x.author === undefined || validAuthor(x.author))
  )
}
export function validOrigins(x: ModelSource[]) {
  return (
    Array.isArray(x) &&
    x.length <= 1024 &&
    x.every(
      (v) =>
        validModel(v) &&
        title(v.name) &&
        (v.savedAt === undefined || date(v.savedAt)) &&
        (v.version === undefined ||
          (typeof v.version === 'string' && /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(v.version))),
    )
  )
}
export function credit(author?: string) {
  return author?.trim() ? { author: author.trim() } : {}
}
export function sourceOf(name: string, identity: ModelIdentity): ModelSource {
  const { modelId, sourceProjectId, author } = identity
  return { name, modelId, sourceProjectId, ...credit(author) }
}
export function uniqueSources(origins: ModelSource[]): ModelSource[] {
  const all = new Map<string, ModelSource>()
  for (const entry of origins) {
    if (!all.has(entry.modelId))
      all.set(entry.modelId, {
        ...sourceOf(entry.name, entry),
        ...(entry.savedAt ? { savedAt: entry.savedAt } : {}),
        ...(entry.version ? { version: entry.version } : {}),
      })
  }
  if (all.size > 1024) throw Error('引用的模型超过 1024 份，请拆分工程')
  return [...all.values()]
}
export function collectSources(parts: Part[]) {
  return uniqueSources(parts.flatMap((n) => n.origins ?? []))
}
export function headerFor<K extends NativeFormat>(
  format: K,
  name: string,
  identity: Identity[K],
  parts: Part[],
): FileHeader<K> {
  return {
    format,
    formatVersion: 1,
    generator,
    name,
    identity,
    savedAt: new Date().toISOString(),
    sources: collectSources(parts),
  }
}
// Read file metadata as inert text only. Never navigate to a URL supplied by a file.
export function readHeader(data: unknown): NativeHeader | undefined {
  const h = data as NativeHeader
  if (!h || typeof h !== 'object' || Array.isArray(h)) throw Error('文件结构无效')
  if (!Object.hasOwn(h, 'format') && !Object.hasOwn(h, 'formatVersion')) return
  if (h.format !== 'mccag3d' && h.format !== 'mcmodel') throw Error('无法识别 MCCAG 3D 文件格式')
  if (h.formatVersion !== 1) throw Error('不支持此文件版本，请更新 MCCAG 3D 后再打开')
  if (
    !title(h.name) ||
    !date(h.savedAt) ||
    !validOrigins(h.sources) ||
    !(h.format === 'mccag3d' ? validIdentity(h.identity) : validModel(h.identity)) ||
    !h.generator ||
    h.generator.name !== generator.name ||
    h.generator.website !== generator.website ||
    typeof h.generator.version !== 'string' ||
    !/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(h.generator.version)
  )
    throw Error('文件来源信息不完整或格式有误，请检查文件头')
  return h
}
export function nativeKind(data: unknown, filename: string): NativeFormat | undefined {
  const raw = data as { format?: unknown; v?: unknown; parts?: unknown }
  const ext = /\.(mccag3d|mcmodel)$/i.exec(filename)?.[1].toLowerCase()
  const kind = raw?.format
  if (kind === 'mccag3d' || kind === 'mcmodel') {
    if (ext && ext !== kind) throw Error('扩展名与内容不符，请将文件后缀改为 .' + kind)
    return kind
  }
  if (ext === 'mcmodel') throw Error('缺少 .mcmodel 格式标识，请使用 MCCAG 3D 导出的模型文件')
  if (ext === 'mccag3d' || (raw?.v === 1 && Array.isArray(raw?.parts))) return 'mccag3d'
}
// Keep the header short and legible in a plain text editor even with large inline PNGs.
export function encodeFile(header: NativeHeader, body: object, byteLimit: number) {
  const first = JSON.stringify(header, null, 2).slice(0, -2)
  const json =
    first +
    ',\n' +
    Object.entries(body)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => '  ' + JSON.stringify(key) + ': ' + JSON.stringify(value))
      .join(',\n') +
    '\n}\n'
  if (json.length > byteLimit || new Blob([json]).size > byteLimit)
    throw Error('文件超过 32 MB，请缩小贴图或背景图片')
  return json
}
