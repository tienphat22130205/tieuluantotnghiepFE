import { useState } from 'react'
import { usePreferences } from '@/context/PreferencesContext'
import {
  CUSTOM_REASON_VALUE,
  POST_MODERATION_REASON_KEYS,
} from '../constants/moderationReasons'

/**
 * Shared dropdown + optional custom input for moderation deletion/ban reasons,
 * resolving all options from the i18n locale dictionary.
 */
const ModerationReasonSelector = ({
  value = '',
  onChange,
  reasonKeys = POST_MODERATION_REASON_KEYS,
  disabled = false,
  selectLabel,
  customPlaceholder,
}) => {
  const { t } = usePreferences()
  const [isCustomMode, setIsCustomMode] = useState(false)

  const optionLabels = reasonKeys.map((key) => ({
    key,
    text: t(key),
  }))

  const matchesPreset = optionLabels.some((opt) => opt.text === value)
  const effectiveCustomMode = isCustomMode || (Boolean(value) && !matchesPreset)
  const selectValue = effectiveCustomMode
    ? CUSTOM_REASON_VALUE
    : (matchesPreset ? value : '')

  const handleSelectChange = (event) => {
    const next = event.target.value
    if (next === CUSTOM_REASON_VALUE) {
      setIsCustomMode(true)
      if (matchesPreset) {
        onChange('')
      }
      return
    }

    setIsCustomMode(false)
    onChange(next)
  }

  return (
    <div className="flex flex-col gap-1.5 min-w-[215px]">
      <select
        value={selectValue}
        onChange={handleSelectChange}
        disabled={disabled}
        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
      >
        <option value="">
          {selectLabel || t('admin.selectDeleteReason')}
        </option>
        {optionLabels.map((opt) => (
          <option key={opt.key} value={opt.text}>
            {opt.text}
          </option>
        ))}
        <option value={CUSTOM_REASON_VALUE}>
          {t('admin.customReasonOption')}
        </option>
      </select>

      {effectiveCustomMode && (
        <input
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          autoFocus
          placeholder={customPlaceholder || t('admin.enterCustomReason')}
          className="w-full rounded-lg border border-blue-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-blue-800 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-500"
        />
      )}
    </div>
  )
}

export default ModerationReasonSelector
