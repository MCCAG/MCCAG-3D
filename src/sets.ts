import {
  Builder,
  bark,
  timber,
  ivory,
  bench,
  cherry,
  lantern,
  flowerpot,
  table,
  books,
  bonfire,
  fir,
  star,
  crate,
} from './sceneKit.ts'
import type { BuilderFn } from './sceneKit.ts'
import { camera, zero } from './project.ts'
import type { World, Project, Framing } from './project.ts'
import { editStyle } from './styleData.ts'

function teaCourt(b: Builder) {
  b.group('庭院地面', [0, 0, 0], 0, (g) => {
    g.box('草地', '#96ca87', [0, -3, -4], [148, 5.5, 100])
    g.box('石板路', '#ccbabb', [0, -0.8, 0], [30, 1.25, 92])
    for (let j = -5; j <= 5; j++)
      for (const k of [-1, 1])
        g.box(
          '石板',
          ['#ead6ce', '#e5cabe', '#f6e2d2'][(j + 7 + k) % 3],
          [k * 7, -0.2, j * 8],
          [13.8, 0.4, 7.8],
        )
    for (const s of [-1, 1]) {
      g.box('路沿', '#eed9af', [s * 15, -0.1, 0], [2, 0.5, 92])
      g.box('庭院矮墙', '#b45451', [s * 40, 5, -25], [55, 1.5, 2])
      g.box('扶手', '#ca5e50', [s * 40, 10, -25], [55, 2, 2])
      for (let j = 0; j < 7; j++) g.box('栏杆', timber, [s * (14 + j * 8), 5, -25], [2, 12, 2])
    }
    for (let j = 0; j < 26; j++) {
      const x = ((j * 29) % 83) - 41,
        z = ((j * 37) % 53) - 24
      g.box('花瓣', j % 3 ? '#ffa0c6' : '#ffe6f1', [x, 0.16, z], [1.6, 0.14, 1.2], [0, j * 13, 0])
    }
  })
  b.group('朱红鸟居', [-8, 0, -32], 0, (g) => {
    for (const s of [-1, 1]) {
      g.box('立柱', '#cb4843', [s * 20, 23, 0], [4, 46, 5])
      g.box('柱脚', '#4e3f56', [s * 20, 4, 0], [5, 8, 6])
      g.box('斗拱', '#ec8050', [s * 20, 44, 0], [8, 4, 7])
      g.box('翘角', '#59405a', [s * 30, 49, 0], [8, 3, 8], [0, 0, s * 11])
    }
    g.box('横梁', '#dc5640', [0, 37, 0], [53, 3.5, 4])
    g.box('正梁', '#d95239', [0, 45, 0], [58, 5, 7])
    g.box('笠木', '#4e3b56', [0, 48, 0], [61, 3, 8])
    g.box('额匾', ivory, [0, 41, 2], [7, 8, 2])
    g.box('额心', bark, [0, 41, 3.3], [5.5, 6, 1])
  })
  b.group('樱花树 · 左', [-31, 0, -10], 18, cherry)
  b.group('樱花树 · 右', [31, 0, -15], -10, cherry)
  b.group('石灯笼 · 左', [-18, 0, -2], 16, lantern)
  b.group('石灯笼 · 右', [20, 0, -5], -12, lantern)
  b.group('长椅', [-36, 0, 9], 62, bench)
}
function gallery(b: Builder) {
  b.box('无影台', '#e3e9ff', [0, -1, 0], [145, 2, 96])
  b.box('背景墙', '#9dafff', [0, 31, -34], [144, 66, 3])
  b.box('下墙板', '#a7bff5', [0, 8, -31], [144, 16, 3])
  b.box('反光线', '#ffffff', [0, 16, -29], [144, 0.7, 1], zero(), 90)
  for (const s of [-1, 1]) {
    b.group('阶梯', [s * 34, 0, -15], 0, (g) => {
      for (let i = 0; i < 4; i++)
        g.box(
          '台阶',
          ['#c3c4ff', '#b8caff', '#e0e4ff', '#f9e3f5'][i],
          [0, 2 + i * 4, -i * 5],
          [24, 4, 5],
        )
      g.group('星星', [0, 17, -12], -6 * s, star)
    })
    b.box('立方体', '#a1dff3', [s * 25, 5, 3], [10, 10, 10], [0, 35, 0])
    b.box('悬浮糖块', '#ffe1ed', [s * 29, 23, 0], [7, 7, 7], [35, 35, s * 20])
    b.lamp('补色光', s > 0 ? '#8decff' : '#ff8ec3', [s * 25, 14, -12], 730, 55)
  }
  for (let j = 0; j < 28; j++) {
    const theta = (j * 2 * Math.PI) / 28
    b.box(
      '环形灯',
      '#fff2fb',
      [Math.cos(theta) * 24, 25 + 24 * Math.sin(theta), -23],
      [1.9, 5.6, 1.8],
      [0, 0, (j * 360) / 28],
      135,
    )
  }
}
function bookRoom(b: Builder) {
  b.group('木地板', [0, 0, 0], 0, (g) => {
    for (let j = -5; j <= 5; j++)
      g.box('地板', j % 2 ? '#a8684d' : '#ba7856', [0, -1, j * 8], [132, 2, 7.94])
    g.box('地毯', '#aa4847', [1, 0.08, 1], [51, 0.16, 32])
    for (const s of [-1, 1]) {
      g.box('花纹', '#ffbd7b', [1 + s * 23, 0.18, 1], [0.8, 0.06, 29])
      g.box('花纹', '#ffbd7b', [1, 0.18, 1 + s * 14], [46, 0.06, 0.8])
    }
  })
  b.box('墙面', '#f2c88f', [0, 32, -38], [135, 68, 3])
  b.box('墙裙', '#84433e', [0, 9, -36], [133, 18, 2])
  b.box('窗外', '#bde4f6', [6, 34, -34], [39, 34, 1], zero(), 53)
  for (let k = -2; k <= 2; k++) b.box('窗棂', timber, [6 + k * 9.5, 34, -33], [1, 34, 1.5])
  for (let k = -1; k <= 1; k++) b.box('窗棂', timber, [6, 34 + k * 16.5, -33], [40, 1.2, 1.5])
  b.box('窗沿', '#ef9a57', [6, 17, -31], [44, 2, 7])
  b.group('窗台盆栽', [20, 18, -31], 10, flowerpot)
  for (const s of [-1, 1])
    b.group('书柜', [s * 36 + 4, 0, -26], s * -15, (g) => {
      g.box('背板', '#734039', [0, 25, -5], [29, 50, 1.5])
      for (const x of [-14, 14]) g.box('侧板', '#8e5041', [x, 25, 0], [2, 50, 12])
      for (let i = 0; i <= 5; i++) {
        g.box('隔板', '#bf7750', [0, 1 + i * 10, 0], [30, 1.7, 13])
        if (i === 5) break
        for (let j = 0; j < 8; j++) {
          let n = 8 * i + j + (s + 1) * 3
          const h = 5 + (n % 4)
          const x = -11 + j * 3.1
          g.box(
            '书',
            ['#c48650', '#455f74', '#a84d46', '#729383', '#e59e62', '#603d48'][n % 6],
            [x, 2 + i * 10 + h / 2, 0.5],
            [2.95, h, 8],
          )
          if (n % 3 === 0) g.box('烫金', ivory, [x, 4 + i * 10, 4.55], [2.4, 0.6, 0.15])
        }
      }
    })
  b.group('阅读桌', [-25, 0, -2], 12, table)
  b.group('书籍', [-19, 14, -2], 28, books)
  b.group('台灯', [-32, 14, -1], 0, lantern)
  b.group('长椅', [28, 0, -9], -40, bench)
  b.group('纸箱', [32, 0, 8], -12, crate)
  b.lamp('窗光', '#ffd38c', [11, 32, -14], 1100, 62)
}
function winter(b: Builder) {
  b.box('积雪', '#ccdcf9', [0, -2.5, 0], [145, 5, 95])
  for (let i = 0; i < 7; i++) {
    const g = b.group('冷杉', [-54 + 17 * i, 0, -30 + (i % 3) * 5], i * 16, fir)
    g.scale.fill([1.6, 1, 0.74, 1.5, 1.15, 1.3, 0.9][i])
  }
  b.group('篝火', [16, 0, 7], 13, bonfire)
  b.group('木长椅', [-21, 0, -3], 32, bench)
  b.group('灯笼', [-18, 0, 8], 17, lantern)
  b.group('雪人', [28, 0, -1], -20, (g) => {
    g.box('身体', '#f2fbff', [0, 7, 0], [14, 14, 14])
    g.box('头', '#fffffd', [0, 19, 0], [11, 11, 11])
    for (const x of [-2.5, 2.5]) g.box('眼睛', bark, [x, 20, 5.7], [1.6, 1.6, 0.5])
    g.box('胡萝卜', '#ed8638', [0, 18, 7], [1.5, 1.5, 4])
    g.box('围巾', '#e55452', [0, 14, 0], [14.5, 3, 14.5])
    g.box('帽子', bark, [0, 25, 0], [15, 1.5, 15])
    g.box('帽顶', bark, [0, 28, 0], [10, 5, 10])
  })
  for (let i = 0; i < 46; i++)
    b.box(
      '雪花',
      '#f9fdff',
      [((i * 41) % 107) - 54, (i * 17) % 53, -5 - ((i * 11) % 34)],
      [0.58, 0.58, 0.58],
      zero(),
      62,
    )
}
function rooftop(b: Builder) {
  b.box('屋顶', '#41466a', [0, -2, 0], [138, 4, 84])
  for (let i = -5; i <= 5; i++) b.box('接缝', '#5b5c80', [i * 11, 0.02, -3], [0.3, 0.04, 75])
  for (let j = -3; j <= 3; j++) b.box('接缝', '#5b5c80', [0, 0.02, j * 11], [128, 0.04, 0.3])
  for (let i = -5; i <= 5; i++)
    b.group('远楼', [i * 17, -15, -55 + (i % 3) * 6], 6, (g) => {
      const h = [56, 80, 48, 58, 38, 50, 34, 73, 54, 83, 53][i + 5]
      g.box('建筑', i % 2 ? '#293064' : '#363866', [0, h / 2, 0], [15, h, 16])
      for (let k = 0; k < 9; k++) {
        const color = ['#7decff', '#ff90cc', '#686eb9', '#aa9bf8'][(k + i + 6) % 4]
        g.box(
          '灯窗',
          color,
          [((k * 13) % 8) - 4, h - 4 - 3.5 * k, 8.2],
          [3 + (k % 4), 1, 0.5],
          zero(),
          k % 3 ? 50 : 15,
        )
      }
      if (i % 2) {
        g.box('天线', '#655886', [1, h + 4, 0], [0.5, 8, 0.5])
        g.box('指示灯', '#ff4771', [1, h + 8, 0], [1, 1, 1], zero(), 160)
      }
    })
  b.group('护栏', [0, 0, -23], 0, (g) => {
    for (let k = -5; k <= 5; k++) g.box('立柱', '#292948', [k * 11, 6, 0], [1, 12, 1])
    for (const y of [5, 11]) g.box('横杆', '#4e5271', [0, y, 0], [128, 1.3, 1.4])
    g.box('灯带', '#7cd8fc', [0, 12, 0], [128, 0.6, 1], zero(), 125)
  })
  for (const s of [-1, 1]) {
    const color = s === 1 ? '#67e6ff' : '#ff619e'
    for (let j = 0; j < 3; j++) {
      const h = 22 - j * 6
      b.box('霓虹灯管', color, [s * (24 + j * 4), h / 2, -8], [1, h, 1], zero(), 170)
    }
    b.box('轮廓灯', color, [s * 20, 0.2, 0], [0.6, 0.3, 54], zero(), 150)
    b.lamp('霓虹反射', color, [s * 14, 10, 2], 1280, 50)
  }
  b.group('木箱', [-31, 0, 2], 11, crate)
}
function island(b: Builder) {
  b.box('岛心', '#8b6251', [0, -8, 0], [76, 12, 52])
  b.box('岩层', '#7d6972', [0, -17, 0], [60, 6, 40])
  b.box('底岩', '#58486d', [0, -23, 0], [42, 7, 30])
  b.box('草坪', '#86c665', [0, -1, 0], [78, 2, 54])
  for (let i = -3; i <= 3; i++) {
    b.box('悬岩', i % 2 ? '#796170' : '#6f5661', [i * 8, -16 - (i % 2) * 3, 13], [8, 9 + (i % 3) * 3, 8])
    b.box('草皮', '#75b65d', [i * 10, -2, 26], [8, 3 + (i % 2), 3])
  }
  for (const s of [-1, 1]) {
    const cloud = b.group('浮云', [s * 55, 6 + s * 9, -39], 0, (g) => {
      g.box('云朵', '#fffdee', [0, 0, 0], [34, 5, 12])
      g.box('云朵', '#fbffff', [-3, 4, 0], [21, 5, 14])
    })
    cloud.scale.fill(1.2)
    b.group('花丛', [s * 20, 0, 7], 0, (g) => {
      for (let j = 0; j < 6; j++) {
        const x = j * 3 - 7,
          z = (j * 19) % 12
        g.box('花茎', '#589452', [x, 2, z], [0.7, 4, 0.7])
        g.box('花冠', j % 2 ? ivory : '#ffad4c', [x, 4, z], [2.6, 1.5, 2.6])
      }
    })
  }
  b.group('风车', [-19, 0, -12], 12, (g) => {
    g.box('塔基', timber, [0, 3, 0], [15, 6, 15])
    g.box('塔楼', ivory, [0, 18, 0], [13, 25, 13])
    for (let i = 0; i < 4; i++) g.box('红瓦', '#d55847', [0, 31 + 2 * i, 0], [17 - 3 * i, 2, 17 - 3 * i])
    for (let j = 0; j < 4; j++) {
      const r = ((27 + 90 * j) * Math.PI) / 180
      g.box(
        '叶片',
        '#fefbdf',
        [-10 * Math.sin(r), 26 + 10 * Math.cos(r), 9],
        [4, 17, 1],
        [0, 0, 27 + 90 * j],
      )
      g.box(
        '轮辐',
        timber,
        [-9 * Math.sin(r), 26 + 9 * Math.cos(r), 10],
        [0.9, 19, 1],
        [0, 0, 27 + 90 * j],
      )
    }
    g.box('转轴', bark, [0, 26, 10], [4, 4, 3])
  })
  b.group('长椅', [20, 0, -10], -20, bench)
}

