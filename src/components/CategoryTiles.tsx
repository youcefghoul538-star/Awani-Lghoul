import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import type { Category, Product } from '../types'
import { ProductImage } from './ProductBits'

/** Visual entry to each category, illustrated by a real photo from that category when one exists. */
export function CategoryTiles({ categories, products }: { categories: Category[]; products: Product[] }) {
  const { t, L } = useI18n()
  const tiles = categories
    .map((c) => {
      const items = products.filter((p) => p.categoryId === c.id)
      return { c, count: items.length, photo: items.find((p) => p.image) }
    })
    .filter((x) => x.count > 0)
  if (tiles.length < 2) return null
  return (
    <section className="section" aria-labelledby="h-cats">
      <div className="section__head">
        <h2 id="h-cats">{t('nav.categories')}</h2>
      </div>
      <ul className="ctiles">
        {tiles.map(({ c, count, photo }) => (
          <li key={c.id}>
            <Link to={`/?cat=${c.id}`} className={photo ? 'ctile ctile--photo' : 'ctile'}>
              {photo && <ProductImage product={photo} />}
              <span className="ctile__text">
                <strong>{L(c.name)}</strong>
                <small>{t('home.count', { n: count })}</small>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
