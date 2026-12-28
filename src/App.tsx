import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/useAuth'
import { supabase, configured } from './lib/supabase'
import Login from './pages/Login'
import Patients from './pages/Patients'
import Agenda from './pages/Agenda'
import Finance from './pages/Finance'
import PatientDetail from './pages/PatientDetail'
import Tests from './pages/Tests'
import PublicTest from './pages/PublicTest'
import { VaultGate } from './lib/vault'

export default function App() {
  if (location.pathname.startsWith('/t/')) return <Routes><Route path="/t/:token" element={<PublicTest />} /></Routes>
  const { session, loading } = useAuth()
  if (!configured) return <div className="center card">Configure o arquivo <code>.env</code> (veja <code>.env.example</code>).</div>
  if (loading) return <div className="center">Carregando…</div>
  if (!session) return <Login />
  return (
    <VaultGate><div className="shell">
      <nav className="no-print">
        <b className="brand">Clínica</b>
        <NavLink to="/agenda">Agenda</NavLink>
        <NavLink to="/pacientes">Pacientes</NavLink>
        <NavLink to="/testes">Testes</NavLink>
        <NavLink to="/financeiro">Financeiro</NavLink>
        <button className="link" onClick={() => supabase.auth.signOut()}>Sair</button>
      </nav>
      <main>
        <Routes>
          <Route path="/agenda" element={<Agenda />} />
          <Route path="/pacientes" element={<Patients />} />
          <Route path="/pacientes/:id" element={<PatientDetail />} />
          <Route path="/testes" element={<Tests />} />
          <Route path="/financeiro" element={<Finance />} />
          <Route path="*" element={<Navigate to="/agenda" replace />} />
        </Routes>
      </main>
    </div></VaultGate>
  )
}
