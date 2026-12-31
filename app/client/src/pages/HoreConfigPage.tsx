import { PageHeader } from '@/components/page-header'
import { SettingsSections } from '@/components/settings-dialog'
import { useI18n } from '@/i18n'

// HoreConfig — settings gerais como página própria (idioma, tema, modelo,
// compressão...). Usa o mesmo corpo do SettingsDialog (SettingsSections),
// então a aba e o atalho dentro do app nunca divergem.
export default function HoreConfigPage() {
  const { t } = useI18n()
  return (
    <div>
      <PageHeader
        title={t('horeconfig.title')}
        description={t('horeconfig.description')}
      />
      <div className="flex flex-col overflow-hidden rounded-xl border">
        <SettingsSections />
      </div>
    </div>
  )
}
