import { $, button, showDialog, esc, popMenu } from './ui.ts'
import { authorInput } from './nativeDialogs.ts'
import type { Studio } from './studio.ts'
export function filesMenu() {
  popMenu(
    $('fileMenu'),
    button('rename', '名称与署名', 'Pencil') +
      button('new', '新建工程', 'FilePlus2') +
      button('open', '打开工程', 'FolderOpen') +
      '<hr>' +
      button('save', '保存工程  Ctrl+S', 'Save') +
      button('modelExport', '导出模型', 'FileBox') +
      button('saveBB', '导出 .bbmodel', 'Box') +
      button('export', '导出图片或动画', 'ImageDown'),
  )
}
export function rename(a: Studio) {
  showDialog(
    '名称与署名',
    `<form id="renameForm"><label>工程名称<input aria-label="工程名" class="text-field" id="projectName" maxlength="70" value="${esc(a.p.name)}"></label>${authorInput(a.p.identity.author)}${button('confirmName', '保存', 'Check', 'primary full space-top')}</form>`,
  )
  $<HTMLInputElement>('projectName').select()
}
export function help() {
  const rows = [
    ['拖动空白位置', '旋转镜头', '鼠标右键拖动', '平移镜头'],
    ['单击右键', '打开当前位置的菜单', 'Esc', '关闭菜单'],
    ['滚轮', '画面缩放', 'F', '画面居中'],
    ['V / W / E / R', '选择、移动、旋转、缩放', 'P', '编辑轴心'],
    ['Ctrl + 单击', '多选部件', 'Ctrl+G', '组合部件'],
    ['N / Ctrl+D', '新建、复制方块', 'Delete', '删除部件'],
    ['Alt + 单击', '选中内外层方块', '拖动左侧部件', '调整分组层级'],
    ['B / E / G / I', '画笔、橡皮、填充、吸色', 'Shift + 绘制', '绘制透明外层'],
    ['中键拖动', '绘制时旋转视角', 'Tab', '专注模式'],
    ['K / 空格', '当前轨打帧、播放暂停', '← / →', '上一个、下一个关键帧'],
    ['Ctrl+Z / Ctrl+Y', '撤销、重做', 'Ctrl+S', '保存工程文件'],
  ]
  const shortcuts = rows
    .map(
      (row) =>
        `<div class="keys">${row.map((v, i) => (i % 2 ? '<span>' + v + '</span>' : '<kbd>' + v + '</kbd>')).join('')}</div>`,
    )
    .join('')
  showDialog(
    '工作室指南',
    `<div class="guide">
  <p><b>摆姿势</b>　导入皮肤，点击底部预设。双击模型选中方块，在左侧选择手臂等分组，按 E 拖动彩色圆环旋转。</p>
  <p><b>做配件</b>　选中头部，点「＋」添加方块，调整尺寸，再点「镜像复制」。切到绘制，直接在方块上画。</p>
  <p><b>做动画</b>　点「部件」调整动作，点「镜头」控制运镜。移动时间指针后再调整，自动记录关键帧。拖动菱形调整时间，点秒数可以精确定位。空格预览，可导出 GIF 或当前帧 PNG。</p>
  <p><b>拍摄</b>　摄影和动画各自保留构图。用时间线上的「定格拍摄」把当前姿势带到摄影。镜头预设旁的书签可以保存机位。使用透明背景可直接抠出角色。导出的作品不含编辑辅助线。</p>
  <p><b>右键菜单</b>　右键单击画布、部件、贴图或时间线，菜单会随位置和工作区变化。悬停「主题」更换界面配色，悬停「背景」更换作品背景。</p>
  <p><b>保存与分享</b>　用 .mccag3d 保留整个工作区。用 .mcmodel 只分享模型或选中的配件。右键点击模型或场景树中的部件，可以查看模型信息。</p>
  </div><h2>常用快捷键</h2><div class="keytable">${shortcuts}</div>
  <p class="dim">MCCAG 3D · 开发预览版　模型与贴图只保存在此浏览器。清理站点数据前，请下载 .mccag3d 工程。</p>`,
    true,
  )
}
export function addMenu(anchor: HTMLElement) {
  popMenu(
    anchor,
    button('newCube', '添加方块  N', 'Box') +
      button('newGroup', '添加分组', 'FolderPlus') +
      button('duplicate', '复制部件', 'Copy') +
      button('mirror', '镜像复制', 'FlipHorizontal2') +
      '<hr>' +
      button('import', '导入模型', 'FileBox') +
      button('skin', '导入皮肤', 'Upload'),
  )
}
export const viewAngles: [string, number, number][] = [
  ['正面', 0, 0],
  ['右侧', 90, 0],
  ['背面', 180, 0],
  ['左侧', -90, 0],
  ['俯视', 0, 89],
  ['仰视', 0, -89],
  ['等距视角', 45, 35.264],
  ['默认镜头', 25, 14],
]
export function viewMenu(anchor: HTMLElement) {
  popMenu(
    anchor,
    viewAngles.map(([label], i) => button('angle:' + i, label, i === 6 ? 'Box' : 'Scan')).join(''),
  )
}
