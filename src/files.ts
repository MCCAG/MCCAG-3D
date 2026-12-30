import { nextSkin } from './drop.ts'
import { anchors, wearAt } from './accessory.ts'
import { session as s } from './session.ts'
import { blank, node, example, uid } from './project.ts'
import { imageFile, applySkin, analyzeSkin, blankTexture } from './images.ts'
import { $, button, showDialog, esc, notify } from './ui.ts'
import { fileLimit, parseData, readProject } from './storage.ts'
import { readModel } from './mcmodel.ts'
import { nativeKind } from './provenance.ts'
import { imageOf } from './mesh.ts'
import { fromBedrock, isBedrock } from './bedrock.ts'
import { fromBB } from './blockbench.ts'
import type { Imported } from './blockbench.ts'
import { defaultSkin } from './studio.ts'
import type { Studio } from './studio.ts'
import { find, locked } from './actions.ts'
declare const __CROWN__: string
export async function crownSample(a: Studio) {
  if (!find(a.p, 'head')) throw Error('请先导入玩家皮肤')
  const item = fromBB(JSON.parse(__CROWN__), '星翼王冠.bbmodel')
  await appendModel(a, item, 'head')
  a.fitEditor()
  a.persist()
  a.invalidate()
}
type InputKind = 'skin' | 'background' | 'texture' | 'replaceTexture' | 'open' | 'append'
let inputKind: InputKind = 'open'
export function chooser(mode: InputKind) {
  inputKind = mode
  const el = $<HTMLInputElement>('input')
  el.value = ''
  el.multiple = mode === 'append' || mode === 'open'
  el.accept =
    mode === 'background'
      ? '.png,.jpg,.jpeg,.webp'
      : el.multiple
        ? '.mcmodel,.mccag3d,.bbmodel,.json,.png'
        : '.png'
  el.click()
}
export function importDialog(a: Studio) {
  const target = a.current?.lamp
    ? undefined
    : a.current?.kind === 'group'
      ? a.current
      : a.p.parts.find((n) => n.id === a.current?.parent)
  showDialog(
    '导入模型',
    `<p class="intro">打开 <b>.mccag3d</b> 继续编辑完整工程，或导入 <b>.mcmodel</b> 模型和配件。</p>
 <div class="import-list">
  ${button('append', '加入当前场景', 'Boxes', 'primary full')}
  ${target ? button('attach', '挂到「' + target.name + '」', 'Link', 'outline full') : ''}
  ${button('open', '打开为新工程', 'FolderOpen', 'outline full')}
 </div>
 <p class="dim">也支持 Blockbench .bbmodel 和基岩版 .geo.json。外部 PNG 可随模型一起拖入。文件只在本地处理。</p>`,
  )
}
let attachID: string | null = null
export function fileAction(a: Studio, action: string) {
  attachID = null
  if (action === 'attach') {
    attachID = a.current?.kind === 'group' ? a.current.id : a.current?.parent || null
    chooser('append')
  } else chooser(action as InputKind)
}
export function addTextureDialog() {
  showDialog(
    '添加贴图',
    `<div class="import-list">${button('textureFile', '导入 PNG 贴图', 'FileUp', 'secondary full')}</div>
 <div class="stack">新建透明贴图<select id="textureSize"><option>16</option><option>32</option><option selected>64</option><option>128</option><option>256</option><option>512</option></select></div>
 <div class="row space-top">${button('blankTexture', '新建正方形贴图', 'Plus', 'primary full')}</div>`,
  )
}
export function newDialog(a: Studio) {
  showDialog(
    '新建工程',
    `<div class="import-list">${button('newPlayer', '示例玩家', 'PersonStanding', 'secondary full') + button('newModel', '从方块开始', 'Box', 'secondary full') + button('newEmpty', '空白场景', 'File', 'outline full')}</div>
 <p class="dim">「${esc(a.p.name)}」的修改会保留在最近草稿里。</p>${button('save', '下载当前工程', 'Save', 'outline full')}`,
  )
}
export async function newProject(a: Studio, action: string) {
  const p = action === 'newPlayer' ? example(defaultSkin) : blank()
  if (action === 'newModel') {
    const group = node('模型')
    const cube = node('方块', group.id, { kind: 'cube', size: [8, 8, 8], pos: [0, 4, 0] })
    p.parts.push(group, cube)
  }
  await a.replace(p, action === 'newPlayer' ? 'photo' : 'model')
  if (action === 'newModel') a.select(p.parts[1].id)
}
export async function appendModel(a: Studio, loaded: Imported, parent: string | null, mount?: number) {
  const { project: b } = loaded
  const empty = !a.p.parts.length
  if (parent && locked(a.p, find(a.p, parent))) throw Error('请先解锁要挂载的分组')
  if (a.p.textures.length + b.textures.length > 64) throw Error('贴图超过 64 张，请清理当前工程再试')
  const roots = b.parts.filter((n) => !n.parent)
  const scene = !parent && b.parts.some((n) => n.setPiece || n.lamp)
  const single =
    scene ||
    (roots.length === 1 &&
      roots[0].kind === 'group' &&
      (roots[0].pos.every((v) => v === 0) || roots[0].mount !== undefined))
  const group = single
    ? (roots.find((n) => n.setPiece === 'set') ?? roots.find((n) => !n.lamp) ?? roots[0])
    : node(b.name)
  if (a.p.parts.length + b.parts.length + (single ? 0 : 1) > 1024)
    throw Error('合并后将超过 1024 个部件，请先拆分模型')
  group.parent = parent
  const saved = group.mount
  if (mount !== undefined) wearAt(group, mount)
  else if (saved !== undefined && parent === anchors[saved].parent) wearAt(group, saved)
  else if (parent === 'head') group.pos = [0, 8, 0]
  if (!single) for (const n of roots) n.parent = group.id
  for (const n of b.parts) if (n.kind === 'group' && n !== group) s.collapsed.add(n.id)
  await a.commit(
    () => {
      if (!single) a.p.parts.push(group)
      a.p.parts.push(...b.parts)
      a.p.textures.push(...b.textures)
      for (const c of b.clips) if (Object.keys(c.tracks).length) a.p.clips.push(c)
      s.selected = group.id
      if (group.mount !== undefined) s.collapsed.add(group.id)
      s.extra.clear()
      if (parent) s.collapsed.delete(parent)
      s.texture = b.textures[0]?.id || s.texture
      s.treeQuery = ''
      s.treeFilter = 'all'
      if (!scene || (s.mode !== 'animate' && s.mode !== 'photo')) s.mode = 'model'
      s.tool = 'select'
    },
    empty ? 'fit' : 'load',
  )
  if (!parent) a.fitEditor()
}
export async function importUserFiles(a: Studio, files: File[], mode: InputKind = 'open') {
  if (!files.length || a.exporting || a.busy) return
  if (files.length > 65 || files.reduce((n, f) => n + f.size, 0) > fileLimit)
    throw Error('一次最多 65 个文件、合计 32 MB')
  a.stop()
  a.busy = true
  try {
    const models = files.filter((f) => /\.(bbmodel|json|mcmodel|mccag3d)$/i.test(f.name))
    if (models.length > 1) throw Error('请一次打开一个模型文件')
    const file = models[0] || files[0]
    let message = ''
    if (models.length) {
      const data = parseData(await file.text())
      const native = nativeKind(data, file.name)
      if (native === 'mccag3d') {
        if (mode === 'append') throw Error('完整工程请使用「打开为新工程」')
        const { project: p, workspace } = readProject(data)
        await a.replace(p, p.parts.some((n) => n.role === 'player') ? 'photo' : 'model', workspace)
        message = '工程已打开'
      } else if (native === 'mcmodel') {
        const project = readModel(data, mode === 'append')
        if (mode === 'append') await appendModel(a, { project, warnings: [] }, attachID)
        else await a.replace(project)
        message = '已导入模型「' + project.name + '」'
      } else {
        const imgs = new Map<string, string>()
        for (const f of files)
          if (/\.png$/i.test(f.name)) imgs.set(f.name.toLowerCase(), (await imageFile(f, 'texture')).src)
        const loaded = isBedrock(data)
          ? fromBedrock(
              data,
              file.name,
              imgs,
              (w, h) => blankTexture('待替换贴图.png', w, h, '#c4daf5').src,
            )
          : fromBB(data, file.name, imgs)
        if (mode === 'append') await appendModel(a, loaded, attachID)
        else await a.replace(loaded.project)
        const count = loaded.project.parts.filter((n) => n.kind === 'cube').length
        message =
          `已导入 ${count} 个方块` + (loaded.warnings.length ? ' · ' + loaded.warnings.join('。') : '')
      }
    } else if (mode === 'background' || /\.(jpg|jpeg|webp)$/i.test(file.name)) {
      const { src } = await imageFile(file, 'background')
      const image = await imageOf(src)
      await a.commit(() => {
        a.p.world.background = src
        a.p.world.sky = 'image'
        a.stage.image = image
      })
      message = '已设置背景'
    } else if (
      mode === 'texture' ||
      mode === 'replaceTexture' ||
      (mode === 'open' && s.mode === 'paint')
    ) {
      const { src, w, h } = await imageFile(file, 'texture')
      const prev = mode === 'replaceTexture' ? a.p.textures.find((t) => t.id === s.texture) : undefined
      if (prev?.id === 'skin') {
        const traits = await analyzeSkin(src)
        await a.commit(() => applySkin(a.p, src, file.name, traits), 'load')
      } else {
        const name = file.name.slice(0, 110)
        await a.commit(() => {
          if (prev) {
            prev.src = src
            prev.name = name
          } else {
            s.texture = uid()
            a.p.textures.push({ id: s.texture, w, h, name, src })
          }
        }, 'load')
      }
      message = prev ? '已替换贴图' : '已添加贴图'
    } else {
      const { src } = await imageFile(file, 'skin')
      const traits = await analyzeSkin(src)
      await a.commit(
        () => {
          applySkin(a.p, src, file.name, traits)
          s.texture = 'skin'
          s.selected = 'player'
        },
        a.p.parts.some((n) => n.role === 'player') ? 'load' : 'fit',
      )
      message = '已导入' + (traits.old ? '旧版' : traits.slim ? '细臂' : '宽臂') + '皮肤'
    }
    $<HTMLDialogElement>('modal').close()
    if (message.endsWith('皮肤')) nextSkin(a)
    notify(message, message.includes('缺少') || message.includes('略过'))
  } finally {
    a.busy = false
    attachID = null
  }
}
export function listenFiles(a: Studio) {
  $<HTMLInputElement>('input').onchange = (e) => {
    const files = Array.from((e.target as HTMLInputElement).files || [])
    void importUserFiles(a, files, inputKind).catch((err) => a.recover(err))
  }
}
