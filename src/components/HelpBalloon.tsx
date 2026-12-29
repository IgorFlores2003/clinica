import { useEffect, useRef, useState } from 'react'

/** Botão "i" com explicação: abre ao passar o mouse, focar ou tocar. */
export default function HelpBalloon({ id, label, help, example }: { id: string; label: string; help: string; example?: string }) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null); const tip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => { if (![button, tip].some(r => r.current?.contains(e.target as Node))) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onPointer); document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey) }
  }, [open])
  return <><button ref={button} type="button" className="dcc-info" aria-label={`Ajuda sobre ${label}`} aria-expanded={open} onClick={() => setOpen(!open)}>i</button>
    <div ref={tip} id={id} role="tooltip" className={open ? 'dcc-tip open' : 'dcc-tip'}><strong>{label}</strong>{help}{example && <em>Exemplo: {example}</em>}</div></>
}
