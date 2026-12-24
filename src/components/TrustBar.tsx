import { useI18n } from '../i18n'
import { IconChat, IconPackage, IconTag, IconTruck } from './Icons'
import type { TKey } from '../i18n/fr'

/** Reassurance strip. The product count is computed from the real catalogue (rounded DOWN to the ten), so it can never overstate it. */
export function TrustBar({ productCount }: { productCount: number }) {
  const { t } = useI18n()
  const n = Math.floor(productCount / 10) * 10
  const items: { icon: typeof IconTruck; title: TKey; text: string }[] = [
    { icon: IconTruck, title: 'trust.delivery.t', text: t('trust.delivery.d') },
    { icon: IconChat, title: 'trust.service.t', text: t('trust.service.d') },
    { icon: IconTag, title: 'trust.quality.t', text: t('trust.quality.d') },
    ...(n >= 10 ? [{ icon: IconPackage, title: 'trust.choice.t' as TKey, text: t('trust.choice.d', { n }) }] : []),
  ]
  return (
    <ul className="trust" aria-label="AWANI L'GHOUL">
      {items.map((i) => (
        <li key={i.title} className="trust__item">
          <span className="trust__icon" aria-hidden="true"><i.icon size={24} /></span>
          <span>
            <strong>{t(i.title)}</strong>
            <small>{i.text}</small>
          </span>
        </li>
      ))}
    </ul>
  )
}
