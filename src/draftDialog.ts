import { button, esc, ib, showDialog } from './ui.ts'
import type { Studio } from './studio.ts'
import {
  getDraft,
  projectJSON,
  readProject,
  recentDrafts,
  removeDraft,
  safeName,
  saveFile,
} from './storage.ts'

export async function draftAction(a: Studio, [intent, key]: string[]) {
  if (intent && key) {
    const data = await getDraft(key)
    if (!data) throw Error('草稿已移除')
    if (intent === 'ask') {
      showDialog(
        '删除草稿',
        `<p>从当前浏览器删除「${esc(data.name)}」？此操作无法撤销。</p><div class="buttons4">${button('drafts', '返回', null, 'outline')}${button('drafts:remove:' + key, '删除草稿', 'Trash2', 'primary')}</div>`,
      )
      return
    }
    if (intent === 'remove') await removeDraft(key)
    else {
      const { project, workspace } = readProject(data)
      if (intent === 'download')
        saveFile(projectJSON(project, data.workspace), safeName(project.name) + '.mccag3d')
      if (intent === 'open') {
        await a.replace(
          project,
          project.parts.some((n) => n.role === 'player') ? 'photo' : 'model',
          workspace,
        )
        return
      }
    }
  }
  if (a.saving) await a.persistNow()
  const rows = await recentDrafts()
  const content = rows
    .map((d) => {
      const when = new Date(d.updated).toLocaleString('zh-CN', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
      return (
        '<div class="draftItem5"><div><strong>' +
        esc(d.name) +
        '</strong><small>' +
        esc(when) +
        (d.current ? ' · 当前' : '') +
        '</small></div>' +
        (d.current ? '' : button('drafts:open:' + d.key, '打开', null, 'secondary small')) +
        ib('drafts:download:' + d.key, 'Download', '下载工程') +
        (d.current ? '' : ib('drafts:ask:' + d.key, 'Trash2', '删除草稿')) +
        '</div>'
      )
    })
    .join('')
  showDialog(
    '最近草稿',
    (content || '<p>编辑后会自动保存草稿。</p>') +
      '<p class="dim">草稿存在当前浏览器。清除网站数据前，请下载工程。</p>',
  )
}
