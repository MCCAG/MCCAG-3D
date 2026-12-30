import { capture, still } from './capture.ts'
import { skinOf } from './project.ts'
import { snapshot } from './storage.ts'
import { hideScenery } from './sceneGraph.ts'
import { autoFrame } from './avatar.ts'
import { analyzeSkin, applySkin } from './images.ts'
import { openBatch } from './bundle.ts'
import { session as s } from './session.ts'
import type { Studio } from './studio.ts'
import { importUserFiles } from './files.ts'
import { imageFile } from './images.ts'
import { addGuests } from './groupPhoto.ts'
import { tryModel, makePixel } from './pixelDialog.ts'
import { hasPlayer } from './avatar.ts'
import { mounts } from './styleData.ts'
import { $, showDialog, button, esc, ib } from './ui.ts'
export function nextSkin(a: Studio) {
  $('skinQuick4')?.remove()
  const el = document.createElement('div')
  el.id = 'skinQuick4'
  el.className = 'panel'
  const quick =
    skinOf(a.p)?.h === 64
      ? button('x:checkArms', a.p.slim ? '细臂' : '宽臂', 'UserRound', 'small', '查看并切换手臂类型')
      : ''
  el.innerHTML =
    quick +
    button('x:avatar', '做头像', 'WandSparkles') +
    button('x:bundle', '做套图', 'Boxes', 'secondary') +
    button('x:motionGift', '做动图', 'Clapperboard') +
    ib('x:dismiss', 'X', '继续编辑')
  $('viewport').appendChild(el)
  const clear = (e: Event) => {
    if (!el.contains(e.target as Node) || e.type === 'click') {
      el.remove()
      document.removeEventListener('pointerdown', clear, true)
      document.removeEventListener('click', clear)
    }
  }
  document.addEventListener('pointerdown', clear, true)
  document.addEventListener('click', clear)
  if (a.p.slim) el.setAttribute('aria-label', '细臂皮肤 · 快速创作')
}
export async function smartDrop(a: Studio, files: File[], mount?: number, shift = false) {
  if (!files.length || $<HTMLDialogElement>('modal').open) return
  const f = files[0]
  if (shift || s.mode === 'paint') return importUserFiles(a, files)
  if (files.length === 1 && /\.mcmodel$/i.test(f.name) && mount !== undefined)
    return tryModel(a, f, mount)
  if (files.some((t) => !t.name.toLowerCase().endsWith('.png'))) return importUserFiles(a, files)
  const h = await imageFile(f, 'texture')
  const fits = h.w % 64 === 0 && h.w <= 1024 && (h.w === h.h || h.w === h.h * 2)
  if (!hasPlayer(a.p))
    return !fits && files.length === 1 ? makePixel(a, f, 9) : importUserFiles(a, files)
  if (files.length === 1 && !fits) return makePixel(a, f, mount ?? 0)
  if (
    files.length === 1 &&
    mount === undefined &&
    !a.p.parts.some((n) => n.role === 'guest_player') &&
    a.p.textures.find((n) => n.id === 'skin')?.name === '示例皮肤.png'
  )
    return importUserFiles(a, files, 'skin')
  const actions = [
    ['skin', '换主角皮肤', '用这张 PNG 替换当前皮肤，保留原姿势。'],
    ['pixel', '做成配件', '佩戴到' + mounts[mount ?? 0] + '，不替换皮肤。'],
    ['guest', '加入合影', '新增独立角色，自动站位。'],
    ['batch', '批量出图', '使用同一套摄影设置，逐个生成。'],
  ]
  const order = files.length > 1 ? [3, 2] : mount !== undefined ? [1, 0, 2] : [0, 2, 1]
  showDialog(
    '如何使用这' + (files.length > 1 ? '些' : '张') + '图片',
    `<p class="note4">${esc(f.name)}${files.length > 1 ? ' 等 ' + files.length + ' 张' : ''}</p><div class="dropChoices4">${order.map((j) => `<button data-intent="${actions[j][0]}"><b>${actions[j][1]}</b><span>${actions[j][2]}</span></button>`).join('')}</div>`,
  )
  for (const el of $('modal').querySelectorAll<HTMLButtonElement>('[data-intent]')) {
    el.onclick = async () => {
      try {
        const k = el.dataset.intent
        if (k === 'pixel') return await makePixel(a, f, mount ?? 0)
        if (k === 'guest') return await addGuests(a, files)
        if (k === 'batch') return await openBatch(a, files)
        await importUserFiles(a, files, 'skin')
      } catch (e) {
        await a.recover(e)
      }
    }
  }
}

export async function inspectArms(a: Studio) {
  const skin = skinOf(a.p)
  if (!skin || skin.h !== 64) throw Error('旧版皮肤使用宽臂模型')
  showDialog(
    '选择手臂类型',
    '<div class="compare4">' +
      ['宽臂', '细臂']
        .map(
          (label, i) =>
            '<div><canvas width="400" height="400" id="armsPreview' +
            i +
            '"></canvas>' +
            button(
              'arms:' + (i ? 'slim' : 'wide'),
              label + (a.p.slim === !!i ? ' · 当前' : ''),
              'UserRound',
              a.p.slim === !!i ? 'primary full' : 'secondary full',
            ) +
            '</div>',
        )
        .join('') +
      '</div>',
  )
  const target = $<HTMLCanvasElement>('armsPreview0')
  const traits = await analyzeSkin(skin.src)
  await capture(async (stage) => {
    for (let i = 0; i < 2; i++) {
      if (!target.isConnected) return
      const p = snapshot(a.p)
      applySkin(p, skin.src, skin.name, { ...traits, slim: !!i })
      hideScenery(p)
      delete p.photo
      for (const n of p.parts) if (n.role === 'guest_player' || n.wear) n.hidden = true
      Object.assign(p.camera, { kind: 'ortho', frame: '1:1', yaw: 18, pitch: 8, roll: 0, lens: 0 })
      Object.assign(p.world, { sky: 'gradient', top: '#c5e1ff', bottom: '#f3f7ff' })
      await stage.load(p)
      still(stage, p)
      autoFrame(stage, p)
      if (target.isConnected) stage.draw(p, 420, 420, false, $('armsPreview' + i))
    }
  })
}
