import { MigrationInterface, QueryRunner } from 'typeorm';
import { UTC_SESSION_SQL } from '../config/mariadb-utc.driver.js';

/**
 * Colunas que o próprio banco preenche (CURRENT_TIMESTAMP). Até a 1.10.5 saíam no fuso do servidor (Brasília), e a
 * API lia como UTC: tudo aparecia 3 h atrasado. last_login_at fica de fora: quem grava é a API, e já em UTC.
 */
export const DATABASE_CLOCK_COLUMNS: Record<string, string[]> = {
  settings: ['updated_at'],
  collaborator_overrides: ['updated_at'],
  signature_rules: ['created_at', 'updated_at', 'deleted_at'],
  signature_templates: ['created_at', 'updated_at', 'deleted_at'],
  phrase_profiles: ['created_at', 'updated_at', 'deleted_at'],
  signature_applications: ['created_at'],
  users: ['created_at', 'updated_at', 'deleted_at'],
};

/**
 * Datas desta mesma subida (migrations anteriores, já com a sessão em UTC) não mudam. Em Brasília toda data antiga
 * está pelo menos 3 h atrás do horário UTC de agora, então nenhuma cai nesta janela.
 */
const SAME_BOOT_MINUTES = 10;

/**
 * Um UPDATE por tabela, com todas as colunas de data juntas: updated_at tem ON UPDATE CURRENT_TIMESTAMP, e mudar
 * created_at sozinho trocaria o updated_at pela hora da migration.
 */
export function shiftStatements(shiftSeconds: number): string[] {
  if (shiftSeconds <= 0) return [];
  const cutoff = `UTC_TIMESTAMP(6) - INTERVAL ${SAME_BOOT_MINUTES} MINUTE`;
  return Object.entries(DATABASE_CLOCK_COLUMNS).map(([table, columns]) => {
    const sets = columns.map((c) => `\`${c}\` = IF(\`${c}\` < ${cutoff}, \`${c}\` + INTERVAL ${shiftSeconds} SECOND, \`${c}\`)`);
    return `UPDATE \`${table}\` SET ${sets.join(', ')}`;
  });
}

/** Diferença do fuso padrão do servidor para UTC, em segundos (Brasília = -10800). Devolve a sessão a UTC. */
export async function serverOffsetSeconds(queryRunner: QueryRunner): Promise<number> {
  await queryRunner.query('SET time_zone = DEFAULT');
  try {
    const [row] = await queryRunner.query('SELECT TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) AS seconds');
    return Math.round(Number(row?.seconds ?? 0) / 60) * 60;
  } finally {
    await queryRunner.query(UTC_SESSION_SQL);
  }
}

/**
 * Passa para UTC as datas que o banco gravou no fuso do servidor. O deslocamento é medido no próprio servidor ao
 * rodar: com o banco já em UTC, não muda nada. Brasília não tem horário de verão desde 2019, então um único
 * deslocamento vale para todo o histórico.
 */
export class DatesToUtc1796320000000 implements MigrationInterface {
  name = 'DatesToUtc1796320000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const shift = -(await serverOffsetSeconds(queryRunner));
    for (const sql of shiftStatements(shift)) await queryRunner.query(sql);
  }

  /**
   * Sem volta. Voltar à 1.10.5 deixa estas datas certas e as novas de novo 3 h atrasadas (a sessão sai de UTC);
   * nada se perde, só a exibição das novas erra.
   */
  async down(): Promise<void> {
    // Nada a desfazer com segurança.
  }
}
