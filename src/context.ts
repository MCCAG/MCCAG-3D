import { editStyle, newStyle, getFace, newFace } from './styleData.ts'
import { nearestMount } from './accessory.ts'
import type { Studio } from './studio.ts'
import type { Part } from './project.ts'
import { camera, world, uid, lampNames } from './project.ts'
import { editingCamera, session as s } from './session.ts'
import { $, notify } from './ui.ts'
import type { Icon } from './ui.ts'
import { action, installMenu, more } from './quickMenu.ts'
import type { List } from './quickMenu.ts'
import { command } from './commands.ts'
import { find, locked } from './actions.ts'
import { hitTest } from './interaction.ts'
import { viewAngles } from './dialogs.ts'
import { modes, lenses, palettes } from './view.ts'
import { accents, setAccent } from './themes.ts'
import { modelInfo } from './modelInfo.ts'
import {
  editItems,
  cameraItems,
  animationItems,
  timelineTime,
  colorAt,
  paintItems,
  namePrompt,
} from './contextEdit.ts'

function themeMenu() {
  const current = document.documentElement.dataset.accent
  return more(
    '主题',
    'Palette',
    accents.map(([id, label, color]) => ({
      label,
      color,
      active: id === current,
      run: () => setAccent(id),
    })),
  )
}

