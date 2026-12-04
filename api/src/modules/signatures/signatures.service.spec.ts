import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import type { DirectoryService } from '../directory/directory.service.js';
import { Collaborator } from '../directory/types/collaborator.js';
import { CollaboratorLevelEnum } from '../directory/types/collaborator-level.enum.js';
import type { PhraseProfilesService } from '../phrase-profiles/phrase-profiles.service.js';
import type { SettingsService } from '../settings/settings.service.js';
import { DEFAULT_SIGNATURE_RULES } from '../signature-rules/default-signature-rules.js';
import type { SignatureRulesService } from '../signature-rules/signature-rules.service.js';
import { RuleOperatorEnum } from '../signature-rules/types/rule-operator.enum.js';
import { VariableSourceEnum } from '../signature-rules/types/variable-source.enum.js';
import type { SignatureTemplatesService } from '../signature-templates/signature-templates.service.js';
import { SimulateSignatureRuleDTO } from './dto/simulate-signature-rule.dto.js';
import { SignatureEngineService } from './signature-engine.service.js';
import { SignaturesService } from './signatures.service.js';

function person(overrides: Partial<Collaborator>): Collaborator {
  return {
    id: 'p1',
    login: 'p1',
    name: 'Fulano',
    directoryName: 'Fulano',
    email: 'fulano@sebratel.com.br',
    title: 'Analista',
    department: '',
    area: 'Técnica',
    team: 'Operacional',
    level: CollaboratorLevelEnum.MEMBER,
    company: 'Sebratel',
    segment: '',
    corporateMobile: '',
    extension: '',
    informedMobile: '',
    edited: { name: false, informedMobile: false },
    phone0800: '0800 655 1000',
    state: 'RS',
    office: '',
    createdAt: null,
    changedAt: null,
    ...overrides,
  };
}

const PADRAO = { id: 't-padrao', name: 'Padrão', isDefault: true, html: '<p>{{nome}}|{{setor}}|{{cargo}}</p>' };
const EMPRESAS = {
  id: 't-empresas',
  name: 'Sebratel Empresas',
  isDefault: false,
  html: '<p>EMPRESAS {{nome}} {{#setor}}{{setor}} | {{/setor}}{{cargo}} {{TESTE}}</p>',
};
const PESSOAS = [
  person({ id: 'a', name: 'Ana Interna' }),
  person({ id: 'b', name: 'Bruno B2B', company: 'Sebratel Empresas', team: 'Vendas Externo', corporateMobile: '47999990000' }),
  person({ id: 'c', name: 'Carla B2B', company: 'Sebratel Empresas', team: 'Vendas Externo', corporateMobile: '47999990001' }),
];

function service(
  people: Collaborator[] = PESSOAS,
  templates = [PADRAO, EMPRESAS],
  baseRules: typeof DEFAULT_SIGNATURE_RULES = DEFAULT_SIGNATURE_RULES,
): SignaturesService {
  const rules = baseRules.map((r, i) => ({ ...r, id: `r${i}` }));
  return new SignaturesService(
    { findAll: async () => people, findOne: async (id: string) => people.find((p) => p.id === id) } as unknown as DirectoryService,
    { findAll: async () => rules } as unknown as SignatureRulesService,
    { findOne: async () => ({ defaultPhrase: '', byTeam: [] }) } as unknown as SettingsService,
    new SignatureEngineService(),
    {
      findAll: async () => templates,
      findDefault: async () => templates.find((t) => t.isDefault) ?? templates[0],
    } as unknown as SignatureTemplatesService,
    { findAllForEngine: async () => [] } as unknown as PhraseProfilesService,
    new ConfigService({}),
  );
}

/** Rascunho: Sebratel Empresas com modelo próprio, nada antes do cargo e {{TESTE}} = Empresa. */
function rascunho(extra: Partial<SimulateSignatureRuleDTO> = {}): SimulateSignatureRuleDTO {
  return {
    name: 'Sebratel Empresas: modelo próprio',
    description: '',
    priority: 15,
    active: true,
    conditions: [{ field: 'company', operator: RuleOperatorEnum.IN, values: ['Sebratel Empresas'] }],
    outputs: {
      templateId: EMPRESAS.id,
      variables: [
        { key: 'setor', source: VariableSourceEnum.EMPTY },
        { key: 'TESTE', source: VariableSourceEnum.FIELD, field: 'empresa' },
      ],
    },
    ...extra,
  } as SimulateSignatureRuleDTO;
}

