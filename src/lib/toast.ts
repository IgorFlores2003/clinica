export interface Toast { id: number; text: string; failed: boolean }

let current: Toast | null = null
const listeners = new Set<() => void>()
function set(next: Toast | null) { current = next; listeners.forEach(notify => notify()) }

export const showToast = (text: string, failed = false) => set({ id: (current?.id ?? 0) + 1, text, failed })
export const hideToast = () => set(null)
export const getToast = () => current
export function subscribeToast(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }
