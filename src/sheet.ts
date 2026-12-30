import { hideScenery } from './sceneGraph.ts'
import { Vector3 } from 'three'
import { backdrop } from './backdrop.ts'
import { camera, pose, clamp } from './project.ts'
import type { Project } from './project.ts'
import type { Studio } from './studio.ts'

// Equal-size orthographic views for a skin studio's front, right, back and left sheet.
export function drawSheet(
  a: Pick<Studio, 'stage' | 'syncModel'>,
  p: Project,
  width: number,
  height: number,
  stand: boolean,
  output: HTMLCanvasElement,
) {
  const stage = a.stage
  const span = stage.span,
    center = stage.center.clone(),
    floor = stage.baseY
  const canvas = document.createElement('canvas')
  output.width = width
  output.height = height
  const ctx = output.getContext('2d')!
  ctx.drawImage(backdrop(width, height, p.world, stage.image), 0, 0)
  const quarter = Math.round(width / 4)
  try {
    if (p.parts.some((n) => n.role === 'player')) {
      hideScenery(p)
      if (stand) {
        pose(p, 1)
        stage.model.refresh(p.parts)
      } else
        for (const n of p.parts)
          if (n.setPiece) {
            const group = stage.model.nodes.get(n.id)
            if (group) group.visible = false
          }
    }
    stage.fit()
    const size = stage.bounds().getSize(new Vector3())
    const aspect = quarter / height
    const visible = Math.max(size.y * 1.17, (Math.max(size.x, size.z) * 1.11) / aspect, 0.1)
    const zoom = clamp((stage.span * 134) / visible / Math.min(1, aspect), 10, 500)
    const card: Project = {
      ...p,
      photo: undefined,
      world: { ...p.world, sky: 'clear' },
      camera: { ...camera(), kind: 'ortho', pitch: 0, zoom },
    }
    for (const [i, yaw] of [0, 90, 180, -90].entries()) {
      card.camera.yaw = yaw
      stage.draw(card, quarter, height, false, canvas)
      ctx.drawImage(canvas, Math.round((width * i) / 4), 0)
    }
  } finally {
    stage.span = span
    stage.baseY = floor
    stage.center.copy(center)
    a.syncModel()
  }
}
