import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { mariadbUtcDriver, pinSessionsToUtc, UTC_SESSION_SQL } from './mariadb-utc.driver.js';

/** Pool de mentira: anota o que cada conexão executou. */
function fakeConnection(error: Error | null = null) {
  const sql: string[] = [];
  return {
    sql,
    query(text: string, callback: (e: Error | null) => void) {
      sql.push(text);
      callback(error);
    },
  };
}

describe('sessão do MariaDB em UTC', () => {
  it('toda conexão nova do pool recebe o SET de fuso antes de qualquer consulta', () => {
    const pool = pinSessionsToUtc(new EventEmitter());
    const first = fakeConnection();
    const second = fakeConnection();
    pool.emit('connection', first);
    pool.emit('connection', second);
    expect(first.sql).toEqual([UTC_SESSION_SQL]);
    expect(second.sql).toEqual([UTC_SESSION_SQL]);
    expect(UTC_SESSION_SQL).toBe("SET time_zone = '+00:00'");
  });

  it('se o SET falhar, a conexão segue (só o horário erra) e nada estoura', () => {
    const pool = pinSessionsToUtc(new EventEmitter());
    expect(() => pool.emit('connection', fakeConnection(new Error('sem permissão')))).not.toThrow();
  });

  it('o driver do TypeORM é o mysql2 com o pool já preso a UTC (sem abrir conexão)', async () => {
    const pool = mariadbUtcDriver.createPool({ host: '127.0.0.1', port: 1 });
    expect(pool.listenerCount('connection')).toBe(1);
    await new Promise<void>((resolve) => pool.end(() => resolve()));
    // O resto do mysql2 continua disponível para o TypeORM.
    expect(typeof mariadbUtcDriver.createConnection).toBe('function');
  });
});