describe('SignaturesService.simulate · prévia da assinatura no editor de regra', () => {
  it('sem pessoa pedida, mostra a primeira que a regra pega, já com o rascunho aplicado', async () => {
    const { preview, matched } = await service().simulate(rascunho());
    expect(matched).toBe(2);
    expect(preview).toMatchObject({
      collaboratorId: 'b',
      name: 'Bruno B2B',
      templateName: 'Sebratel Empresas',
      matched: true,
      changed: true,
    });
    expect(preview?.html).toBe('<p>EMPRESAS Bruno B2B Analista Sebratel Empresas</p>');
    expect(preview?.decidedHere.sort()).toEqual(['template', 'var:TESTE', 'var:setor']);
  });

  it('mostra a pessoa pedida', async () => {
    const { preview } = await service().simulate(rascunho({ previewCollaboratorId: 'c' }));
    expect(preview?.name).toBe('Carla B2B');
  });

  it('pessoa que a regra não pega: a prévia mostra a assinatura dela sem mudança', async () => {
    const { preview } = await service().simulate(rascunho({ previewCollaboratorId: 'a' }));
    expect(preview).toMatchObject({ name: 'Ana Interna', templateName: 'Padrão', matched: false, changed: false, decidedHere: [] });
  });

  it('regra que não pega ninguém: sem prévia', async () => {
    const draft = rascunho({ conditions: [{ field: 'company', operator: RuleOperatorEnum.IN, values: ['Outra'] }] });
    expect((await service().simulate(draft)).preview).toBeNull();
  });
});

describe('SignaturesService.simulate · escolha que outra regra derruba', () => {
  const B2B = { ruleId: 'r1', ruleName: 'B2B: 0800 e celular da empresa', priority: 10 };
  /** Edita a regra geral (r0): {{setor}} = Nome e {{contato_ramal}} vazio. */
  const geral = (extra: Partial<SimulateSignatureRuleDTO> = {}): SimulateSignatureRuleDTO =>
    ({
      id: 'r0',
      name: DEFAULT_SIGNATURE_RULES[0].name,
      description: '',
      priority: 0,
      active: true,
      conditions: [],
      outputs: {
        templateId: null,
        variables: [
          { key: 'setor', source: VariableSourceEnum.FIELD, field: 'nome' },
          { key: 'contato_ramal', source: VariableSourceEnum.EMPTY },
        ],
      },
      ...extra,
    }) as SimulateSignatureRuleDTO;

  it('diz a variável que outra regra decide com outro valor, quem vence e em quantas pessoas', async () => {
    // B2B (10) põe o Time em {{setor}} de Bruno e Carla. {{contato_ramal}} vazio é igual ao do B2B: não conta.
    const { losses } = await service().simulate(geral());
    expect(losses).toEqual([{ slot: 'var:setor', people: 2, winners: [{ ...B2B, people: 2 }] }]);
  });

  it('na prévia: quem decide cada variável e o que a regra perde para esta pessoa', async () => {
    const { preview } = await service().simulate(geral({ previewCollaboratorId: 'b' }));
    expect(preview?.values.setor).toBe('Vendas Externo');
    expect(preview?.lostHere).toEqual([{ slot: 'var:setor', winner: B2B }]);
    expect(preview?.decidedBy['var:setor']).toEqual(B2B);
  });

  it('com prioridade acima da que vencia, a escolha vale', async () => {
    const { losses, preview } = await service().simulate(geral({ priority: 11, previewCollaboratorId: 'b' }));
    expect(losses).toEqual([]);
    expect(preview?.lostHere).toEqual([]);
    expect(preview?.values.setor).toBe('Bruno B2B');
  });

  it('regra desligada não disputa: sem perdas', async () => {
    const { losses, preview } = await service().simulate(geral({ active: false, previewCollaboratorId: 'b' }));
    expect(losses).toEqual([]);
    expect(preview?.lostHere).toEqual([]);
  });
});

