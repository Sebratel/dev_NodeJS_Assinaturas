import { describe, expect, it } from 'vitest'
import {
  formatDateTime,
  formatPhone,
  formatRelative,
  formatRequester,
} from './format'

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

describe('formatPhone', () => {
  it('formata como a API: celular, fixo, com +55 e o resto como veio', () => {
    expect(formatPhone('51999990000')).toBe('(51) 99999-0000')
    expect(formatPhone('+55 51 99999-0000')).toBe('(51) 99999-0000')
    expect(formatPhone('5133330000')).toBe('(51) 3333-0000')
    expect(formatPhone(' 4021 ')).toBe('4021')
  })
})
