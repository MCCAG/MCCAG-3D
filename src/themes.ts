// Editor colours are local preferences. They never touch materials or exported pixels.
export const accents = [
  ['sky', '晴空蓝', '#4d8def', '#337bea', '#6aa6ff'],
  ['rose', '樱花粉', '#de6294', '#bf3d77', '#ff8eb7'],
  ['mint', '薄荷绿', '#21a981', '#07815f', '#55d7ae'],
  ['iris', '香芋紫', '#9067ed', '#7643d0', '#b798ff'],
  ['apricot', '杏子橙', '#eb883b', '#b95918', '#ffb56c'],
  ['lagoon', '湖水青', '#16a8bf', '#007f96', '#62d4e7'],
] as const

export function setAccent(id: string, persist = true) {
  const item = accents.find((c) => c[0] === id) ?? accents[0]
  const root = document.documentElement
  root.dataset.accent = item[0]
  root.style.setProperty('--accent-day', item[2])
  root.style.setProperty('--accent-text', item[3])
  root.style.setProperty('--accent-night', item[4])
  if (persist)
    try {
      localStorage.setItem('mccag3dAccent', item[0])
    } catch {}
}
export function restoreAccent() {
  let selected = 'sky'
  try {
    selected = localStorage.getItem('mccag3dAccent') || selected
  } catch {}
  setAccent(selected, false)
}
