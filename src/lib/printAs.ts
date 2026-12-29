/** Abre a impressão usando o título como nome sugerido do PDF. */
export function printAs(title: string) {
  const previous = document.title
  document.title = title.replace(/[\\/:*?"<>|]+/g, '-')
  window.addEventListener('afterprint', () => { document.title = previous }, { once: true })
  window.print()
}
