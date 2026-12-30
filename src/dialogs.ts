import { $, button, showDialog, esc, popMenu } from './ui.ts'
import { authorInput } from './nativeDialogs.ts'
import type { Studio } from './studio.ts'
export function filesMenu(player = false) {
  popMenu(
    $('fileMenu'),
    button('rename', '名称与署名', 'Pencil') +
      button('new', '新建工程', 'FilePlus2') +
      button('open', '打开工程', 'FolderOpen') +
      button('drafts', '最近草稿', 'Folder') +
      '<hr>' +
      button('save', '保存工程  Ctrl+S', 'Save') +
      button('modelExport', '导出模型', 'FileBox') +
      button('saveBB', '导出 .bbmodel', 'Box') +
      (player ? button('x:rigIO', 'MCCAG 姿势', 'PersonStanding') : '') +
      button('export', '导出作品', 'ImageDown'),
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
    ['单击 / 左键拖动', '选择 / 旋转视角', '鼠标右键拖动', '平移镜头'],
    ['单击右键', '打开当前位置的菜单', 'Esc', '关闭菜单'],
    ['滚轮', '画面缩放', 'F', '查看全景'],
    ['V / W / E / R', '选择、移动、旋转、缩放', 'P', '编辑轴心'],
    ['Ctrl + 单击', '多选部件', 'Ctrl+G', '组合部件'],
    ['N / Ctrl+D', '添加、复制模型', 'Delete', '删除部件'],
    ['Alt + 单击', '选中内外层方块', '拖动左侧部件', '调整分组层级'],
    ['B / E / G / I', '画笔、橡皮、填充、吸色', 'Shift + 绘制', '绘制透明外层'],
    ['中键拖动', '旋转视角', 'Tab', '专注模式'],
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
    '快捷键',
    `<div class="keytable">${shortcuts}</div>
  <p class="dim">MCCAG 3D · 开发预览版　模型与贴图只保存在此浏览器。清理站点数据前，请下载 .mccag3d 工程。</p>`,
    true,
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
