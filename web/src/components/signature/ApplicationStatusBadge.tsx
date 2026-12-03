import type { ApplicationStatus } from '../../types/api'
import { APPLICATION_STATUS_LABELS } from '../../utils/labels'
import { Badge, type BadgeTone } from '../ui/Badge'

const TONES: Record<ApplicationStatus, BadgeTone> = {
  APPLIED: 'success',
  UNCHANGED: 'neutral',
  SKIPPED: 'warning',
  FAILED: 'danger',
  RESTORED: 'info',
}

/** Resultado de uma gravação no Gmail (Gravada, Falhou, Desfeita…). */
export function ApplicationStatusBadge({
  status,
}: {
  status: ApplicationStatus
}) {
  return <Badge tone={TONES[status]}>{APPLICATION_STATUS_LABELS[status]}</Badge>
}
