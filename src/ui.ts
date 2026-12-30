import {
  Box,
  Boxes,
  Cuboid,
  Plus,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Upload,
  Download,
  FolderOpen,
  Sun,
  Moon,
  Undo2,
  Redo2,
  Save,
  Image,
  ImagePlus,
  Layers,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  MousePointer2,
  Move,
  Rotate3D,
  RotateCcw,
  RotateCw,
  Scaling,
  Expand,
  Scan,
  Search,
  Hand,
  Crosshair,
  Grid2X2,
  Grid3X3,
  Camera,
  Brush,
  Paintbrush,
  PaintBucket,
  Pipette,
  Pencil,
  Eraser,
  Clapperboard,
  Aperture,
  Focus,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Diamond,
  Copy,
  Trash2,
  X,
  Check,
  CircleCheck,
  CircleHelp,
  File,
  FilePlus2,
  FileUp,
  FileBox,
  FolderPlus,
  Folder,
  Palette,
  ImageDown,
  Mouse,
  PersonStanding,
  UserRound,
  View,
  SunDim,
  Contrast,
  WandSparkles,
  RefreshCw,
  FlipHorizontal2,
  Link,
  Unlink,
  Crown,
  CircleDot,
  Maximize,
  TriangleAlert,
  Bookmark,
} from 'lucide'
const icons = {
  Box,
  Boxes,
  Cuboid,
  Plus,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Upload,
  Download,
  FolderOpen,
  Sun,
  Moon,
  Undo2,
  Redo2,
  Save,
  Image,
  ImagePlus,
  Layers,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  MousePointer2,
  Move,
  Rotate3D,
  RotateCcw,
  RotateCw,
  Scaling,
  Expand,
  Scan,
  Search,
  Hand,
  Crosshair,
  Grid2X2,
  Grid3X3,
  Camera,
  Brush,
  Paintbrush,
  PaintBucket,
  Pipette,
  Pencil,
  Eraser,
  Clapperboard,
  Aperture,
  Focus,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Diamond,
  Copy,
  Trash2,
  X,
  Check,
  CircleCheck,
  CircleHelp,
  File,
  FilePlus2,
  FileUp,
  FileBox,
  FolderPlus,
  Folder,
  Palette,
  ImageDown,
  Mouse,
  PersonStanding,
  UserRound,
  View,
  SunDim,
  Contrast,
  WandSparkles,
  RefreshCw,
  FlipHorizontal2,
  Link,
  Unlink,
  Crown,
  CircleDot,
  Maximize,
  TriangleAlert,
  Bookmark,
}

export type Icon = keyof typeof icons
export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export function esc(val: unknown) {
  return String(val ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
export function icon(name: Icon, size = 18) {
  const parts = icons[name]
    .map(
      ([tag, attrs]) =>
        `<${tag} ${Object.entries(attrs)
          .map(([k, v]) => k + '="' + v + '"')
          .join(' ')}/>`,
    )
    .join('')
  return `<svg class="ico" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${parts}</svg>`
}
export function button(
  key: string,
  label: string,
  symbol: Icon | null = null,
  cls = '',
  title = label,
  attr = '',
) {
  return `<button type="button" data-act="${esc(key)}" class="${cls}" title="${esc(title)}" aria-label="${esc(label || title)}" ${attr}>${symbol ? icon(symbol) : ''}${label ? '<span>' + esc(label) + '</span>' : ''}</button>`
}
export const ib = (key: string, symbol: Icon, title: string, cls = '', attr = '') =>
  button(key, '', symbol, 'ib ' + cls, title, attr)
export function segment(name: string, value: string, options: [string, string][], cls = '') {
  return `<div class="segment ${cls}">${options.map(([key, text]) => button(name + ':' + key, text, null, key === value ? 'on' : '', text, `aria-pressed="${value === key}"`)).join('')}</div>`
}
export function range(
  key: string,
  label: string,
  v: number,
  min: number,
  max: number,
  unit = '',
  step = 1,
  disabled = false,
) {
  const off = disabled ? 'disabled' : ''
  v = Math.round(v * 1000) / 1000
  return `<div class="range ${disabled ? 'disabled' : ''}"><div class="row"><label for="r-${key}">${label}</label><div class="number"><input type="number" aria-label="${label}数值" min="${min}" max="${max}" step="${step}" data-field="${key}" value="${v}" ${off}><small>${unit}</small></div></div><input type="range" min="${min}" max="${max}" step="${step}" id="r-${key}" data-field="${key}" value="${v}" style="--v:${((v - min) / (max - min)) * 100}%" ${off}></div>`
}
export const toggle = (key: string, label: string, v: boolean) =>
  `<label class="row toggle"><span>${label}</span><input aria-label="${label}" type="checkbox" data-field="${key}" ${v ? 'checked' : ''}></label>`
export const colorField = (key: string, label: string, v: string) =>
  `<label class="row color"><span>${label}</span><span class="chip"><input type="color" data-field="${key}" value="${esc(v)}"><span>${esc(v.toUpperCase())}</span></span></label>`
export function title(label: string, action = '', symbol?: Icon) {
  return `<div class="row heading"><h2>${symbol ? icon(symbol, 19) : ''}${esc(label)}</h2>${action}</div>`
}
let timer = 0
export function notify(text: string, bad = false) {
  const toast = $('toast')
  toast.innerHTML = icon(bad ? 'TriangleAlert' : 'CircleCheck', 17) + '<span>' + esc(text) + '</span>'
  toast.classList.toggle('bad', bad)
  toast.hidden = false
  clearTimeout(timer)
  timer = window.setTimeout(() => (toast.hidden = true), bad ? 5300 : 2300)
}
export function showDialog(label: string, html: string, wide = false) {
  const box = $<HTMLDialogElement>('modal')
  box.classList.toggle('wide', wide)
  box.innerHTML = `<div class="modal-head">${title(label, ib('close', 'X', '关闭'))}</div><div class="modal-body">${html}</div>`
  if (!box.open) box.showModal()
}
export function popMenu(anchor: HTMLElement, content: string) {
  const menu = $('menu')
  menu.innerHTML = content
  menu.hidden = false
  const rect = anchor.getBoundingClientRect()
  menu.style.left = Math.max(8, Math.min(innerWidth - menu.offsetWidth - 10, rect.left)) + 'px'
  menu.style.top =
    (rect.bottom + menu.offsetHeight + 6 > innerHeight
      ? Math.max(8, rect.top - menu.offsetHeight - 6)
      : rect.bottom + 6) + 'px'
}

// A pending resize event can arrive after a popup has been positioned using
// the new dimensions. Dismiss only when its own viewport actually changes.
export function watchPopupViewport(close: () => void) {
  let width = 0,
    height = 0
  window.addEventListener('resize', () => {
    if (innerWidth !== width || innerHeight !== height) close()
  })
  return () => {
    width = innerWidth
    height = innerHeight
  }
}
