export default function DraftActions({ status, dirty, onSave, onPrint }: { status: '' | 'saving' | 'saved' | 'error'; dirty: boolean; onSave: () => void; onPrint: () => void }) {
  return <div className="row dcc-actions no-print"><button type="button" disabled={status === 'saving'} onClick={onSave}>{status === 'saving' ? 'Salvando…' : 'Salvar'}</button>
    <button type="button" className="ghost" onClick={onPrint}>Imprimir / PDF</button>
    {status === 'error' ? <span className="err" role="alert">Não foi possível salvar. Tente de novo.</span>
      : <span className="mut" role="status">{dirty ? 'Alterações não salvas' : status === 'saved' && 'Salvo (criptografado)'}</span>}</div>
}
