import { describe, expect, it } from 'vitest';
import type { GmailSignatureClient } from '../google-integration/gmail-signature.client.js';
import type { GoogleCredentialsService } from '../google-integration/google-credentials.service.js';
import type { SignaturesService } from '../signatures/signatures.service.js';
import { SignatureApplicationEntity } from './entities/signature-application.entity.js';
import { ApplicationBatch, SignatureApplicationsService } from './signature-applications.service.js';
import { ApplicationStatusEnum } from './types/application-status.enum.js';

const OLD = '<p>assinatura manual com imagem colada</p>';
const NEW = '<p>assinatura nova</p>';

/** Banco e Gmail de mentira que anotam, em ordem, o que aconteceu. */
function setup(
  options: {
    saveFails?: (row: Partial<SignatureApplicationEntity>) => string | null;
    gmailFails?: boolean;
    name?: string;
    status?: string;
    includePending?: boolean;
    htmlLength?: number;
  } = {},
) {
  const log: string[] = [];
  const rows = new Map<string, Partial<SignatureApplicationEntity>>();
  let next = 1;
  const repository = {
    create: (data: Partial<SignatureApplicationEntity>) => ({ ...data }),
    save: async (row: Partial<SignatureApplicationEntity>) => {
      const refusal = options.saveFails?.(row);
      if (refusal) {
        log.push('banco recusou');
        throw new Error(refusal);
      }
      const saved = { ...row, id: row.id ?? `r${next++}` };
      rows.set(saved.id, saved);
      log.push(`banco: ${saved.id} ${saved.status}${saved.previousSignature ? ' com cópia' : ''}`);
      return saved;
    },
    findOne: async () => null,
  };
  const gmail = {
    getPrimary: async () => ({ sendAsEmail: 'ana@sebratel.com.br', isPrimary: true, signature: OLD }),
    updateSignature: async () => {
      log.push('gmail gravado');
      if (options.gmailFails) throw new Error('Google recusou');
      return NEW;
    },
  };
  const signatures = {
    getCollaboratorSignature: async () => ({
      collaborator: { email: 'ana@sebratel.com.br', name: options.name ?? 'Ana' },
      evaluation: { status: options.status ?? 'READY' },
      template: { id: 't1', name: 'Padrão' },
      html: NEW,
      htmlLength: options.htmlLength ?? NEW.length,
    }),
  };
  const service = new SignatureApplicationsService(
    repository as never,
    signatures as unknown as SignaturesService,
    {} as GoogleCredentialsService,
    gmail as unknown as GmailSignatureClient,
  );
  const batch: ApplicationBatch = {
    id: 'b1',
    total: 1,
    processed: 0,
    counts: Object.fromEntries(Object.values(ApplicationStatusEnum).map((s) => [s, 0])) as ApplicationBatch['counts'],
    includePending: options.includePending ?? false,
    trigger: 'MANUAL',
    requestedBy: 'master@sebratel.com.br',
    finished: false,
    startedAt: '',
    finishedAt: null,
    items: [],
  };
  const applyOne = () => (service as unknown as { applyOne(b: ApplicationBatch, id: string): Promise<void> }).applyOne(batch, 'p1');
  return { log, rows, batch, applyOne };
}

