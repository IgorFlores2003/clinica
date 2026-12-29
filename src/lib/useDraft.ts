import { useEffect, useRef, useState } from 'react'
import { showToast } from './toast'

/** Rascunho de um documento do paciente. Trocar de aba no app salva sozinho; fechar a página do navegador pede confirmação. */
export function useDraft<T>(initial: T, onSave: (values: T) => Promise<void>, lostMessage: string) {
  const [values, setValues] = useState(initial); const [saved, setSaved] = useState(initial)
  const [status, setStatus] = useState<'' | 'saving' | 'saved' | 'error'>('')
  const dirty = values !== saved
  const latest = useRef({ values, dirty, onSave })
  useEffect(() => { latest.current = { values, dirty, onSave } })
  useEffect(() => () => {
    const { values, dirty, onSave } = latest.current
    if (dirty) onSave(values).then(() => showToast('Salvo')).catch(() => alert(lostMessage))
  }, [lostMessage])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  async function save(snapshot = values) {
    setValues(snapshot); setStatus('saving')
    try { await onSave(snapshot); setSaved(snapshot); setStatus('saved'); showToast('Salvo'); return true } catch { setStatus('error'); showToast('Não foi possível salvar. Tente de novo.', true); return false }
  }
  return { values, setValues, dirty, status, save }
}