export function installContext(a: Studio) {
  const scene = a.stage.canvas
  const show = installMenu((e) => a.recover(e))
  const run = (key: string) => () => command(a, key)
  const cmd = (label: string, icon: Icon, key: string, keys?: string) =>
    action(label, icon, run(key), keys)
  const backgroundMenu = () => {
    const w = a.p.world
    return more('背景', 'Image', [
      ...palettes.map(([label, top, bottom], i) => ({
        label,
        color: 'linear-gradient(' + top + ',' + bottom + ')',
        run: run('palette:' + i),
        active: w.top === top && w.bottom === bottom && w.sky !== 'image' && w.sky !== 'clear',
      })),
      'line',
      { ...cmd('透明背景', 'Grid2X2', 'sky:clear'), active: w.sky === 'clear' },
      !!w.background && { ...cmd('已导入的图片', 'Image', 'sky:image'), active: w.sky === 'image' },
      cmd('自定义图片', 'ImagePlus', 'background'),
      cmd('场景库', 'Layers', 'x:scenes'),
      cmd('像素背景', 'Image', 'x:backgrounds'),
      cmd('放射光芒', 'Sun', 'sky:rays'),
    ])
  }
  const info = (part?: Part) => action('查看模型信息', 'FileBox', () => modelInfo(a.p, part))
  const center = () => cmd('查看全景', 'Scan', 'fit', 'F')
  const angles = () =>
    more(
      '切换视角',
      'View',
      viewAngles.map(([label], i) => cmd(label, i === 6 ? 'Box' : 'Scan', 'angle:' + i)),
    )
  const grid = () => cmd(a.p.world.grid ? '隐藏地面网格' : '显示地面网格', 'Grid3X3', 'grid')
  const immersive = () =>
    cmd(
      document.body.classList.contains('focus') ? '退出专注模式' : '专注模式',
      'Maximize',
      'focus',
      'Tab',
    )
  const modeMenu = () =>
    more(
      '工作区',
      'Layers',
      modes.map(([mode, label, ico]) => ({
        ...cmd(label, ico, 'mode:' + mode),
        active: s.mode === mode,
      })),
    )
  const undo = (): List => [
    a.history.undo.length > 0 && cmd('撤销', 'Undo2', 'undo', 'Ctrl+Z'),
    a.history.redo.length > 0 && cmd('重做', 'Redo2', 'redo', 'Ctrl+Y'),
  ]
  function projectItems(): List {
    return [
      cmd('新建工程', 'FilePlus2', 'new'),
      cmd('打开工程或模型', 'FolderOpen', 'open', 'Ctrl+O'),
      cmd('最近草稿', 'Folder', 'drafts'),
      cmd('名称与署名', 'Pencil', 'rename'),
      cmd('我的模板', 'Bookmark', 'x:templates'),
      cmd('套图与批量', 'Boxes', 'x:bundle'),
      'line',
      cmd('保存完整工程', 'Save', 'save', 'Ctrl+S'),
      cmd('导出模型', 'FileBox', 'modelExport'),
      cmd('导出图片或动画', 'ImageDown', 'export'),
    ]
  }
  function imports(): List {
    return [
      cmd('搭建场景', 'Layers', 'x:scenes'),
      cmd('添加道具', 'Boxes', 'x:scenes:prop'),
      cmd('导入皮肤', 'Upload', 'skin'),
      cmd('导入模型', 'FileBox', 'import'),
    ]
  }
  const addRoot = (key: 'newCube' | 'newGroup') => () => {
    s.selected = ''
    s.extra.clear()
    return command(a, key)
  }
  function treeItems(): List {
    const fold = (collapse: boolean) => () => {
      s.collapsed = new Set(collapse ? a.p.parts.filter((n) => n.kind === 'group').map((n) => n.id) : [])
      a.layout()
    }
    return [
      cmd('添加模型', 'Boxes', 'add:root'),
      action('新建方块', 'Box', addRoot('newCube')),
      action('新建分组', 'FolderPlus', addRoot('newGroup')),
      'line',
      ...imports(),
      'line',
      action('展开全部', 'ChevronDown', fold(false)),
      action('折叠全部', 'ChevronRight', fold(true)),
    ]
  }
  function textureItems(id?: string): List {
    const t = a.p.textures.find((t) => t.id === id)
    if (!t)
      return [
        cmd('新建贴图', 'Plus', 'addTexture'),
        cmd('导入 PNG 贴图', 'ImagePlus', 'textureFile'),
        cmd('导入皮肤', 'Upload', 'skin'),
      ]
    const use = (key: string) => () => {
      s.texture = t.id
      a.layout()
      return command(a, key)
    }
    return [
      cmd('绘制此贴图', 'Paintbrush', 'texture:' + t.id),
      action('重命名贴图', 'Pencil', () =>
        namePrompt(a, '重命名贴图', t.name, (value) => (t.name = value)),
      ),
      action('复制为独立贴图', 'Copy', () =>
        a.commit(() => {
          if (a.p.textures.length >= 64) throw Error('贴图数量已达到上限')
          const copy = {
            ...t,
            id: uid(),
            name: t.name.replace(/\.png$/i, '').slice(0, 135) + ' · 副本.png',
          }
          a.p.textures.push(copy)
          s.texture = copy.id
        }, 'load'),
      ),
      'line',
      action('替换贴图', 'ImagePlus', use('replaceTexture')),
      action('导出 PNG 贴图', 'ImageDown', use('saveTexture')),
    ]
  }
  function targetCommand(n: Part, key: string, multi = false, face = s.face) {
    return () => {
      s.face = face
      if (!multi || (s.selected !== n.id && !s.extra.has(n.id))) a.select(n.id)
      return command(a, key)
    }
  }
  const newLights = () =>
    more(
      '添加光源',
      'Sun',
      Object.entries(lampNames).map(([k, name]) => cmd(name, 'Plus', 'x:newLight:' + k)),
    )
  function lightingMenu(): List {
    return [
      cmd('场景光', 'SunDim', 'ambient'),
      newLights(),
      cmd(a.p.world.lighting === false ? '开启灯光' : '关闭灯光', 'Sun', 'lighting5'),
      cmd('重置场景光', 'RefreshCw', 'resetTab'),
    ]
  }
  function partItems(n: Part, face = s.face, fromTree = false): List {
    const p = a.p
    const multi = s.mode === 'model' && !!s.extra.size && (s.selected === n.id || s.extra.has(n.id))
    const free = !locked(p, n)
    const item = (label: string, symbol: Icon, key: string, keys?: string, keep = false) =>
      action(label, symbol, targetCommand(n, key, keep, face), keys)
    if (n.lamp)
      return [
        item('调整灯光', 'Sun', 'x:lampSelect:' + n.id),
        free && item(n.hidden ? '打开' : '关闭', n.hidden ? 'Eye' : 'EyeOff', 'x:lampEye:' + n.id),
        free && item('复制灯光', 'Copy', 'x:lampCopy:' + n.id),
        free && item('删除灯光', 'Trash2', 'x:lampDelete:' + n.id),
        item(n.locked ? '解锁' : '锁定', n.locked ? 'LockOpen' : 'Lock', 'lock:' + n.id),
      ]
    if ((s.mode === 'photo' || s.mode === 'animate') && s.tab === 'light')
      return [
        item('调整自发光', 'Sun', 'select:' + n.id),
        free && item('重置自发光', 'RotateCcw', 'x:emissionReset:' + n.id),
        item(n.locked ? '解锁' : '锁定', n.locked ? 'LockOpen' : 'Lock', 'lock:' + n.id),
        'line',
        newLights(),
        cmd('场景光', 'SunDim', 'ambient'),
        info(n),
      ]
    const edit: List = [
      free &&
        action('重命名部件', 'Pencil', () =>
          namePrompt(a, '重命名部件', n.name, (value) => (n.name = value)),
        ),
      free && item('形状与人形', 'Boxes', 'add'),
      free && item('添加方块', 'Box', 'newCube', 'N'),
      free && item('添加分组', 'FolderPlus', 'newGroup'),
      free &&
        item(
          '制作像素配件',
          'ImagePlus',
          'x:pixel:' + nearestMount(n.kind === 'cube' ? n.parent : n.id),
        ),
      free && item('贴到地面', 'Grid3X3', 'x:floor:' + n.id),
      free && item('拖动摆放', 'Move', 'x:arrange'),
      n.setPiece === 'set' && item('保存场景', 'Download', 'x:sceneSave:' + n.id),
      !n.role && !n.setPiece && item('收藏为配件', 'Bookmark', 'x:collect'),
      free && n.kind === 'group' && item('挂载模型', 'Link', 'attach'),
      free && n.kind === 'cube' && item('绘制这个面', 'Brush', 'paintFace'),
      free &&
        n.kind === 'cube' &&
        n.faces[face]?.texture !== undefined &&
        item('旋转贴图 90°', 'RotateCw', 'turnUV'),
      free && n.kind === 'group' && !n.role && item('解散分组', 'Unlink', 'ungroup', 'Ctrl+Shift+G'),
    ]
    const manage: List = [
      'line',
      cmd(n.hidden ? '显示部件' : '隐藏部件', n.hidden ? 'Eye' : 'EyeOff', 'eye:' + n.id),
      cmd(n.locked ? '解锁部件' : '锁定部件', n.locked ? 'LockOpen' : 'Lock', 'lock:' + n.id),
      free && {
        ...item(
          multi ? '删除所选' : '删除部件',
          'Trash2',
          'remove',
          s.mode === 'model' ? 'Del' : undefined,
          true,
        ),
        danger: true,
      },
      'line',
      item('导出所选模型', 'FileBox', 'modelExport:selection', undefined, true),
      info(n),
    ]
    if (fromTree && s.mode !== 'model')
      return [
        item('聚焦此部件', 'Focus', 'isolate'),
        action('进入建模', 'Box', async () => {
          await command(a, 'mode:model')
          a.select(n.id)
        }),
        s.mode === 'animate' && more('关键帧', 'Diamond', animationItems(a, n, s.time)),
        s.mode === 'paint' && n.kind === 'cube' && free && item('绘制这个面', 'Paintbrush', 'paintFace'),
        free && more('编辑部件', 'Pencil', edit),
        ...manage,
      ]
    return [
      item('聚焦此部件', 'Focus', 'isolate'),
      multi && item('组合选中部件', 'FolderPlus', 'group', 'Ctrl+G', true),
      free && item('复制部件', 'Copy', 'duplicate', 'Ctrl+D', true),
      free && item('镜像复制', 'FlipHorizontal2', 'mirror', undefined, true),
      free && more('编辑部件', 'Pencil', edit),
      ...manage,
    ]
  }
  function photography(n?: Part): List {
    const guide = () => {
      s.guides = !s.guides
      a.layout()
    }
    return [
      n && action('聚焦此部件', 'Focus', targetCommand(n, 'isolate')),
      n?.id === 'head' && cmd('调整表情', 'UserRound', 'x:facePanel'),
      (n?.id === 'ra' || n?.id === 'la') && cmd('选择手持物', 'Hand', 'x:item:' + n.id),
      !!n?.role &&
        ['ra', 'la', 'rl', 'll'].includes(n.role) &&
        cmd('拖动手脚摆姿势', 'PersonStanding', 'x:grab'),
      center(),
      !!find(a.p, 'head') &&
        more('快速构图', 'Scan', [
          cmd('全身', 'PersonStanding', 'compose:full'),
          cmd('半身', 'UserRound', 'compose:half'),
          cmd('面部特写', 'Focus', 'compose:face'),
        ]),
      more(
        '切换镜头',
        'Aperture',
        lenses.map((lens, i) => cmd(lens.name, lens.symbol, 'lens:' + i)),
      ),
      angles(),
      cmd('保存机位', 'Bookmark', 'shotDialog'),
      more('摄影与出图', 'WandSparkles', [
        cmd('场景库', 'Layers', 'x:scenes'),
        cmd('头像模板', 'UserRound', 'x:avatar'),
        cmd('拖框取景', 'Scan', 'x:region'),
        cmd('挑角度', 'Camera', 'x:burst'),
        !!find(a.p, 'player') && cmd('多人合影', 'PersonStanding', 'x:group'),
        cmd('排版海报', 'Image', 'x:poster'),
        cmd('套图与批量', 'Boxes', 'x:bundle'),
        cmd('存为我的模板', 'Bookmark', 'x:saveTemplate'),
      ]),
      'line',
      action(s.guides ? '隐藏三分线' : '显示三分线', 'Grid3X3', guide),
      grid(),
      cmd('导出作品', 'ImageDown', 'export'),
      n && info(n),
    ]
  }
  function propertyItems(el: HTMLElement): List {
    if ((s.mode === 'animate' || s.mode === 'photo') && s.tab === 'light') {
      if (a.current && !s.sceneLight) return partItems(a.current)
      return [
        ...lightingMenu(),
        'line',
        ...['柔和日光', '金色傍晚', '月光', '平光'].map((label, i) =>
          cmd(label, 'SunDim', 'light:' + i),
        ),
      ]
    }
    const vector = el.closest('.vector')?.querySelector<HTMLButtonElement>('[data-act^="zero:"]')
    if (vector && a.current)
      return [
        cmd(vector.title, 'RotateCcw', vector.dataset.act!),
        cmd('聚焦此部件', 'Focus', 'isolate'),
        info(a.current),
      ]
    const shot = el.closest('.shots>div')?.querySelector<HTMLButtonElement>('[data-act^="shot:"]')
    if (shot) {
      const idx = Number(shot.dataset.act!.split(':')[1])
      if (editingCamera())
        return [cmd('套用到当前镜头帧', 'Camera', 'shot:' + idx), 'line', ...cameraItems(a)]
      const saved = a.p.shots![idx]
      return [
        cmd('切换到此机位', 'Camera', 'shot:' + idx),
        cmd('用当前构图更新', 'RefreshCw', 'updateShot:' + idx),
        action('重命名机位', 'Pencil', () =>
          namePrompt(a, '重命名机位', saved.name, (name) => (saved.name = name), 24),
        ),
        cmd('保存机位', 'Bookmark', 'shotDialog'),
        'line',
        { ...cmd('删除机位', 'Trash2', 'removeShot:' + idx), danger: true },
      ]
    }
    if (s.mode === 'photo') {
      const range = el.closest('.range')
      const field = range?.querySelector<HTMLInputElement>('[data-field]')?.dataset.field
      const part = field?.split('.')
      const reset = () =>
        a.commit(() => {
          if (part?.[0] === 'c') {
            const key = part[1] as keyof ReturnType<typeof camera>
            Object.assign(a.p.camera, { [key]: camera()[key] })
          } else if (part?.[0] === 'w') {
            const key = part[1] as keyof ReturnType<typeof world>
            Object.assign(a.p.world, { [key]: world()[key] })
          }
        })
      if (s.tab === 'avatar' || s.tab === 'fx' || s.tab === 'dress') {
        const fieldReset =
          part &&
          ['ph', 'face'].includes(part[0]) &&
          action('还原' + (range?.querySelector('label')?.textContent || '设置'), 'RotateCcw', () =>
            a.commit(() => {
              if (part[0] === 'ph')
                Reflect.set(editStyle(a.p), part[1], Reflect.get(newStyle(), part[1]))
              else if (a.p.face)
                Object.assign(a.p.face, { ...getFace(a.p), [part[1]]: Reflect.get(newFace(), part[1]) })
            }),
          )
        const sample = el.closest<HTMLElement>('.thumb4')?.dataset.act
        if (s.tab === 'avatar')
          return [
            fieldReset,
            !!sample && cmd('套用这个预设', 'WandSparkles', sample),
            cmd('调整表情', 'UserRound', 'x:facePanel'),
            cmd('拖动手脚摆姿势', 'Hand', 'x:grab'),
            cmd('恢复原表情', 'RotateCcw', 'x:resetFace'),
            cmd('挑角度', 'Camera', 'x:burst'),
            cmd('MCCAG 姿势', 'FolderOpen', 'x:rigIO'),
            cmd('套图与批量', 'Boxes', 'x:bundle'),
          ]
        if (s.tab === 'fx')
          return [
            fieldReset,
            cmd('拖框取景', 'Focus', 'x:region'),
            cmd('还原选区', 'RotateCcw', 'x:resetMask'),
            cmd('还原调色', 'Palette', 'x:resetTone'),
            cmd('清空海报', 'Image', 'x:resetPoster'),
            cmd('重置轮廓', 'RefreshCw', 'x:resetEdge'),
            cmd('导出作品', 'Download', 'export'),
          ]
        return [
          cmd('更换套装', 'Crown', 'x:ward:suit'),
          cmd('做像素配件', 'ImagePlus', 'x:pixel'),
          cmd('我的配件库', 'Boxes', 'x:closet'),
          cmd('卸下装备并清空双手', 'RotateCcw', 'x:ward:reset'),
          cmd('添加合影角色', 'PersonStanding', 'x:guest'),
        ]
      }
      const name = s.tab === 'bg' ? '背景' : s.tab === 'light' ? '灯光' : '镜头'
      const tab: List =
        s.tab === 'bg'
          ? [cmd('导入背景', 'ImagePlus', 'background'), cmd('透明背景', 'Image', 'sky:clear'), grid()]
          : s.tab === 'light'
            ? ['柔和日光', '金色傍晚', '月光', '平光'].map((label, i) =>
                cmd(label, 'SunDim', 'light:' + i),
              )
            : [center(), angles(), cmd('保存机位', 'Bookmark', 'shotDialog')]
      return [
        !!range &&
          action('重置' + (range.querySelector('label')?.textContent || '此项'), 'RotateCcw', reset),
        ...tab,
        'line',
        cmd('重置' + name + '设置', 'RefreshCw', 'resetTab'),
        cmd('导出作品', 'ImageDown', 'export'),
      ]
    }
    if (s.mode === 'paint') return paintItems(a)
    if (editingCamera()) {
      const range = el.closest('.range')
      const field = range?.querySelector<HTMLInputElement>('[data-field]')?.dataset.field
      if (field?.startsWith('c.')) {
        const key = field.slice(2) as keyof ReturnType<typeof camera>
        return [
          action('重置' + (range?.querySelector('label')?.textContent || '此项'), 'RotateCcw', () =>
            a.commit(() => a.changeCamera((c) => Object.assign(c, { [key]: camera()[key] }))),
          ),
          ...cameraItems(a),
        ]
      }
      return cameraItems(a)
    }
    if (s.mode === 'animate') return animationItems(a, a.current, s.time)
    if (el.closest('#uvMap,.map-wrapper') && a.current)
      return [
        cmd('旋转贴图 90°', 'RotateCw', 'turnUV'),
        cmd('绘制这个面', 'Paintbrush', 'paintFace'),
        cmd('聚焦此部件', 'Focus', 'isolate'),
        info(a.current),
      ]
    return a.current ? partItems(a.current) : treeItems()
  }
  function open(el: HTMLElement, x: number, y: number) {
    if (a.busy || a.exporting || el.closest('#quickMenu')) return
    const launch = (title: string, list: List, theme = true) =>
      show(title, theme ? [...list, 'line', themeMenu(), backgroundMenu()] : list, x, y)
    if (
      el instanceof HTMLTextAreaElement ||
      (el instanceof HTMLInputElement && ['text', 'number', 'search', 'url'].includes(el.type))
    )
      return launch('编辑', editItems(el), false)
    if ($<HTMLDialogElement>('modal').open) {
      const selected = document.getSelection()?.toString()
      return launch(
        '当前窗口',
        [
          selected
            ? action('复制所选文字', 'Copy', async () => {
                try {
                  await navigator.clipboard.writeText(selected)
                } catch {
                  notify('请按 Ctrl+C 复制', true)
                }
              })
            : false,
          cmd('关闭窗口', 'X', 'close', 'Esc'),
        ],
        false,
      )
    }
    if (el.closest('.identity,#menu')) return launch(a.p.name, projectItems())
    if (el.closest('#header'))
      return launch('工作室', [
        ...undo(),
        modeMenu(),
        immersive(),
        cmd(
          s.theme === 'day' ? '切换夜间模式' : '切换日间模式',
          s.theme === 'day' ? 'Moon' : 'Sun',
          'theme',
        ),
        cmd('创作工具', 'WandSparkles', 'x:hub'),
        cmd('我的模板', 'Bookmark', 'x:templates'),
        cmd('快捷键', 'CircleHelp', 'help'),
      ])
    const n = find(
      a.p,
      el.closest<HTMLElement>('[data-node]')?.dataset.node ??
        el.closest<HTMLElement>('[data-light-id]')?.dataset.lightId,
    )
    if (n) return launch(n.name, partItems(n, s.face, true))
    if (el.closest('.lightList5')) return launch('打光', lightingMenu())
    if (el.closest('.models')) return launch('场景', treeItems())
    if (el.closest('.textures')) {
      const id = el.closest<HTMLElement>('.tex')?.dataset.act?.split(':')[1]
      return launch(a.p.textures.find((t) => t.id === id)?.name || '贴图', textureItems(id))
    }
    if (el.id === 'textureCanvas') {
      const r = el.getBoundingClientRect()
      return launch(
        '贴图画布',
        paintItems(a, colorAt(a, s.texture, (x - r.left) / r.width, (y - r.top) / r.height)),
      )
    }
    if (el.closest('#properties'))
      return launch(el.closest('section')?.querySelector('h2')?.textContent || '属性', propertyItems(el))
    if (el.closest('#bottom')) {
      const tile = el.closest<HTMLElement>('.thumb4')
      if (tile && !tile.dataset.act?.startsWith('pose:') && !tile.dataset.act?.startsWith('x:view:')) {
        const key = tile.dataset.act!
        return launch(tile.title || tile.innerText, [
          cmd(key.startsWith('x:look:') ? '预览头像模板' : '应用此预设', 'WandSparkles', key),
          cmd('保存机位', 'Bookmark', 'shotDialog'),
          cmd('存为模板', 'Save', 'x:saveTemplate'),
          cmd('导出图片', 'ImageDown', 'export'),
        ])
      }
      const pose = tile
      if (pose)
        return launch(pose.title, [
          cmd('套用姿势', 'PersonStanding', pose.dataset.act!),
          action('套用并进入摄影', 'Camera', async () => {
            await command(a, pose.dataset.act!)
            await command(a, 'mode:photo')
          }),
          cmd('恢复站姿', 'RotateCcw', 'pose:1'),
        ])
      if (s.mode === 'animate') {
        if (el.closest('.timeline')) {
          const track = el.closest<HTMLElement>('[data-track]')?.dataset.track
          const time = el.closest('.track-name5') ? s.time : timelineTime(a, el, x)
          const owner = el.closest<HTMLElement>('[data-owner]')?.dataset.owner
          a.jump(time, track === 'camera' || track === 'parts' ? track : s.track, owner)
          if (editingCamera()) return launch('镜头 · ' + time.toFixed(2) + ' 秒', cameraItems(a))
          return launch(
            (a.current?.name || a.clip.name) + ' · ' + time.toFixed(2) + ' 秒',
            animationItems(a, a.current, time),
          )
        }
        return launch(a.clip.name, [
          cmd(s.playing ? '暂停' : '播放', 'Play', 'play', '空格'),
          cmd('添加动画片段', 'Plus', 'addClip'),
          cmd('生成挥手动画', 'WandSparkles', 'wave'),
          cmd('组合动作', 'Layers', 'x:moves'),
          cmd('循环与变速', 'RotateCw', 'x:loopFix'),
          cmd('按此帧拍摄', 'Camera', 'freeze'),
          cmd('只取姿势', 'PersonStanding', 'poseOnly'),
          cmd('导出视频', 'Clapperboard', 'video'),
          cmd('导出 GIF', 'Download', 'moreFormat'),
        ])
      }
      if (s.mode === 'paint') return launch('绘制工具', paintItems(a))
    }
    if (el.closest('#viewport')) {
      const hit = el === scene ? hitTest(a.stage, a.p, { clientX: x, clientY: y }) : undefined
      const joint = hit?.n.role && hit.n.parent ? find(a.p, hit.n.parent) : hit?.n
      if ((s.mode === 'photo' || s.mode === 'animate') && s.tab === 'light') {
        if (!hit) return launch('打光', [...lightingMenu(), 'line', center(), angles()])
        let source = hit.n
        for (let n: Part | undefined = source; n; n = find(a.p, n.parent))
          if (n.figure || n.role === 'player' || n.role === 'guest_player') {
            source = n
            break
          }
        return launch(source.name, partItems(source, hit.face))
      }
      if (s.mode === 'photo') return launch(joint?.name || '摄影', photography(joint))
      if (s.mode === 'model') {
        if (hit) return launch(hit.n.name, partItems(hit.n, hit.face))
        return launch('建模', [
          cmd('添加模型', 'Boxes', 'add:root'),
          action('新建方块', 'Box', addRoot('newCube')),
          action('新建分组', 'FolderPlus', addRoot('newGroup')),
          ...imports(),
          cmd('制作像素配件', 'ImagePlus', 'x:pixel'),
          cmd('我的配件库', 'Crown', 'x:closet'),
          'line',
          center(),
          angles(),
          grid(),
          immersive(),
        ])
      }
      if (s.mode === 'paint')
        return launch(hit?.n.name || '绘制', [
          ...paintItems(
            a,
            hit ? colorAt(a, hit.texture, hit.u, hit.v, hit.n.color) : undefined,
            hit?.texture,
            hit?.n,
          ),
          hit && info(hit.n),
        ])
      a.stop()
      if (editingCamera())
        return launch('镜头 · ' + s.time.toFixed(2) + ' 秒', [
          ...cameraItems(a),
          more('取景', 'Focus', [center(), angles(), cmd('重置镜头', 'RotateCcw', 'resetTab')]),
          joint && info(joint),
        ])
      return launch(joint?.name || '动画', [
        ...animationItems(a, joint || a.current, s.time),
        joint && info(joint),
      ])
    }
    launch('工作室', [
      ...undo(),
      modeMenu(),
      center(),
      grid(),
      immersive(),
      cmd('保存工程', 'Save', 'save', 'Ctrl+S'),
    ])
  }
  function display(el: HTMLElement, x: number, y: number) {
    try {
      open(el, x, y)
    } catch (err) {
      void a.recover(err)
    }
  }
  document.addEventListener('contextmenu', (e) => {
    const el = e.target instanceof HTMLElement ? e.target : (e.target as Element)?.parentElement
    if (!el || (el === scene && e.button === 2)) return
    display(el, e.clientX, e.clientY)
  })
  return (e: PointerEvent) => display(scene, e.clientX, e.clientY)
}
