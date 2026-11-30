import { Collaborator } from '../directory/types/collaborator.js';
import { SignatureRule } from '../signature-rules/types/signature-rule.types.js';
import { CoverageReport, PersonSample, RuleRef, RuleSlotLoss } from './types/coverage-report.types.js';
import { SignatureEngineService } from './signature-engine.service.js';
import { DecisionSlot, SignatureEvaluation, SlotDecision } from './types/signature-evaluation.types.js';
import { SignatureIssueCodeEnum } from './types/signature-issue-code.enum.js';
import { SignatureStatusEnum } from './types/signature-status.enum.js';

const SAMPLE_SIZE = 8;

/** Junta as avaliações individuais no relatório de cobertura (quem cada regra pega, pendências, conflitos). */
export class CoverageReportBuilder {
  static emptyStatusCount(): Record<SignatureStatusEnum, number> {
    return Object.fromEntries(Object.values(SignatureStatusEnum).map((s) => [s, 0])) as Record<SignatureStatusEnum, number>;
  }

  static countByStatus(evaluations: SignatureEvaluation[]): Record<SignatureStatusEnum, number> {
    const count = CoverageReportBuilder.emptyStatusCount();
    evaluations.forEach((e) => count[e.status]++);
    return count;
  }

  static sample(person: Collaborator): PersonSample {
    return { id: person.id, name: person.name, team: person.team, level: person.level };
  }

  /**
   * Partes que a regra define mas outra regra decide (prioridade maior ou empate), entre as avaliações das pessoas
   * que ela pega. Regra desligada não disputa nada: lista vazia.
   */
  static lossesOf(rule: SignatureRule, evaluations: SignatureEvaluation[]): RuleSlotLoss[] {
    if (!rule.active) return [];
    const bySlot = new Map<DecisionSlot, Map<string, RuleRef & { people: number }>>();
    for (const evaluation of evaluations) {
      for (const { slot, decision } of SignatureEngineService.slotsLostBy(evaluation.decisions, rule)) {
        const winners = bySlot.get(slot) ?? new Map<string, RuleRef & { people: number }>();
        const winner = winners.get(decision.ruleId) ?? { ...CoverageReportBuilder.refOf(decision), people: 0 };
        winner.people++;
        winners.set(decision.ruleId, winner);
        bySlot.set(slot, winners);
      }
    }
    return [...bySlot].map(([slot, winners]) => {
      const list = [...winners.values()].sort((a, b) => b.people - a.people || b.priority - a.priority);
      return { slot, people: list.reduce((sum, w) => sum + w.people, 0), winners: list };
    });
  }

  static refOf(decision: SlotDecision<unknown>): RuleRef {
    return { ruleId: decision.ruleId, ruleName: decision.ruleName, priority: decision.priority };
  }

  /** Quantas pessoas têm o modelo ou pelo menos uma variável decidida por esta regra. */
  static winsOf(ruleId: string, evaluations: SignatureEvaluation[]): number {
    return evaluations.filter((e) => SignatureEngineService.slotsDecidedBy(e.decisions, ruleId).length > 0).length;
  }

  static build(collaborators: Collaborator[], evaluations: SignatureEvaluation[], rules: SignatureRule[]): CoverageReport {
    const byId = new Map(collaborators.map((c) => [c.id, c]));
    const byTemplate = new Map<string | null, number>();
    const issues = new Map<SignatureIssueCodeEnum, CoverageReport['issues'][number]>();
    const conflicts = new Map<string, CoverageReport['conflicts'][number]>();
    const onlyGeneral = new Map<string, CoverageReport['groupsOnlyGeneral'][number]>();
    let onlyGeneralRules = 0;

    for (const evaluation of evaluations) {
      const person = byId.get(evaluation.collaboratorId);
      if (!person) continue;
      const templateId = evaluation.decisions.template?.value ?? null;
      byTemplate.set(templateId, (byTemplate.get(templateId) ?? 0) + 1);

      for (const issue of evaluation.issues) {
        const entry = issues.get(issue.code) ?? { code: issue.code, severity: issue.severity, count: 0, sample: [] };
        entry.count++;
        if (entry.sample.length < SAMPLE_SIZE) entry.sample.push(CoverageReportBuilder.sample(person));
        issues.set(issue.code, entry);
      }

      for (const conflict of evaluation.conflicts) {
        const key = `${conflict.slot}|${conflict.ruleNames.join('|')}`;
        const entry = conflicts.get(key) ?? { slot: conflict.slot, ruleNames: conflict.ruleNames, count: 0, sample: [] };
        entry.count++;
        if (entry.sample.length < SAMPLE_SIZE) entry.sample.push(CoverageReportBuilder.sample(person));
        conflicts.set(key, entry);
      }

      if (evaluation.matchedRules.length && evaluation.matchedRules.every((r) => r.general)) {
        onlyGeneralRules++;
        const key = `${person.area}|${person.team}|${person.level}`;
        const entry = onlyGeneral.get(key) ?? { area: person.area, team: person.team, level: person.level, count: 0 };
        entry.count++;
        onlyGeneral.set(key, entry);
      }
    }

    return {
      generatedAt: new Date().toISOString(),
      totalCollaborators: collaborators.length,
      byStatus: CoverageReportBuilder.countByStatus(evaluations),
      byTemplate: [...byTemplate.entries()].map(([templateId, count]) => ({ templateId, count })).sort((a, b) => b.count - a.count),
      onlyGeneralRules,
      issues: [...issues.values()].sort((a, b) => b.count - a.count),
      rules: rules.map((rule) => ({
        id: rule.id,
        name: rule.name,
        priority: rule.priority,
        active: rule.active,
        matched: evaluations.filter((e) => e.matchedRules.some((m) => m.id === rule.id)).length,
        wins: CoverageReportBuilder.winsOf(rule.id, evaluations),
      })),
      conflicts: [...conflicts.values()].sort((a, b) => b.count - a.count),
      groupsOnlyGeneral: [...onlyGeneral.values()].sort((a, b) => b.count - a.count).slice(0, 40),
      phraseOrigins: evaluations.reduce((acc, e) => ((acc[e.phraseOrigin.kind] += 1), acc), {
        PROFILE: 0,
        TEAM: 0,
        DEFAULT: 0,
        FIXED: 0,
        NONE: 0,
      } as CoverageReport['phraseOrigins']),
      phraseProfiles: [],
    };
  }
}
