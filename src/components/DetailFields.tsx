import type { AppointmentDetails } from '../lib/types'

const REMINDERS: [string, string][] = [['', 'Padrão do Google'], ['-1', 'Sem lembrete'], ['0', 'Na hora'], ['10', '10 minutos antes'], ['30', '30 minutos antes'], ['60', '1 hora antes'], ['1440', '1 dia antes']]

export default function DetailFields({ value, onChange }: { value: AppointmentDetails; onChange: (patch: Partial<AppointmentDetails>) => void }) {
  const reminder = value.reminder_min?.toString() ?? ''
  return <>
    <div className="grid">
      <div><label htmlFor="location">Local</label><input id="location" maxLength={300} placeholder="Endereço ou link" value={value.location ?? ''} onChange={e => onChange({ location: e.target.value || null })} /></div>
      <div><label htmlFor="reminder">Lembrete no celular</label><select id="reminder" value={reminder} onChange={e => onChange({ reminder_min: e.target.value === '' ? null : +e.target.value })}>
        {!REMINDERS.some(([v]) => v === reminder) && <option value={reminder}>{reminder} minutos antes</option>}
        {REMINDERS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></div></div>
    <label htmlFor="description">Descrição</label>
    <textarea id="description" rows={2} maxLength={4000} value={value.description ?? ''} onChange={e => onChange({ description: e.target.value || null })} />
    <p className="mut hint">Local e descrição vão para o Google. Informações clínicas ficam em Notas ou Prontuário.</p>
  </>
}
