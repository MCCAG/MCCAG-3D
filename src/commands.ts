import { savedFrame } from './renderData.ts'
import { draftAction } from './draftDialog.ts'
import { applyLight } from './photoPresets.ts'
import { selectDock, setPhotoTab } from './dock.ts'
import { videoDialog, downloadVideo } from './videoPanel.ts'
import { renderDialog } from './renderDialog.ts'
import { shapeNames } from './project.ts'
import { addShape, addMannequin, mannequins } from './shapes.ts'
import { shapeMenu } from './shapeMenu.ts'
import { adjustTimeline } from './timeline.ts'
import { autoFrame } from './avatar.ts'
import { hasSet } from './sceneGraph.ts'
import { extra } from './extra.ts'
import { groupParts, selectionRoots, ungroup } from './grouping.ts'
import { fitSpan } from './stage.ts'
import { Box3, Vector3 } from 'three'
import { findCameraKey, presetMotion, putCameraKey, removeCameraKey, setFrame } from './cameraMotion.ts'
import { editingCamera, session as s } from './session.ts'
import type { Mode, Tool } from './session.ts'
import { $, button, showDialog } from './ui.ts'
import { camera, world, emptyClip, pose, round } from './project.ts'
import type { Side, World, Key, CameraState } from './project.ts'
import { makePart, duplicate, removeNode, find, locked, waveClip } from './actions.ts'
import { Studio, defaultSkin } from './studio.ts'
import { lenses, palettes, tools } from './view.ts'
import { resetVector, axes } from './fields.ts'
import { applySkin, analyzeSkin, blankTexture } from './images.ts'
import { filesMenu, help, rename, viewAngles, viewMenu } from './dialogs.ts'
import {
  crownSample,
  addTextureDialog,
  chooser,
  fileAction,
  importDialog,
  newDialog,
  newProject,
} from './files.ts'
import { cancelOutput, download, exportDialog, saveProject, saveTexture } from './output.ts'
import { unwrap } from './paint.ts'
import { inputAuthor, modelDialog, saveModel } from './nativeDialogs.ts'

