import { button, ib, title, range, colorField, segment, toggle, esc, icon } from './ui.ts'
import type { Project } from './project.ts'
import { roles, titles } from './project.ts'
import { expressions } from './mccag/index.js'
import names from './mccag/names.json' with { type: 'json' }
import { session as s } from './session.ts'
import { getStyle, getFace, shapes, filters, ornaments, scenery } from './styleData.ts'
import { avatarNames, hasPlayer, looks, poseBanks, rigOf } from './avatar.ts'

export const tabs4 = {
  bank: 0,
  face: 0,
  section: 'looks',
  joint: 'head' as (typeof roles)[number],
  effect: 0,
}
export function galleryTile(type: string, i: number, name: string, active = false) {
  return `<button class="thumb4 ${active ? 'on' : ''}" data-act="x:${type}:${i}" title="${esc(name)}" aria-pressed="${active}"><i><img alt="" draggable="false" data-sample="${type}:${i}">${active ? '<b>' + icon('Check', 13) + '</b>' : ''}</i><span>${esc(name)}</span></button>`
}
export const options4 = (a: string, t: string[], v: number, cols = 3) =>
  '<div class="chips4" style="--cols:' +
  cols +
  '">' +
  t.map((name, i) => button('x:' + a + ':' + i, name, null, i === v ? 'on' : '')).join('') +
  '</div>'
const strip = (name: string, n: number, labels: string[]) =>
  segment(
    'x:' + name,
    String(n),
    labels.map((v, i) => [String(i), v]),
    'strip4',
  )
