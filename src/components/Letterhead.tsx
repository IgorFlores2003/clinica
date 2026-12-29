import type { ReactNode } from 'react'
import { BRAND } from '../lib/brand'
import type { Profile } from '../lib/useProfile'
import Logo from './Logo'

/** Papel timbrado: só aparece na impressão, com cabeçalho e rodapé em todas as páginas. */
export default function Letterhead({ profile, children }: { profile?: Profile; children: ReactNode }) {
  return <div className="print-only letter">
    <div className="letter-mark" aria-hidden="true"><Logo variant="symbol" width={380} /></div>
    <table><thead><tr><td><Logo variant="horizontal" width={230} /></td></tr></thead>
      <tbody><tr><td>{children}</td></tr></tbody>
      <tfoot><tr><td /></tr></tfoot></table>
    <footer><div><b>{profile?.full_name ?? BRAND.name}</b><span>{['Psicóloga', profile?.crp].filter(Boolean).join(' · ')}</span></div>
      <div><span>{profile?.email}</span><span>{profile?.phone}</span></div></footer>
  </div>
}
