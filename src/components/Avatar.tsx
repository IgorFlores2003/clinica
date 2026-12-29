import { LOGOS } from '../lib/brand'

export default function Avatar({ photo, size }: { photo: string | null; size: number }) {
  if (photo) return <img className="avatar" src={photo} alt="" width={size} height={size} />
  return <span className="avatar avatar-empty" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: LOGOS.symbol }} />
}
