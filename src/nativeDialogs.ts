import type { Studio } from './studio.ts'
import { session as s } from './session.ts'
import { $, button, esc, icon, notify, showDialog } from './ui.ts'
import { validAuthor } from './provenance.ts'
import { safeName, saveFile } from './storage.ts'
import { modelData, modelJSON } from './mcmodel.ts'
import { selectionRoots } from './grouping.ts'
export function authorInput(author?: string) {
  return `<label class="stack">作者或工作室（选填）<input class="text-field" id="authorName" maxlength="64" autocomplete="off" value="${esc(author)}" placeholder="留空则不署名"></label>`
}
export function inputAuthor() {
  const value = $<HTMLInputElement>('authorName').value.trim()
  if (!validAuthor(value)) throw Error('署名最多 64 个字符，请去掉不可见控制字符')
  return value
}
function sample(a: Studio) {
  if (s.mode === 'animate') return { clip: a.clip, time: s.time }
  const still = s.mode === 'photo' && a.p.still
  if (still) {
    const clip = a.p.clips.find((c) => c.id === still.id)
    if (clip) return { clip, time: still.time }
  }
}
export function modelDialog(a: Studio, preferSelection = false) {
  const p = a.p
  if (!p.parts.some((n) => n.kind === 'cube')) throw Error('请先在场景中添加方块或导入模型')
  const roots = selectionRoots(p, [s.selected, ...s.extra])
  const frame = sample(a)
  const all = modelData(p, undefined, frame)
  const selection = roots.length ? modelData(p, roots, frame) : undefined
  const hasCubes = selection?.parts.some((n) => n.kind === 'cube')
  if (preferSelection && !hasCubes) throw Error('所选部件中没有方块，请选择模型或配件')
  const canSelect =
    selection &&
    hasCubes &&
    (preferSelection ||
      selection.parts.length < all.parts.length ||
      selection.parts.filter((n) => n.kind === 'cube').length <
        all.parts.filter((n) => n.kind === 'cube').length)
  const selectedName =
    roots.length === 1 ? a.current?.name || p.name : '选中的 ' + roots.length + ' 个部件'
  const range = (kind: string, label: string, desc: string) => `<label class="model-scope">
    <input type="radio" name="scope" value="${kind}" ${kind === 'all' ? 'checked' : ''}>
    <span>${esc(label)}<small>${esc(desc)}</small></span></label>`
  showDialog(
    '导出模型',
    `<form id="modelForm">
    <div class="scope-set">${range('all', '全部模型', p.name)}${canSelect ? range('selection', '仅选中部件', selectedName) : ''}</div>
    <div class="model-counts" id="modelCounts"></div>
    <label class="stack">模型名称<div class="extension-input"><input autocomplete="off" class="text-field" id="modelName" maxlength="160" aria-label="模型名称"><span>.mcmodel</span></div></label>
    ${authorInput(p.identity.author)}
    <p class="file-note">${frame ? '保存当前帧的姿势，' : '保存当前姿势，'}包含骨骼、UV 和引用的整张贴图。动画、镜头和场景设置仅保存在完整工程中。</p>
    ${button('saveModel', '下载模型', 'Download', 'primary full space-top')}
  </form>`,
  )
  const form = $<HTMLFormElement>('modelForm')
  const input = $<HTMLInputElement>('modelName')
  const update = () => {
    const partial =
      form.querySelector<HTMLInputElement>('input[name=scope]:checked')?.value === 'selection'
    const data = partial && selection ? selection : all
    input.value = partial ? selectedName : p.name
    const cubes = data.parts.filter((n) => n.kind === 'cube').length
    $('modelCounts').innerHTML =
      `<span>${icon('Cuboid', 16)} ${cubes} 个方块</span><span>${icon('Folder', 16)} ${data.parts.length - cubes} 个分组</span><span>${icon('Image', 16)} ${data.textures.length} 张贴图</span>`
  }
  for (const r of form.querySelectorAll('input[name=scope]')) r.addEventListener('change', update)
  if (preferSelection && canSelect)
    form.querySelector<HTMLInputElement>('input[value=selection]')!.checked = true
  update()
}
export function saveModel(a: Studio) {
  const selected =
    document.querySelector<HTMLInputElement>('#modelForm input[name=scope]:checked')?.value ===
    'selection'
  const data = modelData(a.p, selected ? [s.selected, ...s.extra] : undefined, sample(a))
  const name = $<HTMLInputElement>('modelName')
    .value.trim()
    .replace(/\.mcmodel$/i, '')
    .trim()
  saveFile(modelJSON(a.p, data, name, inputAuthor()), safeName(name) + '.mcmodel')
  a.persist()
  $<HTMLDialogElement>('modal').close()
  notify('已导出 ' + name + '.mcmodel')
}
