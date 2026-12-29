import { useEffect, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import Letterhead from '../components/Letterhead'
import Logo from '../components/Logo'
import { printAs } from '../lib/printAs'
import { supabase } from '../lib/supabase'

const Notice = ({ children }: { children: ReactNode }) =>
  <div className="center"><div className="card notice"><Logo variant="primary" width={250} />{children}</div></div>

interface T { name: string; description: string | null; questions: string[]; options: { label: string; value: number }[] }

export default function PublicTest() {
  const { token } = useParams(); const [t, setT] = useState<T | null | undefined>(undefined)
  const [ans, setAns] = useState<(number | null)[]>([]); const [done, setDone] = useState(false); const [err, setErr] = useState('')
  useEffect(() => { supabase.rpc('get_test', { p_token: token }).then(({ data }) => { setT(data); if (data) setAns(data.questions.map(() => null)) }) }, [token])
  if (t === undefined) return <div className="center">Carregando…</div>
  if (!t) return <Notice><p>Este link é inválido, expirou ou já foi respondido.</p></Notice>
  if (done) return <><div className="no-print"><Notice><h2>Respostas enviadas</h2><p>Obrigada por responder. Se quiser, guarde uma cópia agora: depois de fechar esta página, o link não abre mais.</p>
    <button onClick={() => printAs(`Respostas - ${t.name}`)}>Baixar PDF das respostas</button><p className="mut hint">Na tela que abrir, escolha “Salvar como PDF”. No iPhone, toque em compartilhar e depois em “Salvar em Arquivos”. O PDF fica só com você; evite salvar em aparelho de outra pessoa.</p></Notice></div>
    <Letterhead><h1>{t.name}</h1><p>Respondido em {new Date().toLocaleDateString('pt-BR')}</p>
      {t.questions.map((q, i) => <div key={i} className="letter-item"><b>{i + 1}. {q}</b><p>{t.options.find(o => o.value === ans[i])?.label}</p></div>)}</Letterhead></>
  async function send() {
    const { error } = await supabase.rpc('submit_test', { p_token: token, p_answers: ans })
    if (error) setErr('Não foi possível enviar. O link pode ter expirado.'); else setDone(true)
  }
  const answered = ans.filter(a => a !== null).length
  return <div style={{ maxWidth: 640, margin: '0 auto', padding: 16 }}><header className="public-head"><Logo variant="horizontal" width={250} /></header><h1>{t.name}</h1><p>{t.description}</p>
    {t.questions.map((q, i) => <div className="card" key={i}><b>{i + 1}. {q}</b>
      {t.options.map(o => <label key={o.value} className="opt"><input type="radio" name={`q${i}`} style={{ width: 'auto' }} checked={ans[i] === o.value}
        onChange={() => setAns(a => a.map((x, j) => j === i ? o.value : x))} /> {o.label}</label>)}</div>)}
    <p className="mut" role="status">{answered} de {ans.length} respondidas</p>
    {err && <p className="err">{err}</p>}
    <button disabled={ans.some(a => a === null)} onClick={send}>Enviar respostas</button></div>
}
