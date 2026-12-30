import { lazy, Suspense } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Patient } from '../lib/types'
import PatientForm, { toForm, toRow } from '../components/PatientForm'
import DeletePatient from '../components/DeletePatient'
import Prontuario from '../components/Prontuario'
import SessionNotes from '../components/SessionNotes'
import Documents from '../components/Documents'

const Anamnesis = lazy(() => import('../components/RecordDoc').then(m => ({ default: m.Anamnesis })))
const Conceptualization = lazy(() => import('../components/RecordDoc').then(m => ({ default: m.Conceptualization })))
const Treatment = lazy(() => import('../components/RecordDoc').then(m => ({ default: m.Treatment })))
const PatientTests = lazy(() => import('../components/PatientTests'))

const tabs = ['Dados', 'Anamnese', 'Conceituação Cognitiva', 'Contrato', 'Notas', 'Plano de tratamento', 'Prontuário', 'Testes', 'Documentos'] as const

export default function PatientDetail() {
  const { id } = useParams(); const qc = useQueryClient(); const [params, setParams] = useSearchParams()
  const tab = tabs.find(t => t === params.get('aba')) ?? 'Dados'
  const { data: p } = useQuery({ queryKey: ['patient', id], queryFn: async () => {
    const { data, error } = await supabase.from('patients').select('*').eq('id', id!).single(); if (error) throw error; return data as Patient } })
  const upd = useMutation({ mutationFn: async (patch: Record<string, unknown>) => { const { error } = await supabase.from('patients').update(patch).eq('id', id!); if (error) throw error },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['patient', id] }); qc.invalidateQueries({ queryKey: ['patients'] }) } })
  if (!p) return <p>Carregando…</p>
  return (<>
    <p className="no-print"><Link to="/pacientes">← Pacientes</Link></p>
    <h1 className="no-print">{p.full_name}{!p.active && ' (arquivado)'}</h1>
    <div className="row tabs no-print">{tabs.map(t => <button key={t} className={t === tab ? '' : 'ghost'} onClick={() => setParams({ aba: t }, { replace: true })}>{t}</button>)}</div>
    {tab === 'Dados' && <><PatientForm key={p.id + p.session_price} initial={toForm(p)} onSubmit={f => upd.mutate(toRow(f))} error={(upd.error as Error | null)?.message} />
      <button className="ghost" onClick={() => upd.mutate({ active: !p.active })}>{p.active ? 'Arquivar paciente' : 'Reativar paciente'}</button> <DeletePatient key={p.id} patient={p} /></>}
    {tab === 'Anamnese' && <Suspense fallback={<p>Carregando…</p>}><Anamnesis key={p.id} patientId={p.id} patientName={p.full_name} /></Suspense>}
    {tab === 'Conceituação Cognitiva' && <Suspense fallback={<p>Carregando…</p>}><Conceptualization key={p.id} patientId={p.id} /></Suspense>}
    {tab === 'Contrato' && <Documents key="contract" patientId={p.id} kind="contract" />}
    {tab === 'Notas' && <SessionNotes key={p.id} patientId={p.id} />}
    {tab === 'Plano de tratamento' && <Suspense fallback={<p>Carregando…</p>}><Treatment key={p.id} patientId={p.id} patientName={p.full_name} /></Suspense>}
    {tab === 'Prontuário' && <Prontuario key={p.id} patient={p} />}
    {tab === 'Testes' && <Suspense fallback={<p>Carregando…</p>}><PatientTests patientId={p.id} /></Suspense>}
    {tab === 'Documentos' && <Documents key="document" patientId={p.id} kind="document" />}
  </>)
}
