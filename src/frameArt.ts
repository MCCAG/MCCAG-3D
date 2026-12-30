import type { PhotoSettings } from './styleData.ts'

export function hasFinish(f?: PhotoSettings): f is PhotoSettings {
  return (
    !!f &&
    !!(
      f.shape ||
      f.border ||
      f.outlineWidth ||
      f.glow ||
      f.filter ||
      f.brightness !== 100 ||
      f.saturation !== 100 ||
      f.contrast !== 100 ||
      f.ornament ||
      f.vignette ||
      f.caption ||
      f.subtitle ||
      f.banner ||
      f.maskSize !== 100 ||
      f.maskX ||
      f.maskY
    )
  )
}

export function maskPath(f: PhotoSettings, w: number, h: number) {
  const shape = f.shape
  const p = new Path2D(),
    side = Math.min(w, h)
  const width = ((shape === 0 || shape === 2 || shape === 8 ? w : side) * f.maskSize) / 100
  const height = ((shape === 0 || shape === 2 || shape === 8 ? h : side) * f.maskSize) / 100
  const x = w * (0.5 + f.maskX / 100),
    y = h * (0.5 + f.maskY / 100),
    rx = width / 2,
    ry = height / 2
  const point = (u: number, v: number) => p.lineTo(x + u * rx, y + v * ry)
  if (shape === 1) p.arc(x, y, rx, 0, 2 * Math.PI)
  else if (shape === 2)
    p.roundRect(x - rx, y - ry, width, height, (Math.min(width, height) * f.rounding) / 100)
  else if ([3, 5, 6].includes(shape)) {
    const n = shape === 3 ? 6 : shape === 5 ? 10 : 4
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n - Math.PI / 2,
        r = shape === 5 && i % 2 ? 0.67 : 1
      point(r * Math.cos(a), r * Math.sin(a))
    }
  } else if (shape === 4) {
    p.moveTo(x, y + 0.97 * ry)
    for (const d of [-1, 1]) {
      if (d === -1) {
        p.bezierCurveTo(x - 0.13 * rx, y + 0.81 * ry, x - rx, y + 0.24 * ry, x - rx, y - 0.36 * ry)
        p.bezierCurveTo(x - rx, y - 1.03 * ry, x - 0.34 * rx, y - 1.16 * ry, x, y - 0.66 * ry)
      } else {
        p.bezierCurveTo(x + 0.34 * rx, y - 1.16 * ry, x + rx, y - 1.03 * ry, x + rx, y - 0.36 * ry)
        p.bezierCurveTo(x + rx, y + 0.24 * ry, x + 0.13 * rx, y + 0.81 * ry, x, y + 0.97 * ry)
      }
    }
  } else if (shape === 7) {
    p.arc(x, y, rx, Math.PI, Math.PI * 2)
    point(1, 1)
    point(-1, 1)
  } else if (shape === 8) {
    const count = 20
    for (let edge = 0; edge < 4; edge++)
      for (let j = 0; j < count; j++) {
        const line = (a: number, b: number) => {
          const u = -1 + (2 * (a + j)) / count,
            v = -1 + b * 0.035
          if (!edge) point(u, v)
          if (edge === 1) point(-v, u)
          if (edge === 2) point(-u, -v)
          if (edge === 3) point(v, -u)
        }
        line(0, 0)
        line(0.3, 0)
        line(0.3, 1)
        line(0.72, 1)
        line(0.72, 0)
        line(1, 0)
      }
  } else if (shape === 9) {
    for (const [u, v] of [
      [-0.6, -1],
      [0.6, -1],
      [0.6, -0.9],
      [0.8, -0.9],
      [0.8, -0.8],
      [0.9, -0.8],
      [0.9, -0.6],
      [1, -0.6],
      [1, 0.6],
      [0.9, 0.6],
      [0.9, 0.8],
      [0.8, 0.8],
      [0.8, 0.9],
      [0.6, 0.9],
      [0.6, 1],
      [-0.6, 1],
      [-0.6, 0.9],
      [-0.8, 0.9],
      [-0.8, 0.8],
      [-0.9, 0.8],
      [-0.9, 0.6],
      [-1, 0.6],
      [-1, -0.6],
      [-0.9, -0.6],
      [-0.9, -0.8],
      [-0.8, -0.8],
      [-0.8, -0.9],
      [-0.6, -0.9],
    ])
      point(u, v)
  } else p.rect(x - rx, y - ry, width, height)
  p.closePath()
  return p
}

