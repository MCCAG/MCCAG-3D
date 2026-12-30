import {
  accessoryOf,
  anchors,
  appendPixel,
  available,
  fromPixels,
  pixelOptions,
  wearAt,
} from './accessory.ts'
import type { Stamp, PixelOptions } from './accessory.ts'
import type { Studio } from './studio.ts'
import { autoFrame, hasPlayer } from './avatar.ts'
import { canvas, capture, syncScene } from './capture.ts'
import { session as s } from './session.ts'
import { button, notify, showDialog, $, ib } from './ui.ts'
import { blank, clamp, round } from './project.ts'
import type { Project } from './project.ts'
import { mounts } from './styleData.ts'
import { imageFile } from './images.ts'
import { snapshot, saveFile, safeName, parseData } from './storage.ts'
import { modelData, modelJSON, readModel } from './mcmodel.ts'
import { appendModel } from './files.ts'
import { closeShelf, filePick, retrieve, saveEntry, shelf } from './localShelf.ts'
import { imageOf } from './mesh.ts'

const bow =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAuklEQVR4nGNgoBZoUQ/9D8MkqwEJ/D91F47RFcH46GpQNX97+/9/7w4IRjMIrhEmD1ILMwSuACYJxTdMC+AGgNjo8tgNCGgDY5jm3RkyYAw3BCqP0wCQImTN/+9Gg52LbAjcNSgG4LD98xI9sCG4XIEwAKoRGWPzAjIG6UGJCXiIQ21AFsMljjWhIMcCTBw5FnAmNPTYQE9IGKGP03akgESWgwcgNlfAbEdOONgMQE6ZKIbgSvvE8ikCAH9myg91rYJ7AAAAAElFTkSuQmCC'
function mountsInput(p: Project, mount: number) {
  return (
    '<label class="field4">挂点<select id="mount4">' +
    mounts
      .map((m, i) =>
        available(p, i)
          ? '<option value="' + i + '" ' + (mount === i ? 'selected' : '') + '>' + m + '</option>'
          : '',
      )
      .join('') +
    '</select></label>'
  )
}
export function localRange(
  key: string,
  name: string,
  num: number,
  min: number,
  max: number,
  step = 1,
  unit = '',
) {
  return `<label class="scale4"><span>${name}<output>${num}${unit}</output></span><input type="range" data-tweak="${key}" min="${min}" max="${max}" step="${step}" value="${num}" data-unit="${unit}" style="--v:${((num - min) * 100) / (max - min)}%"></label>`
}
export function brushRange(el: HTMLInputElement) {
  const v = Number(el.value)
  el.style.setProperty('--v', ((v - Number(el.min)) * 100) / (Number(el.max) - Number(el.min)) + '%')
  const out = el.parentElement?.querySelector('output')
  if (out) out.textContent = v + (el.dataset.unit ?? '')
  return v
}
function input(key: string) {
  return $<HTMLInputElement>(key)
}
export async function modelPreview(project: Project) {
  return capture(async (stage) => {
    const c = canvas(),
      p = snapshot(project)
    p.world.sky = 'clear'
    p.world.shadow = false
    p.camera.frame = '1:1'
    await stage.load(p, true)
    autoFrame(stage, p)
    stage.draw(p, 224, 224, false, c)
    return c.toDataURL()
  })
}
export async function collect(a: Studio, selected = s.selected) {
  const n = accessoryOf(a.p, selected)
  if (!n) throw Error('请先在场景里选中一个配件或自建方块')
  const data = modelData(a.p, [n.id])
  const model = modelJSON(a.p, data, n.name)
  const p = readModel(JSON.parse(model))
  const preview = await modelPreview(p)
  const mount = p.parts.find((n) => !n.parent)?.mount
  await saveEntry('closet', {
    title: p.name,
    note:
      (mount !== undefined ? mounts[mount] + ' · ' : '') +
      p.parts.filter((t) => t.kind === 'cube').length +
      ' 个方块',
    json: model,
    preview,
  })
  await shelf('closet')
}
function mountPreview(a: Studio, p: Project, target: HTMLCanvasElement, i: number, spin: number) {
  return capture(async (stage) => {
    if (!target.isConnected) return
    p.camera.frame = '1:1'
    p.camera.kind = 'ortho'
    p.camera.yaw = spin
    p.camera.pitch = 10
    p.camera.lens = p.camera.roll = 0
    p.world.sky = 'gradient'
    p.world.top = '#d4e7ff'
    p.world.bottom = '#fffaff'
    p.world.shadow = false
    delete p.photo
    await stage.load(p, true)
    syncScene(stage, p)
    autoFrame(stage, p, hasPlayer(a.p) && [0, 1].includes(i) ? 'half' : 'full', 0.79)
    stage.draw(p, 540, 540, false, target)
  })
}
function tryMount(a: Studio, b: Project, anchor?: number) {
  const group = b.parts.filter((n) => !n.parent)
  const mount = anchor ?? group[0]?.mount ?? (hasPlayer(a.p) ? 0 : 9)
  let i = available(a.p, mount) ? mount : 9
  showDialog(
    '试戴 · ' + b.name,
    `<div class="studio-split4"><canvas id="try4" class="mini-stage4" width="540" height="540"></canvas><div>${mountsInput(a.p, i)}${localRange('turn', '观察角度', 20, -180, 180, 1, '°')}<p class="note4">确认后会放到场景中，仍可在建模里改位置、角度和每个方块。</p>
    <div class="buttons4">${button('close', '取消', null, 'outline')}<button id="wear4" class="primary">放入场景</button></div></div></div>`,
    true,
  )
  const preview = () => {
    const p = snapshot(a.p),
      copy = snapshot(b)
    i = Number(input('mount4').value)
    const root = copy.parts.filter((n) => !n.parent)
    if (
      root.length === 1 &&
      root[0].kind === 'group' &&
      (root[0].mount !== undefined || root[0].pos.every((x) => !x))
    ) {
      wearAt(root[0], i)
    } else {
      for (const n of root) {
        n.parent = anchors[i].parent
        n.pos = n.pos.map((x, k) => x + anchors[i].pos[k]) as typeof n.pos
        n.rot[1] += anchors[i].rot[1]
      }
    }
    p.parts.push(...copy.parts)
    p.textures.push(...copy.textures)
    void mountPreview(
      a,
      p,
      $('try4'),
      i,
      Number(document.querySelector<HTMLInputElement>('[data-tweak=turn]')!.value),
    ).catch((e) => a.recover(e))
  }
  $('mount4').onchange = preview
  document.querySelector<HTMLInputElement>('[data-tweak=turn]')!.oninput = (e) => {
    brushRange(e.target as HTMLInputElement)
    preview()
  }
  $('wear4').onclick = async () => {
    try {
      closeShelf()
      await appendModel(a, { project: b, warnings: [] }, anchors[i].parent, i)
    } catch (e) {
      await a.recover(e)
    }
  }
  preview()
}
export async function tryModel(a: Studio, file: File, mount?: number) {
  if (file.size > 32 * 1024 * 1024) throw Error('模型请控制在 32 MB 内')
  if (a.busy || a.exporting) return
  a.busy = true
  try {
    const data = parseData(await file.text())
    const model = readModel(data, true)
    const scene = model.parts.some((n) => n.setPiece || n.lamp || n.figure)
    const actor = (data as Project).parts.some((n) => n.role === 'player' || n.role === 'guest_player')
    const anchor = mount ?? model.parts.find((n) => !n.parent && n.mount !== undefined)?.mount
    if (!scene && !actor && anchor !== undefined && hasPlayer(a.p)) return tryMount(a, model, anchor)
    await appendModel(a, { project: model, warnings: [] }, null)
    notify('已加入场景 · ' + model.name)
  } finally {
    a.busy = false
  }
}
export function pixelStart(a: Studio, anchor?: number) {
  showDialog(
    '像素配件',
    '<p class="note4">选择透明 PNG，轮廓会变成有厚度的方块。支持皮肤尺寸的图片，保留当前角色。</p><div class="buttons4"><button id="pickPixel4" class="primary">选择 PNG</button><button id="samplePixel4" class="outline">试用星糖蝴蝶结</button></div>',
  )
  const mount = anchor ?? (hasPlayer(a.p) ? 0 : 9)
  $('pickPixel4').onclick = () =>
    filePick(a, '.png', false, async (files) => makePixel(a, files[0], mount))
  $('samplePixel4').onclick = async () => {
    const img = await imageOf(bow),
      c = canvas()
    c.width = img.width
    c.height = img.height
    c.getContext('2d')!.drawImage(img, 0, 0)
    showPixel(a, c, '星糖蝴蝶结', mount)
  }
}
export async function makePixel(a: Studio, file: File, anchor: number) {
  const source = await imageFile(file, 'texture')
  showPixel(a, source.ctx.canvas, file.name.replace(/\.png$/i, '').slice(0, 80), anchor)
}

