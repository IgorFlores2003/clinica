import { useQuery } from '@tanstack/react-query'
import { BRAND } from './brand'
import { supabase } from './supabase'

export interface Profile { full_name: string; crp: string | null; email: string | null; phone: string | null; photo: string | null }
const EMPTY: Profile = { full_name: BRAND.name, crp: null, email: null, phone: null, photo: null }

export function useProfile() {
  const query = useQuery({ queryKey: ['profile'], queryFn: async () => {
    const { data, error } = await supabase.from('psychologist_profile').select('full_name, crp, email, phone, photo').maybeSingle()
    if (error) throw error
    return data as Profile | null } })
  return { ...query, profile: query.data ?? EMPTY }
}
