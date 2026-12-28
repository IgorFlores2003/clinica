import { useState, type InputHTMLAttributes } from 'react'

/** Campo de senha com botão para mostrar/ocultar. */
export default function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [show, setShow] = useState(false)
  return (
    <div style={{ position: 'relative' }}>
      <input {...props} type={show ? 'text' : 'password'} style={{ paddingRight: 80 }} />
      <button type="button" className="link" onClick={() => setShow(!show)} aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
        style={{ position: 'absolute', right: 4, top: 4, padding: '6px 10px' }}>{show ? 'Ocultar' : 'Mostrar'}</button>
    </div>
  )
}
