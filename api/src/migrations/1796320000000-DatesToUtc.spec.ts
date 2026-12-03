import type { QueryRunner } from 'typeorm';
import { describe, expect, it } from 'vitest';
import { UTC_SESSION_SQL } from '../config/mariadb-utc.driver.js';
import { DatesToUtc1796320000000, serverOffsetSeconds, shiftStatements } from './1796320000000-DatesToUtc.js';

/** QueryRunner de mentira: devolve o fuso pedido e anota o SQL. */
function runner(offsetSeconds: string) {
  const sql: string[] = [];
  const queryRunner = {
    query: async (text: string) => {
      sql.push(text);
      return text.startsWith('SELECT') ? [{ seconds: offsetSeconds }] : [];
    },
  } as unknown as QueryRunner;
  return { sql, queryRunner };
}

describe('migration DatesToUtc', () => {
  it('servidor em Brasília: soma 3 h às datas que o banco gravou e devolve a sessão a UTC', async () => {
    // O TypeORM devolve BIGINT como texto (bigNumberStrings).
    const { sql, queryRunner } = runner('-10800');
    await new DatesToUtc1796320000000().up(queryRunner);
    expect(sql.slice(0, 3)).toEqual([
      'SET time_zone = DEFAULT',
      'SELECT TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) AS seconds',
      UTC_SESSION_SQL,
    ]);
    const updates = sql.slice(3);
    expect(updates).toHaveLength(7);
    expect(updates.every((s) => s.includes('+ INTERVAL 10800 SECOND'))).toBe(true);
    expect(updates).toContain(
      'UPDATE `signature_applications` SET `created_at` = IF(`created_at` < UTC_TIMESTAMP(6) - INTERVAL 10 MINUTE, `created_at` + INTERVAL 10800 SECOND, `created_at`)',
    );
  });

  it('created_at, updated_at e deleted_at no mesmo UPDATE: o ON UPDATE do updated_at não dispara', () => {
    const users = shiftStatements(10800).find((s) => s.startsWith('UPDATE `users`'));
    expect(users).toMatch(/`created_at` = IF\(.*`updated_at` = IF\(.*`deleted_at` = IF\(/);
    expect(users).not.toContain('last_login_at');
  });

  it('banco já em UTC: não mexe em nada', async () => {
    const { sql, queryRunner } = runner('0');
    await new DatesToUtc1796320000000().up(queryRunner);
    expect(sql).toHaveLength(3);
    expect(shiftStatements(0)).toEqual([]);
  });

  it('devolve a sessão a UTC mesmo se a leitura do fuso falhar', async () => {
    const sql: string[] = [];
    const queryRunner = {
      query: async (text: string) => {
        sql.push(text);
        if (text.startsWith('SELECT')) throw new Error('caiu');
        return [];
      },
    } as unknown as QueryRunner;
    await expect(serverOffsetSeconds(queryRunner)).rejects.toThrow('caiu');
    expect(sql.at(-1)).toBe(UTC_SESSION_SQL);
  });
});
