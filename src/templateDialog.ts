import { sceneryIDs } from './sceneGraph.ts'
import { defaultSkin } from './studio.ts'
import type { Studio } from './studio.ts'
import { showDialog, esc, notify, $ } from './ui.ts'
import { capture, still } from './capture.ts'
import { autoFrame, hasPlayer } from './avatar.ts'
import { projectJSON, readProject, saveFile, safeName, parseData, snapshot } from './storage.ts'
import type { Project } from './project.ts'
import { newIdentity, skinOf } from './project.ts'
import type { Recipe } from './deliveryData.ts'
import { closeShelf, filePick, shelf, retrieve, saveEntry } from './localShelf.ts'
import { defaultWear, dressCharacter, readCharacter, reusable } from './templateData.ts'
import type { Character } from './templateData.ts'
import { openBatch } from './bundle.ts'

async function previewProject(p: Project, target: HTMLCanvasElement) {
  return capture(async (stage) => {
    await stage.load(p)
    still(stage, p)
    const [a, b] = p.camera.frame === '自由' ? [1, 1] : p.camera.frame.split(':').map(Number)
    stage.draw(
      p,
      Math.round(460 * Math.min(1, a / b)),
      Math.round(460 * Math.min(1, b / a)),
      false,
      target,
    )
    return target.toDataURL()
  })
}
export function saveTemplate(a: Studio, source = a.p, r?: Recipe) {
  if (!hasPlayer(source)) throw Error('请先打开一个玩家工程')
  const background = !!source.world.background
  const sets = sceneryIDs(source)
  for (const n of source.parts) if (n.lamp) sets.add(n.id)
  const extras = source.parts.filter((n) => !n.role && !sets.has(n.id) && n.kind === 'cube').length
  const wearable = source.parts.some((n) => n.wear)
  const keep = (id: string, label: string, checked = false) =>
    `<label class="toggle row"><span>${label}</span><input type="checkbox" id="${id}" ${checked ? 'checked' : ''}></label>`
  showDialog(
    '存为我的模板',
    `<div class="studio-split4">
    <div><canvas class="mini-stage4 template-img4" id="sampleTemplate4" width="460" height="460"></canvas><p class="note4" id="include4"></p></div>
    <div><label class="field4">模板名<input type="text" maxlength="60" class="text-field" id="tmplName4" value="我的摄影模板"></label>
    <p class="note4">保留姿势、机位、布光与出图设置。主角换成示例皮肤，移除合影角色和署名。</p>
    ${wearable ? keep('fixedGear4', '内置装扮与持物', true) : ''}
    ${sets.size ? keep('keepSetAssets4', '布景、道具和局部灯光') : ''}
    ${extras ? keep('keepExtra4', '自定义配件与原贴图') : ''}
    ${background ? keep('keepBg4', '自定义背景图片') : ''}
    ${keep('keepWords4', '海报文字、署名与文件前缀')}
    </div></div>
    <p class="dim">清除网站数据会移除本地模板，重要模板请下载。</p>
    <div class="buttons4 space-top"><button class="outline" id="portable4">下载模板工程</button><button class="primary" id="local4">存入浏览器</button></div>`,
    true,
  )
  const input = (id: string) => $<HTMLInputElement>(id)
  let serial = 0,
    preview: string,
    clean: Project | undefined
  const update = async () => {
    const token = ++serial
    input('local4').disabled = input('portable4').disabled = true
    const keep = {
      sets: !!input('keepSetAssets4')?.checked,
      background: !!input('keepBg4')?.checked,
      accessories: !!input('keepExtra4')?.checked,
      credits: input('keepWords4').checked,
    }
    if (input('fixedGear4')) input('fixedGear4').disabled = keep.accessories
    const p = reusable(source, defaultSkin, input('tmplName4').value, keep, r)
    if (!keep.accessories && input('fixedGear4')?.checked) await defaultWear(source, p)
    if (token !== serial || !$('include4')) return
    const data = await previewProject(p, $('sampleTemplate4'))
    if (token !== serial || !$('include4')) return
    const included = ['示例皮肤', ...p.textures.filter((t) => t.id !== 'skin').map((t) => t.name)]
    if (p.world.background) included.push('原背景')
    if (keep.credits) included.push('原文字')
    if (keep.sets) included.push('布景道具与原贴图')
    if (keep.accessories) included.push('原配件名称与来源')
    $('include4').textContent = '随模板保存 · ' + included.join('、')
    preview = data
    clean = p
    input('local4').disabled = input('portable4').disabled = false
  }
  for (const f of $('modal').querySelectorAll<HTMLInputElement>('input[type=checkbox]'))
    f.onchange = () => void update().catch((e) => a.recover(e))
  const save = async (local: boolean) => {
    if (!clean) return
    try {
      const name = input('tmplName4').value.trim()
      if (!name) throw Error('请输入模板名')
      clean.name = name
      const json = projectJSON(clean)
      if (local) {
        input('local4').disabled = true
        await saveEntry('templates', {
          title: name,
          preview,
          note: clean.clips.length + ' 段动画 · ' + (clean.shots?.length ?? 0) + ' 个机位',
          json,
        })
        await openTemplates(a)
      } else saveFile(json, safeName(name) + '-同款.mccag3d')
    } catch (e) {
      if (input('local4')) input('local4').disabled = false
      await a.recover(e)
    }
  }
  $('local4').onclick = () => void save(true)
  $('portable4').onclick = () => void save(false)
  void update().catch((e) => a.recover(e))
}
export async function templateFromId(id: string) {
  const t = await retrieve('templates', id)
  return readProject(parseData(t.json)).project
}
export async function useTemplate(a: Studio, p: Project, file?: File) {
  let skin: Character | undefined
  if (file) skin = await readCharacter(file)
  else {
    const current = skinOf(a.p)
    if (current)
      skin = {
        ...current,
        slim: a.p.slim,
        old: current.h === 32,
        opaqueHat: !a.p.parts.some((n) => n.id === 'head-outer'),
      }
  }
  const render = async () => {
    const next = skin ? dressCharacter(p, skin) : snapshot(p)
    next.identity = newIdentity()
    showDialog(
      '做同款 · ' + p.name,
      `<div class="studio-split4">
      <canvas id="same4" class="mini-stage4 template-img4" width="460" height="460"></canvas><div>
      <p class="note4">预览使用${esc(skin?.name ?? '示例皮肤')}。应用后创建独立副本，可撤销返回原工程。</p>
      <button id="pickSame4" class="secondary full">更换皮肤 PNG</button>
      <button id="fitSame4" class="outline full space-top">按新角色自动取景</button>
      <button id="applySame4" class="primary full space-top">新建副本</button>
      <button id="useBatch4" class="quiet full space-top">批量套用</button>
      </div></div>`,
      true,
    )
    const target = $<HTMLCanvasElement>('same4')
    $('pickSame4').onclick = () =>
      filePick(a, '.png', false, async (files) => useTemplate(a, p, files[0]))
    $('fitSame4').onclick = async () => {
      await capture(async (stage) => {
        await stage.load(next)
        still(stage, next)
        autoFrame(
          stage,
          next,
          next.photo?.onlyHead ? 'face' : (next.photo?.preset ?? 0) >= 21 ? 'half' : 'full',
        )
      })
      await previewProject(next, target)
    }
    $('applySame4').onclick = async () => {
      closeShelf()
      await a.replace(next, 'photo')
      notify('已创建同款副本，撤销可回到之前的工程')
    }
    $('useBatch4').onclick = () => void openBatch(a, [], p)
    await previewProject(next, target)
  }
  await render()
}
export async function openTemplates(a: Studio, action?: string, id?: string) {
  if (action === 'use' && id) return useTemplate(a, await templateFromId(id))
  await shelf('templates', action, id)
  for (const el of $('modal').querySelectorAll<HTMLElement>('[data-shelf]')) {
    el.ondragover = (e) => {
      e.preventDefault()
      e.stopPropagation()
      el.classList.add('drag4')
    }
    el.ondragleave = () => el.classList.remove('drag4')
    el.ondrop = async (e) => {
      e.preventDefault()
      e.stopPropagation()
      el.classList.remove('drag4')
      const files = Array.from(e.dataTransfer?.files ?? [])
      if (!files.length) return
      try {
        const p = await templateFromId(el.dataset.shelf!)
        if (files.length > 1) await openBatch(a, files, p)
        else await useTemplate(a, p, files[0])
      } catch (e) {
        await a.recover(e)
      }
    }
  }
}
export function pickTemplate(a: Studio) {
  filePick(a, '.mccag3d', false, async (files) => {
    if (files[0].size > 32 * 1024 * 1024) throw Error('工程请控制在 32 MB 内')
    const p = readProject(parseData(await files[0].text())).project
    await useTemplate(a, p)
  })
}
