import { CollaboratorLevelEnum } from '../../directory/types/collaborator-level.enum.js';
import { SignatureIssueCodeEnum } from './signature-issue-code.enum.js';
import { DecisionSlot, PhraseOriginKind } from './signature-evaluation.types.js';
import { SignatureStatusEnum } from './signature-status.enum.js';

export interface PersonSample {
  id: string;
  name: string;
  team: string;
  level: CollaboratorLevelEnum;
}

export interface CoverageReport {
  generatedAt: string;
  totalCollaborators: number;
  byStatus: Record<SignatureStatusEnum, number>;
  /** Pessoas por modelo decidido nas regras (null = nenhuma regra escolheu: modelo padrão). */
  byTemplate: Array<{ templateId: string | null; count: number }>;
  onlyGeneralRules: number;
  issues: Array<{ code: SignatureIssueCodeEnum; severity: 'ERROR' | 'WARNING' | 'INFO'; count: number; sample: PersonSample[] }>;
  rules: Array<{ id: string; name: string; priority: number; active: boolean; matched: number; wins: number }>;
  conflicts: Array<{ slot: DecisionSlot; ruleNames: string[]; count: number; sample: PersonSample[] }>;
  /** Grupos (área · time · nível) que só a regra geral pega: candidatos a regra nova. */
  groupsOnlyGeneral: Array<{ area: string; team: string; level: CollaboratorLevelEnum; count: number }>;
  /** De onde saiu a frase de cada pessoa. */
  phraseOrigins: Record<PhraseOriginKind, number>;
  /** Perfis de frase: quantos casam e de quantos decidem a frase. */
  phraseProfiles: Array<{ id: string; name: string; priority: number; active: boolean; matched: number; wins: number }>;
}

export interface PhraseProfileSimulation {
  matched: number;
  wins: number;
  overridden: number;
  sample: Array<PersonSample & { phraseBefore: string }>;
}

/** Regra que decidiu uma parte da assinatura. */
export interface RuleRef {
  ruleId: string;
  ruleName: string;
  priority: number;
}

/** Parte que a regra do rascunho define, mas que outra regra decide em parte das pessoas que ela pega. */
export interface RuleSlotLoss {
  slot: DecisionSlot;
  /** Pessoas (das que a regra pega) em que outra regra decide esta parte. */
  people: number;
  /** Quem vence, com quantas pessoas cada; mais pessoas primeiro. */
  winners: Array<RuleRef & { people: number }>;
}

/** Assinatura de uma pessoa como ficaria com a regra do rascunho (prévia no editor de regra). */
export interface RulePreview {
  collaboratorId: string;
  name: string;
  team: string;
  title: string;
  status: SignatureStatusEnum;
  templateId: string;
  templateName: string;
  html: string;
  /** Mesmo HTML, com cada variável marcada (`data-sig-var`) para a tela mostrar onde ela fica. */
  annotatedHtml: string;
  /** O modelo com o nome de cada variável no lugar ({{cargo}}), blocos abertos, marcado igual. */
  mapHtml: string;
  /** Variáveis do modelo, na ordem em que aparecem. */
  variables: string[];
  /** Valor final de cada variável do modelo para esta pessoa. */
  values: Record<string, string>;
  htmlLength: number;
  gmailLimit: number;
  /** A regra do rascunho pega esta pessoa. */
  matched: boolean;
  /** A assinatura muda em relação à de hoje (com as regras salvas). */
  changed: boolean;
  /** Partes da assinatura desta pessoa que a regra do rascunho decide. */
  decidedHere: DecisionSlot[];
  /** Quem decide cada parte desta pessoa ('template', `var:cargo`). Fora daqui = nenhuma regra (padrão do campo). */
  decidedBy: Record<string, RuleRef>;
  /** Partes que a regra do rascunho define, mas que para esta pessoa outra regra decide. */
  lostHere: Array<{ slot: DecisionSlot; winner: RuleRef }>;
}

export interface RuleSimulation {
  matched: number;
  wins: number;
  /** Partes que a regra define e perde (para prioridade maior ou empate) em alguma das pessoas que ela pega. */
  losses: RuleSlotLoss[];
  sample: PersonSample[];
  before: Record<SignatureStatusEnum, number>;
  after: Record<SignatureStatusEnum, number>;
  preview: RulePreview | null;
}
