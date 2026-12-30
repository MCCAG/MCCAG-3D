import cards from './mccag/holidays.json' with { type: 'json' }
import { readRig, importLook, autoFrame, posterFields } from './avatar.ts'
import { prepareGear, changeGear } from './gear.ts'
import { checkProject, snapshot } from './storage.ts'
import { syncScene, capture, canvas, tick } from './capture.ts'
import { button, showDialog, esc, $ } from './ui.ts'
import { session as s } from './session.ts'
import { analyzeSkin, applySkin } from './images.ts'
import { skinOf, clamp } from './project.ts'
import type { Project } from './project.ts'
import type { Studio } from './studio.ts'
import type { Stage } from './stage.ts'
import { newStyle } from './styleData.ts'

async function original(p: Project, stage: Stage, text: string, holiday = false) {
  const o = readRig(text)
  await prepareGear(o)
  const skin = skinOf(p)
  if (skin && o.arms !== 'auto') {
    const traits = await analyzeSkin(skin.src)
    applySkin(p, skin.src, skin.name, { ...traits, slim: !traits.old && o.arms === 'slim' })
  }
  const textStyle = posterFields(p)
  p.photo = newStyle()
  const crop = importLook(p, o)
  Object.assign(p.photo, textStyle)
  changeGear(p, o)
  if (holiday) {
    p.world.ground = false
    if (o.shape === 'square') {
      p.photo.shape = 2
      p.photo.rounding = 12
    }
  }
  checkProject(p)
  await stage.load(p, true)
  syncScene(stage, p)
  autoFrame(stage, p, crop)
  Object.assign(p.camera, { zoom: clamp(o.scale, 20, 300), x: o.dx, y: o.dy })
  stage.remember(p)
}
export async function useOriginal(a: Studio, text: string, holiday = false) {
  if (a.busy) return
  const p = snapshot(a.p)
  a.busy = true
  try {
    await capture(async (stage) => original(p, stage, text, holiday))
    $<HTMLDialogElement>('modal').close()
    await a.commit(() => {
      a.p = p
      a.stage.useFraming(p.framing!)
      for (const n of p.parts) if (n.wear) s.collapsed.add(n.id)
      s.mode = 'photo'
      s.tool = 'select'
      s.tab = 'avatar'
    }, 'load')
  } finally {
    a.busy = false
  }
}
export function holidayGallery(a: Studio) {
  showDialog(
    '节日造型',
    '<p class="note4">来自 MCCAG 头像站的 12 套节日造型。套用后可继续调整表情、装扮和构图。</p><div id="season4" class="sample-grid4 big-grid4">' +
      cards
        .map(
          (v, i) =>
            `<button class="thumb4" data-season="${i}"><i><img alt=""></i><span>${esc(v.label)}</span></button>`,
        )
        .join('') +
      '</div><div class="buttons4 space-top">' +
      button('close', '返回', null, 'outline') +
      '</div>',
    true,
  )
  const root = $('season4')
  let pending = false
  for (const b of root.querySelectorAll<HTMLButtonElement>('button'))
    b.onclick = async () => {
      if (pending) return
      pending = true
      try {
        await useOriginal(a, cards[Number(b.dataset.season)].code, true)
      } catch (e) {
        await a.recover(e)
      } finally {
        pending = false
      }
    }
  const active = () => root.isConnected && $<HTMLDialogElement>('modal').open && !pending
  void capture(async (stage) => {
    const target = canvas()
    for (const [index, card] of cards.entries()) {
      if (!active()) break
      const p = snapshot(a.p)
      await original(p, stage, card.code, true)
      if (!active()) break
      stage.draw(p, 230, 230, false, target)
      root.querySelectorAll('img')[index].src = target.toDataURL()
      await tick()
    }
  }).catch((e) => a.recover(e))
}
