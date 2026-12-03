import { describe, expect, it } from 'vitest'
import { formatDateTime, formatRelative, formatRequester } from './format'

describe('quem gravou e quando', () => {
  it('mostra o usuário sem o domínio, "automática" para a gravação automática e nada em registro antigo', () => {
    expect(formatRequester('misael.cruz@sebratel.com.br')).toBe('misael.cruz')
    expect(formatRequester('AUTO')).toBe('automática')
    expect(formatRequester(null)).toBeNull()
  })

  it('data e hora absolutas, e o relativo a partir do instante real (UTC com Z)', () => {
    const now = Date.now()
    expect(formatRelative(new Date(now - 5 * 60_000).toISOString())).toBe(
      'há 5 minutos'
    )
    expect(formatDateTime('2026-12-03T17:32:00.000Z')).toMatch(
      /^\d{2}\/\d{2}\/\d{4},? \d{2}:\d{2}$/
    )
    expect(formatDateTime(null)).toBe('—')
  })
})
