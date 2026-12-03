import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 1.11.0: o nome e o celular informado passam a nascer do AD e só valem o digitado quando alguém edita.
 * - `name` novo: nome que sai na assinatura; NULL = nome de exibição do AD.
 * - `informed_mobile` aceita NULL = celular do AD. Até a 1.10.x, '' era "ninguém informou", e vira NULL;
 *   daqui em diante '' é "apagado de propósito".
 * `updated_at = updated_at` em todo UPDATE: a coluna tem ON UPDATE CURRENT_TIMESTAMP e perderia a data real.
 */
export class CollaboratorOverridesFollowDirectory1796400000000 implements MigrationInterface {
  name = 'CollaboratorOverridesFollowDirectory1796400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE `collaborator_overrides` ' +
        'ADD `name` varchar(150) NULL DEFAULT NULL AFTER `collaborator_id`, ' +
        'MODIFY `informed_mobile` varchar(20) NULL DEFAULT NULL',
    );
    await queryRunner.query(
      "UPDATE `collaborator_overrides` SET `informed_mobile` = NULL, `updated_at` = `updated_at` WHERE `informed_mobile` = ''",
    );
  }

  /** Descer apaga os nomes editados e junta "segue o AD" com "apagado" de novo em ''. */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      "UPDATE `collaborator_overrides` SET `informed_mobile` = '', `updated_at` = `updated_at` WHERE `informed_mobile` IS NULL",
    );
    await queryRunner.query(
      'ALTER TABLE `collaborator_overrides` ' + "DROP COLUMN `name`, MODIFY `informed_mobile` varchar(20) NOT NULL DEFAULT ''",
    );
  }
}
