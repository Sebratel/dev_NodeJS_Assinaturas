import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TextHelper } from '../../common/helpers/text.helper.js';
import { DirectoryService } from '../directory/directory.service.js';
import { Collaborator } from '../directory/types/collaborator.js';
import { CollaboratorLevelEnum } from '../directory/types/collaborator-level.enum.js';
import { SettingsService } from '../settings/settings.service.js';
import { SettingKeyEnum } from '../settings/types/setting-key.enum.js';
import { TeamPhrases } from '../settings/types/settings-values.js';
import { SignatureRuleEntity } from '../signature-rules/entities/signature-rule.entity.js';
import { SignatureRulesService } from '../signature-rules/signature-rules.service.js';
import { SignatureRule } from '../signature-rules/types/signature-rule.types.js';
import { SignatureTemplatesService } from '../signature-templates/signature-templates.service.js';
import { SavePhraseProfileDTO } from '../phrase-profiles/dto/save-phrase-profile.dto.js';
import { PhraseProfilesService } from '../phrase-profiles/phrase-profiles.service.js';
import { PhraseProfile } from '../phrase-profiles/types/phrase-profile.types.js';
import { TemplateRenderHelper } from '../signature-templates/template-render.helper.js';
import { CoverageReportBuilder } from './coverage-report.builder.js';
import { ListCollaboratorsQueryDTO } from './dto/list-collaborators-query.dto.js';
import { SimulateSignatureRuleDTO } from './dto/simulate-signature-rule.dto.js';
import { ShownVariablesLookup, SignatureEngineService } from './signature-engine.service.js';
import { GMAIL_SIGNATURE_MAX_LENGTH, SignatureTemplateHelper } from './signature-template.helper.js';
import { CoverageReport, PhraseProfileSimulation, RulePreview, RuleRef, RuleSimulation } from './types/coverage-report.types.js';
import { SignatureEvaluation } from './types/signature-evaluation.types.js';
import { SignatureIssueCodeEnum } from './types/signature-issue-code.enum.js';
import { SignatureStatusEnum } from './types/signature-status.enum.js';

export interface CollaboratorListItem {
  id: string;
  name: string;
  email: string;
  title: string;
  area: string;
  team: string;
  level: CollaboratorLevelEnum;
  status: SignatureStatusEnum;
  /** Modelo decidido pelas regras; null = modelo padrão. */
  templateId: string | null;
  issueCodes: SignatureIssueCodeEnum[];
}

export interface CollaboratorSignature {
  collaborator: Collaborator;
  evaluation: SignatureEvaluation;
  /** `variables`: variáveis que o modelo usa, na ordem em que aparecem (para "Por que saiu assim"). */
  template: { id: string; name: string; fallback: boolean; variables: string[] };
  html: string;
  htmlLength: number;
  gmailLimit: number;
}

/** Modelo como a montagem precisa (o da regra ou o padrão). */
interface TemplateRef {
  id: string;
  name: string;
  html: string;
}

/** Modelo de cada avaliação: o escolhido pelas regras ou, sem escolha (ou excluído), o padrão. */
type TemplateOf = (evaluation: SignatureEvaluation) => TemplateRef;

/** Um modelo (ainda não salvo) contra todo mundo: quantos passam do limite do Gmail. */
export interface TemplateReach {
  gmailLimit: number;
  /** Se o modelo fosse de todos. */
  everyone: TemplateReachCount;
  /**
   * Quem ficaria com este modelo ao salvar: quem já o usa (pela regra ou por ser o padrão) e,
   * se ele passar a ser o padrão, quem hoje cai no padrão. Zero em modelo novo que não é o padrão.
   */
  users: TemplateReachCount;
}

export interface TemplateReachCount {
  people: number;
  over: number;
  maxLength: number;
  /** Dono da maior assinatura, para abrir na prévia. */
  longest: { id: string; name: string } | null;
}

const DEFAULT_IMAGE_BASE_URL = 'https://raw.githubusercontent.com/Sebratel/dev_Sebratel_Images/main/';

/** Junta diretório + regras + configurações e entrega o que as telas precisam. */
@Injectable()
export class SignaturesService {
  constructor(
    private readonly directoryService: DirectoryService,
    private readonly signatureRulesService: SignatureRulesService,
    private readonly settingsService: SettingsService,
    private readonly signatureEngine: SignatureEngineService,
    private readonly signatureTemplatesService: SignatureTemplatesService,
    private readonly phraseProfilesService: PhraseProfilesService,
    private readonly configService: ConfigService,
  ) {}

