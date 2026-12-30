import { lazy, Suspense, type ReactNode } from 'react'
import { parseAnamnesis } from '../lib/anamnesis'
import { parsePlans } from '../lib/treatmentPlan'
import { useRecord, type RecordKind } from '../lib/useRecord'
import CognitiveDiagram from './CognitiveDiagram'

const AnamnesisForm = lazy(() => import('./AnamnesisForm'))
const TreatmentPlans = lazy(() => import('./TreatmentPlans'))

const LoadError = () => <p className="card err">Não foi possível abrir este documento. O conteúdo salvo não foi alterado; recarregue a página para tentar de novo.</p>

function RecordGate({ patientId, kind, children }: { patientId: string; kind: RecordKind; children: (content: string, save: (content: string, keepUnsaved?: boolean) => Promise<void>) => ReactNode }) {
  const { content, isLoading, failed, save } = useRecord(patientId, kind)
  if (isLoading) return <p>Carregando…</p>
  if (failed) return <LoadError />
  return children(content ?? '', save)
}

function parseDiagram(content: string): Record<string, string> | null {
  if (!content) return {}
  try { return JSON.parse(content) } catch { return null }
}

export const Anamnesis = ({ patientId, patientName }: { patientId: string; patientName: string }) => <RecordGate patientId={patientId} kind="anamnese">
  {(content, save) => { const data = parseAnamnesis(content); return data ? <Suspense fallback={<p>Carregando…</p>}><AnamnesisForm patientName={patientName} initial={data} onSave={d => save(JSON.stringify(d))} /></Suspense> : <LoadError /> }}</RecordGate>

export const Conceptualization = ({ patientId }: { patientId: string }) => <RecordGate patientId={patientId} kind="formulacao">
  {(content, save) => { const diagram = parseDiagram(content); return diagram ? <CognitiveDiagram initial={diagram} onSave={d => save(JSON.stringify(d))} /> : <LoadError /> }}</RecordGate>

export const Treatment = ({ patientId, patientName }: { patientId: string; patientName: string }) => <RecordGate patientId={patientId} kind="plano">
  {(content, save) => { const plans = parsePlans(content); return plans ? <Suspense fallback={<p>Carregando…</p>}><TreatmentPlans patientName={patientName} plans={plans} onSave={next => save(JSON.stringify({ plans: next }), false)} /></Suspense> : <LoadError /> }}</RecordGate>
