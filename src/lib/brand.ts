import horizontal from '../assets/brand/horizontal.svg?raw'
import name from '../assets/brand/name.svg?raw'
import primary from '../assets/brand/primary.svg?raw'
import symbol from '../assets/brand/symbol.svg?raw'

// Identidade visual — edite nome, CRP e textos aqui. CRP e contato vazios não aparecem nos documentos.
export const BRAND = {
  name: 'Yasmim Daina',
  crp: '',
  contact: '',
  watermark: 'CONFIDENCIAL',
  colors: { primary: '#38241d', muted: '#725740', line: '#ceb79a', paper: '#fffcf6' },
}

/** Assinaturas originais do manual da marca, em curvas; a cor vem de currentColor. */
export const LOGOS = { horizontal, name, primary, symbol }

/** SVG em data-URI com o texto da marca d'água repetido em diagonal. */
export function watermarkUrl(text = BRAND.watermark, color = BRAND.colors.primary) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='340' height='220'><text x='30' y='130' transform='rotate(-25 170 110)' font-size='26' font-family='sans-serif' font-weight='700' fill='${color}' fill-opacity='.06' letter-spacing='4'>${text}</text></svg>`
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`
}