describe('SignaturesService · status pelo modelo de verdade', () => {
  it('ramal vazio que a regra põe em variável fora do modelo não deixa pendente', async () => {
    // "Atendimento: ramal" põe o Ramal em {{contato}} e {{contato_ramal}}; o modelo Padrão do teste não mostra nenhuma.
    const sara = person({ id: 's', name: 'Sara Suporte', team: 'Suporte Técnico' });
    const { before } = await service([sara]).simulate(rascunho());
    expect(before.READY).toBe(1);
    expect(before.PENDING).toBe(0);
  });
});

describe('SignaturesService · limite do Gmail (10.000 caracteres de HTML)', () => {
  // '<p>' + nome + '</p><i>' + enchimento + '</i>' = 14 + nome + enchimento: "Ana" cabe (9.999), "Maria Aparecida" passa (10.011).
  const GRANDE = { id: 't-grande', name: 'Grande', isDefault: true, html: `<p>{{nome}}</p><i>${'x'.repeat(9982)}</i>` };
  const ana = person({ id: 'a', name: 'Ana' });
  const maria = person({ id: 'm', name: 'Maria Aparecida' });
  const GRANDE_SEM_PADRAO = { ...GRANDE, id: 't-grande-2', isDefault: false };

  it('quem passa do limite fica Pendente na lista, com o motivo; quem cabe continua Pronta', async () => {
    const svc = service([ana, maria], [GRANDE]);
    const items = await svc.listCollaborators({ page: 1, pageSize: 50 } as never);
    expect(items.find((i) => i.id === 'a')).toMatchObject({ status: 'READY', issueCodes: [] });
    expect(items.find((i) => i.id === 'm')).toMatchObject({ status: 'PENDING', issueCodes: ['GMAIL_LIMIT_EXCEEDED'] });

    const { evaluation, htmlLength } = await svc.getCollaboratorSignature('m');
    expect(htmlLength).toBe(10_011);
    expect(evaluation.issues.find((i) => i.code === 'GMAIL_LIMIT_EXCEEDED')?.message).toBe(
      'Passa do limite do Gmail: 10.011 de 10.000 caracteres. Enxugue o modelo "Grande".',
    );
  });

  it('a gravação automática recebe o HTML já montado e o status com o limite', async () => {
    const renders = await service([ana, maria], [GRANDE]).renderAll();
    expect(renders.map((r) => [r.collaborator.id, r.status, r.htmlLength])).toEqual([
      ['a', 'READY', 9_999],
      ['m', 'PENDING', 10_011],
    ]);
  });

  it('mede um rascunho de modelo contra todo mundo e contra quem já usa o modelo', async () => {
    const svc = service([ana, maria], [GRANDE, PADRAO]);
    const reach = await svc.templateReach(GRANDE.html, GRANDE.id);
    expect(reach).toEqual({
      gmailLimit: 10_000,
      everyone: { people: 2, over: 1, maxLength: 10_011, longest: { id: 'm', name: 'Maria Aparecida' } },
      users: { people: 2, over: 1, maxLength: 10_011, longest: { id: 'm', name: 'Maria Aparecida' } },
    });

    const novo = await svc.templateReach('<p>{{nome}}</p>', null);
    expect(novo.users).toEqual({ people: 0, over: 0, maxLength: 0, longest: null });
    expect(novo.everyone).toMatchObject({ people: 2, over: 0, maxLength: 22 });
  });

  it('modelo que vai virar o padrão conta quem hoje cai no padrão, mas não quem tem modelo por regra', async () => {
    // Regra B2B escolhe o modelo Sebratel Empresas: Bruno e Carla ficam com ele; Ana segue o padrão.
    const b2bComModelo = DEFAULT_SIGNATURE_RULES.map((r, i) =>
      i === 1 ? { ...r, outputs: { ...r.outputs, templateId: EMPRESAS.id } } : r,
    );
    const svc = service(PESSOAS, [PADRAO, EMPRESAS, GRANDE_SEM_PADRAO], b2bComModelo);
    expect((await svc.templateReach(GRANDE_SEM_PADRAO.html, GRANDE_SEM_PADRAO.id)).users.people).toBe(0);
    const virandoPadrao = await svc.templateReach(GRANDE_SEM_PADRAO.html, GRANDE_SEM_PADRAO.id, true);
    expect(virandoPadrao.users).toMatchObject({ people: 1, longest: { id: 'a', name: 'Ana Interna' } });
    expect((await svc.templateReach(GRANDE_SEM_PADRAO.html, null, true)).users.people).toBe(1);
  });
});
