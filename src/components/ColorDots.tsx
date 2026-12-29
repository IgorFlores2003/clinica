import { COMMITMENT_COLORS } from '../lib/types'

export default function ColorDots({ value, onPick }: { value: string | null; onPick: (color: string) => void }) {
  return <span className="row">{COMMITMENT_COLORS.map(c =>
    <button key={c.color} type="button" className="color-dot" style={{ background: c.color }} aria-label={c.label} title={c.label} aria-pressed={value === c.color} onClick={() => onPick(c.color)} />)}</span>
}
