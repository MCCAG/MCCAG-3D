import { openDB, saveFile, safeName } from './storage.ts'
import { uid } from './project.ts'
import { button, ib, esc, $, notify, showDialog } from './ui.ts'
import type { Studio } from './studio.ts'

export type Shelf = 'closet' | 'templates'
export interface Saved {
  id: string
  title: string
  note: string
  json: string
  preview: string
  time: number
}
export function filePick(
  a: Studio,
  accept: string,
  multiple: boolean,
  onFiles: (files: File[]) => Promise<void>,
) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = accept
  input.multiple = multiple
  input.onchange = () => {
    const files = Array.from(input.files ?? [])
    if (files.length) void onFiles(files).catch((e) => a.recover(e))
  }
  input.click()
}
const nameOf = (kind: Shelf) => (kind === 'closet' ? '配件库' : '我的模板')
export async function entries(kind: Shelf): Promise<Saved[]> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const get = db
      .transaction('draft')
      .objectStore('draft')
      .getAll(IDBKeyRange.bound(kind + '/ ', kind + '/~'))
    get.onsuccess = () => resolve((get.result as Saved[]).sort((a, b) => b.time - a.time))
    get.onerror = () => reject(Error('无法打开本机' + nameOf(kind)))
  })
}
export async function saveEntry(kind: Shelf, item: Pick<Saved, 'title' | 'note' | 'json' | 'preview'>) {
  const db = await openDB()
  const entry = { ...item, id: uid(), time: Date.now() }
  return new Promise<Saved>((resolve, reject) => {
    const tx = db.transaction('draft', 'readwrite')
    tx.oncomplete = () => resolve(entry)
    tx.onabort = () => reject(Error('浏览器存储空间不足，请下载到本机'))
    tx.objectStore('draft').put(entry, kind + '/' + entry.id)
  })
}
export async function removeEntry(kind: Shelf, id: string) {
  const db = await openDB()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('draft', 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(Error('未能从本机移除'))
    tx.objectStore('draft').delete(kind + '/' + id)
  })
}
export async function shelf(kind: Shelf, action?: string, id?: string) {
  const list = await entries(kind)
  const item = list.find((t) => t.id === id)
  const closet = kind === 'closet'
  const name = nameOf(kind)
  if (action === 'download' && item) {
    saveFile(item.json, safeName(item.title) + (closet ? '.mcmodel' : '.mccag3d'))
    return
  }
  if (action === 'delete' && item) {
    showDialog(
      '从本机移除',
      '<p class="note4">将「' +
        esc(item.title) +
        '」从' +
        name +
        '中移除，已放入场景的内容会保留。</p><div class="buttons4">' +
        button('x:' + kind, '取消', null, 'outline') +
        button('x:' + kind + ':remove:' + id, '移除', 'Trash2', 'primary') +
        '</div>',
    )
    return
  }
  if (action === 'remove' && item) {
    await removeEntry(kind, item.id)
    return shelf(kind)
  }
  const help = closet
    ? '选择场景中的配件即可收藏。挂点和局部偏移一并保存。'
    : '把一张皮肤 PNG 拖到模板上即可预览同款。也可以从模板开始批量出图。'
  const cards = list
    .map(
      (t) => `<div class="shelf-item4" data-shelf="${t.id}">
    <img src="${esc(t.preview)}" draggable="false" alt="">
    <div><strong>${esc(t.title)}</strong><p class="note4">${esc(t.note)}</p><div class="buttons4">
    ${button('x:' + kind + ':use:' + t.id, closet ? '试戴' : '做同款', 'WandSparkles', 'small secondary')}
    ${!closet ? button('x:batch:' + t.id, '批量', null, 'small outline') : ''}
    ${ib('x:' + kind + ':download:' + t.id, 'Download', '下载文件')}${ib('x:' + kind + ':delete:' + t.id, 'Trash2', '从本机移除')}</div></div></div>`,
    )
    .join('')
  const controls = closet
    ? button('crown', '星翼王冠', 'Crown', 'outline', '试戴示例配件') +
      button('x:collect', '收藏所选', 'Bookmark', 'secondary') +
      button('x:pixel', '像素配件', 'Plus', 'primary')
    : button('x:importTemplate', '从文件打开', 'FolderOpen', 'outline') +
      button('x:saveTemplate', '存为我的模板', 'Plus', 'primary')
  showDialog(
    name,
    '<p class="note4">' +
      help +
      ' 保存在当前浏览器，重要文件请另行下载。</p><div class="buttons4">' +
      controls +
      '</div><div class="shelf4">' +
      (cards || '<p class="dim">暂时没有收藏。</p>') +
      '</div>',
    true,
  )
}
export const closeShelf = () => $<HTMLDialogElement>('modal').close()
export async function retrieve(kind: Shelf, id: string) {
  const item = (await entries(kind)).find((t) => t.id === id)
  if (!item) throw Error('没有找到这份本机文件，请重新打开')
  return item
}
export function toastSaved(kind: Shelf) {
  notify('已存入本机' + nameOf(kind))
}
