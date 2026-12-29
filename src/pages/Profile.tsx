import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import Avatar from '../components/Avatar'
import { maskPhone } from '../lib/br'
import { supabase } from '../lib/supabase'
import { useProfile, type Profile } from '../lib/useProfile'

const PHOTO_SIZE = 320

async function toSquareJpeg(file: File) {
  const image = await createImageBitmap(file)
  const side = Math.min(image.width, image.height)
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = PHOTO_SIZE
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff'; context.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE)
  context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE)
  return canvas.toDataURL('image/jpeg', 0.85)
}

function ProfileForm({ initial }: { initial: Profile }) {
  const qc = useQueryClient(); const [form, setForm] = useState(initial); const [photoError, setPhotoError] = useState('')
  const save = useMutation({ mutationFn: async () => {
    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.from('psychologist_profile').upsert({
      owner_id: user!.id, full_name: form.full_name.trim(), crp: form.crp?.trim() || null, email: form.email?.trim() || null,
      phone: form.phone || null, photo: form.photo, updated_at: new Date().toISOString() }, { onConflict: 'owner_id' })
    if (error) throw error
  }, onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }) })
  const change = (patch: Partial<Profile>) => { save.reset(); setForm(f => ({ ...f, ...patch })) }
  async function pickPhoto(file?: File) {
    if (!file) return
    setPhotoError('')
    try { change({ photo: await toSquareJpeg(file) }) } catch { setPhotoError('Não foi possível abrir essa imagem. Use JPG ou PNG.') }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate() }

  return <form className="card" onSubmit={submit}>
    <div className="row profile-photo"><Avatar photo={form.photo} size={96} />
      <div><label htmlFor="photo">Foto de perfil</label>
        <input id="photo" type="file" accept="image/*" onChange={e => { pickPhoto(e.target.files?.[0]); e.target.value = '' }} />
        {form.photo && <button type="button" className="link" onClick={() => change({ photo: null })}>remover foto</button>}
        {photoError && <p className="err">{photoError}</p>}</div></div>
    <div className="grid">
      <div><label htmlFor="name">Nome completo *</label><input id="name" required value={form.full_name} onChange={e => change({ full_name: e.target.value })} /></div>
      <div><label htmlFor="crp">CRP</label><input id="crp" placeholder="CRP 00/00000" value={form.crp ?? ''} onChange={e => change({ crp: e.target.value })} /></div>
      <div><label htmlFor="email">E-mail de contato</label><input id="email" type="email" value={form.email ?? ''} onChange={e => change({ email: e.target.value })} /></div>
      <div><label htmlFor="phone">Telefone</label><input id="phone" type="tel" value={form.phone ?? ''} onChange={e => change({ phone: maskPhone(e.target.value) })} /></div>
    </div>
    <p className="row"><button disabled={save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar perfil'}</button>
      {save.isSuccess && <span className="mut" role="status">Perfil salvo</span>}
      {save.error && <span className="err" role="alert">{(save.error as Error).message}</span>}</p>
  </form>
}

export default function ProfilePage() {
  const { profile, isLoading, error } = useProfile()
  return <><h1>Perfil</h1>
    <p className="mut">Nome, CRP, e-mail e telefone aparecem no prontuário impresso. O e-mail de contato não muda o seu login.</p>
    {isLoading ? <p>Carregando…</p> : error ? <p className="card err">Não foi possível carregar o perfil. Recarregue a página.</p> : <ProfileForm initial={profile} />}</>
}