  async listCollaborators(query: ListCollaboratorsQueryDTO): Promise<CollaboratorListItem[]> {
    const { collaborators, evaluations } = await this.evaluateAll();
    const search = TextHelper.normalize(query.search);
    const same = (a: string, b?: string) => !b || TextHelper.normalize(a) === TextHelper.normalize(b);

    return collaborators
      .map((c, i) => ({ c, e: evaluations[i] }))
      .filter(({ c, e }) => {
        const searchable = [c.name, c.directoryName, c.email, c.title, c.team, c.area];
        if (search && !searchable.some((v) => TextHelper.normalize(v).includes(search))) return false;
        return (
          same(c.area, query.area) &&
          same(c.team, query.team) &&
          (!query.level || c.level === query.level) &&
          (!query.status || e.status === query.status)
        );
      })
      .map(({ c, e }) => ({
        id: c.id,
        name: c.name,
        email: c.email,
        title: c.title,
        area: c.area,
        team: c.team,
        level: c.level,
        status: e.status,
        templateId: e.decisions.template?.value ?? null,
        issueCodes: e.issues.filter((i) => i.severity !== 'INFO').map((i) => i.code),
      }));
  }

  async getFacets(): Promise<{
    areas: string[];
    teams: Array<{ area: string; team: string; count: number }>;
    levels: CollaboratorLevelEnum[];
    companies: Array<{ company: string; count: number }>;
  }> {
    const collaborators = await this.directoryService.findAll();
    const sort = (a: string, b: string) => a.localeCompare(b, 'pt-BR');
    const teams = new Map<string, { area: string; team: string; count: number }>();
    collaborators
      .filter((c) => c.team)
      .forEach((c) => {
        const key = `${c.area}|${c.team}`;
        const current = teams.get(key) ?? { area: c.area, team: c.team, count: 0 };
        current.count++;
        teams.set(key, current);
      });
    const companies = new Map<string, number>();
    collaborators.filter((c) => c.company).forEach((c) => companies.set(c.company, (companies.get(c.company) ?? 0) + 1));
    return {
      areas: [...new Set(collaborators.map((c) => c.area).filter(Boolean))].sort(sort),
      teams: [...teams.values()].sort((a, b) => sort(a.team, b.team)),
      levels: Object.values(CollaboratorLevelEnum),
      companies: [...companies.entries()].map(([company, count]) => ({ company, count })).sort((a, b) => b.count - a.count),
    };
  }

  /** Assinatura final da pessoa: avaliação das regras + modelo escolhido + HTML. */
  async getCollaboratorSignature(id: string): Promise<CollaboratorSignature> {
    const [collaborator, rules, phrases, profiles, shown] = await Promise.all([
      this.directoryService.findOne(id),
      this.loadRules(),
      this.loadPhrases(),
      this.phraseProfilesService.findAllForEngine(),
      this.loadShownVariables(),
    ]);
    const evaluated = this.signatureEngine.evaluate(collaborator, rules, phrases, profiles, shown);
    const template = await this.resolveTemplate(evaluated.decisions.template?.value ?? null);
    const html = SignatureTemplateHelper.render(evaluated.content, this.imageBaseUrl(), template.html);
    const evaluation = SignatureEngineService.withGmailLimit(evaluated, html.length, template.name);
    return {
      collaborator,
      evaluation,
      template: {
        id: template.id,
        name: template.name,
        fallback: template.fallback,
        variables: TemplateRenderHelper.variablesOf(template.html),
      },
      html,
      htmlLength: html.length,
      gmailLimit: GMAIL_SIGNATURE_MAX_LENGTH,
    };
  }

  /** Assinatura final de todo mundo de uma vez (uma leitura de regras/modelos), para a gravação automática. */
  async renderAll(): Promise<Array<{ collaborator: Collaborator; status: SignatureStatusEnum; html: string; htmlLength: number }>> {
    const { collaborators, evaluations, renders } = await this.evaluateAll();
    return collaborators.map((collaborator, i) => ({
      collaborator,
      status: evaluations[i].status,
      html: renders[i],
      htmlLength: renders[i].length,
    }));
  }

