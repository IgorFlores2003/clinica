import DOMPurify from 'dompurify'
import { BRAND, watermarkUrl } from './brand'
import type { Patient } from './types'

export interface SheetRow { id: string; session_date: string; html: string; created_at: string; amends: string | null }
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const br = (d: string) => new Date(d.length === 10 ? d + 'T12:00' : d).toLocaleDateString('pt-BR')

/** Abre uma janela só com o(s) registro(s) de prontuário formatados e chama a impressão (Salvar como PDF). */
export function printProntuario(p: Patient, rows: SheetRow[], full: boolean) {
  const c = BRAND.colors
  const sorted = [...rows].sort((a, b) => a.session_date.localeCompare(b.session_date) || a.created_at.localeCompare(b.created_at))
  const head = `<header><div><div class="n">${esc(BRAND.name)}</div>${esc(BRAND.crp)} · ${esc(BRAND.subtitle)}</div>
    <div style="text-align:right">PRONTUÁRIO PSICOLÓGICO<br>Paciente: <b>${esc(p.full_name)}</b><br>CPF: ${esc(p.cpf)}</div></header>`
  const foot = `<footer>______________________________________<br>${esc(BRAND.name)} — ${esc(BRAND.crp)}<br><small>${esc(BRAND.contact)}</small></footer>`
  const cover = full ? `<section>${head}<h2>Identificação</h2>
    <p>Nome: <b>${esc(p.full_name)}</b><br>Data de nascimento: ${br(p.birth_date)}<br>CPF: ${esc(p.cpf)}${p.rg ? `<br>RG: ${esc(p.rg)}` : ''}<br>
    Endereço: ${esc(p.address)}</p><p>Registros: ${sorted.length} · Emitido em ${new Date().toLocaleString('pt-BR')}</p>
    <p style="font-size:12px;color:#6b5546">Documento sigiloso (Código de Ética Profissional do Psicólogo, art. 9º; Resolução CFP nº 01/2009).</p>${foot}</section>` : ''
  const body = sorted.map(r => `<section>${head}<h3>${r.amends ? 'Adendo — ' : ''}Sessão de ${br(r.session_date)}</h3>
    <div>${DOMPurify.sanitize(r.html)}</div><p style="font-size:11px;color:#8a7465">Registrado em ${new Date(r.created_at).toLocaleString('pt-BR')}</p>${foot}</section>`).join('')
  const w = window.open('', '_blank', 'width=900,height=1100')
  if (!w) return alert('Permita pop-ups para imprimir.')
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Prontuário — ${esc(p.full_name)}</title><style>
    @page{size:A4;margin:18mm}
    body{font:14px/1.6 Georgia,serif;color:${c.ink};background:${c.paper};margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    section{position:relative;min-height:250mm;padding:8px 4px;page-break-after:always;background-image:${watermarkUrl()};background-repeat:repeat}
    section:last-child{page-break-after:auto}
    header{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid ${c.primary};padding-bottom:10px;margin-bottom:18px;font-size:13px}
    .n{font-size:22px;color:${c.primary}} h2,h3{color:${c.primary}} footer{margin-top:56px;text-align:center;font-size:13px}
    section{background-color:rgba(255,255,255,0)} </style></head><body>${cover}${body}</body></html>`)
  w.document.close(); w.focus(); setTimeout(() => w.print(), 300)
}
