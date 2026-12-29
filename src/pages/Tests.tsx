import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { SEED_TESTS } from '../lib/seedTests'
import { toTestForm, type TestForm } from '../lib/readTestPdf'
import TestPdfReader from '../components/TestPdfReader'

interface Def { id: string; name: string; description: string | null; questions: string[]; options: { label: string; value: number }[]; scoring: { reverse?: number[]; ranges?: { min: number; max: number; label: string }[]; subscales?: { name: string; items: number[] }[] } }

export default function Tests() {
  const qc = useQueryClient(); const [open, setOpen] = useState(false)
  const [f, setF] = useState<TestForm>({ name: '', description: '', questions: '', options: 'Nunca=0\nÀs vezes=1\nSempre=2', reverse: '', ranges: '0-9: Baixo\n10-19: Alto', subscales: '' })
  const defs = useQuery({ queryKey: ['tests-full'], queryFn: async () => (await supabase.from('test_definitions').select('*').order('name')).data as Def[] ?? [] })
  const refresh = () => { qc.invalidateQueries({ queryKey: ['tests-full'] }); qc.invalidateQueries({ queryKey: ['tests'] }) }
  const lines = (s: string) => s.split('\n').map(x => x.trim()).filter(Boolean)

  const add = useMutation({ meta: { done: 'Teste salvo' }, mutationFn: async () => {
    const options = lines(f.options).map(l => { const [label, v] = l.split('='); return { label: label.trim(), value: Number(v) } })
    const ranges = lines(f.ranges).map(l => { const m = l.match(/^(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)\s*:\s*(.+)$/); if (!m) throw new Error(`Faixa inválida: ${l}`); return { min: +m[1], max: +m[2], label: m[3] } })
    const reverse = f.reverse.split(',').map(x => x.trim()).filter(Boolean).map(n => Number(n) - 1)
    if (options.some(o => Number.isNaN(o.value))) throw new Error('Opções: use "texto=valor"')
    const nq = lines(f.questions).length
    const subscales = lines(f.subscales).map(l => { const [name, items] = l.split(':'); if (!items) throw new Error(`Subescala inválida: ${l}`)
      const idx = items.split(',').map(x => Number(x.trim()) - 1)
      if (idx.some(i => Number.isNaN(i) || i < 0 || i >= nq)) throw new Error(`Subescala "${name}": itens devem ser de 1 a ${nq}`)
      return { name: name.trim(), items: idx } })
    const { error } = await supabase.from('test_definitions').insert({ name: f.name, description: f.description || null, questions: lines(f.questions), options, scoring: { reverse, ranges, subscales } })
    if (error) throw error }, onSuccess: () => { refresh(); setOpen(false) } })
  const seed = useMutation({ meta: { done: 'Testes importados' }, mutationFn: async () => { const { error } = await supabase.from('test_definitions').insert(SEED_TESTS); if (error) throw error }, onSuccess: refresh })
  const del = useMutation({ meta: { done: 'Teste excluído' }, mutationFn: async (id: string) => { const { error } = await supabase.from('test_definitions').delete().eq('id', id); if (error) throw error }, onSuccess: refresh })
  const submit = (e: FormEvent) => { e.preventDefault(); add.mutate() }

  return (<>
    <div className="row"><h1 style={{ flex: 1 }}>Testes e escalas</h1>
      {!defs.data?.length && <button className="ghost" onClick={() => seed.mutate()}>Importar PHQ-9 e GAD-7</button>}
      <button onClick={() => setOpen(!open)}>{open ? 'Fechar' : 'Novo teste'}</button></div>
    {open && <form className="card" onSubmit={submit}>
      <TestPdfReader onRead={t => setF(toTestForm(t))} />
      <label>Nome</label><input required value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
      <label>Instruções para o paciente</label><input value={f.description} onChange={e => setF({ ...f, description: e.target.value })} />
      <label>Perguntas (uma por linha)</label><textarea rows={6} required value={f.questions} onChange={e => setF({ ...f, questions: e.target.value })} />
      <label>Opções de resposta (texto=valor, uma por linha)</label><textarea rows={4} value={f.options} onChange={e => setF({ ...f, options: e.target.value })} />
      <label>Itens com pontuação invertida (nº das perguntas, separados por vírgula)</label><input value={f.reverse} onChange={e => setF({ ...f, reverse: e.target.value })} />
      <label>Subescalas (opcional, uma por linha — Nome: nº dos itens)</label><textarea rows={3} placeholder={'Somático: 1,4,7\nCognitivo: 2,3,5'} value={f.subscales} onChange={e => setF({ ...f, subscales: e.target.value })} />
      <label>Faixas de interpretação (min-max: rótulo)</label><textarea rows={4} value={f.ranges} onChange={e => setF({ ...f, ranges: e.target.value })} />
      {add.error && <p className="err">{(add.error as Error).message}</p>}<p><button>Salvar teste</button></p></form>}
    <div className="grid">{defs.data?.map(d => <div className="card" key={d.id}><b>{d.name}</b><p className="mut">{d.questions.length} perguntas · respostas {d.options.map(o => o.value).join('/')}{d.scoring.subscales?.length ? ` · ${d.scoring.subscales.length} subescalas` : ''}</p>
      <button className="link" onClick={() => confirm('Excluir teste?') && del.mutate(d.id)}>excluir</button></div>)}</div>
    <p className="mut">Escalas com direitos autorais (ex.: BDI, BAI) devem ser cadastradas por você conforme sua licença de uso.</p>
  </>)
}
