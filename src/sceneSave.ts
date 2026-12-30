import type { Project } from './project.ts'
import { modelData, modelJSON } from './mcmodel.ts'
import { saveFile, safeName } from './storage.ts'
import { button, $, showDialog, esc, notify } from './ui.ts'
import { setRoot } from './sceneGraph.ts'

export function sceneRoots(p: Project) {
  return p.parts.filter((n) => !n.parent && !n.role && !n.figure && (n.lamp || !n.hidden))
}
export function saveSceneDialog(p: Project, selected?: string) {
  const roots = sceneRoots(p)
  const choice = p.parts.find((n) => n.id === selected && n.setPiece) || setRoot(p)
  if (!roots.length && !choice) throw Error('请先添加布景或道具')
  showDialog(
    '保存场景',
    `<div class="sceneSave5">
 ${choice ? `<div class="row"><strong>${esc(choice.name)}</strong><button class="outline small" id="setOnly5">导出所选布景</button></div>` : ''}
 <h2>整套场景</h2>
 <div id="sceneRoots5">${roots.map((n, i) => `<label><input type="checkbox" checked value="${i}"><span>${esc(n.name)}</span><small>${n.lamp ? '灯光' : n.setPiece === 'set' ? '布景' : n.setPiece ? '道具' : '模型'}</small></label>`).join('')}</div>
 <p class="dim" id="sceneCount5"></p>
 <p class="dim">.mcmodel 包含完整贴图，不含人物、动画和机位。环境光和背景随工程保存。</p>
 <div class="buttons4">${button('save', '下载完整工程', 'Save', 'outline')}<button class="primary" id="setAll5">保存整套场景</button></div></div>`,
  )
  const checked = () =>
    Array.from(
      $('sceneRoots5').querySelectorAll<HTMLInputElement>('input:checked'),
      (el) => roots[Number(el.value)].id,
    )
  function count() {
    const ids = checked(),
      parts = ids.length ? modelData(p, ids).parts : []
    const lights = parts.filter((n) => n.lamp)
    const meshes = parts.filter((n) => n.kind === 'cube')
    $('sceneCount5').textContent =
      meshes.length +
      ' 个部件 · ' +
      lights.length +
      ' 盏灯' +
      (lights.length ? '（' + lights.map((n) => n.name).join('、') + '）' : '')
    $<HTMLButtonElement>('setAll5').disabled = !meshes.length
  }
  function download(ids: string[], name: string) {
    try {
      const data = modelData(p, ids)
      saveFile(modelJSON(p, data, name), safeName(name) + '.mcmodel')
      $<HTMLDialogElement>('modal').close()
    } catch (e) {
      notify(e instanceof Error ? e.message : '场景保存失败', true)
    }
  }
  $('sceneRoots5').onchange = count
  if (choice) $('setOnly5').onclick = () => download([choice.id], choice.name)
  $('setAll5').onclick = () => download(checked(), p.name + '-场景')
  count()
}