  /** Prévia de um modelo (ainda não salvo) com os dados de uma pessoa real. */
  async previewTemplate(
    templateHtml: string,
    collaboratorId: string,
  ): Promise<{ html: string; htmlLength: number; gmailLimit: number; problems: string[] }> {
    const [collaborator, rules, phrases, profiles] = await Promise.all([
      this.directoryService.findOne(collaboratorId),
      this.loadRules(),
      this.loadPhrases(),
      this.phraseProfilesService.findAllForEngine(),
    ]);
    const evaluation = this.signatureEngine.evaluate(collaborator, rules, phrases, profiles);
    const problems = TemplateRenderHelper.validate(templateHtml);
    const html = SignatureTemplateHelper.render(evaluation.content, this.imageBaseUrl(), templateHtml);
    return { html, htmlLength: html.length, gmailLimit: GMAIL_SIGNATURE_MAX_LENGTH, problems };
  }

  /** Modelo da regra; se foi excluído depois, cai no padrão e avisa. */
  private async resolveTemplate(templateId: string | null): Promise<{ id: string; name: string; html: string; fallback: boolean }> {
    if (templateId) {
      const chosen = (await this.signatureTemplatesService.findAll()).find((t) => t.id === templateId);
      if (chosen) return { id: chosen.id, name: chosen.name, html: chosen.html, fallback: false };
    }
    const fallback = await this.signatureTemplatesService.findDefault();
    return { id: fallback.id, name: fallback.name, html: fallback.html, fallback: Boolean(templateId) };
  }

  async getCoverage(): Promise<CoverageReport> {
    const { collaborators, evaluations, rules, profiles } = await this.evaluateAll();
    const report = CoverageReportBuilder.build(collaborators, evaluations, rules);
    report.phraseProfiles = profiles.map((p) => ({
      id: p.id,
      name: p.name,
      priority: p.priority,
      active: p.active,
      matched: collaborators.filter((c) => this.signatureEngine.matches(c, p)).length,
      wins: evaluations.filter((e) => e.phraseOrigin.id === p.id).length,
    }));
    return report;
  }

  /** Efeito de um perfil de frase antes de salvar: quem ele pega e de quem ele passa a decidir a frase. */
  async simulatePhraseProfile(draft: SavePhraseProfileDTO): Promise<PhraseProfileSimulation> {
    const draftProfile: PhraseProfile = { id: draft.id ?? 'draft', ...PhraseProfilesService.clean(draft) };
    const { collaborators, evaluations, rules, phrases, profiles } = await this.evaluateAll();
    const nextProfiles = [...profiles.filter((p) => p.id !== draftProfile.id), draftProfile];
    const matched = collaborators.filter((c) => this.signatureEngine.matches(c, draftProfile));
    const winners = collaborators
      .map((c, i) => ({ c, before: evaluations[i], after: this.signatureEngine.evaluate(c, rules, phrases, nextProfiles) }))
      .filter(({ after }) => after.phraseOrigin.id === draftProfile.id);
    return {
      matched: matched.length,
      wins: winners.length,
      /** Quem casa mas não recebe: regra com frase fixa/sem frase, ou outro perfil de prioridade maior. */
      overridden: matched.length - winners.length,
      sample: winners
        .slice(0, 8)
        .map(({ c, before }) => ({ ...CoverageReportBuilder.sample(c), phraseBefore: before.content.values.frase ?? '' })),
    };
  }

  /** Mostra o efeito de uma regra antes de salvar: quem ela pega e como mudam os status. */
  async simulate(draft: SimulateSignatureRuleDTO): Promise<RuleSimulation> {
    SignatureRulesService.assertConsistent(draft);
    const { collaborators, evaluations, rules, phrases, profiles, shown, templateOf } = await this.evaluateAll();
    const draftRule: SignatureRule = { id: draft.id ?? 'draft', ...SignatureRulesService.clean(draft) };
    const nextRules = [...rules.filter((r) => r.id !== draftRule.id), draftRule];
    const nextEvaluations = this.renderEach(
      collaborators.map((c) => this.signatureEngine.evaluate(c, nextRules, phrases, profiles, shown)),
      templateOf,
    ).evaluations;
    const matchedFlags = collaborators.map((c) => this.signatureEngine.matches(c, draftRule));
    const matchedPeople = collaborators.filter((_, i) => matchedFlags[i]);

    return {
      matched: matchedPeople.length,
      wins: CoverageReportBuilder.winsOf(draftRule.id, nextEvaluations),
      losses: CoverageReportBuilder.lossesOf(
        draftRule,
        nextEvaluations.filter((_, i) => matchedFlags[i]),
      ),
      sample: matchedPeople.slice(0, 8).map(CoverageReportBuilder.sample),
      before: CoverageReportBuilder.countByStatus(evaluations),
      after: CoverageReportBuilder.countByStatus(nextEvaluations),
      preview: this.previewOf(draft.previewCollaboratorId, draftRule, collaborators, evaluations, nextEvaluations, templateOf),
    };
  }

