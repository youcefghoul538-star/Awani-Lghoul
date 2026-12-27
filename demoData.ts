import type { DistributionPoint, PointStatus } from './model'

/**
 * DEMONSTRATION ONLY. These businesses do not exist. Nothing here is read from or written to Supabase.
 * Coordinates are real commune positions (GeoAlgeria dataset, MIT code / see its data licence), so the
 * markers are geographically meaningful without pointing at any real shop.
 */
// [wilaya code, commune, latitude, longitude, status, type, days since "creation"]
const ROWS: [number, string, number, number, PointStatus, string, number][] = [
  [16, "Alger Centre", 36.77634, 3.05821, 'active', 'reseller', 210],
  [16, "Bab Ezzouar", 36.72063, 3.1853, 'active', 'retailer', 12],
  [16, "Rouiba", 36.72591, 3.28079, 'prospect', 'reseller', 5],
  [9, "Blida", 36.47004, 2.8319, 'active', 'retailer', 160],
  [9, "Boufarik", 36.57413, 2.91083, 'inactive', 'retailer', 300],
  [35, "Boumerdes", 36.766, 3.477, 'prospect', 'horeca', 20],
  [42, "Kolea", 36.6389, 2.768, 'active', 'retailer', 95],
  [19, "Setif", 36.19112, 5.41509, 'active', 'reseller', 260],
  [19, "El Eulma", 36.15645, 5.69016, 'active', 'reseller', 180],
  [19, "Ain Oulmene", 35.91667, 5.29604, 'prospect', 'retailer', 9],
  [34, "Bordj Bou Arreridj", 36.07042, 4.76667, 'active', 'reseller', 130],
  [6, "Bejaia", 36.75089, 5.05673, 'active', 'retailer', 75],
  [15, "Tizi-Ouzou", 36.73333, 4.05, 'inactive', 'retailer', 320],
  [25, "Constantine", 36.36416, 6.60843, 'active', 'reseller', 240],
  [43, "Mila", 36.4503, 6.2644, 'prospect', 'retailer', 27],
  [5, "Batna", 35.55597, 6.17414, 'active', 'retailer', 140],
  [23, "Annaba", 36.9, 7.7667, 'active', 'horeca', 66],
  [21, "Skikda", 36.87617, 6.9, 'prospect', 'institution', 44],
  [31, "Oran", 35.70833, -0.6331, 'active', 'reseller', 200],
  [31, "Es Senia", 35.6478, -0.62418, 'active', 'retailer', 18],
  [13, "Tlemcen", 34.88278, -1.31667, 'active', 'retailer', 150],
  [22, "Sidi Bel-Abbes", 35.20222, -0.62989, 'inactive', 'other', 280],
  [27, "Mostaganem", 35.92466, 0.09, 'prospect', 'retailer', 15],
  [2, "Chlef", 36.1647, 1.3317, 'active', 'retailer', 88],
  [14, "Tiaret", 35.3667, 1.3167, 'prospect', 'reseller', 33],
  [17, "Djelfa", 34.67279, 3.25, 'active', 'reseller', 101],
  [68, "Bou Saada", 35.21917, 4.17402, 'prospect', 'retailer', 3],
  [7, "Biskra", 34.85088, 5.72907, 'active', 'reseller', 120],
  [39, "El-Oued", 33.36111, 6.86056, 'prospect', 'reseller', 26],
  [30, "Ouargla", 31.95, 5.3167, 'active', 'retailer', 90],
  [47, "Ghardaia", 32.4833, 3.6667, 'active', 'retailer', 55],
  [8, "Bechar", 31.61667, -2.21667, 'prospect', 'other', 40],
  [1, "Adrar", 27.87429, -0.29722, 'inactive', 'retailer', 230],
  [11, "Tamanrasset", 22.78882, 5.52278, 'prospect', 'retailer', 11],
]

export function demoPoints(now = Date.now()): DistributionPoint[] {
  return ROWS.map(([code, commune, latitude, longitude, status, type, age], i) => {
    const n = String(i + 1).padStart(2, '0')
    return {
      id: `demo-${n}`,
      name: `DÉMO · Point ${n} (${commune})`,
      ownerName: 'Gérant fictif',
      phone: '',
      wilayaCode: String(code).padStart(2, '0'),
      declaredWilayaCode: String(code).padStart(2, '0'),
      address: `Commune de ${commune} (adresse fictive)`,
      latitude,
      longitude,
      status,
      type,
      createdAt: new Date(now - age * 86_400_000).toISOString(),
      demo: true,
    }
  })
}
