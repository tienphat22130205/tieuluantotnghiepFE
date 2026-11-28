import { FiAlertTriangle, FiCheckCircle, FiShield } from 'react-icons/fi'
import { formatScorePercent } from '../constants/moderationReasons'

/**
 * Shared badge displaying AI moderation status (Flagged, Verified Safe, or Safe).
 */
const AiModerationBadge = ({ aiModeration, t }) => {
  const decision = aiModeration?.decision || 'APPROVED'
  const scorePercent = formatScorePercent(aiModeration?.safetyScore ?? 1)
  const firstReason = aiModeration?.reasons?.[0] || ''

  if (decision === 'FLAGGED_FOR_REVIEW') {
    return (
      <div className="flex flex-col gap-1 min-w-[140px]">
        <span className="inline-flex w-fit items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
          <FiAlertTriangle className="h-3.5 w-3.5 shrink-0" />
          {`${t('admin.aiFlagged') || 'AI gắn cờ'} (${scorePercent}%)`}
        </span>
        {firstReason && (
          <span
            className="line-clamp-1 max-w-[190px] text-[11px] text-amber-700 dark:text-amber-400"
            title={firstReason}
          >
            {firstReason}
          </span>
        )}
      </div>
    )
  }

  if (aiModeration?.reviewedByModerator) {
    return (
      <span className="inline-flex w-fit items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
        <FiShield className="h-3.5 w-3.5 shrink-0" />
        {t('admin.aiReviewedSafe') || 'Đã duyệt an toàn'}
      </span>
    )
  }

  return (
    <span className="inline-flex w-fit items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
      <FiCheckCircle className="h-3.5 w-3.5 shrink-0" />
      {`${t('admin.aiApproved') || 'An toàn'} (${scorePercent}%)`}
    </span>
  )
}

export default AiModerationBadge
