const digits = (s: string) => s.replace(/\D/g, '')
export const maskCPF = (s: string) => digits(s).slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2')
export const maskPhone = (s: string) => {
  const d = digits(s).slice(0, 11)
  return d.length <= 10 ? d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2') : d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2')
}
export function validCPF(s: string) {
  const d = digits(s); if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false
  const calc = (n: number) => { let sum = 0; for (let i = 0; i < n; i++) sum += +d[i] * (n + 1 - i); const r = (sum * 10) % 11; return r === 10 ? 0 : r }
  return calc(9) === +d[9] && calc(10) === +d[10]
}
