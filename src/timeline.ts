import type { Clip, Part, Project } from './project.ts'
import { round } from './project.ts'
import { locked } from './actions.ts'
import { session as s } from './session.ts'
import { $, button, esc, ib, icon } from './ui.ts'

export type ObjectRow = { part: Part; depth: number; branch: boolean; path: string }
export function objectRows(
  parts: Part[],
  clip: Clip,
  selection: string,
  folded = new Set<string>(),
  solo = false,
) {
  const byId = new Map(parts.map((n) => [n.id, n]))
  const visible = new Set<string>()
  for (const n of parts) {
    if (n.id !== selection && (solo || !clip.tracks[n.id]?.length)) continue
    let item: Part | undefined = n
    while (item && !visible.has(item.id)) {
      visible.add(item.id)
      item = !solo && item.parent ? byId.get(item.parent) : undefined
    }
  }
  const children = new Map<string | null, Part[]>()
  for (const n of parts)
    if (visible.has(n.id)) {
      const parent = solo ? null : n.parent
      if (!children.has(parent)) children.set(parent, [])
      children.get(parent)!.push(n)
    }
  const rows: ObjectRow[] = []
  function emit(parent: string | null, depth: number, prefix: string) {
    for (const part of children.get(parent) ?? []) {
      const branch = children.has(part.id),
        path = prefix + part.name
      rows.push({ part, depth, branch, path })
      if (branch && !folded.has(part.id)) emit(part.id, depth + 1, path + ' / ')
    }
  }
  emit(null, 0, '')
  return rows
}

const folds = new Set<string>()
let lastClip = '',
  lastSelection = '',
  solo = false,
  zoom = 1