interface SetInfo {
  name: string
  description: string
  build: BuilderFn
  world: Partial<World>
  view: [number, number, number, number]
}
export const sets: SetInfo[] = [
  {
    name: '樱花小径',
    description: '朱红鸟居 · 暖色庭灯',
    build: teaCourt,
    world: {
      sky: 'gradient',
      top: '#83cafa',
      bottom: '#ffefe2',
      lightColor: '#fff1cb',
      azimuth: -38,
      altitude: 48,
      intensity: 109,
      ambient: 98,
    },
    view: [10, 10, 44, 18],
  },
  {
    name: '糖果影棚',
    description: '柔光灯环 · 双侧补光',
    build: gallery,
    world: {
      sky: 'gradient',
      top: '#bed6ff',
      bottom: '#ffdef6',
      lightColor: '#fff1fb',
      azimuth: 30,
      altitude: 47,
      intensity: 84,
      ambient: 95,
    },
    view: [-7, 12, 42, 18],
  },
  {
    name: '午后书房',
    description: '暖木书架 · 窗边阅读',
    build: bookRoom,
    world: {
      sky: 'gradient',
      top: '#ffd6a4',
      bottom: '#fef1da',
      lightColor: '#ffdeae',
      azimuth: 40,
      altitude: 36,
      intensity: 109,
      ambient: 82,
    },
    view: [12, 9, 41, 17],
  },
  {
    name: '雪夜营地',
    description: '松林雪人 · 篝火映照',
    build: winter,
    world: {
      sky: 'pixels',
      scenery: 3,
      lightColor: '#accbff',
      azimuth: -40,
      altitude: 56,
      intensity: 87,
      ambient: 86,
      ambientColor: '#c4ceff',
    },
    view: [12, 12, 46, 17],
  },
  {
    name: '霓虹天台',
    description: '城市夜景 · 冷暖轮廓',
    build: rooftop,
    world: {
      sky: 'gradient',
      top: '#24235b',
      bottom: '#fd6781',
      lightColor: '#ccdfff',
      azimuth: -32,
      altitude: 40,
      intensity: 72,
      ambient: 80,
      ambientColor: '#abbcff',
    },
    view: [10, 7, 41, 17],
  },
  {
    name: '风车浮岛',
    description: '天空花园 · 远景全貌',
    build: island,
    world: {
      sky: 'sky',
      top: '#75bdff',
      bottom: '#fffdd9',
      clouds: true,
      lightColor: '#fff0cc',
      azimuth: 25,
      altitude: 52,
      intensity: 109,
      ambient: 95,
    },
    view: [13, 16, 69, 7],
  },
]
export function makeSet(index: number) {
  const info = sets[index]
  if (!info) throw Error('请选择场景')
  const b = new Builder(info.name, 'set')
  info.build(b)
  return b.list
}
export function configureSet(p: Project, index: number, keepCamera = false, keepLight = false) {
  const info = sets[index]
  if (!keepLight)
    Object.assign(
      p.world,
      {
        angle: 0,
        bgScale: 100,
        bgX: 0,
        bgY: 0,
        ambientColor: '#fffaff',
        groundColor: '#e9dbfe',
        shadow: true,
      },
      info.world,
    )
  p.world.ground = false
  p.world.grid = false
  if (!keepCamera) {
    delete p.still
    const [yaw, pitch, span, height] = info.view
    p.camera = { ...camera(), frame: '16:9', yaw, pitch }
    p.framing = { center: [0, height, 0], span, floor: 0 } satisfies Framing
    const fx = editStyle(p)
    Object.assign(fx, { onlyHead: false, shape: 0, maskSize: 100, maskX: 0, maskY: 0, border: 0 })
  }
}
