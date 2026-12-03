const relative = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' })

/** "há 3 minutos", "ontem"… */
export function formatRelative(iso: string | null | undefined): string {
  if (!iso) return '—'
  const diffSeconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000)
  const abs = Math.abs(diffSeconds)
  if (abs < 60) return relative.format(diffSeconds, 'second')
  if (abs < 3600) return relative.format(Math.round(diffSeconds / 60), 'minute')
  if (abs < 86400)
    return relative.format(Math.round(diffSeconds / 3600), 'hour')
  return relative.format(Math.round(diffSeconds / 86400), 'day')
}

/** "03/12/2026 14:32", no fuso do navegador. */
export function formatDateTime(iso: string | null | undefined): string {
  return iso
    ? new Date(iso).toLocaleString('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : '—'
}

/** Quem gravou no Gmail: o usuário (antes do @) ou "automática". Nulo em registros antigos, sem essa informação. */
export function formatRequester(
  requestedBy: string | null | undefined
): string | null {
  if (!requestedBy) return null
  if (requestedBy === 'AUTO') return 'automática'
  return requestedBy.split('@')[0]
}

export function formatNumber(value: number): string {
  return value.toLocaleString('pt-BR')
}

export function formatPercent(part: number, total: number): string {
  if (!total) return '0%'
  return `${Math.round((part / total) * 100)}%`
}

/** Igual ao TextHelper.formatPhone da API: 11 dígitos → (51) 99999-0000; 10 → (51) 3333-0000; senão como veio. */
export function formatPhone(value: string): string {
  const raw = value.trim()
  let digits = raw.replace(/\D/g, '')
  if (digits.startsWith('55') && digits.length > 11) digits = digits.slice(2)
  if (digits.length === 11)
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
  if (digits.length === 10)
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  return raw
}
