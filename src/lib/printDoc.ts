import DOMPurify from 'dompurify'
import { BRAND, LOGOS, watermarkUrl } from './brand'
import type { Patient } from './types'
import type { Profile } from './useProfile'

export interface SheetRow { id: string; session_date: string; html: string; created_at: string; amends: string | null }
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const br = (d: string) => new Date(d.length === 10 ? d + 'T12:00' : d).toLocaleDateString('pt-BR')

/** Abre uma janela só com o(s) registro(s) de prontuário formatados e chama a impressão (Salvar como PDF). */
export function printProntuario(p: Patient, rows: SheetRow[], full: boolean, profile: Profile) {
  const c = BRAND.colors
  const sorted = [...rows].sort((a, b) => a.session_date.localeCompare(b.session_date) || a.created_at.localeCompare(b.created_at))
  const head = (first: boolean) => `<header><div class="${first ? 'signature' : 'name'}">${first ? LOGOS.horizontal : LOGOS.name}</div></header>
    <div class="meta"><b>PRONTUÁRIO PSICOLÓGICO</b><br>Paciente: <b>${esc(p.full_name)}</b> / CPF: ${esc(p.cpf)}</div>`
  const foot = `<div class="sign">______________________________________<br>${esc(profile.full_name)}</div>
    <footer>${esc([profile.full_name, profile.crp, profile.email, profile.phone].filter(Boolean).join(' / '))}</footer>`
  const cover = full ? `<section>${head(true)}<h2>Identificação</h2>
    <p>Nome: <b>${esc(p.full_name)}</b><br>Data de nascimento: ${br(p.birth_date)}<br>CPF: ${esc(p.cpf)}${p.rg ? `<br>RG: ${esc(p.rg)}` : ''}<br>
    Endereço: ${esc(p.address)}</p><p>Registros: ${sorted.length} · Emitido em ${new Date().toLocaleString('pt-BR')}</p>
    <p style="font-size:12px;color:${c.muted}">Documento sigiloso (Código de Ética Profissional do Psicólogo, art. 9º; Resolução CFP nº 01/2009).</p>${foot}</section>` : ''
  const body = sorted.map((r, i) => `<section>${head(!full && i === 0)}<h3>${r.amends ? 'Adendo — ' : ''}Sessão de ${br(r.session_date)}</h3>
    <div>${DOMPurify.sanitize(r.html)}</div><p style="font-size:11px;color:${c.muted}">Registrado em ${new Date(r.created_at).toLocaleString('pt-BR')}</p>${foot}</section>`).join('')
  const w = window.open('', '_blank', 'width=900,height=1100')
  if (!w) return alert('Permita pop-ups para imprimir.')
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Prontuário — ${esc(p.full_name)}</title><style>
    @font-face{font-family:"DM Sans";font-weight:400 700;src:url(${location.origin}/fonts/dm-sans.woff2) format("woff2")}
    @font-face{font-family:"Playfair Display";font-weight:400 600;src:url(${location.origin}/fonts/playfair-display.woff2) format("woff2")}
    @page{size:A4;margin:18mm 22mm}
    body{font:11pt/1.6 "DM Sans",sans-serif;color:${c.primary};background:${c.paper};margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    section{display:flex;flex-direction:column;box-sizing:border-box;min-height:255mm;page-break-after:always;background-image:${watermarkUrl()}}
    section:last-child{page-break-after:auto}
    header{display:flex;justify-content:center;border-bottom:1px solid ${c.line};padding-bottom:16px;margin-bottom:16px}
    .signature{width:75mm}.name{width:45mm}header svg{display:block;width:100%;height:auto;overflow:visible}
    .meta{text-align:center;font-size:10pt} h2,h3{font-family:"Playfair Display",serif;font-weight:500}
    .sign{margin:48px 0 24px;text-align:center} footer{margin-top:auto;border-top:1px solid ${c.line};padding-top:10px;text-align:center;font-size:9pt;color:${c.muted}} </style></head><body>${cover}${body}</body></html>`)
  w.document.close(); w.focus(); Promise.allSettled(['11pt "DM Sans"', '500 11pt "Playfair Display"'].map(f => w.document.fonts.load(f))).then(() => w.print())
}
