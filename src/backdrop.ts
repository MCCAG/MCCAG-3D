import type { World } from './project.ts'

/** A low-resolution sky keeps the horizon aligned to the skin's pixel art. */
export function backdrop(w: number, h: number, world: World, photo?: CanvasImageSource) {
  const sky = document.createElement('canvas')
  sky.width = w
  sky.height = h
  const ctx = sky.getContext('2d')!
  if (world.sky === 'clear') return sky
  if (world.sky === 'image' && photo) {
    const image = photo as HTMLImageElement
    const scale = Math.max(w / image.width, h / image.height)
    const W = image.width * scale,
      H = image.height * scale
    ctx.drawImage(image, (w - W) / 2, (h - H) / 2, W, H)
    return sky
  }
  const grad = ctx.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, world.top)
  if (world.sky === 'sky') grad.addColorStop(0.72, '#e2f1ff')
  grad.addColorStop(1, world.sky === 'solid' ? world.top : world.bottom)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
  if (world.sky !== 'sky' || !world.clouds) return sky
  const g = Math.max(1, Math.round(Math.min(w, h) / 163))
  ctx.scale(g, g)
  const W = w / g,
    H = h / g
  function cloud(x: number, y: number, s: number, opacity: number) {
    ctx.save()
    ctx.translate(Math.round(x * W), Math.round(y * H))
    ctx.scale(s, s)
    ctx.globalAlpha = opacity
    ctx.beginPath()
    const corners = [
      [0, 0],
      [0, -2],
      [4, -2],
      [4, -4],
      [8, -4],
      [8, -9],
      [11, -9],
      [11, -11],
      [19, -11],
      [19, -9],
      [22, -9],
      [22, -5],
      [27, -5],
      [27, -7],
      [31, -7],
      [31, -5],
      [34, -5],
      [34, -2],
      [40, -2],
      [40, 0],
    ]
    corners.forEach(([a, b]) => ctx.lineTo(a, b))
    ctx.fillStyle = 'white'
    ctx.fill()
    ctx.fillRect(42, -2, 5, 2)
    ctx.fillRect(50, -2, 2, 2)
    ctx.fillStyle = '#e6f2ff'
    ctx.fillRect(3, 0, 31, 2)
    ctx.fillRect(12, 2, 15, 1)
    ctx.restore()
  }
  cloud(-0.07, 0.28, 1.6, 0.72)
  cloud(0.78, 0.18, 1, 0.65)
  cloud(0.86, 0.46, 1.45, 0.69)
  cloud(0.15, 0.51, 0.75, 0.65)
  cloud(0.64, 0.365, 0.6, 0.46)
  cloud(-0.06, 0.62, 0.97, 0.6)
  cloud(0.56, 0.115, 0.5, 0.54)
  cloud(0.29, 0.225, 0.45, 0.45)
  cloud(0.69, 0.605, 0.75, 0.53)
  const stars = [
    [0.17, 0.15, 1],
    [0.8, 0.31, 2],
    [0.09, 0.43, 1],
    [0.69, 0.22, 1],
    [0.29, 0.36, 2],
    [0.73, 0.53, 1],
    [0.93, 0.09, 1],
    [0.37, 0.12, 1],
    [0.16, 0.58, 2],
    [0.83, 0.58, 1],
    [0.64, 0.32, 1],
  ]
  for (const [u, v, s] of stars) {
    const x = Math.round(u * W),
      y = Math.round(v * H)
    ctx.fillStyle = '#ffffffda'
    ctx.fillRect(x - s, y, s * 2 + 1, 1)
    ctx.fillRect(x, y - s, 1, s * 2 + 1)
    if (s === 2) ctx.fillRect(x - 1, y - 1, 3, 3)
  }
  return sky
}
