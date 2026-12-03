import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { resolve } from 'node:path';
import { CreateInitialSchema1795450477057 } from '../migrations/1795450477057-CreateInitialSchema.js';
import { CreateUsers1795540000000 } from '../migrations/1795540000000-CreateUsers.js';
import { RemoveRamalPrefix1796050000000 } from '../migrations/1796050000000-RemoveRamalPrefix.js';
import { WidenSignatureColumns1796310000000 } from '../migrations/1796310000000-WidenSignatureColumns.js';
import { DatesToUtc1796320000000 } from '../migrations/1796320000000-DatesToUtc.js';
import { CollaboratorOverridesFollowDirectory1796400000000 } from '../migrations/1796400000000-CollaboratorOverridesFollowDirectory.js';
import { mariadbUtcDriver } from './mariadb-utc.driver.js';
import { CollaboratorOverrideEntity } from '../modules/directory/entities/collaborator-override.entity.js';
import { PhraseProfileEntity } from '../modules/phrase-profiles/entities/phrase-profile.entity.js';
import { SettingEntity } from '../modules/settings/entities/setting.entity.js';
import { SignatureApplicationEntity } from '../modules/signature-applications/entities/signature-application.entity.js';
import { SignatureRuleEntity } from '../modules/signature-rules/entities/signature-rule.entity.js';
import { SignatureTemplateEntity } from '../modules/signature-templates/entities/signature-template.entity.js';
import { UserEntity } from '../modules/users/entities/user.entity.js';

const ENTITIES = [
  SettingEntity,
  SignatureRuleEntity,
  CollaboratorOverrideEntity,
  SignatureTemplateEntity,
  SignatureApplicationEntity,
  PhraseProfileEntity,
  UserEntity,
];

/**
 * Migrations do MariaDB, em ordem. Importadas pela classe (e não por glob) para funcionar igual em src (testes) e dist.
 * Migration nova: arquivo `src/migrations/{timestamp}-Nome.ts` e uma linha aqui. Nunca editar uma que já rodou.
 */
export const MIGRATIONS = [
  CreateInitialSchema1795450477057,
  CreateUsers1795540000000,
  RemoveRamalPrefix1796050000000,
  WidenSignatureColumns1796310000000,
  DatesToUtc1796320000000,
  CollaboratorOverridesFollowDirectory1796400000000,
];

/**
 * DB_TYPE=sqljs → arquivo local (desenvolvimento, sem servidor de banco; cria as tabelas sozinho).
 * DB_TYPE=mariadb → servidor da empresa (produção; tabelas por migration ao subir, nunca synchronize).
 */
export function buildDatabaseConfig(config: ConfigService): TypeOrmModuleOptions {
  const type = String(config.get('DB_TYPE') ?? 'sqljs').toLowerCase();
  if (type === 'mariadb') {
    return {
      type: 'mariadb',
      host: config.getOrThrow<string>('DB_HOST'),
      port: Number(config.get('DB_PORT') ?? 3306),
      username: config.getOrThrow<string>('DB_USER'),
      password: config.getOrThrow<string>('DB_PASSWORD'),
      database: config.getOrThrow<string>('DB_NAME'),
      entities: ENTITIES,
      migrations: MIGRATIONS,
      migrationsRun: true,
      migrationsTableName: 'typeorm_migrations',
      synchronize: false,
      // Datas em UTC dos dois lados: o driver lê e grava em UTC, e a sessão também (CURRENT_TIMESTAMP).
      timezone: 'Z',
      driver: mariadbUtcDriver,
      charset: 'utf8mb4_unicode_ci',
    };
  }
  if (type === 'sqljs') {
    return {
      type: 'sqljs',
      location: resolve(config.get('DB_SQLJS_PATH') ?? '../data/assinaturas.sqlite'),
      autoSave: true,
      entities: ENTITIES,
      synchronize: true,
    };
  }
  throw new Error(`DB_TYPE inválido: "${type}" (use sqljs ou mariadb).`);
}
