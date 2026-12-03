import { Logger } from '@nestjs/common';
import mysql2 from 'mysql2';

/** Fuso da sessão no MariaDB: UTC, o mesmo em que a API lê e grava datas (`timezone: 'Z'`). */
export const UTC_SESSION_SQL = "SET time_zone = '+00:00'";

type Pool = ReturnType<typeof mysql2.createPool>;
type SessionConnection = { query(sql: string, callback: (error: Error | null) => void): unknown };
type ConnectionEvents = { on(event: 'connection', listener: (connection: SessionConnection) => void): unknown };

const logger = new Logger('MariaDB');

/**
 * Põe cada conexão nova do pool em UTC antes de qualquer consulta (a conexão executa os comandos na ordem em que
 * chegam, e o evento sai antes de a conexão ser entregue a quem pediu). Vale também para a primeira conexão, que o
 * TypeORM abre ao subir, e para a das migrations.
 */
export function pinSessionsToUtc<T extends ConnectionEvents>(pool: T): T {
  pool.on('connection', (connection) => {
    connection.query(UTC_SESSION_SQL, (error) => {
      if (error) logger.error(`Sessão do banco fora de UTC; datas geradas pelo banco vão sair no fuso do servidor: ${error.message}`);
    });
  });
  return pool;
}

/**
 * Driver do TypeORM: o mysql2 com o pool já em UTC.
 *
 * Quem preenche created_at/updated_at/deleted_at é o banco (CURRENT_TIMESTAMP), no fuso da sessão. Com o servidor em
 * Brasília, tudo que o banco datava saía 3 h atrasado na tela ("há 3 horas" para uma gravação de agora, 03/12/2026).
 * As datas gravadas antes da correção a migration DatesToUtc acertou.
 */
export const mariadbUtcDriver: typeof mysql2 = Object.create(mysql2, {
  createPool: { value: (config: Parameters<typeof mysql2.createPool>[0]): Pool => pinSessionsToUtc(mysql2.createPool(config)) },
});
