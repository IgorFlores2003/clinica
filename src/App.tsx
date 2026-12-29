import { lazy, Suspense } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/useAuth'
import { supabase, configured } from './lib/supabase'
import { useProfile } from './lib/useProfile'
import { VaultGate } from './lib/vault'
import MfaGate from './lib/MfaGate'
import { GoogleSync } from './lib/googleSync'
import Avatar from './components/Avatar'
import Toaster from './components/Toaster'
import Logo from './components/Logo'
import Login from './pages/Login'

const Patients = lazy(() => import('./pages/Patients'))
const PatientDetail = lazy(() => import('./pages/PatientDetail'))
const Agenda = lazy(() => import('./pages/Agenda'))
const Finance = lazy(() => import('./pages/Finance'))
const Tests = lazy(() => import('./pages/Tests'))
const Security = lazy(() => import('./pages/Security'))
const Profile = lazy(() => import('./pages/Profile'))
const PublicTest = lazy(() => import('./pages/PublicTest'))

const loadingPage = <div className="center">Carregando…</div>

function ProfileLink() {
  const { profile } = useProfile()
  return <NavLink to="/perfil" className="profile-link"><Avatar photo={profile.photo} size={28} />Perfil</NavLink>
}

export default function App() {
  const { session, loading } = useAuth()
  // Rota pública: o paciente só responde o teste, sem login.
  if (location.pathname.startsWith('/t/')) return <Suspense fallback={loadingPage}><Routes><Route path="/t/:token" element={<PublicTest />} /></Routes></Suspense>
  if (!configured) return <div className="center card">Configure as variáveis do Supabase (veja <code>.env.example</code>).</div>
  if (loading) return loadingPage
  if (!session) return <Login />
  return (
    <MfaGate key={session.user.id}><VaultGate><GoogleSync /><Toaster /><div className="shell">
      <nav className="no-print">
        <div className="brand"><Logo variant="name" width={160} /><Logo variant="symbol" width={24} /></div>
        <NavLink to="/agenda">Agenda</NavLink>
        <NavLink to="/pacientes">Pacientes</NavLink>
        <NavLink to="/testes">Testes</NavLink>
        <NavLink to="/financeiro">Financeiro</NavLink>
        <NavLink to="/seguranca">Segurança</NavLink>
        <div className="account"><ProfileLink />
          <button className="link" onClick={async () => { await supabase.auth.signOut({ scope: 'local' }); sessionStorage.clear() }}>Sair</button></div>
      </nav>
      <main>
        <Suspense fallback={loadingPage}><Routes>
          <Route path="/agenda" element={<Agenda />} />
          <Route path="/pacientes" element={<Patients />} />
          <Route path="/pacientes/:id" element={<PatientDetail />} />
          <Route path="/testes" element={<Tests />} />
          <Route path="/financeiro" element={<Finance />} />
          <Route path="/seguranca" element={<Security />} />
          <Route path="/perfil" element={<Profile />} />
          <Route path="*" element={<Navigate to="/agenda" replace />} />
        </Routes></Suspense>
      </main>
    </div></VaultGate></MfaGate>
  )
}