  /**
   * Assinatura renderizada de uma pessoa com a regra do rascunho: a pedida ou, sem ela, a primeira que a regra pega.
   * Compara com a de hoje para dizer se muda. Nada é gravado.
   */
  private previewOf(
    collaboratorId: string | undefined,
    draftRule: SignatureRule,
    collaborators: Collaborator[],
    current: SignatureEvaluation[],
    next: SignatureEvaluation[],
    templateOf: TemplateOf,
  ): RulePreview | null {
    let index = collaboratorId ? collaborators.findIndex((c) => c.id === collaboratorId) : -1;
    if (index < 0) index = collaborators.findIndex((c) => this.signatureEngine.matches(c, draftRule));
    if (index < 0) return null;

    const render = (evaluation: SignatureEvaluation) =>
      SignatureTemplateHelper.render(evaluation.content, this.imageBaseUrl(), templateOf(evaluation).html);

    const person = collaborators[index];
    const evaluation = next[index];
    const html = render(evaluation);
    const template = templateOf(evaluation);
    const variables = TemplateRenderHelper.variablesOf(template.html);
    const matched = this.signatureEngine.matches(person, draftRule);
    const decidedBy: Record<string, RuleRef> = {};
    if (evaluation.decisions.template) decidedBy.template = CoverageReportBuilder.refOf(evaluation.decisions.template);
    for (const [key, decision] of Object.entries(evaluation.decisions.variables)) {
      decidedBy[`var:${key}`] = CoverageReportBuilder.refOf(decision);
    }
    // O que o rascunho define e, para esta pessoa, outra regra decide com outro valor (prioridade maior ou empate).
    const lostHere =
      matched && draftRule.active
        ? SignatureEngineService.slotsLostBy(evaluation.decisions, draftRule).map(({ slot, decision }) => ({
            slot,
            winner: CoverageReportBuilder.refOf(decision),
          }))
        : [];
    return {
      collaboratorId: person.id,
      name: person.name,
      team: person.team,
      title: person.title,
      status: evaluation.status,
      templateId: template.id,
      templateName: template.name,
      html,
      annotatedHtml: SignatureTemplateHelper.render(evaluation.content, this.imageBaseUrl(), template.html, { annotate: true }),
      mapHtml: SignatureTemplateHelper.renderMap(this.imageBaseUrl(), template.html),
      variables,
      values: Object.fromEntries(variables.map((key) => [key, evaluation.content.values[key] ?? ''])),
      htmlLength: html.length,
      gmailLimit: GMAIL_SIGNATURE_MAX_LENGTH,
      matched,
      changed: html !== render(current[index]),
      decidedHere: SignatureEngineService.slotsDecidedBy(evaluation.decisions, draftRule.id),
      decidedBy,
      lostHere,
    };
  }

  /**
   * Todo mundo avaliado e com a assinatura montada. O status já considera o limite do Gmail, que só se conhece
   * depois de montar (`renders` = HTML final de cada pessoa, na mesma ordem).
   */
  private async evaluateAll(): Promise<{
    collaborators: Collaborator[];
    evaluations: SignatureEvaluation[];
    renders: string[];
    rules: SignatureRule[];
    phrases: TeamPhrases;
    profiles: PhraseProfile[];
    shown: ShownVariablesLookup;
    templateOf: TemplateOf;
  }> {
    const [collaborators, rules, phrases, profiles, shown, templateOf] = await Promise.all([
      this.directoryService.findAll(),
      this.loadRules(),
      this.loadPhrases(),
      this.phraseProfilesService.findAllForEngine(),
      this.loadShownVariables(),
      this.loadTemplateOf(),
    ]);
    const { evaluations, renders } = this.renderEach(
      collaborators.map((c) => this.signatureEngine.evaluate(c, rules, phrases, profiles, shown)),
      templateOf,
    );
    return { collaborators, evaluations, renders, rules, phrases, profiles, shown, templateOf };
  }

