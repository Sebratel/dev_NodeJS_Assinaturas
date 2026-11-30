import { MigrationInterface, QueryRunner } from 'typeorm';

/** Prefixo que a conversão das regras antigas (1.9.0) punha no campo Ramal: "Ramal", "Ramal:" ou "Ramal.". */
const RAMAL_PREFIX = /^ramal[:.]?$/i;

interface StoredVariable {
  source?: string;
  field?: string | null;
  prefix?: string | null;
}

/**
 * Tira o prefixo "Ramal" das variáveis que mostram o campo Ramal. Devolve o JSON novo, ou null se nada muda.
 * Mexe só nisso: outro prefixo, texto fixo e o resto da regra ficam como estão.
 */
export function outputsWithoutRamalPrefix(json: string): string | null {
  let outputs: { variables?: StoredVariable[] };
  try {
    outputs = JSON.parse(json) as { variables?: StoredVariable[] };
  } catch {
    return null;
  }
  let changed = false;
  for (const variable of outputs?.variables ?? []) {
    if (variable?.source === 'FIELD' && variable.field === 'ramal' && RAMAL_PREFIX.test(String(variable.prefix ?? '').trim())) {
      variable.prefix = null;
      changed = true;
    }
  }
  return changed ? JSON.stringify(outputs) : null;
}

/**
 * 1.10.3: a assinatura mostra só o número do ramal. As regras convertidas na 1.9.0 ganharam o prefixo "Ramal"
 * sozinhas, e o pedido do usuário (30/11/2026) foi tirar. Quem quiser "Ramal" de volta põe o prefixo pela tela.
 */
export class RemoveRamalPrefix1796050000000 implements MigrationInterface {
  name = 'RemoveRamalPrefix1796050000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const rows = (await queryRunner.query('SELECT `id`, `outputs` FROM `signature_rules`')) as Array<{ id: string; outputs: string }>;
    for (const row of rows) {
      const next = outputsWithoutRamalPrefix(row.outputs);
      if (next !== null) await queryRunner.query('UPDATE `signature_rules` SET `outputs` = ? WHERE `id` = ?', [next, row.id]);
    }
  }

  /** Não dá para saber quais regras tinham o prefixo: voltar é pela tela. */
  async down(): Promise<void> {}
}
