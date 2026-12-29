import { useEffect, useRef, useSyncExternalStore } from 'react'
import { getToast, hideToast, subscribeToast } from '../lib/toast'

const VISIBLE_MS = 3000; const FAILED_MS = 6000

export default function Toaster() {
  const toast = useSyncExternalStore(subscribeToast, getToast)
  const area = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!toast) return
    // Reabrir o popover põe o aviso acima de uma janela modal que já esteja aberta.
    area.current?.hidePopover?.(); area.current?.showPopover?.()
    const timer = setTimeout(hideToast, toast.failed ? FAILED_MS : VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [toast])
  return <div ref={area} popover="manual" className="toast-area no-print" role="status">
    {toast && <button key={toast.id} type="button" className={toast.failed ? 'toast failed' : 'toast'} aria-label={`${toast.text}. Fechar aviso`} onClick={hideToast}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d={toast.failed ? 'M12 6v7M12 17.5v.5' : 'M5 12.5l4.5 4.5L19 7.5'} /></svg>{toast.text}</button>}
  </div>
}
