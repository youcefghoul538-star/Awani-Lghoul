import type { Product } from '../types'

// Match the product's use or type across the catalogue's three languages.
// Keep families narrow so broad categories such as kitchen do not mix products.
const families: string[][] = [
  ['علب حفظ', 'علبة حفظ', 'حاويات حفظ', 'حفظ الطعام', 'boite alimentaire', 'boites alimentaires', 'food storage', 'airtight container'],
  ['منظم ثلاجة', 'منظم الثلاجة', 'منظمات الثلاجة', 'organiseur frigo', 'rangement frigo', 'fridge organizer'],
  ['فواصل الادراج', 'فاصل ادراج', 'separateur tiroir', 'separateurs de tiroir', 'drawer divider'],
  ['كؤوس شاي', 'كاس شاي', 'verres a the', 'tea glasses', 'tea glass'],
  ['فناجين قهوة', 'فنجان قهوة', 'tasses a cafe', 'tasse a cafe', 'coffee cups'],
  ['صحون', 'صحن', 'اطباق', 'طبق', 'assiettes', 'assiette', 'dinner plates'],
  ['زلايف', 'سلطانيات', 'سلطانية', 'bols', 'saladiers', 'bowls'],
  ['ملاعق', 'ملعقة', 'cuilleres', 'cuilleres', 'spoons'],
  ['شوك', 'فورشيط', 'fourchettes', 'forks'],
  ['طقم أدوات مائدة', 'اطقم ادوات المائدة', 'couverts', 'cutlery set'],
  ['كسكاس', 'couscoussier', 'couscoussiere'],
  ['طاجين', 'طواجن', 'tajine', 'tagine'],
  ['قدور', 'قدر ستانلس', 'casseroles', 'marmites', 'cooking pots'],
  ['مقالي', 'مقلاة', 'poeles', 'poele', 'frying pan'],
  ['صواني تقديم', 'صينية تقديم', 'plateaux de service', 'serving trays'],
  ['مقص المطبخ', 'مقص مطبخ', 'ciseaux de cuisine', 'kitchen scissors'],
  ['مقطع الخضار', 'قطاعة خضار', 'coupe legumes', 'vegetable chopper'],
  ['منظم احذية', 'منظم الاحذية', 'rangement chaussures', 'shoe rack'],
  ['موزع صابون', 'موزع الصابون', 'distributeur savon', 'soap dispenser'],
  ['سلال مهملات', 'سلة مهملات', 'poubelles', 'trash bin'],
  ['رف تجفيف', 'مجفف صحون', 'egouttoir', 'dish rack'],
]

function normalize(value: string): string {
  return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ـ/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

function words(product: Product): string[] {
  return [product.name.ar, product.name.fr, product.name.en].filter((s): s is string => !!s).map(normalize)
}

function familyIds(names: string[]): number[] {
  // Prefer the most specific phrase, e.g. coffee cups over generic plates.
  const matches = families.flatMap((phrases, id) => phrases.map(normalize)
    .filter((phrase) => names.some((name) => (' ' + name + ' ').includes(' ' + phrase + ' ')))
    .map((phrase) => ({ id, length: phrase.length })))
  const max = Math.max(0, ...matches.map((m) => m.length))
  return [...new Set(matches.filter((m) => m.length === max).map((m) => m.id))]
}

const ignored = new Set(['avec', 'pour', 'des', 'les', 'une', 'the', 'and', 'set', 'sur', 'من', 'مع', 'على', 'طقم', 'اطقم'])

export function relatedProducts(product: Product, products: Product[], limit = 5): Product[] {
  const names = words(product)
  const ids = familyIds(names)
  const tokens = new Set(names.flatMap((n) => n.split(' ')).filter((w) => w.length > 2 && !ignored.has(w)))
  return products.filter((p) => p.active && p.id !== product.id).map((p) => {
    const other = words(p)
    const sameFamily = familyIds(other).some((id) => ids.includes(id))
    const otherTokens = new Set(other.flatMap((n) => n.split(' ')).filter((w) => w.length > 2 && !ignored.has(w)))
    const overlap = [...tokens].filter((w) => otherTokens.has(w)).length
    const sameCategory = p.categoryId === product.categoryId
    return { p, sameFamily, overlap, sameCategory }
  })
    .filter((r) => r.sameFamily || (r.sameCategory && r.overlap >= 2))
    .sort((a, b) => Number(b.sameFamily) - Number(a.sameFamily)
      || Number(b.sameCategory) - Number(a.sameCategory)
      || b.overlap - a.overlap
      || Number(b.p.stock > 0) - Number(a.p.stock > 0)
      || a.p.id.localeCompare(b.p.id))
    .slice(0, Math.max(0, limit)).map((r) => r.p)
}