  /** Monta a assinatura de cada avaliação com o modelo dela e põe a pendência de quem passa do limite do Gmail. */
  private renderEach(evaluations: SignatureEvaluation[], templateOf: TemplateOf) {
    const base = this.imageBaseUrl();
    const renders = evaluations.map((e) => SignatureTemplateHelper.render(e.content, base, templateOf(e).html));
    return {
      renders,
      evaluations: evaluations.map((e, i) => SignatureEngineService.withGmailLimit(e, renders[i].length, templateOf(e).name)),
    };
  }

  private async loadTemplateOf(): Promise<TemplateOf> {
    const templates = await this.signatureTemplatesService.findAll();
    const byId = new Map(templates.map((t) => [t.id, t]));
    const fallback = templates.find((t) => t.isDefault) ?? (await this.signatureTemplatesService.findDefault());
    return (evaluation) => byId.get(evaluation.decisions.template?.value ?? '') ?? fallback;
  }

  /**
   * Mede um modelo (rascunho da tela Modelos) com os dados de todo mundo, antes de salvar:
   * quantos passariam do limite do Gmail se fosse de todos, e entre quem ficaria com ele ao salvar
   * (quem usa `templateId` e, com `asDefault`, quem não tem modelo escolhido por regra).
   */
  async templateReach(templateHtml: string, templateId: string | null, asDefault = false): Promise<TemplateReach> {
    const [{ collaborators, evaluations, templateOf }, templates] = await Promise.all([
      this.evaluateAll(),
      this.signatureTemplatesService.findAll(),
    ]);
    const existing = new Set(templates.map((t) => t.id));
    // Sem modelo escolhido por regra (ou escolhido e excluído): segue o padrão, qualquer que seja.
    const followsDefault = (e: SignatureEvaluation) => !existing.has(e.decisions.template?.value ?? '');
    const keeps = (e: SignatureEvaluation) => (templateId !== null && templateOf(e).id === templateId) || (asDefault && followsDefault(e));
    const base = this.imageBaseUrl();
    const empty = (): TemplateReachCount => ({ people: 0, over: 0, maxLength: 0, longest: null });
    const everyone = empty();
    const users = empty();
    const count = (target: TemplateReachCount, length: number, person: Collaborator) => {
      target.people++;
      if (length > GMAIL_SIGNATURE_MAX_LENGTH) target.over++;
      if (length > target.maxLength) {
        target.maxLength = length;
        target.longest = { id: person.id, name: person.name };
      }
    };
    collaborators.forEach((person, i) => {
      const length = SignatureTemplateHelper.render(evaluations[i].content, base, templateHtml).length;
      count(everyone, length, person);
      if (keeps(evaluations[i])) count(users, length, person);
    });
    return { gmailLimit: GMAIL_SIGNATURE_MAX_LENGTH, everyone, users };
  }

  /**
   * Variáveis que cada modelo mostra, para o status olhar só o que aparece na assinatura.
   * Modelo excluído ou sem escolha = o padrão; sem modelo nenhum = não se sabe (conta tudo).
   */
  private async loadShownVariables(): Promise<ShownVariablesLookup> {
    const templates = await this.signatureTemplatesService.findAll();
    const byId = new Map(templates.map((t) => [t.id, new Set(TemplateRenderHelper.variablesOf(t.html))]));
    const fallback = templates.find((t) => t.isDefault) ?? templates[0];
    const fallbackVariables = fallback ? (byId.get(fallback.id) ?? null) : null;
    return (templateId) => (templateId ? byId.get(templateId) : undefined) ?? fallbackVariables;
  }

  private async loadRules(): Promise<SignatureRule[]> {
    return (await this.signatureRulesService.findAll()).map((entity: SignatureRuleEntity) => ({
      id: entity.id,
      name: entity.name,
      description: entity.description,
      priority: entity.priority,
      active: entity.active,
      conditions: entity.conditions,
      outputs: entity.outputs,
    }));
  }

  private loadPhrases(): Promise<TeamPhrases> {
    return this.settingsService.findOne(SettingKeyEnum.TEAM_PHRASES);
  }

  private imageBaseUrl(): string {
    return this.configService.get<string>('SIGNATURE_IMAGE_BASE_URL') || DEFAULT_IMAGE_BASE_URL;
  }
}
