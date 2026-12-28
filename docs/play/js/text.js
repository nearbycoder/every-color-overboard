// Numbers as people say them.
const NAMES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp']
export function money(v) {
  if (v < 1e4) return Math.floor(v).toLocaleString('en-GB')
  const k = Math.min(NAMES.length - 1, Math.floor(Math.log10(v) / 3 + 1e-9)), n = v / 1000 ** k
  return (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.floor(n)) + NAMES[k]
}
export const rate = v => v < 10 ? v.toFixed(1) : money(v)
export const SEASONS = ['', 'The alley', 'The market canal', 'The grand canal', 'The lagoon']
export const DISTRICTS = SEASONS.slice(1)
export const RULES = ['', 'colour', 'contrast', 'fineness', 'symmetry', 'swirl', 'space']
export const linear = v => Math.round(255 * Math.min(1, Math.max(0, v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)))
export const el = (tag, props = {}, ...kids) => {
  const node = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined) continue
    if (k === 'html') node.innerHTML = v
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v)
    else if (k === 'class') node.className = v
    else if (k in node && k !== 'list' && !k.startsWith('aria')) node[k] = v
    else node.setAttribute(k, v)
  }
  node.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false))
  return node
}
