import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'

interface T { name: string; description: string | null; questions: string[]; options: { label: string; value: number }[] }

export default function PublicTest() {
  const { token } = useParams(); const [t, setT] = useState<T | null | undefined>(undefined)
  const [ans, setAns] = useState<(number | null)[]>([]); const [done, setDone] = useState(false); const [err, setErr] = useState('')
  useEffect(() => { supabase.rpc('get_test', { p_token: token }).then(({ data }) => { setT(data); if (data) setAns(data.questions.map(() => null)) }) }, [token])
  if (t === undefined) return <div className="center">Carregando…</div>
  if (!t) return <div className="center card">Este link é inválido, expirou ou já foi respondido.</div>
  if (done) return <div className="center card"><h2>Obrigado!</h2><p>Suas respostas foram enviadas.</p></div>
  async function send() {
    const { error } = await supabase.rpc('submit_test', { p_token: token, p_answers: ans })
    if (error) setErr('Não foi possível enviar. O link pode ter expirado.'); else setDone(true)
  }
  return <div style={{ maxWidth: 640, margin: '0 auto', padding: 16 }}><h1>{t.name}</h1><p>{t.description}</p>
    {t.questions.map((q, i) => <div className="card" key={i}><b>{i + 1}. {q}</b>
      {t.options.map(o => <label key={o.value} className="opt"><input type="radio" name={`q${i}`} style={{ width: 'auto' }} checked={ans[i] === o.value}
        onChange={() => setAns(a => a.map((x, j) => j === i ? o.value : x))} /> {o.label}</label>)}</div>)}
    {err && <p className="err">{err}</p>}
    <button disabled={ans.some(a => a === null)} onClick={send}>Enviar respostas</button></div>
}
