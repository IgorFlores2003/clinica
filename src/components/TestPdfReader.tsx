import { useState } from 'react'
import { MAX_PDF_MB, readTestPdf, type ScannedTest } from '../lib/readTestPdf'

export default function TestPdfReader({ onRead }: { onRead: (test: ScannedTest) => void }) {
  const [reading, setReading] = useState(false); const [error, setError] = useState(''); const [warnings, setWarnings] = useState<string[] | null>(null)
  async function read(file?: File) {
    if (!file || reading) return
    setReading(true); setError(''); setWarnings(null)
    try { const test = await readTestPdf(file); onRead(test); setWarnings(test.warnings) }
    catch (e) { setError((e as Error).message) }
    finally { setReading(false) }
  }
  return <div className="pdf-drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); read(e.dataTransfer.files[0]) }}>
    <label className="file-button">{reading ? 'Lendo o PDF…' : 'Preencher a partir de um PDF'}
      <input type="file" accept="application/pdf,.pdf" disabled={reading} onChange={e => { read(e.target.files?.[0]); e.target.value = '' }} /></label>
    <p className="mut hint">Escolha ou arraste um PDF de até {MAX_PDF_MB} MB. Ele é enviado para o Gemini, do Google, que no plano gratuito pode guardar o conteúdo e mostrá-lo a revisores. Use só escala em branco e que você possa compartilhar, nunca uma já respondida ou com dados de paciente.</p>
    {reading && <p className="mut" role="status">Isso pode levar até um minuto.</p>}
    {error && <p className="err" role="alert">{error}</p>}
    {warnings && <div role="status"><p><b>Campos preenchidos. Confira tudo com o PDF antes de salvar.</b></p>
      {warnings.length > 0 && <ul>{warnings.map(w => <li key={w}>{w}</li>)}</ul>}</div>}
  </div>
}
