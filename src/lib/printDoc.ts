import { BRAND, LOGOS, watermarkUrl } from './brand'
import { docTitle, recordHtml, withAmendments, type SessionDoc } from './prontuario'
import type { Patient } from './types'
import type { Profile } from './useProfile'

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const br = (d: string) => new Date(d.length === 10 ? d + 'T12:00' : d).toLocaleDateString('pt-BR')

/** Abre uma janela só com o(s) registro(s) de prontuário formatados e chama a impressão (Salvar como PDF). */
export function printProntuario(p: Patient, docs: SessionDoc[], full: boolean, profile: Profile) {
  const c = BRAND.colors
  const sorted = withAmendments(docs)
  const head = `<header><div class="signature">${LOGOS.horizontal}</div></header>
    <div class="meta"><b>PRONTUÁRIO PSICOLÓGICO</b><br>Paciente: <b>${esc(p.full_name)}</b> / CPF: ${esc(p.cpf)}</div>`
  const sign = `<div class="sign">______________________________________<br>${esc(profile.full_name)}${profile.crp ? `<br>Psicóloga • ${esc(profile.crp)}` : ''}</div>`
  const foot = `<footer>${esc([profile.full_name, profile.crp, profile.email, profile.phone].filter(Boolean).join(' / '))}</footer>`
  const cover = full ? `<section>${head}<h2>Identificação</h2>
    <p>Nome: <b>${esc(p.full_name)}</b><br>Data de nascimento: ${br(p.birth_date)}<br>CPF: ${esc(p.cpf)}${p.rg ? `<br>RG: ${esc(p.rg)}` : ''}<br>
    Endereço: ${esc(p.address)}</p><p>Registros: ${sorted.length} · Emitido em ${new Date().toLocaleString('pt-BR')}</p>
    <p style="font-size:12px;color:${c.muted}">Documento sigiloso (Código de Ética Profissional do Psicólogo, art. 9º; Resolução CFP nº 01/2009).</p></section>` : ''
  const body = `${full ? '' : `<section>${head}</section>`}${sorted.map(d => { const ref = d.amends && sorted.find(x => x.id === d.amends)
    return `<article><h3 class="title">${docTitle(d)}</h3>${ref ? `<p class="small">Referente a: ${docTitle(ref)}</p>` : ''}
    <div>${recordHtml(d)}</div><div class="end"><p class="small">Registrado em ${new Date(d.created_at).toLocaleString('pt-BR')}</p>${sign}</div></article>` }).join('')}${foot}`
  const w = window.open('', '_blank', 'width=900,height=1100')
  if (!w) return alert('Permita pop-ups para imprimir.')
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Prontuário — ${esc(p.full_name)}</title><style>
    @font-face{font-family:"DM Sans";font-weight:400 700;src:url(${location.origin}/fonts/dm-sans.woff2) format("woff2")}
    @font-face{font-family:"Playfair Display";font-weight:400 600;src:url(${location.origin}/fonts/playfair-display.woff2) format("woff2")}
    @page{size:A4;margin:18mm 22mm;@bottom-right{content:counter(page) " / " counter(pages);font:9pt sans-serif;color:${c.muted}}}
    body{font:11pt/1.6 "DM Sans",sans-serif;color:${c.primary};background:${c.paper};margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    body{background-image:${watermarkUrl()}}@media print{body{background-color:#fff}}article{margin-top:22px}article+article{border-top:1px solid ${c.line};padding-top:14px}
    h2,h3{break-after:avoid}h3{margin:14px 0 2px;font-size:12pt}h3.title{font-size:14pt}p{margin:4px 0;orphans:3;widows:3;overflow-wrap:anywhere}.small{font-size:9pt;color:${c.muted}}.end{break-inside:avoid;break-before:avoid}
    header{display:flex;justify-content:center;border-bottom:1px solid ${c.line};padding-bottom:16px;margin-bottom:16px}
    .signature{width:75mm}header svg{display:block;width:100%;height:auto;overflow:visible}
    .meta{text-align:center;font-size:10pt} h2,h3{font-family:"Playfair Display",serif;font-weight:500}
    .sign{margin:36px 0 18px;text-align:center} footer{margin-top:24px;break-inside:avoid;border-top:1px solid ${c.line};padding-top:10px;text-align:center;font-size:9pt;color:${c.muted}} </style></head><body>${cover}${body}</body></html>`)
  w.document.close(); w.focus(); Promise.allSettled(['11pt "DM Sans"', '500 11pt "Playfair Display"'].map(f => w.document.fonts.load(f))).then(() => w.print())
}
