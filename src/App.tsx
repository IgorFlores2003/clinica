import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/useAuth'
import { supabase, configured } from './lib/supabase'
import { VaultGate } from './lib/vault'
import MfaGate from './lib/MfaGate'
import { BRAND } from './lib/brand'
import Login, { Logo } from './pages/Login'
import Patients from './pages/Patients'
import PatientDetail from './pages/PatientDetail'
import Agenda from './pages/Agenda'
import Finance from './pages/Finance'
import Tests from './pages/Tests'
import Security from './pages/Security'
import PublicTest from './pages/PublicTest'

export default function App() {
  const { session, loading } = useAuth()
  // Rota pública: o paciente só responde o teste, sem login.
  if (location.pathname.startsWith('/t/')) return <Routes><Route path="/t/:token" element={<PublicTest />} /></Routes>
  if (!configured) return <div className="center card">Configure as variáveis do Supabase (veja <code>.env.example</code>).</div>
  if (loading) return <div className="center">Carregando…</div>
  if (!session) return <Login />
  return (
    <MfaGate key={session.user.id}><VaultGate><div className="shell">
      <nav className="no-print">
        <div className="brand"><Logo /> {BRAND.subtitle}</div><span className="brand-sub">{BRAND.name}</span>
        <NavLink to="/agenda">Agenda</NavLink>
        <NavLink to="/pacientes">Pacientes</NavLink>
        <NavLink to="/testes">Testes</NavLink>
        <NavLink to="/financeiro">Financeiro</NavLink>
        <NavLink to="/seguranca">Segurança</NavLink>
        <button className="link" onClick={async () => { await supabase.auth.signOut(); sessionStorage.clear() }}>Sair</button>
      </nav>
      <main>
        <Routes>
          <Route path="/agenda" element={<Agenda />} />
          <Route path="/pacientes" element={<Patients />} />
          <Route path="/pacientes/:id" element={<PatientDetail />} />
          <Route path="/testes" element={<Tests />} />
          <Route path="/financeiro" element={<Finance />} />
          <Route path="/seguranca" element={<Security />} />
          <Route path="*" element={<Navigate to="/agenda" replace />} />
        </Routes>
      </main>
    </div></VaultGate></MfaGate>
  )
}
