import { useEffect, useState } from 'react'

const CHECK_MS = 30 * 60 * 1000

/** O app instalado abre pela versão guardada no aparelho; aqui ele percebe que chegou uma nova. */
export default function UpdateNotice() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const worker = navigator.serviceWorker
    if (!worker) return
    let hadVersion = Boolean(worker.controller); let touched = false
    const touch = () => { touched = true }
    const changed = () => {
      if (!hadVersion) { hadVersion = true; return }
      // Quem já começou a usar escolhe a hora, para não perder um texto sem salvar.
      if (touched) setReady(true); else location.reload()
    }
    const check = () => { if (document.visibilityState === 'visible') worker.getRegistration().then(r => r?.update()).catch(() => {}) }
    const timer = setInterval(check, CHECK_MS)
    worker.addEventListener('controllerchange', changed); document.addEventListener('visibilitychange', check)
    window.addEventListener('pointerdown', touch, true); window.addEventListener('keydown', touch, true)
    return () => {
      clearInterval(timer)
      worker.removeEventListener('controllerchange', changed); document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pointerdown', touch, true); window.removeEventListener('keydown', touch, true)
    }
  }, [])
  return ready && <div className="update-notice no-print" role="status">
    <span>Chegou uma versão nova do site. Salve o que estiver fazendo e atualize.</span>
    <button onClick={() => location.reload()}>Atualizar</button></div>
}
