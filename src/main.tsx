import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from './lib/useAuth'
import { supabase } from './lib/supabase'
import { showToast } from './lib/toast'
import App from './App'
import UpdateNotice from './components/UpdateNotice'
import './index.css'

// Após um deploy, uma aba antiga pode pedir um arquivo que não existe mais: recarrega, no máximo uma vez por minuto.
window.addEventListener('vite:preloadError', event => {
  const last = Number(sessionStorage.getItem('chunk-reload'))
  if (Date.now() - last < 60_000) return
  event.preventDefault()
  sessionStorage.setItem('chunk-reload', String(Date.now()))
  location.reload()
})

declare module '@tanstack/react-query' { interface Register { mutationMeta: { done?: string } } }
// Toda ação que grava avisa no canto da tela; `meta.done` troca o texto.
const mutationCache = new MutationCache({
  onSuccess: (_data, _variables, _result, mutation) => showToast(mutation.meta?.done ?? 'Salvo'),
  onError: () => showToast('Não foi possível concluir. Tente de novo.', true),
})
const qc = new QueryClient({ mutationCache, defaultOptions: { queries: { staleTime: 30_000 } } })
// Ao sair, some da memória tudo o que já foi descriptografado.
supabase.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') qc.clear() })
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <UpdateNotice />
    <QueryClientProvider client={qc}>
      <AuthProvider><BrowserRouter><App /></BrowserRouter></AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
