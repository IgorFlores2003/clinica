// Identidade visual — edite nome, CRP e textos aqui.
export const BRAND = {
  name: 'Nome da Psicóloga',
  crp: 'CRP 00/00000',
  subtitle: 'Psicologia Clínica',
  contact: 'email@exemplo.com · (00) 00000-0000',
  watermark: 'CONFIDENCIAL',
  colors: { primary: '#7b4f2c', accent: '#b8895a', paper: '#fffcf7', ink: '#2e2118' },
}

/** SVG em data-URI com o texto da marca d'água repetido em diagonal. */
export function watermarkUrl(text = BRAND.watermark, color = BRAND.colors.primary) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='340' height='220'><text x='30' y='130' transform='rotate(-25 170 110)' font-size='26' font-family='Georgia,serif' font-weight='700' fill='${color}' letter-spacing='4'>${text}</text></svg>`
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`
}

export const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="28" height="28"><circle cx="50" cy="50" r="48" fill="#7b4f2c"/><path d="M50 24c-13 0-22 9-22 22 0 18 22 30 22 30s22-12 22-30c0-13-9-22-22-22z" fill="#f6f0e8"/><path d="M50 36v30M38 46c4 6 8 8 12 8s8-2 12-8" stroke="#7b4f2c" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`
