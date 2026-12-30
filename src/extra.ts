import { setPhotoTab, previewLook } from './dock.ts'
import { locked } from './actions.ts'
import { lightAction } from './lightPanel.ts'
import { inspectArms } from './drop.ts'
import { renderDialog } from './renderDialog.ts'
import { sceneAction } from './sceneDialog.ts'
import { holidayGallery, useOriginal } from './holidays.ts'
import { recolor, seamDialog } from './paintDialog.ts'
import { motionDialog } from './motionUI.ts'
import { openBatch, openBundle } from './bundle.ts'
import { openTemplates, pickTemplate, saveTemplate, templateFromId } from './templateDialog.ts'
import { compareDialog } from './compare.ts'
import { groupAction } from './groupPhoto.ts'
import { closet, pixelStart, collect } from './pixelDialog.ts'
import { wardrobe } from './wardrobe.ts'
import { session as s } from './session.ts'
import type { Studio } from './studio.ts'
import { $, button, showDialog, notify, icon } from './ui.ts'
import type { Icon } from './ui.ts'
import { expressions } from './mccag/index.js'
import { roles } from './project.ts'
import { anglePose, applyLook, autoFrame, changePose, hasPlayer, poseText, setLayer } from './avatar.ts'
import type { Crop } from './avatar.ts'
import { editFace, editStyle, newStyle } from './styleData.ts'
import { tabs4 } from './photoPanels.ts'
import { saveFile, safeName } from './storage.ts'

