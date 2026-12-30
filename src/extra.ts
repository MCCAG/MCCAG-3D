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
import {
  anglePose,
  angles,
  applyLook,
  autoFrame,
  changePose,
  hasPlayer,
  poseText,
  setLayer,
} from './avatar.ts'
import type { Crop } from './avatar.ts'
import { editFace, editStyle, newStyle } from './styleData.ts'
import { galleryTile, tabs4 } from './photoPanels.ts'
import { queueThumbs } from './capture.ts'
import { saveFile, safeName } from './storage.ts'

export const close4 = () => $<HTMLDialogElement>('modal').close()
export function enterPhoto(a: Studio, tab: string) {
  close4()
  s.mode = 'photo'
  s.tab = tab
  s.tool = 'orbit'
  a.layout()
}
export function hub(a: Studio) {
  const cards: [string, Icon, string, string][] = [
    ['render', 'ImageDown', '渲染图片', '设定尺寸、画面范围和格式'],
    ['scenes', 'Layers', '场景库', '布置空间、道具和局部灯光'],
    ['avatar', 'WandSparkles', '头像工坊', '姿势、表情和风格模板'],
    ['bundle', 'Boxes', '成套出图', '头像、立绘、四面图和动图'],
    ['templates', 'Bookmark', '我的模板', '保存做法，下次换皮肤复用'],
    ['batch', 'Layers', '批量交付', '按角色分组，打包下载'],
    ['pixel', 'ImagePlus', '像素配件', '把透明小图变成可编辑方块'],
    ['closet', 'Crown', '配件库', '保存、试戴和导出配件'],
    ['group', 'PersonStanding', '多人合影', '添加角色，自动站位'],
    ['compare', 'FlipHorizontal2', '改稿对照', '同一镜头同步查看两版皮肤'],
    ['burst', 'Camera', '多拍几张', '从八个角度挑选构图'],
    ['poster', 'Image', '海报排版', '加标题、落款和装饰'],
    ['moves', 'Clapperboard', '动作组合', '按部件叠加动作'],
    ['follow', 'Focus', '镜头跟随', '跟随部件生成可编辑关键帧'],
  ]
  const simple = hasPlayer(a.p)
    ? cards
    : cards.filter(([key]) => !['batch', 'moves', 'group', 'compare', 'templates'].includes(key))
  if (!hasPlayer(a.p)) {
    const avatar = simple.find((row) => row[0] === 'avatar')!
    avatar[2] = '风格模板'
    avatar[3] = '画面色彩、外框和特效'
  }
  showDialog(
    '创作工具',
    '<div class="hub4">' +
      simple
        .map(
          ([key, ico, name, desc]) =>
            `<button data-act="x:${key}">${icon(ico, 22)}<span><strong>${name}</strong><small>${desc}</small></span></button>`,
        )
        .join('') +
      '</div>',
    true,
  )
}
function rigIO(a: Studio) {
  showDialog(
    'MCCAG 原站姿势',
    '<p class="dim">导入原站的 3D 自定义参数。替换主角姿势、装扮和布景，保留皮肤。保存完整场景请使用工程文件。</p><input id="poseFile" hidden type="file" accept=".json,.txt">' +
      button('x:rigFile', '打开姿势文件', 'FolderOpen', 'secondary full') +
      '<textarea id="poseInput" class="text-field space-top" rows="3" maxlength="12000" placeholder="或粘贴原站离线分享内容"></textarea><div class="buttons4 space-top">' +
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
  switch (key) {
    case 'render':
      renderDialog(a)
      return
    case 'scenes':
    case 'makePiece':
    case 'newLight':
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
    case 'groupFit':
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
      a.props()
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
      a.props()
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
    case 'burst': {
      showDialog(
        '多拍几张',
        '<p class="dim">保留当前姿势和布景，点一张小样应用镜头。</p><div class="sample-grid4 big-grid4">' +
          angles.map(([name], j) => galleryTile('angle', j, name)).join('') +
          '</div>',
        true,
      )
      queueThumbs(p, $('modal'))
      return
    }
    case 'angle':
    case 'look':
    case 'view': {
      close4()
      if (s.mode !== 'photo') {
        s.mode = 'photo'
        s.tab = 'camera'
        s.tool = 'orbit'
      }
      await redraw(() => {
        const crop =
          key === 'angle' ? anglePose(p, i) : key === 'look' ? applyLook(p, i) : changePose(p, i)
        refit(a, crop)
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
    case 'resetLook':
    case 'resetMask':
    case 'resetTone':
    case 'resetPoster':
      await redraw(() => {
        const f = editStyle(p),
          base = newStyle()
        if (key === 'resetLook') {
          p.photo = { ...base, preset: f.preset, onlyHead: f.onlyHead, quality: f.quality }
          return
        }
        const keys =
          key === 'resetMask'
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
      s.tool = s.tool === key ? (s.mode === 'photo' ? 'orbit' : 'select') : key
      if (s.tool === key) notify(key === 'grab' ? '拖动手或脚调整姿势' : '拖一个框放大取景，按 Esc 退出')
      a.layout()
      return
  }
}