function focus(a: Studio, c: CameraState, part = false) {
  const obj = part ? a.stage.model.nodes.get(s.selected) : undefined
  if (obj) {
    const box = new Box3().setFromObject(obj, true)
    if (!box.isEmpty()) {
      box.getCenter(a.stage.center)
      const size = box.getSize(new Vector3())
      a.stage.span = fitSpan(size)
    }
  } else a.stage.fit()
  c.x = 0
  c.y = 0
  c.zoom = 100
}
function compose(a: Studio, c: CameraState, type: string) {
  const stage = a.stage
  if (s.mode === 'photo' && a.p.photo && (type === 'full' || type === 'half')) a.p.photo.onlyHead = false
  a.syncModel()
  if (s.mode === 'photo' && hasSet(a.p)) {
    autoFrame(stage, a.p, type === 'full' ? 'full' : type === 'half' ? 'half' : 'face')
    return
  }
  stage.fit()
  c.zoom = 100
  c.x = 0
  c.y = 0
  if (type === 'full') return
  const head = stage.model.nodes.get('head')
  if (!head) return
  const b = new Box3().setFromObject(head, true)
  if (b.isEmpty()) return
  const extent = b.getSize(new Vector3()),
    all = stage.bounds()
  b.getCenter(stage.center)
  stage.span = Math.max(extent.x, extent.y, extent.z)
  if (type === 'half') {
    stage.span = Math.max(stage.span * 1.32, (all.max.y - all.min.y) * 0.605)
    stage.center.y = all.max.y - stage.span * 0.49
    stage.center.x *= 0.6
  } else stage.span *= 1.035
}
function mode(mode: Mode) {
  s.mode = mode
  s.tool = 'select'
  s.tab = 'camera'
}
export async function command(a: Studio, key: string, anchor?: HTMLElement) {
  if (a.exporting) {
    if (key === 'cancelOutput') cancelOutput()
    return
  }
  if (a.busy) return
  const p = a.p,
    w = p.world,
    modal = $<HTMLDialogElement>('modal')
  const [action, ...argv] = key.split(':'),
    v = argv.join(':'),
    i = Number(v)
  if (action !== 'play' && s.playing) a.stop()
  if (action === 'x') return extra(a, v, anchor)
  if (
    ![
      'download',
      'videoGo',
      'export',
      'save',
      'saveBB',
      'saveModel',
      'attach',
      'open',
      'append',
      'textureFile',
      'replaceTexture',
      'saveTexture',
      'confirmName',
      'cancelOutput',
      'blankTexture',
    ].includes(action) &&
    modal.open
  )
    modal.close()
  switch (action) {
    case 'close':
      modal.close()
      return
    case 'undo':
      await a.undo()
      return
    case 'redo':
      await a.undo(false)
      return
    case 'help':
      help()
      return
    case 'drafts':
      return draftAction(a, argv)
    case 'files':
      filesMenu(!!find(p, 'player'))
      return
    case 'rename':
      rename(a)
      return
    case 'confirmName': {
      const name = $<HTMLInputElement>('projectName').value.trim()
      if (!name) throw Error('请输入工程名')
      const author = inputAuthor()
      modal.close()
      await a.commit(() => {
        p.name = name
        if (author) p.identity.author = author
        else delete p.identity.author
      })
      return
    }
    case 'new':
      newDialog(a)
      return
    case 'newPlayer':
    case 'newModel':
    case 'newEmpty':
      await newProject(a, action)
      return
    case 'import':
      importDialog(a)
      return
    case 'crown':
      await crownSample(a)
      return
    case 'open':
    case 'append':
    case 'attach':
    case 'skin':
    case 'background':
    case 'replaceTexture':
      fileAction(a, action)
      return
    case 'textureFile':
      chooser('texture')
      return
    case 'save':
      saveProject(a)
      return
    case 'modelExport':
      modelDialog(a, v === 'selection')
      return
    case 'saveModel':
      saveModel(a)
      return
    case 'saveBB':
      saveProject(a, true)
      return
    case 'saveTexture':
      await saveTexture(a)
      return
    case 'videoGo':
      await downloadVideo(a)
      return
    case 'moreFormat':
      exportDialog(a)
      return
    case 'export':
    case 'video':
      if (s.mode === 'animate') videoDialog(a)
      else renderDialog(a)
      return
    case 'download':
      await download(a)
      return
    case 'theme':
      s.theme = s.theme === 'day' ? 'night' : 'day'
      document.documentElement.dataset.theme = s.theme
      try {
        localStorage.setItem('mccagTheme', s.theme)
      } catch {}
      break
    case 'mode':
      a.freeView = undefined
      mode(v as Mode)
      a.persist()
      break
    case 'track':
      if (s.mode === 'animate') a.switchTrack(v === 'camera' ? 'camera' : 'parts')
      return
    case 'returnCamera':
      a.freeView = undefined
      break
    case 'motion':
      if (!editingCamera()) return
      await a.commit(() => {
        presetMotion(a.cameraTrack, a.clip.duration, v)
        s.time = 0
      })
      return
    case 'freezeOptions':
      showDialog(
        '定格到摄影',
        `<div class="freeze5">${button('freeze', '按此帧拍摄', 'Camera', 'primary full')}<p>带入当前镜头和动作，退出定格时恢复摄影机位。</p>${button('poseOnly', '只取姿势', 'PersonStanding', 'outline full')}<p>保留摄影里的机位和画幅。</p></div>`,
      )
      return
    case 'poseOnly':
    case 'freeze': {
      if (s.mode !== 'animate') return
      const view = structuredClone(a.outputView())
      const prior = p.still?.returnTo ?? { camera: { ...p.camera }, framing: a.stage.framing() }
      await a.commit(() => {
        const next = action === 'freeze' ? view : prior
        p.still = { id: a.clip.id, time: s.time, ...(action === 'freeze' ? { returnTo: prior } : {}) }
        p.camera = next.camera
        a.stage.useFraming(next.framing)
        a.freeView = undefined
        mode('photo')
      })
      return
    }
    case 'dock':
      selectDock(v)
      a.layout()
      a.persist()
      return
    case 'scrollPresets':
      $('presetList5').scrollBy({ left: i * $('presetList5').clientWidth * 0.8, behavior: 'smooth' })
      return
    case 'ambient':
      s.sceneLight = true
      a.layout()
      a.persist()
      return
    case 'tab':
      if (v === 'light' && s.mode !== 'animate' && s.mode !== 'photo') return
      if (v === 'light') {
        if (s.tab !== 'light') s.sceneLight = !a.current?.lamp
        if (s.mode === 'animate') s.track = 'parts'
        s.tool = 'select'
      }
      if (s.mode === 'photo') setPhotoTab(v)
      else s.tab = v
      a.layout()
      a.persist()
      return
    case 'tool':
      s.tool = v as Tool
      break
    case 'space':
      s.objectSpace = v === 'local' ? 'local' : 'world'
      break
    case 'focus':
      document.body.classList.toggle('focus')
      tools(p, a.viewport.camera, !!a.freeView)
      a.invalidate()
      return
    case 'fit':
    case 'isolate':
      await a.commit(() => a.changeCamera((c) => focus(a, c, action === 'isolate')))
      return
    case 'unfreeze':
      await a.commit(() => {
        if (p.still?.returnTo) {
          p.camera = p.still.returnTo.camera
          a.stage.useFraming(p.still.returnTo.framing)
        }
        delete p.still
      })
      return
    case 'useView5': {
      if (s.mode !== 'model' && s.mode !== 'paint') return
      const view = structuredClone(a.viewport)
      view.camera.zoom = Math.max(20, Math.round(view.camera.zoom * (s.mode === 'paint' ? 0.94 : 0.87)))
      await a.commit(() => {
        p.camera = view.camera
        a.stage.useFraming(view.framing)
        mode('photo')
      })
      return
    }
    case 'lighting5':
      if (s.mode === 'photo' || s.mode === 'animate')
        await a.commit(() => {
          p.world.lighting = p.world.lighting === false
        })
      return
    case 'grid':
      await a.commit(() => (w.grid = !w.grid))
      return
    case 'view':
      viewMenu(anchor || $('corner'))
      return
    case 'angle':
    case 'axis': {
      const index = action === 'axis' ? [1, 4, 0][i] : i
      const [, yaw, pitch] = viewAngles[index]
      await a.commit(() =>
        a.changeCamera((c) => {
          c.yaw = yaw
          c.pitch = pitch
          c.roll = 0
          if (index === 6) {
            c.kind = 'ortho'
            c.lens = 0
          }
          if (index === 7) {
            Object.assign(c, camera())
            a.stage.fit()
          }
        }),
      )
      return
    }
    case 'lens': {
      const { kind, lens, fov } = lenses[i]
      await a.commit(() => a.changeCamera((c) => Object.assign(c, { kind, lens, fov })))
      return
    }
    case 'saveShot': {
      if ((p.shots?.length || 0) >= 12) throw Error('最多保存 12 个机位，请先删除不用的机位')
      const name = $<HTMLInputElement>('shotName').value.trim() || '机位 ' + ((p.shots?.length || 0) + 1)
      await a.commit(() => {
        a.stage.remember(p)
        const shots = (p.shots ??= [])
        const view = structuredClone(a.outputView())
        view.camera.frame = savedFrame(
          view.camera.frame,
          $('frame').clientWidth,
          $('frame').clientHeight,
        )
        shots.push({ name, ...view })
      })
      return
    }
    case 'shotDialog': {
      showDialog(
        '保存机位',
        '<p class="dim">保存镜头、画幅和取景位置。切换皮肤或姿势后，可以一键回到这个角度。</p><form id="shotForm"><input class="text-field" id="shotName" aria-label="机位名称" maxlength="24" value="机位 ' +
          ((p.shots?.length || 0) + 1) +
          '">' +
          button('saveShot', '保存机位', 'Bookmark', 'primary full space-top') +
          '</form>',
      )
      $<HTMLInputElement>('shotName').select()
      return
    }
    case 'shot': {
      const shot = p.shots?.[i]
      if (!shot) return
      await a.commit(() =>
        a.changeCamera((c) => {
          Object.assign(c, shot.camera)
          a.stage.useFraming(shot.framing)
        }),
      )
      return
    }
    case 'updateShot': {
      const shot = p.shots?.[i]
      if (!shot) return
      await a.commit(() => {
        const view = structuredClone(a.outputView())
        view.camera.frame = savedFrame(
          view.camera.frame,
          $('frame').clientWidth,
          $('frame').clientHeight,
        )
        Object.assign(shot, view)
      })
      return
    }
    case 'removeShot':
      await a.commit(() => {
        p.shots?.splice(i, 1)
      })
      return
    case 'compose':
      await a.commit(() => a.changeCamera((c) => compose(a, c, v)))
      return
    case 'frame':
      await a.commit(() => {
        if (s.mode === 'animate') {
          setFrame(a.cameraTrack, v)
          if (a.freeView) a.freeView.camera.frame = v
        } else p.camera.frame = v
      })
      return
    case 'resetTab':
      await a.commit(() => {
        const defaults = world()
        if (s.tab === 'camera' || (editingCamera() && s.tab !== 'light')) {
          a.changeCamera((c) => {
            Object.assign(c, camera())
            a.stage.fit()
          })
          return
        }
        if (s.tab === 'light') {
          const { intensity, ambient, azimuth, altitude, lightColor, shadow } = defaults
          Object.assign(w, { intensity, ambient, azimuth, altitude, lightColor, shadow })
          delete w.ambientColor
          delete w.groundColor
          delete w.ground
        }
        if (s.tab === 'bg') {
          const { sky, top, bottom, clouds } = defaults
          Object.assign(w, { sky, top, bottom, clouds })
          delete w.background
          delete w.angle
          delete w.bgScale
          delete w.bgX
          delete w.bgY
          delete w.scenery
          delete w.rays
        }
      })
      return
    case 'palette':
      await a.commit(() => {
        const [, top, bottom] = palettes[i]
        Object.assign(w, {
          top,
          bottom,
          sky: i === 0 ? 'sky' : top === bottom ? 'solid' : 'gradient',
        })
      })
      return
    case 'sky':
      await a.commit(() => (w.sky = v as World['sky']))
      return
    case 'removeBg':
      await a.commit(() => {
        delete w.background
        w.sky = 'sky'
      })
      return
    case 'light':
      if (s.mode !== 'photo' && s.mode !== 'animate') return
      await a.commit(() => {
        if (s.tab === 'light') s.sceneLight = true
        applyLight(w, i)
      })
      return
    case 'pose':
      await a.commit(() => {
        delete p.still
        if (p.parts.some((n) => n.role && n.kind === 'group' && locked(p, n)))
          throw Error('请先解锁玩家部件')
        const only = p.photo?.onlyHead,
          actor = find(p, 'player'),
          yaw = actor?.rot[1]
        pose(p, i)
        if (actor && yaw !== undefined) actor.rot[1] = yaw
        if (p.photo && only) p.photo.onlyHead = true
      })
      return
    case 'add':
      shapeMenu(v === 'root' ? undefined : a.current, !!find(p, 'player'))
      return
    case 'shape':
    case 'human': {
      const isHuman = action === 'human',
        empty = !p.parts.length
      const attach = $<HTMLSelectElement>('parent5')?.value === 'selected' ? s.selected : ''
      await a.commit(
        () => {
          let id: string
          if (isHuman && Object.hasOwn(mannequins, v)) id = addMannequin(p, v as keyof typeof mannequins)
          else if (v === 'cube') id = makePart(p, attach)
          else if (Object.hasOwn(shapeNames, v)) id = addShape(p, v as keyof typeof shapeNames, attach)
          else throw Error('请选择一种形状')
          const added = find(p, id)!
          if (!attach && !isHuman && !empty) {
            const roots = p.parts.filter(
              (n) => !n.parent && n.id !== id && !n.lamp && n.setPiece !== 'set',
            )
            let x = 0
            while (
              roots.some(
                (n) =>
                  Math.abs(n.pos[0] - x) < (n.kind === 'group' ? 9 : n.size[0] / 2) + added.size[0] / 2,
              )
            )
              x = x > 0 ? -x : -x + 8
            added.pos[0] = x
          }
          s.selected = id
          s.extra.clear()
          s.treeQuery = ''
          s.treeFilter = 'all'
          for (let n = find(p, added.parent); n; n = find(p, n.parent)) s.collapsed.delete(n.id)
          mode('model')
          s.tool = 'move'
        },
        empty ? 'fit' : 'load',
      )
      if (!attach) a.fitEditor()
      $('tree').querySelector('.node.on')?.scrollIntoView({ block: 'nearest' })
      return
    }
    case 'collapse':
      if (s.collapsed.has(v)) s.collapsed.delete(v)
      else s.collapsed.add(v)
      break
    case 'select':
      a.select(v, true)
      return
    case 'lock':
    case 'eye':
      await a.commit(() => {
        const n = find(p, v)
        if (!n) return
        if (action === 'lock') n.locked = !n.locked
        else n.hidden = !n.hidden
      })
      return
    case 'clearMulti':
      s.extra.clear()
      break
    case 'group':
    case 'ungroup':
      await a.commit(() => {
        s.selected =
          action === 'group' ? groupParts(p, [s.selected, ...s.extra]) : ungroup(p, s.selected)
        s.extra.clear()
        mode('model')
        s.tool = 'move'
      }, 'build')
      return
    case 'newGroup':
    case 'newCube':
    case 'duplicate':
    case 'mirror':
    case 'remove': {
      const group = action === 'newGroup',
        empty = !p.parts.length
      await a.commit(
        () => {
          const ids = selectionRoots(p, [s.selected, ...s.extra])
          let id: string
          if (action === 'remove') {
            id = ''
            for (const selected of ids) id = removeNode(p, selected)
            s.extra.clear()
          } else if (action === 'mirror' || action === 'duplicate') {
            if (!ids.length) throw Error('请先选择部件')
            const copies = ids.map((n) => duplicate(p, n, action === 'mirror'))
            id = copies[0]
            s.extra = new Set(copies.slice(1))
          } else {
            id = makePart(p, s.selected, group)
            s.extra.clear()
          }
          s.selected = id
          const parent = find(p, id)?.parent
          if (parent) s.collapsed.delete(parent)
          mode('model')
          s.tool = id ? 'move' : 'select'
        },
        empty ? 'fit' : 'build',
      )
      $('tree').querySelector('.node.on')?.scrollIntoView({ block: 'nearest' })
      return
    }
    case 'zero': {
      if (!axes.some((k) => k === v)) return
      await a.commit(() => resetVector(a, v as (typeof axes)[number]), 'build')
      return
    }
    case 'skinReset':
    case 'arms': {
      if ($('armsPreview0')) modal.close()
      const t = p.textures.find((t) => t.id === 'skin')
      const src = action === 'arms' && t ? t.src : defaultSkin
      const traits = await analyzeSkin(src)
      if (action === 'arms') traits.slim = v === 'slim'
      await a.commit(
        () => applySkin(p, src, action === 'arms' && t ? t.name : '示例皮肤.png', traits),
        'load',
      )
      return
    }
    case 'texture':
      s.texture = v
      mode('paint')
      break
    case 'addTexture':
      addTextureDialog()
      return
    case 'blankTexture': {
      const size = Number($<HTMLSelectElement>('textureSize').value)
      const t = blankTexture('贴图 ' + (p.textures.length + 1) + '.png', size, size)
      modal.close()
      await a.commit(() => {
        p.textures.push(t)
        s.texture = t.id
        mode('paint')
      }, 'load')
      return
    }
    case 'unwrap':
    case 'paintFace': {
      await a.commit(() => {
        const part = a.editable
        if (action === 'unwrap' || !part.faces[s.face]?.texture) unwrap(p, part)
        else s.texture = part.faces[s.face]!.texture!
        if (action === 'paintFace') {
          mode('paint')
          s.tool = 'pen'
        }
      }, 'load')
      return
    }
    case 'face':
      s.face = v as Side
      a.props(true)
      return
    case 'turnUV':
      await a.commit(() => {
        const face = a.editable.faces[s.face]
        if (face) face.rotation = ((face.rotation || 0) + 90) % 360
      }, 'build')
      a.props(true)
      return
    case 'scope':
      if (v === 'face' || v === 'part' || v === 'all') s.paintScope = v
      a.persist()
      break
    case 'ink':
      s.ink = v
      if (s.tool === 'pick' || s.tool === 'rubber' || s.tool === 'select') s.tool = 'pen'
      break
    case 'uvGrid':
      s.uvGrid = !s.uvGrid
      a.props(true)
      return
    case 'play':
      a.play()
      return
    case 'key':
    case 'deleteKey':
    case 'ease': {
      if (editingCamera()) {
        await a.commit(() => {
          const track = a.cameraTrack
          if (action === 'key') putCameraKey(track, s.time, a.outputView())
          else if (action === 'deleteKey') removeCameraKey(track, s.time)
          else {
            const key = findCameraKey(track, s.time)
            if (!key) throw Error('请先选中一个镜头帧')
            key.ease = v as Key['ease']
          }
        })
        return
      }
      await a.commit(() => {
        const n = a.editable
        if (action === 'key') a.record(n, a.active!)
        else {
          const list = a.clip.tracks[n.id] || []
          const idx = list.findIndex((t) => Math.abs(t.time - s.time) < 0.0006)
          if (idx < 0) throw Error('请先选中一个关键帧')
          if (action === 'deleteKey') {
            list.splice(idx, 1)
            if (!list.length) delete a.clip.tracks[n.id]
          } else list[idx].ease = v as Key['ease']
        }
      })
      return
    }
    case 'foldTrack':
    case 'zoomTrack':
    case 'soloTrack':
      if (s.mode === 'animate') adjustTimeline(p, action, v)
      return
    case 'row':
      if (s.mode === 'animate') a.jump(s.time, 'parts', v)
      return
    case 'partTime':
    case 'cameraTime':
    case 'time': {
      const track = action === 'cameraTime' ? 'camera' : 'parts'
      a.jump(i, track, anchor?.closest<HTMLElement>('[data-owner]')?.dataset.owner)
      return
    }
    case 'prevKey':
    case 'nextKey': {
      const times = editingCamera()
        ? a.cameraTrack.keys.map((k) => k.time)
        : (a.clip.tracks[s.selected]?.map((k) => k.time) ?? [])
      const t =
        action === 'prevKey'
          ? (times.reverse().find((t) => t < s.time - 0.0005) ?? 0)
          : (times.find((t) => t > s.time + 0.0005) ?? a.clip.duration)
      a.jump(t)
      return
    }
    case 'addClip':
    case 'wave':
    case 'removeClip':
      await a.commit(() => {
        if (action === 'removeClip') {
          if (p.still?.id === a.clip.id) delete p.still
          p.clips.splice(s.activeClip, 1)
          if (!p.clips.length) p.clips.push(emptyClip())
          s.activeClip = Math.min(s.activeClip, p.clips.length - 1)
        } else {
          const wave = action === 'wave'
          const clip = wave ? waveClip(p) : emptyClip('动作 ' + (p.clips.length + 1))
          if (wave && Object.keys(a.clip.tracks).length === 0) {
            // Keep the existing camera, timing, output settings and shot reference.
            if (a.clip.camera?.keys.length) {
              for (const keys of Object.values(clip.tracks)) {
                for (const key of keys)
                  key.time = Math.min(
                    a.clip.duration,
                    round((key.time / clip.duration) * a.clip.duration),
                  )
              }
            } else a.clip.duration = clip.duration
            a.clip.tracks = clip.tracks
            if (/^动作 \d+$/.test(a.clip.name)) a.clip.name = clip.name
          } else {
            if (p.clips.length >= 128) throw Error('最多支持 128 个动画片段')
            s.activeClip = p.clips.length
            p.clips.push(clip)
          }
          if (wave) {
            s.selected = p.parts.find((n) => n.role === 'ra')!.id
            s.track = 'parts'
            s.tool = 'select'
          }
        }
        a.freeView = undefined
        s.time = 0
      })
      return
    default:
      return
  }
  a.layout()
}
