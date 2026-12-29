import { BRAND, LOGOS } from '../lib/brand'

export default function Logo({ variant, width }: { variant: keyof typeof LOGOS; width: number }) {
  return <span className={`logo logo-${variant}`} role="img" aria-label={BRAND.name} style={{ width }}
    dangerouslySetInnerHTML={{ __html: LOGOS[variant] }} />
}