describe('SignatureApplicationsService · gravação de uma pessoa', () => {
  it('guarda a assinatura anterior ANTES de gravar no Gmail e depois marca a mesma linha como gravada', async () => {
    const { log, rows, batch, applyOne } = setup();
    await applyOne();
    expect(log).toEqual(['banco: r1 FAILED com cópia', 'gmail gravado', 'banco: r1 APPLIED com cópia']);
    expect([...rows.values()]).toHaveLength(1);
    expect(rows.get('r1')).toMatchObject({
      status: 'APPLIED',
      previousSignature: OLD,
      renderedSignature: NEW,
      gmailSignature: NEW,
      reason: '',
    });
    expect(batch.counts.APPLIED).toBe(1);
    expect(batch.items).toEqual([expect.objectContaining({ name: 'Ana', status: 'APPLIED' })]);
  });

  it('se o banco não aceitar a cópia, o Gmail não é tocado', async () => {
    const { log, batch, applyOne } = setup({
      saveFails: (row) => (row.previousSignature ? "Data too long for column 'previous_signature' at row 1" : null),
    });
    await applyOne();
    expect(log).toEqual(['banco recusou', 'banco: r1 FAILED']);
    expect(log).not.toContain('gmail gravado');
    expect(batch.items[0]).toMatchObject({ status: 'FAILED', reason: "Data too long for column 'previous_signature' at row 1" });
  });

  it('se o Google recusar, a falha fica na linha que já tem a cópia da anterior', async () => {
    const { rows, batch, applyOne } = setup({ gmailFails: true });
    await applyOne();
    expect([...rows.values()]).toHaveLength(1);
    expect(rows.get('r1')).toMatchObject({ status: 'FAILED', reason: 'Google recusou', previousSignature: OLD });
    expect(batch.counts.FAILED).toBe(1);
  });
});

describe('SignatureApplicationsService · nome acima de 65 caracteres', () => {
  it('não grava no Gmail, mesmo com "incluir pendentes", e diz o motivo', async () => {
    const nome = 'Maria Aparecida dos Santos Albuquerque de Oliveira Cavalcanti Ferreira';
    const { log, batch, applyOne } = setup({ name: nome, status: 'PENDING', includePending: true });
    await applyOne();
    expect(log).not.toContain('gmail gravado');
    expect(batch.items[0]).toMatchObject({
      status: 'SKIPPED',
      reason: `Nome com ${nome.length} caracteres (limite 65): encurte no painel da pessoa.`,
    });
  });

  it('assinatura acima do limite do Gmail também nunca é gravada, e o motivo diz qual modelo enxugar', async () => {
    const { log, batch, applyOne } = setup({ status: 'PENDING', includePending: true, htmlLength: 10_005 });
    await applyOne();
    expect(log).not.toContain('gmail gravado');
    expect(batch.items[0]).toMatchObject({
      status: 'SKIPPED',
      reason: 'Passa do limite do Gmail (10.005 de 10.000 caracteres): enxugue o modelo "Padrão".',
    });
  });

  it('com exatamente 65, grava normalmente', async () => {
    const { log, applyOne } = setup({ name: 'A'.repeat(65) });
    await applyOne();
    expect(log).toContain('gmail gravado');
  });
});

describe('SignatureApplicationsService · última gravação por pessoa', () => {
  it('devolve só a mais recente de cada pessoa pedida, qualquer resultado', async () => {
    const asked: unknown[] = [];
    const repository = {
      // O banco devolve da mais recente para a mais antiga (order createdAt DESC).
      find: async (options: unknown) => {
        asked.push(options);
        return [
          { collaboratorId: 'ana', status: 'FAILED', requestedBy: 'AUTO', createdAt: new Date('2026-12-03T15:00:00Z') },
          {
            collaboratorId: 'bia',
            status: 'APPLIED',
            requestedBy: 'misael.cruz@sebratel.com.br',
            createdAt: new Date('2026-12-03T14:00:00Z'),
          },
          {
            collaboratorId: 'ana',
            status: 'APPLIED',
            requestedBy: 'misael.cruz@sebratel.com.br',
            createdAt: new Date('2026-12-02T10:00:00Z'),
          },
        ];
      },
    };
    const service = new SignatureApplicationsService(repository as never, {} as never, {} as never, {} as never);
    const latest = await service.findLatest(['ana', 'bia', 'caio']);
    expect(latest.map((r) => [r.collaboratorId, r.status])).toEqual([
      ['ana', 'FAILED'],
      ['bia', 'APPLIED'],
    ]);
    expect(asked[0]).toMatchObject({ order: { createdAt: 'DESC' } });
    expect(await service.findLatest([])).toEqual([]);
    expect(asked).toHaveLength(1);
  });
});
