export enum SignatureIssueCodeEnum {
  NO_RULE = 'NO_RULE',
  RULE_CONFLICT = 'RULE_CONFLICT',
  MISSING_CORPORATE_MOBILE = 'MISSING_CORPORATE_MOBILE',
  MISSING_INFORMED_MOBILE = 'MISSING_INFORMED_MOBILE',
  MISSING_EXTENSION = 'MISSING_EXTENSION',
  MISSING_PHONE_0800 = 'MISSING_PHONE_0800',
  INVALID_PHONE_0800 = 'INVALID_PHONE_0800',
  /** Nome acima de 65 caracteres: Pendente, e a gravação no Gmail recusa mesmo com "incluir pendentes". */
  NAME_TOO_LONG = 'NAME_TOO_LONG',
  /** Assinatura montada acima de 10.000 caracteres de HTML: Pendente, e a gravação recusa sempre. */
  GMAIL_LIMIT_EXCEEDED = 'GMAIL_LIMIT_EXCEEDED',
  ONLY_GENERAL_RULES = 'ONLY_GENERAL_RULES',
  DEFAULT_PHRASE = 'DEFAULT_PHRASE',
}