function showPixel(a: Studio, src: HTMLCanvasElement, name: string, anchor: number) {
  const state = pixelOptions(available(a.p, anchor) ? anchor : 9)
  let stamp = fromPixels(src, name),
    turn = anchor === 2 ? 165 : 15
  let gen = 0,
    spin = false,
    frame = 0
  const limit = Math.min(560, 1023 - a.p.parts.length)
  state.flat = stamp.tiles.length > limit
  const resetRot = () => {
    state.rot = [...anchors[state.mount].rot]
    turn = state.mount === 2 ? 165 : 15
  }
  const tweaks = () =>
    localRange('width', '大小', state.width, 1, 24, 0.1) +
    localRange('depth', '厚度', state.depth, 0.05, 4, 0.05) +
    ['左右', '高低', '前后']
      .map((v, i) => localRange('p' + i, v, state.offset[i], -12, 12, 0.1))
      .join('') +
    ['俯仰', '转向', '倾斜']
      .map((v, i) => localRange('r' + i, v, state.rot[i], -180, 180, 1, '°'))
      .join('')
  showDialog(
    '像素配件 · ' + name,
    `<div class="studio-split4 pixel4">
    <div><canvas id="try4" width="540" height="540" class="mini-stage4"></canvas>
    <div class="row space-top"><span id="count4"></span><button id="spin4" class="secondary small">转一圈</button></div>
    <p class="note4">拖动画面微调位置，右键拖动查看背面。</p>
    <div class="buttons4"><label><input type="checkbox" id="mirror4"> 左右镜像</label><label><input type="checkbox" id="flat4" ${state.flat ? 'checked' : ''}> 平面贴片</label></div>
    </div>
    <div class="pixel-control4">${mountsInput(a.p, state.mount)}
      <label class="field4">轮廓精度<select id="resolution4"><option value="64">原图，最长 64 像素</option><option value="32">最长 32 像素</option><option value="16">最长 16 像素</option></select></label>
      <div id="tweak4">${tweaks()}</div>
    </div></div>
    <div class="buttons4 space-top">${ib('close', 'X', '取消')}<button id="pixelSave4" class="outline">下载模型</button><button id="pixelCollect4" class="secondary">佩戴并收藏</button><button id="putPixel4" class="primary">放入场景</button></div>`,
    true,
  )
  const target = $<HTMLCanvasElement>('try4')
  const active = () => target.isConnected && $<HTMLDialogElement>('modal').open
  const update = () => {
    const token = ++gen
    if (!active()) return
    const count = stamp.tiles.length
    const blocked = count > limit && !state.flat
    $('count4').textContent = blocked
      ? '方块过多，请降低精度'
      : state.flat
        ? '已简化为 1 个贴片'
        : count + ' 个可编辑方块'
    for (const id of ['putPixel4', 'pixelCollect4', 'pixelSave4'])
      $<HTMLButtonElement>(id).disabled = blocked
    if (blocked) return
    requestAnimationFrame(async () => {
      if (!active() || gen !== token) return
      const p = state.mount === 9 ? blank() : snapshot(a.p)
      try {
        appendPixel(p, stamp, state)
        await mountPreview(a, p, target, state.mount, turn)
      } catch (e) {
        await a.recover(e)
      }
      if (active() && token === gen && spin) {
        turn = turn >= 180 ? -180 : turn + 4
        frame = window.setTimeout(update, 55)
      }
    })
  }
  $('tweak4').oninput = (e) => {
    const el = e.target as HTMLInputElement,
      k = el.dataset.tweak!,
      v = brushRange(el)
    if (k === 'width' || k === 'depth') state[k] = v
    else (k[0] === 'r' ? state.rot : state.offset)[Number(k[1])] = v
    update()
  }
  $('spin4').onclick = () => {
    spin = !spin
    $('spin4').textContent = spin ? '停止旋转' : '转一圈'
    clearTimeout(frame)
    update()
  }
  $('mount4').onchange = () => {
    state.mount = Number(input('mount4').value)
    state.offset = [0, 0, 0]
    resetRot()
    $('tweak4').innerHTML = tweaks()
    update()
  }
  $('flat4').onchange = () => {
    state.flat = input('flat4').checked
    update()
  }
  $('mirror4').onchange = () => {
    state.mirror = input('mirror4').checked
    update()
  }
  $('resolution4').onchange = () => {
    try {
      stamp = fromPixels(src, name, Number(input('resolution4').value))
      if (stamp.tiles.length <= limit) state.flat = input('flat4').checked = false
      update()
    } catch (e) {
      void a.recover(e)
    }
  }
  target.onpointerdown = (e) => {
    target.setPointerCapture(e.pointerId)
    const [x, y] = state.offset,
      angle = turn
    target.onpointermove = (t) => {
      if (e.button === 2) turn = clamp(angle + (e.clientX - t.clientX), -180, 180)
      else {
        const factor = state.mount < 2 ? 16 : 38
        state.offset[0] = round(
          clamp(x + ((t.clientX - e.clientX) * factor) / target.clientWidth, -12, 12),
        )
        state.offset[1] = round(
          clamp(y + ((e.clientY - t.clientY) * factor) / target.clientWidth, -12, 12),
        )
        $('tweak4').innerHTML = tweaks()
      }
      update()
    }
    target.onlostpointercapture = () => (target.onpointermove = null)
  }
  $('pixelSave4').onclick = () => {
    try {
      savePixel(a, stamp, state)
      $('count4').textContent = '已下载 .mcmodel'
    } catch (e) {
      void a.recover(e)
    }
  }
  const put = async (keep: boolean) => {
    if (a.busy) return
    a.busy = true
    try {
      spin = false
      closeShelf()
      await a.commit(() => {
        const root = appendPixel(a.p, stamp, state)
        s.collapsed.add(root.id)
        if (root.parent) s.collapsed.delete(root.parent)
        s.selected = root.id
        s.extra.clear()
        s.texture = stamp.texture.id
        s.mode = 'model'
        s.tool = 'move'
      }, 'fit')
      if (keep) await collect(a)
      else notify('已放入场景，可展开分组编辑每个方块')
    } catch (e) {
      await a.recover(e)
    } finally {
      a.busy = false
    }
  }
  $('putPixel4').onclick = () => void put(false)
  $('pixelCollect4').onclick = () => void put(true)
  update()
}
function savePixel(a: Studio, stamp: Stamp, state: PixelOptions) {
  const p = snapshot(a.p)
  const n = appendPixel(p, stamp, state)
  saveFile(modelJSON(p, modelData(p, [n.id]), stamp.name), safeName(stamp.name) + '.mcmodel')
}
export async function closet(a: Studio, arg: string, option: string) {
  if (arg !== 'use') return shelf('closet', arg, option)
  const item = await retrieve('closet', option)
  tryMount(a, readModel(JSON.parse(item.json), true))
}
