import { lightsPanel } from './lightPanel.ts'
import type { Project, CameraView } from './project.ts'
import { session as s, editingCamera } from './session.ts'
import { findCameraKey } from './cameraMotion.ts'
import { button, ib, segment, title } from './ui.ts'
import { clipControls, modelPanel } from './panels.ts'
import { cameraControls } from './view.ts'

export function animationPanel(p: Project, view: CameraView) {
  const camera = editingCamera(),
    light = s.tab === 'light'
  const nav =
    '<div class="tabs">' +
    button('track:parts', '部件', 'Boxes', camera || light ? '' : 'on') +
    button('track:camera', '镜头', 'Camera', camera && !light ? 'on' : '') +
    button('tab:light', '打光', 'Sun', light ? 'on' : '') +
    '</div>'
  if (light) return nav + lightsPanel(p)
  if (!camera) return nav + modelPanel(p)
  const track = p.clips[s.activeClip].camera!
  const current = findCameraKey(track, s.time)
  const presets = track.keys.length
    ? ''
    : `<div class="motion-options">
    ${button('motion:push', '推近', 'Search', 'outline', '推近后回到起始位置')}
    ${button('motion:orbit', '环绕', 'Rotate3D', 'outline', '左右环绕并抬高镜头')}
    ${button('motion:spin', '转一圈', 'RotateCw', 'outline', '匀速环绕 360°')}
  </div>`
  return (
    nav +
    `<div class="propScroll"><section>
    ${title('镜头关键帧', ib('deleteKey', 'Trash2', '删除当前镜头帧', '', current ? '' : 'disabled'))}
    ${button('key', current ? '更新镜头帧' : '添加镜头帧', 'Diamond', 'primary full', '记录当前镜头  K')}
    ${
      current
        ? '<div class="stack">到下一帧的过渡' +
          segment('ease', current.ease, [
            ['smooth', '平滑'],
            ['linear', '线性'],
            ['step', '跳变'],
          ]) +
          '</div>'
        : ''
    }
    <p class="dim">调整相机自动打帧，拖动绿色菱形可改时间。画幅对整个片段生效。</p>
    ${presets}<div class="opt-grid space-top">${button('x:follow', '镜头跟随', 'Focus')}${button('x:loopFix', '循环变速', 'RotateCw')}</div>
  </section>
  ${cameraControls(p, view.camera, true)}
  ${clipControls(p)}</div>`
  )
}
