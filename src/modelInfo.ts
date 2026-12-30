import type { Project, Part, ModelSource } from './project.ts'
import { descendants } from './project.ts'
import { find } from './actions.ts'
import { generator, collectSources } from './provenance.ts'
import { $, button, esc, showDialog } from './ui.ts'

function row(label: string, value: string, code = false) {
  return (
    '<dt>' + esc(label) + '</dt><dd>' + (code ? '<code>' + esc(value) + '</code>' : esc(value)) + '</dd>'
  )
}
function originRows(source: ModelSource) {
  return (
    row('模型名称', source.name) +
    row('作者', source.author || '未署名') +
    row('模型编号', source.modelId, true) +
    row('来源工程', source.sourceProjectId, true) +
    (source.savedAt
      ? row('导出时间', new Date(source.savedAt).toLocaleString('zh-CN', { hour12: false }))
      : '')
  )
}
export function modelInfo(p: Project, target?: Part) {
  // A click on a cube inside an accessory should identify the accessory, not its host.
  let root = target
  let currentPart = target
  while (currentPart) {
    if (currentPart.origins?.length) {
      root = currentPart
      break
    }
    if (!currentPart.role || target?.role) root = currentPart
    currentPart = find(p, currentPart.parent)
  }
  const branch = root ? descendants(p.parts, root.id) : undefined
  const parts = branch ? p.parts.filter((n) => branch.has(n.id)) : p.parts
  const primary = root?.origins?.[0]
  const others = collectSources(parts).filter((m) => m.modelId !== primary?.modelId)
  const title = primary?.name || root?.name || p.name
  const cubes = parts.filter((n) => n.kind === 'cube').length
  const textures = new Set(
    parts.flatMap((n) => Object.values(n.faces).map((f) => f.texture)).filter(Boolean),
  )
  const counts =
    cubes + ' 个方块　·　' + (parts.length - cubes) + ' 个分组　·　' + textures.size + ' 张贴图'
  const current =
    row('工程名称', p.name) +
    row('作者', p.identity.author || '未署名') +
    row('工程编号', p.identity.projectId, true) +
    row('创建时间', new Date(p.identity.createdAt).toLocaleString('zh-CN', { hour12: false }))
  const sources = others
    .map(
      (m) => '<details><summary>' + esc(m.name) + '</summary><dl>' + originRows(m) + '</dl></details>',
    )
    .join('')
  showDialog(
    '模型信息',
    `<section class="model-info">
    <h3>${esc(title)}</h3><p>${counts}</p>
    <dl>${primary ? originRows(primary) : current}
    ${row('编辑器', generator.name + ' v' + (primary?.version || generator.version))}${row('网站', generator.website)}</dl>
    ${primary ? '<details><summary>当前工程</summary><dl>' + current + '</dl></details>' : ''}
    ${sources ? '<details><summary>其他引用模型 · ' + others.length + '</summary>' + sources + '</details>' : ''}
    ${button('copyModelInfo', '复制模型信息', 'Copy', 'secondary full space-top')}
  </section>`,
  )
  const panel = $('modal').querySelector<HTMLElement>('.model-info')!
  const copy = panel.querySelector<HTMLButtonElement>('button')!
  copy.onclick = async (e) => {
    e.stopPropagation()
    const lines = [
      title,
      counts,
      ...Array.from(
        panel.querySelectorAll('dt'),
        (dt) => dt.textContent + '　' + dt.nextElementSibling?.textContent,
      ),
    ]
    const text = lines.join('\n')
    try {
      await navigator.clipboard.writeText(text)
      copy.querySelector('span')!.textContent = '已复制'
    } catch {
      const field = panel.querySelector('textarea') ?? document.createElement('textarea')
      field.className = 'copy-text'
      field.readOnly = true
      field.value = text
      panel.append(field)
      field.select()
      copy.querySelector('span')!.textContent = '按 Ctrl+C 复制'
    }
  }
}