function scatter(g: CanvasRenderingContext2D, f: PhotoSettings, w: number, h: number) {
  if (!f.ornament || !f.density) return
  let seed = 7543
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const unit = Math.min(w, h) / 512
  for (let i = 0; i < Math.round(f.density * 1.18); i++) {
    const u = random(),
      v = random()
    if (Math.abs(u - 0.5) < 0.25 && v > 0.14 && v < 0.76) continue
    const r = (random() * 7 + 2) * unit
    g.save()
    g.translate(w * u, h * v)
    g.globalAlpha = 0.42 + random() * 0.57
    g.fillStyle = '#ffffff'
    if (f.ornament === 1 || f.ornament === 3) {
      g.fillRect(-r, -r * 0.19, r * 2, r * 0.38)
      g.fillRect(-r * 0.19, -r, r * 0.38, 2 * r)
      if (f.ornament === 3) {
        g.rotate(0.785)
        g.fillRect(-r * 0.7, -r * 0.15, r * 1.4, r * 0.3)
        g.fillRect(-r * 0.15, -r * 0.7, r * 0.3, 1.4 * r)
      } else if (i % 3 === 0) {
        g.fillStyle = '#ffed9b'
        g.fillRect(-r * 0.4, -r * 0.4, r * 0.8, r * 0.8)
      }
    } else if (f.ornament === 2) {
      g.rotate(random() * 3)
      g.fillStyle = i % 2 ? '#fff0fa' : '#ff9bc5'
      g.beginPath()
      g.ellipse(0, 0, r * 0.6, r, 0, 0, Math.PI * 2)
      g.fill()
    } else if (f.ornament === 4) {
      g.strokeStyle = '#ffffff'
      g.lineWidth = unit * 1.5
      g.beginPath()
      g.arc(0, 0, r * 1.3, 0, Math.PI * 2)
      g.stroke()
      g.beginPath()
      g.arc(-r * 0.4, -r * 0.4, r * 0.28, 0, Math.PI * 2)
      g.fill()
    } else if (f.ornament === 5) {
      g.fillStyle = i % 3 ? '#ff729d' : '#fff0f8'
      for (const [row, slice] of [
        '0110110',
        '1111111',
        '1111111',
        '0111110',
        '0011100',
        '0001000',
      ].entries())
        for (const [col, p] of [...slice].entries())
          if (p === '1') g.fillRect((col - 3) * r * 0.32, (row - 3) * r * 0.32, r * 0.34, r * 0.34)
    } else if (f.ornament === 6) {
      const angle = Math.atan2(h * (v - 0.5), w * (u - 0.5))
      g.rotate(angle)
      g.beginPath()
      g.moveTo(-r, 0)
      g.lineTo(w * 0.45, -r)
      g.lineTo(w * 0.45, r)
      g.fill()
    } else {
      g.fillStyle = ['#ffd452', '#4ae7dc', '#ff75a1', '#ffffff', '#9c8cff'][i % 5]
      g.rotate(random() * Math.PI)
      g.fillRect(-r * 0.5, -r * 0.25, r * 1.4, r * 0.55)
    }
    g.restore()
  }
}
function caption(g: CanvasRenderingContext2D, f: PhotoSettings, w: number, h: number) {
  if (!f.caption && !f.subtitle) return
  const size = (Math.min(w, h) * f.captionSize) / 100
  const x = (f.captionX * w) / 100,
    y = (f.captionY * h) / 100
  g.save()
  g.translate(x, y)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const color = f.bannerColor
  if (f.banner) {
    g.fillStyle = color
    g.globalAlpha = f.banner === 2 ? 1 : 0.8
    if (f.banner === 1 || f.banner === 4)
      g.fillRect(-w, -size * 0.82, w * 2, size * (f.subtitle ? 2.25 : 1.6))
    if (f.banner === 2) {
      g.beginPath()
      g.roundRect(-w * 0.424, -size * 0.86, w * 0.848, size * (f.subtitle ? 2.32 : 1.68), size * 0.24)
      g.fill()
    }
    if (f.banner === 3) {
      g.beginPath()
      g.moveTo(-w, -size * 0.45)
      g.lineTo(w, -size * 1.75)
      g.lineTo(w, h)
      g.lineTo(-w, h)
      g.fill()
    }
    g.globalAlpha = 1
  }
  g.shadowBlur = size * 0.14
  g.shadowColor = '#14284f9e'
  g.shadowOffsetY = size * 0.04
  g.fillStyle = f.captionColor
  g.font = 'bold ' + size + 'px ' + (f.banner === 4 ? 'Pixel,' : '') + '"Microsoft YaHei",sans-serif'
  g.fillText(f.caption, 0, 0, w * 0.8)
  if (f.subtitle) {
    g.font = '500 ' + size * 0.46 + 'px "Microsoft YaHei",sans-serif'
    g.fillText(f.subtitle, 0, f.caption ? size * 0.89 : 0, w * 0.78)
  }
  g.restore()
}
const tones = [
  '',
  'brightness(1.09) saturate(1.18)',
  'sepia(.24) saturate(1.3)',
  'hue-rotate(12deg) saturate(.86)',
  'sepia(.33) contrast(1.14)',
  'grayscale(1)',
  'saturate(1.68) brightness(1.04)',
  'contrast(.86) brightness(1.16)',
  'sepia(.32) hue-rotate(288deg) contrast(1.14)',
  'contrast(1.45) saturate(.88)',
]
export function finishFrame(
  dest: HTMLCanvasElement,
  bg: HTMLCanvasElement,
  subject: HTMLCanvasElement,
  f: PhotoSettings,
  cache: HTMLCanvasElement,
) {
  const w = dest.width,
    h = dest.height,
    unit = Math.min(w, h) / 1024
  const g = dest.getContext('2d')!
  g.clearRect(0, 0, w, h)
  g.save()
  const path = maskPath(f, w, h)
  g.clip(path)
  g.drawImage(bg, 0, 0, w, h)
  if (f.outlineWidth || f.glow) {
    const scale = Math.min(1, 1280 / Math.max(w, h))
    const x = Math.ceil(w * scale),
      y = Math.ceil(h * scale)
    if (cache.width !== x || cache.height !== y) {
      cache.width = x
      cache.height = y
    }
    const b = cache.getContext('2d')!
    b.clearRect(0, 0, x, y)
    b.globalCompositeOperation = 'source-over'
    const r = f.outlineWidth * unit * scale
    const steps = Math.min(48, Math.max(8, Math.ceil(r * 2)))
    if (r)
      for (let n = 0; n < steps; n++) {
        const a = (n * 2 * Math.PI) / steps
        b.drawImage(subject, r * Math.cos(a), r * Math.sin(a), x, y)
      }
    b.drawImage(subject, 0, 0, x, y)
    b.globalCompositeOperation = 'source-in'
    b.fillStyle = f.outlineWidth ? f.outlineColor : f.glowColor
    b.fillRect(0, 0, x, y)
    b.globalCompositeOperation = 'source-over'
    g.save()
    if (f.glow) {
      g.shadowBlur = unit * f.glow
      g.shadowColor = f.glowColor
    }
    g.drawImage(cache, 0, 0, w, h)
    g.restore()
  }
  g.save()
  if (f.filter || f.brightness !== 100 || f.saturation !== 100 || f.contrast !== 100)
    g.filter = (
      tones[f.filter] +
      ' brightness(' +
      f.brightness +
      '%) contrast(' +
      f.contrast +
      '%) saturate(' +
      f.saturation +
      '%)'
    ).trim()
  g.drawImage(subject, 0, 0)
  g.restore()
  if (f.vignette) {
    const grad = g.createRadialGradient(
      w / 2,
      h / 2,
      Math.min(w, h) * 0.22,
      w / 2,
      h / 2,
      Math.hypot(w, h) * 0.52,
    )
    grad.addColorStop(0, '#10183700')
    grad.addColorStop(1, 'rgba(8,13,38,' + f.vignette / 100 + ')')
    g.fillStyle = grad
    g.fillRect(0, 0, w, h)
  }
  scatter(g, f, w, h)
  if (f.border) {
    g.strokeStyle = f.borderColor
    g.lineWidth = 2 * unit * f.border
    g.lineJoin = 'round'
    g.stroke(path)
  }
  caption(g, f, w, h)
  g.restore()
}