const rail = (clip: Clip, n?: Part) => {
  const camera = !n,
    selected = n?.id === s.selected
  const field = camera ? 'cameraTime' : 'time'
  const marks = camera ? (clip.camera?.keys ?? []) : (clip.tracks[n!.id] ?? [])
  const label = n?.name ?? '镜头'
  return (
    '<div class="frames" style="--ticks:' +
    zoom * 40 +
    '">' +
    marks
      .map(({ time }) => {
        const action = camera ? 'cameraTime' : selected ? 'time' : 'partTime'
        const hint = esc(label) + ' · ' + time + ' 秒'
        return (
          '<button class="marker ' +
          (camera ? 'camera-marker' : selected ? 'active' : '') +
          '" data-act="' +
          action +
          ':' +
          time +
          '" style="left:' +
          (time * 100) / clip.duration +
          '%" title="' +
          hint +
          '" aria-label="' +
          hint +
          '"></button>'
        )
      })
      .join('') +
    '<input type="range" ' +
    (camera || selected ? 'id="' + field + '"' : '') +
    ' aria-label="' +
    esc(label) +
    '进度" min="0" max="' +
    clip.duration +
    '" step=".001" data-field="' +
    field +
    '" value="' +
    s.time +
    '"></div>'
  )
}
function lane(p: Project, clip: Clip, { part: n, depth, branch, path }: ObjectRow) {
  const here = n.id === s.selected && s.track === 'parts',
    closed = folds.has(n.id)
  const fold = branch
    ? ib(
        'foldTrack:' + n.id,
        closed ? 'ChevronRight' : 'ChevronDown',
        closed ? '展开' : '收起',
        'fold5',
        'aria-expanded="' + !closed + '"',
      )
    : ''
  const glyph = locked(p, n)
    ? 'Lock'
    : n.lamp
      ? 'Sun'
      : n.role === 'player' || n.role === 'guest_player'
        ? 'UserRound'
        : n.kind === 'group'
          ? 'Box'
          : 'Cuboid'
  const label =
    '<div class="track-name5" style="--depth:' +
    Math.min(depth, 4) +
    '">' +
    fold +
    button('row:' + n.id, n.name, glyph, 'lane-label', path) +
    '</div>'
  return (
    '<div data-track="parts" data-owner="' +
    esc(n.id) +
    '" class="lane' +
    (here ? ' current' : '') +
    (branch ? ' parent5' : '') +
    '">' +
    label +
    rail(clip, n) +
    '</div>'
  )
}
export function drawTimeline(p: Project) {
  const clip = p.clips[s.activeClip]
  const host = $('bottom')
  const old = host.querySelector<HTMLElement>('.timeline')
  const reset = lastClip !== clip.id
  if (reset) {
    folds.clear()
    lastSelection = ''
    lastClip = clip.id
  }
  const scrollY = reset ? 0 : (old?.scrollTop ?? 0)
  const scrollX = reset ? 0 : (old?.scrollLeft ?? 0)
  const changed = s.selected !== lastSelection
  if (changed) {
    let n = p.parts.find((n) => n.id === s.selected)
    while (n?.parent) {
      folds.delete(n.parent)
      n = p.parts.find((t) => t.id === n!.parent)
    }
    lastSelection = s.selected
  }
  const rows = objectRows(p.parts, clip, s.selected, folds, solo)
  const opts = p.clips
    .map(
      (c, i) =>
        '<option value="' +
        i +
        '" ' +
        (i === s.activeClip ? 'selected' : '') +
        '>' +
        esc(c.name) +
        '</option>',
    )
    .join('')
  const ticks = zoom * 5
  const ruler = Array.from(
    { length: ticks + 1 },
    (_, i) =>
      '<span style="left:' + (i / ticks) * 100 + '%">' + round((clip.duration * i) / ticks) + 's</span>',
  ).join('')
  host.innerHTML = `<div id="timeResize5" role="separator" tabindex="0" aria-label="调整时间线高度" title="上下拖动调整高度，双击恢复"></div>
 <div class="row playback">
  <div class="inline"><select aria-label="切换动作" data-field="clip">${opts}</select>${ib('addClip', 'Plus', '添加片段')}${ib('x:loopFix', 'RefreshCw', '循环与变速')}</div>
  <div class="inline">${ib('prevKey', 'SkipBack', '上一关键帧 ←')}${ib('play', s.playing ? 'Pause' : 'Play', s.playing ? '暂停  空格' : '播放  空格', 'primary')}${ib('nextKey', 'SkipForward', '下一关键帧 →')}</div>
  <div class="inline"><button id="timecode" title="定位时间" aria-label="定位时间">${s.time.toFixed(2)}s</button>${ib('key', 'Diamond', '添加关键帧  K', 'pale')}${ib('freezeOptions', 'Camera', '定格到摄影')}</div>
 </div>
 <div class="timeline" role="region" aria-label="对象时间线" style="--head:${(s.time / clip.duration) * 100}%">
 <div class="sequence5" style="width:${zoom * 100}%">
 <div class="fixed5">
 <div class="lane measure5"><div class="track-name5">
 ${ib('soloTrack', solo ? 'Eye' : 'Layers', solo ? '显示全部动画轨' : '只看选中对象', solo ? 'on' : '', 'aria-pressed="' + solo + '"')}
 <button class="zoom5" data-act="zoomTrack:-1" title="缩小时间线" aria-label="缩小时间线" ${zoom <= 1 ? 'disabled' : ''}>−</button><button class="zoom5" data-act="zoomTrack:0" title="还原时间线">${zoom}×</button><button class="zoom5" data-act="zoomTrack:1" title="放大时间线" aria-label="放大时间线" ${zoom >= 8 ? 'disabled' : ''}>+</button>
 </div><div class="ruler">${ruler}<i id="needle"></i></div></div>
 <div data-track="camera" class="lane camera5 ${s.track === 'camera' ? 'current' : ''}"><div class="track-name5">${button('track:camera', '镜头', 'Camera', 'lane-label')}</div>${rail(clip)}</div>
 </div>
 ${rows.map((row) => lane(p, clip, row)).join('') || '<div class="no-tracks5">' + icon('Box', 14) + ' 选中对象，按 K 添加关键帧</div>'}
 </div></div>`
  const pane = host.querySelector<HTMLElement>('.timeline')!
  pane.scrollLeft = scrollX
  pane.scrollTop = scrollY
  if (changed && !solo) {
    const target = pane.querySelector<HTMLElement>('[data-owner="' + CSS.escape(s.selected) + '"]')
    if (target) {
      const rect = target.getBoundingClientRect()
      const top = pane.querySelector('.fixed5')!.getBoundingClientRect().bottom
      const bottom = pane.getBoundingClientRect().top + pane.clientHeight
      if (rect.bottom > bottom) pane.scrollTop += rect.bottom - bottom
      else if (rect.top < top) pane.scrollTop += rect.top - top
    }
  }
}
export function updatePlayhead(fraction: number) {
  const scroller = $('bottom').querySelector<HTMLElement>('.timeline')
  if (!scroller) return
  scroller.style.setProperty('--head', fraction * 100 + '%')
  for (const id of ['time', 'cameraTime']) {
    const el = $<HTMLInputElement>(id)
    if (el) el.value = String(s.time)
  }
  if (s.playing && zoom > 1) {
    const view = scroller.getBoundingClientRect(),
      pos = $('needle').getBoundingClientRect().x
    const start = scroller.querySelector('.track-name5')!.getBoundingClientRect().right
    if (pos > view.right - 6 || pos < start) scroller.scrollLeft += pos - (start + view.right) * 0.5
  }
}
export function adjustTimeline(p: Project, action: string, arg: string) {
  if (action === 'foldTrack') folds.has(arg) ? folds.delete(arg) : folds.add(arg)
  else if (action === 'soloTrack') {
    solo = !solo
    lastSelection = ''
  } else zoom = Number(arg) === 0 ? 1 : Math.min(8, Math.max(1, zoom * (Number(arg) > 0 ? 2 : 0.5)))
  drawTimeline(p)
  if (action === 'zoomTrack') {
    const scroller = $('bottom').querySelector<HTMLElement>('.timeline')!
    scroller.scrollLeft =
      ((scroller.scrollWidth - scroller.clientWidth) * s.time) / p.clips[s.activeClip].duration
  }
}
