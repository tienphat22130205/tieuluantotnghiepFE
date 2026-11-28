export const CUSTOM_REASON_VALUE = '__CUSTOM__'

export const POST_MODERATION_REASON_KEYS = [
  'admin.postModerationReasons.toxicHarassment',
  'admin.postModerationReasons.spamScam',
  'admin.postModerationReasons.misinformation',
  'admin.postModerationReasons.nsfwSensitive',
  'admin.postModerationReasons.violence',
  'admin.postModerationReasons.illegalGoods',
  'admin.postModerationReasons.copyrightPrivacy',
]

export const USER_BAN_REASON_KEYS = [
  'admin.userBanReasons.repeatedViolations',
  'admin.userBanReasons.severeHarassment',
  'admin.userBanReasons.spamScamAccount',
  'admin.userBanReasons.impersonation',
  'admin.userBanReasons.illegalActivity',
]

export const formatScorePercent = (score) => {
  const num = Number(score)
  if (!Number.isFinite(num)) return 100
  return Math.round(Math.min(Math.max(num, 0), 1) * 100)
}
