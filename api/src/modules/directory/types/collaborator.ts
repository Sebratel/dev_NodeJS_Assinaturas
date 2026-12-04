import { CollaboratorLevelEnum } from './collaborator-level.enum.js';

/** Registro bruto do diretório: atributo do AD → valor (string). Igual para LDAP e snapshot. */
export type RawDirectoryEntry = Record<string, string | null | undefined>;

/** Colaborador já traduzido para os campos que as regras usam. */
export interface Collaborator {
  id: string;
  login: string;
  /** Nome que vale no sistema e na assinatura: o editado, se houver; senão o do AD. */
  name: string;
  /** Nome de exibição como está no AD. */
  directoryName: string;
  email: string;
  title: string;
  department: string;
  area: string;
  team: string;
  level: CollaboratorLevelEnum;
  company: string;
  segment: string;
  corporateMobile: string;
  extension: string;
  /** Celular de {{celular_informado}}: o digitado no sistema, se houver; senão o celular do AD (vazio se não tiver). */
  informedMobile: string;
  /** O que foi digitado no sistema por cima do AD (false = segue o AD). */
  edited: CollaboratorEdits;
  /** 0800 lido do AD (General › Telephone number). */
  phone0800: string;
  state: string;
  office: string;
  createdAt: string | null;
  changedAt: string | null;
}

/** Limite do nome na assinatura. Acima disso a pessoa fica Pendente e nunca é gravada no Gmail. */
export const COLLABORATOR_NAME_MAX_LENGTH = 65;

export function isNameTooLong(name: string): boolean {
  return name.length > COLLABORATOR_NAME_MAX_LENGTH;
}

export interface CollaboratorEdits {
  name: boolean;
  informedMobile: boolean;
}

/** Valores digitados no sistema para uma pessoa; null = segue o AD. */
export interface CollaboratorOverride {
  name: string | null;
  informedMobile: string | null;
}

/** Campos do colaborador que podem vir de um atributo configurável do AD. */
export const SOURCE_FIELDS = [
  'name',
  'email',
  'title',
  'department',
  'company',
  'segment',
  'corporateMobile',
  'extension',
  'phone0800',
  'state',
  'office',
] as const;
export type SourceField = (typeof SOURCE_FIELDS)[number];

/** Campos que as condições das regras podem testar. */
export const RULE_FIELDS = ['area', 'team', 'level', 'title', 'company', 'segment', 'state', 'office'] as const;
export type RuleField = (typeof RULE_FIELDS)[number];
