import { Fragment, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '../lib/supabase'

interface Assign {
  id: string; test_id: string; token: string; status: string; score: number | null; interpretation: string | null
  answers: number[] | null; subscores: Record<string, number> | null; created_at: string; completed_at: string | null
  test_definitions: { name: string; questions: string[]; options: { label: string; value: number }[] }
}
const COLORS = ['var(--pri)', 'var(--accent)', '#5f7a4e', '#a0523d', '#6b5b95']

export default function PatientTests({ patientId }: { patientId: string }) {
  const qc = useQueryClient(); const [testId, setTestId] = useState(''); const [copied, setCopied] = useState(''); const [open, setOpen] = useState('')
  const tests = useQuery({ queryKey: ['tests'], queryFn: async () => (await supabase.from('test_definitions').select('id, name').order('name')).data ?? [] })
  const list = useQuery({ queryKey: ['assign', patientId], queryFn: async () => {
    const { data, error } = await supabase.from('test_assignments').select('*, test_definitions(name, questions, options)').eq('patient_id', patientId).order('created_at'); if (error) throw error
    return data as Assign[] } })
  const create = useMutation({ meta: { done: 'Link criado' }, mutationFn: async () => { const { error } = await supabase.from('test_assignments').insert({ patient_id: patientId, test_id: testId }); if (error) throw error },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['assign', patientId] }) })
  const cancel = useMutation({ meta: { done: 'Link cancelado' }, mutationFn: async (id: string) => { const { error } = await supabase.from('test_assignments').delete().eq('id', id).eq('status', 'pending'); if (error) throw error },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['assign', patientId] }) })
  const link = (t: string) => `${location.origin}/t/${t}`
  const copy = (a: Assign) => { navigator.clipboard.writeText(link(a.token)); setCopied(a.id) }
  const done = (list.data ?? []).filter(a => a.status === 'done')
  const names = [...new Set(done.map(a => a.test_definitions.name))]

  return (<>
    <div className="card row"><select style={{ width: 'auto', flex: 1 }} value={testId} onChange={e => setTestId(e.target.value)}>
      <option value="">Escolha um teste…</option>{tests.data?.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      <button disabled={!testId || create.isPending} onClick={() => create.mutate()}>Gerar link exclusivo</button></div>
    <p className="mut">Envie o link ao paciente (WhatsApp, e-mail). Ele responde sem login; vale 30 dias e só pode ser respondido uma vez. As respostas chegam aqui já corrigidas.</p>

    <div className="card"><table><thead><tr><th>Teste</th><th>Enviado</th><th>Status</th><th>Pontos</th><th>Interpretação</th><th></th></tr></thead>
      <tbody>{[...(list.data ?? [])].reverse().map(a => <Fragment key={a.id}><tr>
        <td>{a.test_definitions.name}</td><td>{new Date(a.created_at).toLocaleDateString('pt-BR')}</td>
        <td>{a.status === 'done' ? <span className="badge">respondido {new Date(a.completed_at!).toLocaleDateString('pt-BR')}</span> : 'Pendente'}</td>
        <td><b>{a.score ?? '—'}</b>{a.subscores && <div className="mut" style={{ fontSize: 13 }}>{Object.entries(a.subscores).map(([k, v]) => `${k}: ${v}`).join(' · ')}</div>}</td>
        <td>{a.interpretation ?? ''}</td>
        <td style={{ whiteSpace: 'nowrap' }}>{a.status === 'pending'
          ? <><button className="ghost" onClick={() => copy(a)}>{copied === a.id ? 'Copiado ✓' : 'Copiar link'}</button><button className="link" onClick={() => cancel.mutate(a.id)}>cancelar</button></>
          : <button className="link" onClick={() => setOpen(open === a.id ? '' : a.id)}>{open === a.id ? 'ocultar' : 'ver respostas'}</button>}</td></tr>
        {open === a.id && a.answers && <tr><td colSpan={6}><ol style={{ margin: 0 }}>{a.test_definitions.questions.map((q, i) =>
          <li key={i}>{q} — <b>{a.test_definitions.options.find(o => o.value === a.answers![i])?.label ?? a.answers![i]}</b> <span className="mut">({a.answers![i]})</span></li>)}</ol></td></tr>}
      </Fragment>)}</tbody></table>
      {!list.data?.length && <p className="mut">Nenhum teste enviado ainda.</p>}</div>

    {names.map(n => {
      const rows = done.filter(a => a.test_definitions.name === n)
      const subs = [...new Set(rows.flatMap(a => Object.keys(a.subscores ?? {})))]
      const pts = rows.map(a => ({ data: new Date(a.completed_at!).toLocaleDateString('pt-BR'), Total: a.score, ...(a.subscores ?? {}) }))
      return <div className="card" key={n}><b>{n} — evolução</b><div style={{ height: 240 }}><ResponsiveContainer>
        <LineChart data={pts}><CartesianGrid strokeDasharray="3 3" stroke="var(--line)" /><XAxis dataKey="data" stroke="var(--mut)" /><YAxis stroke="var(--mut)" /><Tooltip />
          {subs.length > 0 && <Legend />}
          {['Total', ...subs].map((k, i) => <Line key={k} dataKey={k} stroke={COLORS[i % COLORS.length]} strokeWidth={k === 'Total' ? 3 : 2} dot />)}
        </LineChart></ResponsiveContainer></div></div> })}
  </>)
}
