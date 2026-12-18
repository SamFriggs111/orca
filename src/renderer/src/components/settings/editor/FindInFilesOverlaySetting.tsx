import { GENERAL_SETTING_ANCHORS } from '../general/general-setting-anchors'
import { getGeneralEditorSettingKeywords } from './general-editor-search'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { useTranslate } from '@/i18n/use-translate'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'

export function FindInFilesOverlaySetting({
  settings,
  updateSettings
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}): React.JSX.Element {
  const t = useTranslate()
  const title = t('settings.general.findInFilesOverlayTitle', 'Find in Files overlay')
  const description = t(
    'settings.general.findInFilesOverlayDescription',
    'The search shortcut opens an overlay with a preview of each match. When off, it opens the sidebar search.'
  )
  const enabled = settings.findInFilesOverlay !== false
  return (
    <SearchableSetting
      id={GENERAL_SETTING_ANCHORS.findInFilesOverlay}
      title={title}
      description={description}
      keywords={getGeneralEditorSettingKeywords(GENERAL_SETTING_ANCHORS.findInFilesOverlay)}
    >
      <SettingsSwitchRow
        label={title}
        description={description}
        checked={enabled}
        onChange={() => updateSettings({ findInFilesOverlay: !enabled })}
      />
    </SearchableSetting>
  )
}
