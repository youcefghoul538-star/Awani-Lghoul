import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { modeStore, type Mode } from '../state/cart'
import type { Product } from '../types'
import { ProductImage } from './ProductBits'

export const scrollToCatalog = () => document.getElementById('catalog')?.scrollIntoView({ block: 'start' })

/** Opening block. Imagery = the shop's OWN product photos only; without photos it is purely typographic. */
export function Hero({ products, mode }: { products: Product[]; mode: Mode }) {
  const { t, L } = useI18n()
  const shots = [...products]
    .filter((p) => p.image && p.stock > 0)
    .sort((a, b) => Number(!!b.featured) - Number(!!a.featured))
    .slice(0, 3)
  const wholesale = mode === 'wholesale'

  return (
    <section className={`hero${shots.length ? ' hero--media' : ''}`} aria-labelledby="h-hero">
      <div className="hero__text">
        <h1 id="h-hero">{t('hero.title')}</h1>
        <p>{t(wholesale ? 'hero.textWs' : 'hero.text')}</p>
        <div className="hero__cta">
          <button type="button" className="btn btn--primary btn--lg" onClick={scrollToCatalog}>
            {t(wholesale ? 'hero.ctaWs' : 'hero.cta')}
          </button>
          {wholesale ? (
            <Link to="/devis" className="btn btn--ghost btn--lg">
              {t('hero.myQuote')}
            </Link>
          ) : (
            <button
              type="button"
              className="btn btn--ghost btn--lg"
              onClick={() => {
                modeStore.set('wholesale')
                scrollToCatalog()
              }}
            >
              {t('hero.wholesale')}
            </button>
          )}
        </div>
      </div>
      {shots.length > 0 && (
        <ul className={`hero__media hero__media--${shots.length}`}>
          {shots.map((p) => (
            <li key={p.id}>
              <Link to={`/produit/${p.id}`}>
                <ProductImage product={p} eager />
                <span>{L(p.name)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
