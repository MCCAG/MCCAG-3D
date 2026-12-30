import { session as s } from './session.ts'
import { colorRegion, swatches, replaceHue, edges, rimSamples, faceNames, hexOf } from './colorTools.ts'
import type { Rim } from './colorTools.ts'
import { showDialog, esc, $, button, notify } from './ui.ts'
import type { Studio } from './studio.ts'
import { snapshot } from './storage.ts'
import { capture, canvas, syncScene } from './capture.ts'
import { localRange, brushRange } from './pixelDialog.ts'
import { autoFrame, hasPlayer } from './avatar.ts'
import { find, locked } from './actions.ts'
import { skinParts, skinOf } from './project.ts'
import type { Part } from './project.ts'
import { closeShelf } from './localShelf.ts'
import { applySkin, analyzeSkin } from './images.ts'

const input = (k: string) => $<HTMLInputElement>(k)
const option = (n: Part, v: string) =>
  '<option value="' + n.id + '" ' + (n.id === v ? 'selected' : '') + '>' + esc(n.name) + '</option>'
function cubes(a: Studio, boxes = false) {
  const result = a.p.parts.filter(
    (n) =>
      n.kind === 'cube' && (!boxes || !n.primitive) && Object.values(n.faces).some((f) => !!f.texture),
  )
  if (!result.length) throw Error('请先选择有贴图的部件')
  const current =
    result.find((n) => n.id === s.selected) ??
    result.find((n) => n.parent === s.selected) ??
    result.find((n) => n.id === 'body-base' && s.texture === 'skin') ??
    result.find((n) => Object.values(n.faces).some((f) => f.texture === s.texture)) ??
    result[0]
  return { result, current }
}
export function recolor(a: Studio) {
  const { result, current } = cubes(a)
  const target =
    Object.values(current.faces).find((f) => f.texture === s.texture)?.texture ??
    Object.values(current.faces).find((f) => f.texture)?.texture
  const tile = a.stage.model.tiles.get(target ?? '')
  if (!tile) throw Error('请先选择贴图')
  const available = result.filter(
    (n) => !locked(a.p, n) && Object.values(n.faces).some((f) => f.texture === target),
  )
  if (!available.length) throw Error('当前贴图没有可编辑的部件，请先解锁')
  const { width: w, height: h } = tile.canvas
  const original = tile.ctx.getImageData(0, 0, w, h)
  const candidates = ['#49bbe4', '#ff809d', '#8980f6', '#9edd8f', '#ffbf64', '#466093']
  showDialog(
    '局部换色',
    `<div class="studio-split4">
   <div>
    <canvas id="dyeSample4" class="mini-stage4" width="420" height="420"></canvas>
    <div class="row space-top"><button id="dyeBefore4" class="secondary small">按住看原色</button><span id="dyeCount4" class="note4"></span></div>
   </div>
   <div>
    <label class="field4">只修改这个部件<select id="dyePart4">${available.map((n) => option(n, current.id)).join('')}</select></label>
    <p class="note4">从部件取色，或点下方色块选择原色。</p>
    <div id="dyePalette4" class="dye-swatches4"></div>
    <div class="dye-fields4"><label>原色<input type="color" id="source4"></label> → <label>换为<input type="color" id="dest4" value="${s.ink}"></label></div>
    <div id="dyeTargets4" class="dye-swatches4"></div>
    ${localRange('tolerance', '近似色范围', 32, 0, 160)}
    <label class="toggle row">保留明暗<input id="keepLight4" type="checkbox" checked></label>
    <p class="note4">透明区域和与其他部件共用的像素会保留。可拖动左侧预览旋转。</p>
   </div></div>
   <div class="buttons4 space-top">${button('close', '取消', null, 'outline')}<button id="dyeApply4" class="primary">应用换色</button></div>`,
    true,
  )
  const preview = $<HTMLCanvasElement>('dyeSample4')
  let scope: Uint8Array,
    serial = 0,
    yaw = a.p.camera.yaw,
    peek = false
  const resultCanvas = canvas()
  resultCanvas.width = w
  resultCanvas.height = h
  const g = resultCanvas.getContext('2d')!
  const tolerance = $('modal').querySelector<HTMLInputElement>('[data-tweak=tolerance]')!
  const draw = () => {
    const token = ++serial
    requestAnimationFrame(() => {
      if (!preview.isConnected || token !== serial) return
      const p = snapshot(a.p)
      if (!peek) p.textures.find((t) => t.id === target)!.src = resultCanvas.toDataURL()
      p.camera = { ...p.camera, yaw, roll: 0, lens: 0, frame: '1:1', kind: 'ortho' }
      delete p.photo
      delete p.face
      p.world.sky = 'gradient'
      p.world.top = '#d8e8ff'
      p.world.bottom = '#ffffff'
      void capture(async (stage) => {
        if (!preview.isConnected || token !== serial) return
        await stage.load(p)
        syncScene(stage, p)
        autoFrame(stage, p, input('dyePart4')?.value?.startsWith('head-') ? 'face' : 'full')
        stage.draw(p, 440, 440, false, preview)
        preview.dataset.done = 'true'
      }).catch((e) => a.recover(e))
    })
  }
  const update = () => {
    const { next, count } = replaceHue(
      original.data,
      scope,
      input('source4').value,
      input('dest4').value,
      Number(tolerance.value),
      input('keepLight4').checked,
    )
    const data = g.createImageData(w, h)
    data.data.set(next)
    g.putImageData(data, 0, 0)
    $('dyeCount4').textContent = count + ' 个像素'
    input('dyeApply4').disabled = !count || input('source4').value === input('dest4').value
    draw()
  }
  const palette = (el: string, colors: string[], field: string) => {
    $(el).innerHTML = colors
      .map(
        (c) =>
          `<button title="${c}" aria-label="${c}" style="background:${c}" data-swatch="${c}"></button>`,
      )
      .join('')
    for (const b of $(el).querySelectorAll('button'))
      b.onclick = () => {
        input(field).value = b.dataset.swatch!
        update()
      }
  }
  const select = () => {
    scope = colorRegion(a.p, input('dyePart4').value, target!, w, h)
    const colors = swatches(original.data, scope)
    palette('dyePalette4', colors, 'source4')
    const top = colors
      .map((c) => ({
        c,
        count: colors.filter((d) =>
          [1, 3, 5].every(
            (i) => Math.abs(parseInt(c.slice(i, i + 2), 16) - parseInt(d.slice(i, i + 2), 16)) < 40,
          ),
        ).length,
      }))
      .sort((a, b) => b.count - a.count)
    input('source4').value = colors.includes(s.ink) ? s.ink : (top[0]?.c ?? '#aaaaaa')
    if (input('dest4').value === input('source4').value) input('dest4').value = candidates[1]
    update()
  }
  palette('dyeTargets4', candidates, 'dest4')
  $('dyePart4').onchange = select
  $('source4').oninput = $('dest4').oninput = $('keepLight4').oninput = update
  tolerance.oninput = () => {
    brushRange(tolerance)
    update()
  }
  const before = $('dyeBefore4')
  before.onpointerdown = (e) => {
    before.setPointerCapture(e.pointerId)
    peek = true
    draw()
  }
  before.onlostpointercapture = () => {
    peek = false
    draw()
  }
  preview.onpointerdown = (e) => {
    const start = yaw
    preview.setPointerCapture(e.pointerId)
    preview.onpointermove = (t) => {
      yaw = start - (t.clientX - e.clientX) * 0.85
      draw()
    }
    preview.onlostpointercapture = () => (preview.onpointermove = null)
  }
  $('dyeApply4').onclick = async () => {
    const id = input('dyePart4').value
    const item = find(a.p, id)
    if (!item || locked(a.p, item)) return
    const src = resultCanvas.toDataURL()
    closeShelf()
    await a.commit(() => {
      s.selected = id
      s.texture = target!
      a.p.textures.find((t) => t.id === target)!.src = src
    }, 'load')
    notify('已局部换色，撤销可恢复原贴图')
  }
  select()
}
export function seamDialog(a: Studio) {
  const { current, result } = cubes(a, true)
  const skin = skinOf(a.p)
  let chosen = current.id,
    index = 0
  const player = hasPlayer(a.p) && skin
  showDialog(
    '检查接缝',
    `
    <div class="seamTop4"><label class="field4">部件<select id="seamCube4">${result.map((n) => option(n, chosen)).join('')}</select></label>
    ${player ? '<label class="field4">手臂预览<select id="seamArms4" ' + (skin.h === 32 ? 'disabled' : '') + '><option value="wide">宽臂</option><option value="slim" ' + (a.p.slim ? 'selected' : '') + '>细臂</option></select></label><button class="outline" id="changeLayer4">切换内外层</button>' : ''}
    </div>
    <div id="edgePairs4" class="chips4" style="--cols:4"></div>
    <div class="seamPreview4 space-top"><span id="rimA4"></span><canvas class="checker" id="rim4" width="640" height="230"></canvas><span id="rimB4"></span></div>
    <div class="row"><p id="warning4" class="note4"></p><label class="toggle inline">网格<input type="checkbox" checked id="seamGrid4"></label></div>
    <p class="note4">虚线上下是两面贴合的像素，已按模型方向对齐。色差仅供参考，点击像素取色。切换臂型仅改变预览。</p>
    <div class="buttons4">${button('close', '返回', null, 'outline')}<button id="toPaint4" class="primary">定位到绘制</button></div>`,
    true,
  )
  let face = s.face
  const target = $<HTMLCanvasElement>('rim4')
  const g = target.getContext('2d')!
  function draw() {
    const original = find(a.p, chosen)!
    const slim = input('seamArms4')?.value === 'slim'
    const n =
      skin && original.role && slim !== a.p.slim
        ? (skinParts(slim, skin.h === 32).find((t) => t.id === chosen) ?? original)
        : original
    if (player) {
      const change = chosen.endsWith('-outer')
        ? chosen.replace('-outer', '-base')
        : chosen.replace('-base', '-outer')
      input('changeLayer4').disabled = change === chosen || !find(a.p, change)
      $('changeLayer4').textContent = chosen.endsWith('-outer') ? '看内层' : '看外层'
      $('toPaint4').textContent = slim === a.p.slim ? '定位到绘制' : '应用臂型并绘制'
    }
    const pairs = edges(n, a.stage.model.tiles)
    if (index >= pairs.length) index = 0
    $('edgePairs4').innerHTML = pairs
      .map(
        (pair, i) =>
          `<button class="${i === index ? 'on' : ''}" data-edge="${i}">${pair.label}</button>`,
      )
      .join('')
    for (const el of $('edgePairs4').querySelectorAll('button'))
      el.onclick = () => {
        index = Number(el.dataset.edge)
        draw()
      }
    input('toPaint4').disabled = !pairs.length
    g.clearRect(0, 0, target.width, target.height)
    if (!pairs.length) {
      $('warning4').textContent = '此部件没有两块相邻的贴图面'
      $('rimA4').textContent = $('rimB4').textContent = ''
      target.onclick = null
      return
    }
    const { a: upper, b: lower } = pairs[index]
    face = upper.side
    const length = (r: Rim) => Math.hypot(r.start[0] - r.end[0], r.start[1] - r.end[1])
    const count = Math.max(1, Math.min(128, Math.round(Math.max(length(upper), length(lower)))))
    const lines = 4
    const A = rimSamples(upper, count, lines),
      B = rimSamples(lower, count, lines)
    const dx = target.width / count,
      dy = target.height / (2 * lines)
    const grid = input('seamGrid4').checked
    for (const [side, rows] of [A, B].entries())
      for (const [row, pixels] of rows.entries()) {
        for (const [i, cell] of pixels.entries()) {
          const x = i * dx,
            y = (side ? lines + row : lines - 1 - row) * dy
          g.fillStyle = hexOf(cell.data)
          g.globalAlpha = cell.data[3] / 255
          g.fillRect(x, y, dx + 0.1, dy + 0.1)
          g.globalAlpha = 1
          if (grid) {
            g.strokeStyle = '#45648044'
            g.strokeRect(x, y, dx, dy)
          }
        }
      }
    const y = target.height / 2
    g.save()
    g.strokeStyle = 'white'
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(0, y)
    g.lineTo(target.width, y)
    g.stroke()
    g.setLineDash([6, 6])
    g.strokeStyle = '#377dfa'
    g.stroke()
    g.restore()
    const suspicious = A[0].filter((v, k) => {
      const t = B[0][k].data
      return (
        Math.abs(v.data[3] - t[3]) > 110 ||
        (v.data[3] > 80 && Math.hypot(...[0, 1, 2].map((j) => v.data[j] - t[j])) > 98)
      )
    }).length
    $('rimA4').textContent = faceNames[upper.side]
    $('rimB4').textContent = faceNames[lower.side]
    const empty = ![...A, ...B].some((row) => row.some((t) => t.data[3] > 0))
    if (empty) {
      g.fillStyle = '#445879'
      g.font = '20px "Microsoft YaHei",sans-serif'
      g.textAlign = 'center'
      g.fillText('两侧均透明，可切换内层查看', target.width / 2, y - 21)
    }
    $('warning4').textContent = count + ' 组边缘像素 · ' + suspicious + ' 处明显色差'
    target.onclick = (e) => {
      const r = target.getBoundingClientRect()
      const row = Math.floor(((e.clientY - r.top) / r.height) * 2 * lines),
        col = Math.floor(((e.clientX - r.left) / r.width) * count)
      const cell = row < lines ? A[lines - 1 - row]?.[col] : B[row - lines]?.[col]
      if (!cell || !cell.data[3]) return
      face = row < lines ? upper.side : lower.side
      s.ink = hexOf(cell.data)
      $('warning4').textContent = '已取色 ' + s.ink + ' · ' + faceNames[face]
    }
  }
  $('seamCube4').onchange = () => {
    chosen = input('seamCube4').value
    index = 0
    draw()
  }
  if (player) {
    $('seamArms4').onchange = draw
    $('changeLayer4').onclick = () => {
      chosen = chosen.endsWith('-outer')
        ? chosen.replace('-outer', '-base')
        : chosen.replace('-base', '-outer')
      input('seamCube4').value = chosen
      draw()
    }
  }
  $('seamGrid4').onchange = draw
  $('toPaint4').onclick = async () => {
    const slim = input('seamArms4')?.value === 'slim'
    closeShelf()
    s.mode = 'paint'
    s.tool = 'pen'
    s.selected = chosen
    s.face = face
    s.texture = find(a.p, chosen)?.faces[face]?.texture ?? s.texture
    if (skin && player && slim !== a.p.slim) {
      const traits = await analyzeSkin(skin.src)
      await a.commit(() => applySkin(a.p, skin.src, skin.name, { ...traits, slim }), 'load')
    } else a.layout()
  }
  draw()
}
