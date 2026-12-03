import { MigrationInterface, QueryRunner } from 'typeorm';

const COLUMNS = ['previous_signature', 'rendered_signature', 'gmail_signature'];

/**
 * 1.10.4: as assinaturas do histórico passam de TEXT (64 KB) para MEDIUMTEXT (16 MB).
 * Em 03/12/2026, 3 gravações falharam com "Data too long for column 'previous_signature'": a assinatura manual
 * que a pessoa tinha no Gmail (com imagem colada dentro) passava de 64 KB.
 */
export class WidenSignatureColumns1796310000000 implements MigrationInterface {
  name = 'WidenSignatureColumns1796310000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const changes = COLUMNS.map((column) => `MODIFY \`${column}\` mediumtext NULL`).join(', ');
    await queryRunner.query(`ALTER TABLE \`signature_applications\` ${changes}`);
  }

  /** Voltar para TEXT cortaria o que passou de 64 KB: só desce se nenhuma linha passar. */
  async down(queryRunner: QueryRunner): Promise<void> {
    const sizes = COLUMNS.map((column) => `COALESCE(MAX(LENGTH(\`${column}\`)), 0)`).join(', ');
    const [row] = (await queryRunner.query(`SELECT GREATEST(${sizes}) AS biggest FROM \`signature_applications\``)) as Array<{
      biggest: number | null;
    }>;
    if (Number(row?.biggest ?? 0) > 65535)
      throw new Error('Há assinatura maior que 64 KB no histórico: não dá para voltar para TEXT sem cortar.');
    const changes = COLUMNS.map((column) => `MODIFY \`${column}\` text NULL`).join(', ');
    await queryRunner.query(`ALTER TABLE \`signature_applications\` ${changes}`);
  }
}
