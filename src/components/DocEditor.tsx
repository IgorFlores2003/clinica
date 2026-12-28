import { useEffect, useRef, useState } from 'react'
import DOMPurify from 'dompurify'

export const clean = (html: string) => DOMPurify.sanitize(html)
const cmds: [string, string, string?][] = [['bold', 'N'], ['italic', 'I'], ['underline', 'S'],
  ['insertUnorderedList', '• Lista'], ['insertOrderedList', '1. Lista'], ['formatBlock', 'Título', 'H3']]

/** Editor de texto rico simples (formato "docs"). */
export default function DocEditor({ initial, onSave, label = 'Salvar' }: { initial: string; onSave: (html: string) => Promise<unknown> | void; label?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'' | 'saving' | 'saved'>('')
  useEffect(() => { if (ref.current) ref.current.innerHTML = clean(initial) }, [initial])
  return (<div>
    <div className="row toolbar">{cmds.map(([c, l, v]) =>
      <button type="button" key={c} className="ghost" onMouseDown={e => { e.preventDefault(); document.execCommand(c, false, v) }}>{l}</button>)}</div>
    <div ref={ref} className="editor" contentEditable suppressContentEditableWarning />
    <p><button type="button" disabled={state === 'saving'} onClick={async () => { setState('saving'); try { await onSave(clean(ref.current!.innerHTML)); setState('saved') } catch { setState('') } }}>{label}</button>
      {state === 'saving' && ' Salvando…'}{state === 'saved' && ' ✓ Salvo (criptografado)'}</p>
  </div>)
}
