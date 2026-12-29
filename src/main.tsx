import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from './lib/useAuth'
import { supabase } from './lib/supabase'
import App from './App'
import './index.css'

// Após um deploy, uma aba antiga pode pedir um arquivo que não existe mais: recarrega, no máximo uma vez por minuto.
window.addEventListener('vite:preloadError', event => {
  const last = Number(sessionStorage.getItem('chunk-reload'))
  if (Date.now() - last < 60_000) return
  event.preventDefault()
  sessionStorage.setItem('chunk-reload', String(Date.now()))
  location.reload()
})

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })
// Ao sair, some da memória tudo o que já foi descriptografado.
supabase.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') qc.clear() })
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <AuthProvider><BrowserRouter><App /></BrowserRouter></AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
