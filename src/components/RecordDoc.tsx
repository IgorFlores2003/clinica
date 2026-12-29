import type { ReactNode } from 'react'
import { useRecord } from '../lib/useRecord'
import CognitiveDiagram from './CognitiveDiagram'
import DocEditor from './DocEditor'

const LoadError = () => <p className="card err">Não foi possível abrir este documento. O conteúdo salvo não foi alterado; recarregue a página para tentar de novo.</p>

function RecordGate({ patientId, kind, children }: { patientId: string; kind: 'anamnese' | 'formulacao'; children: (content: string, save: (content: string) => Promise<void>) => ReactNode }) {
  const { content, isLoading, failed, save } = useRecord(patientId, kind)
  if (isLoading) return <p>Carregando…</p>
  if (failed) return <LoadError />
  return children(content ?? '', save)
}

function parseDiagram(content: string): Record<string, string> | null {
  if (!content) return {}
  try { return JSON.parse(content) } catch { return null }
}

export const Anamnesis = ({ patientId }: { patientId: string }) => <RecordGate patientId={patientId} kind="anamnese">
  {(content, save) => <div className="card"><DocEditor initial={content} onSave={save} /></div>}</RecordGate>

export const Conceptualization = ({ patientId }: { patientId: string }) => <RecordGate patientId={patientId} kind="formulacao">
  {(content, save) => { const diagram = parseDiagram(content); return diagram ? <CognitiveDiagram initial={diagram} onSave={d => save(JSON.stringify(d))} /> : <LoadError /> }}</RecordGate>
