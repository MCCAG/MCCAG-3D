import { clamp, faces } from './project.ts'
import type { Project, Side } from './project.ts'
export type Mode = 'model' | 'paint' | 'animate' | 'photo'
export type Track = 'parts' | 'camera'
export type Tool =
  | 'select'
  | 'move'
  | 'rotate'
  | 'scale'
  | 'pivot'
  | 'orbit'
  | 'pan'
  | 'zoom'
  | 'pen'
  | 'rubber'
  | 'fill'
  | 'pick'
  | 'grab'
  | 'region'
  | 'arrange'
export const session = {
  mode: 'photo' as Mode,
  tool: 'select' as Tool,
  tab: 'camera',
  dock: 'pose',
  sceneLight: true,
  selected: 'player',
  extra: new Set<string>(),
  texture: 'skin',
  face: 'south' as Side,
  collapsed: new Set(['head', 'body', 'ra', 'la', 'rl', 'll']),
  ink: '#5596f8',
  recentInk: [] as string[],
  radius: 1,
  mirror: false,
  uvGrid: true,
  guides: false,
  treeQuery: '',
  treeFilter: 'all',
  paintScope: 'face' as 'face' | 'part' | 'all',
  activeClip: 0,
  track: 'parts' as Track,
  time: 0,
  playing: false,
  loop: true,
  snap: true,
  theme: 'day',
  objectSpace: 'local' as 'local' | 'world',
}
export const editingCamera = () => session.mode === 'animate' && session.track === 'camera'

// File state is explicit. Theme, transient playback and the undo stack stay on this device.
export function captureWorkspace(p: Project) {
  const s = session
  return {
    mode: s.mode,
    tool: s.tool,
    tab: s.tab,
    dock: s.dock,
    sceneLight: s.sceneLight,
    selected: s.selected,
    extra: [...s.extra],
    collapsed: [...s.collapsed],
    texture: s.texture,
    face: s.face,
    ink: s.ink,
    radius: s.radius,
    mirror: s.mirror,
    paintScope: s.paintScope,
    uvGrid: s.uvGrid,
    guides: s.guides,
    clip: p.clips[s.activeClip]?.id ?? p.clips[0].id,
    track: s.track,
    time: s.time,
    loop: s.loop,
    snap: s.snap,
    objectSpace: s.objectSpace,
  }
}
export type Workspace = ReturnType<typeof captureWorkspace>
const toolsByMode: Record<Mode, Tool[]> = {
  photo: ['select', 'pan', 'zoom'],
  model: ['select', 'move', 'rotate', 'scale', 'pivot', 'arrange'],
  paint: ['select', 'pen', 'rubber', 'fill', 'pick'],
  animate: ['select', 'rotate', 'move', 'scale'],
}
export function restoreWorkspace(p: Project, state: unknown) {
  const w = state as Workspace
  if (!w || typeof w.mode !== 'string' || !Object.hasOwn(toolsByMode, w.mode)) return
  const s = session
  const ids = new Set(p.parts.map((n) => n.id))
  const existing = (list: string[]) =>
    new Set(Array.isArray(list) ? list.slice(0, 1024).filter((id) => ids.has(id)) : [])
  s.dock = ['pose', 'look', 'angle', 'light', 'bg', 'fx'].includes(w.dock) ? w.dock : 'pose'
  s.sceneLight = w.sceneLight !== false
  s.mode = w.mode
  s.paintScope = w.paintScope === 'all' || w.paintScope === 'part' ? w.paintScope : 'face'
  s.track = w.track === 'camera' ? 'camera' : 'parts'
  const available = editingCamera() ? toolsByMode.photo : toolsByMode[w.mode]
  s.tool = available.includes(w.tool) ? w.tool : available[0]
  s.tab = ['light', 'bg', 'avatar', 'fx', 'dress'].includes(w.tab) ? w.tab : 'camera'
  if (ids.has(w.selected)) s.selected = w.selected
  s.extra = s.mode === 'model' ? existing(w.extra) : new Set()
  s.extra.delete(s.selected)
  if (Array.isArray(w.collapsed)) s.collapsed = existing(w.collapsed)
  if (p.textures.some((t) => t.id === w.texture)) s.texture = w.texture
  if (faces.includes(w.face)) s.face = w.face
  if (typeof w.ink === 'string' && /^#[a-f0-9]{6}$/i.test(w.ink)) s.ink = w.ink
  if (Number.isInteger(w.radius)) s.radius = clamp(w.radius, 1, 16)
  for (const key of ['loop', 'mirror', 'uvGrid', 'guides', 'snap'] as const)
    if (typeof w[key] === 'boolean') s[key] = w[key]
  s.objectSpace = w.objectSpace === 'world' ? 'world' : 'local'
  s.activeClip = Math.max(
    0,
    p.clips.findIndex((c) => c.id === w.clip),
  )
  s.time = Number.isFinite(w.time) ? clamp(w.time, 0, p.clips[s.activeClip].duration) : 0
  s.playing = false
}
