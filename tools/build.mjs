import { build } from 'esbuild'
import { crown } from './crown.mjs'
import { mkdir, readdir, readFile, writeFile, unlink } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const read = (path) => readFile(path, 'utf8')
const media = async (name, mime = 'image/png') =>
  'data:' + mime + ';base64,' + (await readFile('public/' + name)).toString('base64')
const token = (code) => createHash('sha256').update(code).digest('hex').slice(0, 12)
const serve = process.argv.includes('--serve')
const files = new Map()
async function compile() {
  const accessory = JSON.stringify(crown())
  const out = await build({
    entryPoints: ['src/main.ts'],
    bundle: true,
    write: false,
    minify: true,
    format: 'iife',
    target: ['es2022'],
    legalComments: 'none',
    charset: 'utf8',
    define: {
      __CROWN__: JSON.stringify(accessory),
      __SKIN__: JSON.stringify(await media('Default.png')),
    },
  })
  await mkdir('dist', { recursive: true })
  await mkdir('release', { recursive: true })
  const code = out.outputFiles[0].text
  const html = await read('src/index.html')
  const css = (
    await Promise.all(
      ['style', 'editor', 'dialogs', 'context', 'studio4', 'studio5', 'controls'].map((name) =>
        read('src/' + name + '.css'),
      ),
    )
  ).join('\n')
  const name = 'studio-' + token(code) + '.js',
    sheet = 'studio-' + token(css) + '.css'
  const prod = html
    .replace('<!--style-->', '<link rel="stylesheet" href="./' + sheet + '">')
    .replace('<!--app-->', '<script src="./' + name + '"></script>')
  const notices = (
    await Promise.all(
      [
        'NOTICE.md',
        'public/Equipment-NOTICE.txt',
        'node_modules/three/LICENSE',
        'node_modules/fflate/LICENSE',
        'node_modules/lucide/LICENSE',
        'src/vendor/gifenc.LICENSE.txt',
        'LICENSE',
      ].map(read),
    )
  ).join('\n\n')
  files.clear()
  files.set('index.html', prod)
  files.set(name, code)
  files.set(sheet, css)
  files.set('NOTICE.txt', notices)
  for (const key of ['Logo.png', 'Font.ttf']) files.set(key, await readFile('public/' + key))
  const optional = ['Equipment.png', 'EquipmentIcons.png', 'Items.png', 'wardrobe.webp']
  for (const key of optional) files.set(key, await readFile('public/' + key))
  for (const [key, val] of files) await writeFile('dist/' + key, val)
  // Only retire hashed build outputs produced by this tool.
  for (const key of await readdir('dist')) {
    if (/^studio-[a-f0-9]{12}\.(css|js)$/.test(key) && !files.has(key)) await unlink('dist/' + key)
  }
  const font = await media('Font.ttf', 'font/ttf')
  let offlineCode = code
  for (const key of optional)
    offlineCode = offlineCode.replaceAll(
      './' + key,
      await media(key, key.endsWith('.webp') ? 'image/webp' : 'image/png'),
    )
  const offline = html
    .replaceAll('./Logo.png', await media('Logo.png'))
    .replace('<!--style-->', () => '<style>' + css.replaceAll('./Font.ttf', font) + '</style>')
    .replace(
      '<!--app-->',
      () => '<script>' + offlineCode.replace(/<\/script/gi, '<\\/script') + '</script>',
    )
    .replace(
      '</body>',
      () =>
        '<pre hidden id="licenses">' +
        notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
        '</pre></body>',
    )
  await writeFile('release/MCCAG-3D.html', offline)
  await writeFile('release/星翼王冠.bbmodel', accessory)
  const transfer = [...files.entries()].reduce(
    (sum, [key, data]) =>
      sum + (key === 'NOTICE.txt' || optional.includes(key) ? 0 : gzipSync(data).length),
    0,
  )
  console.log(
    'MCCAG 3D · dist/ + release/MCCAG-3D.html · 首屏资源 gzip 约 ' + Math.ceil(transfer / 1024) + ' KiB',
  )
}
await compile()
if (serve) {
  const types = {
    html: 'text/html; charset=utf-8',
    css: 'text/css; charset=utf-8',
    js: 'text/javascript; charset=utf-8',
    ttf: 'font/ttf',
    png: 'image/png',
    txt: 'text/plain; charset=utf-8',
  }
  createServer(async (req, res) => {
    try {
      const key = new URL(req.url, 'http://localhost/').pathname.slice(1) || 'index.html'
      if (key === 'index.html') await compile()
      if (!files.has(key)) {
        res.writeHead(404).end()
        return
      }
      res
        .writeHead(200, { 'Content-Type': types[key.split('.').pop()], 'Cache-Control': 'no-store' })
        .end(files.get(key))
    } catch (err) {
      res.writeHead(500).end('Build failed')
      console.error(err.message)
    }
  }).listen(3915, '127.0.0.1', () => console.log('http://127.0.0.1:3915/'))
}
