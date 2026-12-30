import { $, button, esc, ib, icon, showDialog } from './ui.ts'
import { session as s } from './session.ts'
import type { Project } from './project.ts'
import { presets } from './project.ts'
import { angles, applyLook, autoFrame, avatarNames, hasPlayer, looks, poseBanks } from './avatar.ts'
import { palettes, lightLabels, lenses, lights } from './photoPresets.ts'
import { filters, getStyle, ornaments, scenery } from './styleData.ts'
import { galleryTile, tabs4 } from './photoPanels.ts'
import { capture, queueThumbs, still, tick } from './capture.ts'
import type { Studio } from './studio.ts'
import names from './mccag/names.json' with { type: 'json' }

const labels = { pose: '姿势', look: '头像', angle: '机位', light: '光影', bg: '背景', fx: '特效' }
const group = (value: string, items: string[]) =>
  '<select id="presetGroup5" aria-label="预设分类">' +
  items
    .map(
      (v, i) =>
        '<option value="' +
        i +
        '" ' +
        (String(i) === value ? 'selected' : '') +
        '>' +
        esc(v) +
        '</option>',
    )
    .join('') +
  '</select>'
let last = '',
  fxGroup = 0
const positions = new Map<string, number>()
export function setPhotoTab(tab: string) {
  s.tab = tab
  if (tab === 'avatar') s.dock = tabs4.section === 'views' || tabs4.section === 'joint' ? 'pose' : 'look'
  else if (tab === 'bg' || tab === 'light') s.dock = tab
  else if (tab === 'fx') {
    s.dock = 'fx'
    fxGroup = Math.max(0, tabs4.effect - 1)
  } else if (tab === 'camera') s.dock = 'angle'
}
export function selectDock(key: string) {
  if (!Object.hasOwn(labels, key)) return
  s.dock = key
  if (key === 'look') {
    s.tab = 'avatar'
    tabs4.section = 'looks'
  }
  if (key === 'pose') {
    s.tab = 'avatar'
    tabs4.section = 'views'
  }
  if (key === 'angle') s.tab = 'camera'
  if (key === 'light') {
    if (s.tab !== 'light') s.sceneLight = true
    s.tool = 'select'
  }
  if (key === 'light' || key === 'bg') s.tab = key
  if (key === 'fx') {
    s.tab = 'fx'
    tabs4.effect = fxGroup + 1
  }
}
export function drawDock(p: Project) {
  const host = $('bottom')
  const old = $('presetList5')
  if (old && last) positions.set(last, old.scrollLeft)
  const player = hasPlayer(p)
  if (!player && s.dock === 'pose') s.dock = 'angle'
  const w = p.world,
    f = getStyle(p)
  const nav = Object.entries(labels)
    .filter(([key]) => player || key !== 'pose')
    .map(([key, name]) =>
      button(
        'dock:' + key,
        name,
        null,
        s.dock === key ? 'on' : '',
        name + '预设',
        'aria-pressed="' + (s.dock === key) + '"',
      ),
    )
    .join('')
  let cards = '',
    controls = ''
  const list = (key: string, items: readonly string[], selected = -1) =>
    items.map((label, i) => galleryTile(key, i, label, i === selected)).join('')
  switch (s.dock) {
    case 'pose': {
      controls =
        group(String(tabs4.bank + 1), ['常用姿势', ...names.viewGroups]) +
        ib('x:rigIO', 'FolderOpen', '导入或保存姿势')
      cards =
        tabs4.bank < 0
          ? list(
              'pose',
              presets.map((n) => n.name),
              presets.findIndex((n) => n.name === p.pose),
            )
          : poseBanks[tabs4.bank]
              .map((i) =>
                galleryTile('view', i, avatarNames[i], f.preset === i && p.pose === avatarNames[i]),
              )
              .join('')
      break
    }
    case 'angle':
      cards =
        list(
          'lens',
          lenses.map((n) => n.name),
          lenses.findIndex(
            (n) => n.kind === p.camera.kind && n.fov === p.camera.fov && n.lens === p.camera.lens,
          ),
        ) +
        '<i class="split5"></i>' +
        list(
          'angle',
          angles.map((n) => n[0]),
        )
      controls = button('shotDialog', '保存机位', 'Bookmark', 'small')
      break
    case 'light':
      cards = list(
        'light',
        lightLabels,
        lights.findIndex(
          ([i, a, az, alt, c]) =>
            i === w.intensity &&
            a === w.ambient &&
            az === w.azimuth &&
            alt === w.altitude &&
            c === w.lightColor,
        ),
      )
      break
    case 'bg':
      cards =
        palettes
          .map(
            ([name, l, r], i) =>
              '<button class="thumb4 ' +
              (l === w.top && r === w.bottom && !['pixels', 'clear', 'image'].includes(w.sky)
                ? 'on'
                : '') +
              '" data-act="palette:' +
              i +
              '"><i style="background:linear-gradient(' +
              l +
              ',' +
              r +
              ')"></i><span>' +
              name +
              '</span></button>',
          )
          .join('') +
        '<i class="split5"></i>' +
        scenery
          .map(
            (label, i) =>
              '<button class="thumb4 ' +
              (w.sky === 'pixels' && (w.scenery ?? 0) === i ? 'on' : '') +
              '" data-act="x:land:' +
              i +
              '"><i><img alt="" data-land="' +
              i +
              '"></i><span>' +
              label +
              '</span></button>',
          )
          .join('')
      break
    case 'fx':
      controls = group(String(fxGroup), ['滤镜', '点缀', '海报排版'])
      cards =
        fxGroup === 0
          ? list('filter', filters, f.filter)
          : fxGroup === 1
            ? list('ornament', ornaments, f.ornament)
            : list('posterStyle', ['自由排版', '人物名片', '徽章', '斜切', '像素横幅'], f.banner)
      break
    default:
      cards = list(
        'look',
        looks.map((n) => n[0]),
      )
      controls = player ? button('x:holidays', '节日造型', 'Crown', 'small') : ''
  }
  last = s.dock + ':' + (s.dock === 'pose' ? tabs4.bank : s.dock === 'fx' ? fxGroup : 0)
  host.innerHTML = `<div id="dockHead5"><strong>${icon('Layers', 16)}预设</strong><div class="dockTabs5">${nav}</div><div class="dockMore5">${controls}${ib('scrollPresets:-1', 'ChevronRight', '向左浏览', 'tiny back5')}${ib('scrollPresets:1', 'ChevronRight', '向右浏览', 'tiny')}</div></div><div id="presetList5">${cards}</div>`
  const strip = $('presetList5')
  strip.scrollLeft = positions.get(last) ?? 0
  const arrows = () => {
    const max = strip.scrollWidth - strip.clientWidth
    prev.hidden = next.hidden = max < 1
    prev.disabled = strip.scrollLeft < 1
    next.disabled = strip.scrollLeft >= max - 1
  }
  const [prev, next] = host.querySelectorAll<HTMLButtonElement>('[data-act^="scrollPresets:"]')
  prev.id = 'presetPrev5'
  next.id = 'presetNext5'
  strip.onscroll = arrows
  strip.onwheel = (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && strip.scrollWidth > strip.clientWidth) {
      e.preventDefault()
      strip.scrollLeft += e.deltaY
    }
  }
  arrows()
  const g = $<HTMLSelectElement>('presetGroup5')
  if (g)
    g.onchange = () => {
      if (s.dock === 'pose') tabs4.bank = Number(g.value) - 1
      if (s.dock === 'fx') {
        fxGroup = Number(g.value)
        tabs4.effect = fxGroup + 1
      }
      g.dispatchEvent(new CustomEvent('preset-change', { bubbles: true }))
    }
  queueThumbs(p, host)
}
export function previewLook(a: Studio, i: number) {
  const show = hasPlayer(a.p)
  const previews = (['style', 'full'] as const)
    .map(
      (
        key,
        index,
      ) => `<div><div class="checker"><canvas width="1" height="1" id="look${index}"></canvas></div>${button('x:' + key + 'Look:' + i, index ? '应用整套' : '仅套用风格', index ? 'WandSparkles' : 'Palette', index ? 'primary full' : 'outline full')}
 <p class="dim">${index ? (show ? '同时应用姿势、机位和选区' : '同时自动取景') : '保留当前姿势和机位'}</p></div>`,
    )
    .join('')
  showDialog(looks[i][0] + ' · 头像模板', '<div class="looks5">' + previews + '</div>', true)
  const left = $<HTMLCanvasElement>('look0'),
    right = $<HTMLCanvasElement>('look1')
  const p = structuredClone(a.p)
  void capture(async (stage) => {
    if (!left.isConnected) return
    await stage.load(p)
    for (const dest of [left, right]) {
      if (!dest.isConnected) return
      const sample = structuredClone(p),
        crop = applyLook(sample, i, dest === left)
      still(stage, sample)
      if (dest === right) autoFrame(stage, sample, crop)
      const [w, h] =
        sample.camera.frame === '自由' ? [a.lastRatio, 1] : sample.camera.frame.split(':').map(Number)
      stage.draw(sample, 480 * Math.min(1, w / h), 480 * Math.min(1, h / w), false, dest)
      await tick()
    }
  }).catch((e) => {
    if (left.isConnected) void a.recover(e)
  })
}
