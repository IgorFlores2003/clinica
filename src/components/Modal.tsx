import { useEffect, useRef, type ReactNode } from 'react'

export default function Modal({ title, error, onClose, children }: { title: string; error?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className="modal" aria-labelledby="modal-title" onCancel={e => { e.preventDefault(); onClose() }}>
    <header><h2 id="modal-title">{title}</h2>
      <button type="button" className="modal-close" aria-label="Fechar" onClick={onClose}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button></header>
    {error && <p className="err" role="alert">{error}</p>}
    {children}
  </dialog>
}