export const close4 = () => $<HTMLDialogElement>('modal').close()
export function enterPhoto(a: Studio, tab: string) {
  close4()
  s.mode = 'photo'
  setPhotoTab(tab)
  s.tool = 'select'
  a.layout()
}
const creations: [string, Icon, string, string][] = [
  ['templates', 'Bookmark', '我的模板', '保存与套用摄影设置'],
  ['closet', 'Crown', '配件库', '收藏、试戴与导出'],
  ['bundle', 'Boxes', '套图与批量', '头像、立绘、四面图与动图'],
  ['group', 'PersonStanding', '多人合影', '添加角色与调整队形'],
  ['pixel', 'ImagePlus', '像素配件', '将 PNG 变成模型'],
  ['compare', 'FlipHorizontal2', '前后对比', '在同一机位对比皮肤'],
  ['moves', 'Clapperboard', '动作组合', '按部件叠加动作'],
  ['follow', 'Focus', '镜头跟随', '跟随所选部件'],
  ['scenes', 'Layers', '场景库', '预览布景与道具'],
  ['poster', 'Image', '海报排版', '标题与落款'],
  ['burst', 'Camera', '挑角度', '切换构图'],
  ['avatar', 'WandSparkles', '头像模板', '预览与套用'],
]
const recent: string[] = []
try {
  const stored = JSON.parse(localStorage.getItem('mccag.recent') || '[]')
  if (Array.isArray(stored))
    recent.push(...stored.filter((k) => creations.some(([id]) => id === k)).slice(0, 6))
} catch {}
function rememberTool(key: string) {
  if (key === 'batch') key = 'bundle'
  if (!creations.some(([id]) => id === key)) return
  const old = recent.indexOf(key)
  if (old >= 0) recent.splice(old, 1)
  recent.unshift(key)
  recent.splice(6)
  try {
    localStorage.setItem('mccag.recent', JSON.stringify(recent))
  } catch {}
}
export function hub(a: Studio) {
  const player = hasPlayer(a.p)
  const always = ['templates', 'closet', 'bundle']
  const extras = {
    model: ['pixel'],
    paint: ['compare'],
    animate: ['moves', 'follow', 'group'],
    photo: ['group'],
  }[s.mode]
  const active = [...always, ...extras]
  const available = creations.filter(
    ([key]) => player || !['moves', 'group', 'compare', 'templates'].includes(key),
  )
  const shortcuts = recent
    .filter((k) => !active.includes(k))
    .map((k) => available.find(([id]) => id === k))
    .slice(0, 3)
    .map((t) => (t ? button('x:' + t[0], t[2], t[1], 'outline small') : ''))
    .join('')
  showDialog(
    '创作',
    `<div class="hub4">${available
      .filter(([key]) => active.includes(key))
      .map(
        ([key, ico, name, desc]) =>
          `<button data-act="x:${key}">${icon(ico, 22)}<span><strong>${name}</strong><small>${desc}</small></span></button>`,
      )
      .join(
        '',
      )}</div>${shortcuts ? '<div class="buttons4 space-top"><span class="dim">最近使用</span>' + shortcuts + '</div>' : ''}`,
    true,
  )
}
function rigIO(a: Studio) {
  showDialog(
    '导入 MCCAG 姿势',
    '<p class="dim">将替换主角姿势、装扮和布景，保留皮肤。</p><input id="poseFile" hidden type="file" accept=".json,.txt">' +
      button('x:rigFile', '打开姿势文件', 'FolderOpen', 'secondary full') +
      '<textarea id="poseInput" class="text-field space-top" rows="3" maxlength="12000" placeholder="或粘贴 MCCAG 分享内容"></textarea><div class="buttons4 space-top">' +
      button('x:saveRig', '保存兼容姿势', 'Download', 'outline') +
      button('x:importRig', '应用到角色', 'Check', 'primary') +
      '</div>',
  )
  $<HTMLInputElement>('poseFile').onchange = async (e) => {
    const f = (e.target as HTMLInputElement).files?.[0]
    if (!f) return
    if (f.size > 48000) return a.recover(Error('姿势文件过大'))
    $<HTMLTextAreaElement>('poseInput').value = await f.text()
  }
}
function refit(a: Studio, crop: Crop) {
  a.syncModel()
  autoFrame(a.stage, a.p, crop)
}
export async function extra(a: Studio, value: string, _anchor?: HTMLElement) {
  const [key, arg, option] = value.split(':'),
    i = Number(arg)
  const p = a.p,
    w = p.world
  const redraw = async (fn: () => void, build = false) => {
    const y = $('properties').querySelector('.propScroll')?.scrollTop ?? 0
    await a.commit(fn, build ? 'build' : 'simple')
    const pane = $('properties').querySelector('.propScroll')
    if (pane) pane.scrollTop = y
  }
  rememberTool(key)
  switch (key) {
    case 'emissionReset':
    case 'newLight':
    case 'lampCopy':
    case 'lampDelete':
    case 'lampSelect':
    case 'lampAim':
    case 'lampEye':
      return lightAction(a, key, arg)
    case 'render':
      renderDialog(a)
      return
    case 'scenes':
    case 'makePiece':
    case 'applySet':
    case 'arrange':
    case 'floor':
    case 'classify':
    case 'sceneSave':
    case 'photoScene':
    case 'pieceEdit':
      return sceneAction(a, key, arg, Number(option))
    case 'ward':
    case 'equip':
    case 'item':
    case 'take':
    case 'grip':
      return wardrobe(a, key, arg, option)
    case 'closet':
      return closet(a, arg, option)
    case 'pixel':
      pixelStart(a, arg ? i : undefined)
      return
    case 'collect':
      return collect(a)
    case 'group':
    case 'guest':
    case 'groupRemove':
    case 'layout':
    case 'groupApply':
      return groupAction(a, key, arg)
    case 'compare':
      compareDialog(a)
      return
    case 'bundle':
    case 'motionGift':
      openBundle(a, key === 'motionGift')
      return
    case 'templates':
      return openTemplates(a, arg, option)
    case 'saveTemplate':
      saveTemplate(a)
      return
    case 'importTemplate':
      pickTemplate(a)
      return
    case 'batch':
      return openBatch(a, [], arg ? await templateFromId(arg) : undefined)
    case 'moves':
    case 'follow':
    case 'loopFix':
      motionDialog(a, key)
      return
    case 'dye':
      recolor(a)
      return
    case 'seams':
      seamDialog(a)
      return
    case 'hub':
      hub(a)
      return
    case 'checkArms':
      return inspectArms(a)
    case 'facePanel':
      tabs4.section = 'face'
      enterPhoto(a, 'avatar')
      return
    case 'backgrounds':
      enterPhoto(a, 'bg')
      return
    case 'avatar':
      tabs4.section = 'looks'
      enterPhoto(a, 'avatar')
      return
    case 'section':
      tabs4.section = arg
      if (arg === 'looks') s.dock = 'look'
      if (arg === 'views' || arg === 'joint') s.dock = 'pose'
      a.layout()
      return
    case 'bank':
      tabs4.bank = i
      a.props()
      return
    case 'joint':
      tabs4.joint = roles[i]
      a.props(true)
      return
    case 'effect':
      tabs4.effect = i
      setPhotoTab('fx')
      a.layout()
      return
    case 'showFx':
    case 'poster':
      tabs4.effect = key === 'poster' ? 3 : i
      enterPhoto(a, 'fx')
      return
    case 'rigIO':
      rigIO(a)
      return
    case 'rigFile':
      $('poseFile').click()
      return
    case 'saveRig':
      saveFile(poseText(p), safeName(p.name) + '-姿势.json')
      return
    case 'importRig':
      return useOriginal(a, $<HTMLTextAreaElement>('poseInput').value)
    case 'holidays':
      holidayGallery(a)
      return
    case 'burst':
      enterPhoto(a, 'camera')
      $('presetList5').scrollTo({
        left: 4 * ($('presetList5').firstElementChild?.clientWidth ?? 80) + 32,
        behavior: 'smooth',
      })
      return
    case 'look':
      previewLook(a, i)
      return
    case 'styleLook':
    case 'fullLook':
    case 'angle':
    case 'view': {
      close4()
      if (s.mode !== 'photo') {
        s.mode = 'photo'
        s.tool = 'select'
        s.tab = 'camera'
      }
      await redraw(() => {
        if (
          (key === 'view' || key === 'fullLook') &&
          p.parts.some((n) => n.role && n.kind === 'group' && locked(p, n))
        )
          throw Error('请先解锁玩家部件')
        if (key === 'view') changePose(p, i)
        else if (key === 'styleLook') applyLook(p, i, true)
        else refit(a, key === 'angle' ? anglePose(p, i) : applyLook(p, i))
      })
      return
    }
    case 'land':
      await redraw(() => Object.assign(w, { sky: 'pixels', scenery: i }))
      return
    case 'layer':
      await redraw(() => setLayer(p, arg), true)
      return
    case 'refit':
      await redraw(() =>
        refit(a, p.photo?.onlyHead ? 'face' : (p.photo?.preset ?? 0) >= 21 ? 'half' : 'full'),
      )
      return
    case 'expression':
      await redraw(() => (editFace(p).expression = expressions[i]))
      return
    case 'autoColor':
      await redraw(() =>
        Object.assign(editFace(p), {
          faceManual: false,
          browColor: '',
          pupilColor: '',
          scleraColor: '',
        }),
      )
      return
    case 'resetFace':
      await redraw(() => delete p.face)
      return
    case 'shape':
    case 'filter':
    case 'ornament':
    case 'quality':
      await redraw(() => {
        editStyle(p)[key] = i
      })
      return
    case 'resetEdge':
    case 'resetLook':
    case 'resetMask':
    case 'resetTone':
    case 'resetPoster':
      await redraw(() => {
        const f = editStyle(p),
          base = newStyle()
        if (key === 'resetLook') {
          Object.assign(f, {
            filter: 0,
            brightness: 100,
            contrast: 100,
            saturation: 100,
            vignette: 0,
            ornament: 0,
          })
          return
        }
        const keys =
          key === 'resetEdge'
            ? ['outlineWidth', 'outlineColor', 'glow', 'glowColor']
            : key === 'resetMask'
              ? ['shape', 'maskSize', 'maskX', 'maskY', 'border', 'rounding', 'borderColor']
              : key === 'resetTone'
                ? ['filter', 'brightness', 'contrast', 'saturation', 'vignette']
                : [
                    'caption',
                    'subtitle',
                    'captionSize',
                    'captionX',
                    'captionY',
                    'banner',
                    'captionColor',
                    'bannerColor',
                  ]
        for (const k of keys) Reflect.set(f, k, Reflect.get(base, k))
      })
      return
    case 'posterStyle':
      await redraw(() => {
        const f = editStyle(p)
        f.banner = i
        f.captionY = i === 4 ? 18 : 85
        if (!f.caption) f.caption = p.name.slice(0, 60)
        if (i) {
          p.camera.frame = i === 2 ? '1:1' : '3:4'
          if (!f.onlyHead && hasPlayer(p)) refit(a, 'full')
        }
      })
      return
    case 'grab':
    case 'region':
      s.tool = s.tool === key ? 'select' : key
      if (s.tool === key) notify(key === 'grab' ? '拖动手或脚调整姿势' : '拖一个框放大取景，按 Esc 退出')
      a.layout()
      return
  }
}