export function quickPhoto(p: Project) {
  return `<section class="quick4"><div class="opt-grid">${button('x:scenes', '场景布置', 'Layers')}${button('x:render', '渲染图片', 'ImageDown', 'on')}${button('tab:avatar', hasPlayer(p) ? '头像预设' : '风格模板', 'WandSparkles')}${button('x:burst', '多拍几张', 'Camera')}${button('x:poster', '海报排版', 'Image')}${button('x:bundle', '成套出图', 'Boxes')}</div></section>`
}
export function bgPanel(p: Project) {
  const w = p.world
  return `<section>${title('场景与图案')}${segment('sky', w.sky, [
    ['radial', '径向'],
    ['rays', '光芒'],
    ['pixels', '像素场景'],
  ])}
  <div class="land4">${scenery.map((label, i) => `<button data-act="x:land:${i}" class="${w.sky === 'pixels' && (w.scenery ?? 0) === i ? 'on' : ''}" title="${label}"><img alt="" data-land="${i}"><span>${label}</span></button>`).join('')}</div>
  ${w.sky === 'rays' ? range('w.rays', '光芒数量', w.rays ?? 16, 2, 64) : ''}
  ${['pixels', 'image', 'rays', 'gradient'].includes(w.sky) ? range('w.angle', '旋转角度', w.angle ?? 0, -180, 180, '°') : ''}
  ${['pixels', 'image', 'radial'].includes(w.sky) ? range('w.bgScale', '背景大小', w.bgScale ?? 100, 25, 400, '%') : ''}
  ${['pixels', 'image', 'radial', 'rays'].includes(w.sky) ? range('w.bgX', '水平位置', w.bgX ?? 0, -100, 100, '%') + range('w.bgY', '垂直位置', w.bgY ?? 0, -100, 100, '%') : ''}</section>`
}
function joints(p: Project) {
  const id = tabs4.joint,
    n = p.parts.find((v) => v.id === id)
  if (!n) return ''
  const o = rigOf(p)
  return `<section>${title('关节与比例', button('x:grab', '拖动手脚', 'Hand', s.tool === 'grab' ? 'small secondary' : 'small'))}
    ${options4('joint', titles, roles.indexOf(id))}
    ${['俯仰', '左右转动', '倾斜'].map((v, i) => range('joint.' + id + '.' + i, v, o[id][i] * [-1, 1, -1][i], -180, 180, '°')).join('')}
    ${id === 'head' || id === 'body' ? '' : range('joint.' + id + '.bend', id[1] === 'a' ? '弯肘' : '屈膝', n.bend ?? 0, 0, 155, '°')}
    ${range('joint.' + id + '.scale', '部件比例', n.scale[0] * 100, 25, 200, '%')}
    ${toggle('ph.onlyHead', '只拍头部', getStyle(p).onlyHead)}
    ${button('x:refit', '重新取景', 'Focus', 'secondary full space-top')}</section>`
}
function facePanel(p: Project) {
  const face = getFace(p)
  return `<section>${title('表情', ib('x:resetFace', 'RotateCcw', '还原皮肤原表情'))}
    ${options4('expression', names.expressionNames, expressions.indexOf(face.expression), 4)}
    ${
      face.expression === 'none'
        ? '<p class="dim">只在渲染时叠加表情，保留原皮肤。</p>'
        : '<div class="face-tune4"><canvas id="expressionEdit4" width="192" height="192" aria-label="拖动五官"></canvas><div><strong>拖动五官</strong><p class="note4">拖动左图直接调整位置。</p></div></div>' +
          range('face.faceScale', '表情大小', face.faceScale, 55, 125, '%') +
          range('face.faceX', '左右位置', face.faceX, -100, 100, '%') +
          range('face.faceY', '上下位置', face.faceY, -100, 100, '%') +
          toggle('face.faceCover', '清理原五官', face.faceCover) +
          toggle('face.faceManual', '自选肤色', face.faceManual) +
          (face.faceManual ? colorField('face.faceColor', '肤色', face.faceColor) : '') +
          colorField('face.browColor', '眉毛', face.browColor || '#482e3e') +
          colorField('face.pupilColor', '瞳孔', face.pupilColor || '#28223c') +
          colorField('face.scleraColor', '眼白', face.scleraColor || '#ffffff') +
          button('x:autoColor', '自动取色', 'Pipette', 'secondary full space-top')
    }</section>`
}
export function avatarPanel(p: Project) {
  const f = getStyle(p)
  const part = tabs4.section
  const player = hasPlayer(p)
  const nav = player
    ? segment(
        'x:section',
        part,
        [
          ['looks', '预设'],
          ['views', '姿势'],
          ['face', '表情'],
          ['joint', '微调'],
        ],
        'strip4',
      )
    : ''
  let content = ''
  if (part === 'face' && player) content = facePanel(p)
  else if (part === 'joint' && player) content = joints(p)
  else if (part === 'views' && player) {
    content =
      `<section>${title('原站姿势', button('x:rigIO', '导入与保存', 'FolderOpen', 'small'))}
      ${strip('bank', tabs4.bank, names.viewGroups)}
      <div class="sample-grid4">${poseBanks[tabs4.bank].map((i) => galleryTile('view', i, avatarNames[i], i === f.preset && p.pose === avatarNames[i])).join('')}</div></section>` +
      joints(p)
  } else
    content = `<section>${title('头像预设', (player ? button('x:holidays', '节日造型', 'Crown', 'small secondary') : '') + ib('x:resetLook', 'RotateCcw', '清除风格与选区'))}
    <div class="sample-grid4">${looks.map(([name], i) => galleryTile('look', i, name)).join('')}</div></section>`
  return `<div class="propScroll">${nav ? '<div class="sticky4">' + nav + '</div>' : ''}${content}
    <section>${title('取景与选区')}${options4('shape', shapes, f.shape, 5)}
    <div class="opt-grid space-top">${button('x:region', '拖框取景', 'Scan')}${button('x:showFx:0', '调整选区', 'Scaling')}</div></section>
    <section><div class="opt-grid">${button('x:burst', '多拍几张', 'Camera')}${player ? button('x:group', '多人合影', 'PersonStanding') : button('x:scenes', '场景库', 'Layers')}</div></section></div>`
}
function masks(p: Project) {
  const f = getStyle(p)
  return `<section>${title('选区模板', ib('x:resetMask', 'RotateCcw', '重置选区'))}
    ${options4('shape', shapes, f.shape, 5)}
    <div class="opt-grid space-top">${button('x:region', '拖框取景', 'Scan')}${button('x:refit', '自动取景', 'Focus')}</div>
    ${range('ph.maskSize', '选区大小', f.maskSize, 45, 100, '%')}
    ${range('ph.maskX', '水平偏移', f.maskX, -40, 40, '%')}${range('ph.maskY', '垂直偏移', f.maskY, -40, 40, '%')}
    ${f.shape === 2 ? range('ph.rounding', '圆角', f.rounding, 0, 50, '%') : ''}
    ${range('ph.border', '边框粗细', f.border, 0, 55)}${colorField('ph.borderColor', '边框颜色', f.borderColor)}
    </section>
    <section>${title('人物轮廓')}${range('ph.outlineWidth', '描边粗细', f.outlineWidth, 0, 50)}${colorField('ph.outlineColor', '描边颜色', f.outlineColor)}
    ${range('ph.glow', '外发光', f.glow, 0, 70)}${colorField('ph.glowColor', '发光颜色', f.glowColor)}</section>`
}
export function fxPanel(p: Project) {
  const f = getStyle(p)
  const nav = strip('effect', tabs4.effect, ['选区', '调色', '点缀', '海报'])
  const content = [
    masks(p),
    `<section>${title('滤镜', ib('x:resetTone', 'RotateCcw', '还原色调'))}${options4('filter', filters, f.filter, 5)}
      ${range('ph.brightness', '亮度', f.brightness, 30, 180, '%')}${range('ph.contrast', '对比度', f.contrast, 30, 180, '%')}
      ${range('ph.saturation', '饱和度', f.saturation, 0, 220, '%')}${range('ph.vignette', '暗角', f.vignette, 0, 100, '%')}</section>`,
    `<section>${title('画面点缀')}${options4('ornament', ornaments, f.ornament, 4)}${range('ph.density', '密度', f.density, 0, 100, '%')}</section>`,
    `<section>${title('海报模板', ib('x:resetPoster', 'RotateCcw', '清空海报文字'))}${options4('posterStyle', ['自由排版', '人物名片', '徽章', '斜切', '像素横幅'], f.banner, 3)}
      <label class="field4">标题<input type="text" class="text-field" data-field="ph.caption" placeholder="输入作品标题" maxlength="60" value="${esc(f.caption)}"></label>
      <label class="field4">副标题<input type="text" class="text-field" data-field="ph.subtitle" placeholder="作者、工作室或日期" maxlength="80" value="${esc(f.subtitle)}"></label>
      ${range('ph.captionSize', '标题字号', f.captionSize, 2, 18, '%')}${range('ph.captionX', '水平位置', f.captionX, 0, 100, '%')}${range('ph.captionY', '垂直位置', f.captionY, 5, 97, '%')}
      ${colorField('ph.captionColor', '文字颜色', f.captionColor)}${colorField('ph.bannerColor', '衬底颜色', f.bannerColor)}
      </section>`,
  ][tabs4.effect]
  return `<div class="propScroll"><div class="sticky4">${nav}</div>${content}
    <section>${title('预览精度')}${strip('quality', f.quality, ['流畅', '标准', '精细'])}<p class="dim">预览精度不影响导出尺寸。</p>${button('x:resetLook', '清除全部特效', 'RotateCcw', 'outline full')}</section></div>`
}
