import { ApplicationStatusBadge } from '../../components/signature/ApplicationStatusBadge'
import type { LatestApplication } from '../../types/api'
import {
  formatDateTime,
  formatRelative,
  formatRequester,
} from '../../utils/format'

/** Coluna Status da lista: resultado da última gravação no Gmail, há quanto tempo e quem gravou. */
export function LastRecordingCell({
  application,
  loading,
}: {
  application: LatestApplication | undefined
  loading: boolean
}) {
  if (!application)
    return (
      <span className="text-xs text-on-surface-variant">
        {loading ? '…' : 'Nunca gravada'}
      </span>
    )
  const who = formatRequester(application.requestedBy)
  const details = [
    formatDateTime(application.createdAt),
    application.requestedBy,
    application.reason,
  ]
  return (
    <div title={details.filter(Boolean).join('\n')}>
      <ApplicationStatusBadge status={application.status} />
      <div className="mt-0.5 whitespace-nowrap text-xs text-on-surface-variant">
        {formatRelative(application.createdAt)}
        {who && ` · ${who}`}
      </div>
    </div>
  )
}
