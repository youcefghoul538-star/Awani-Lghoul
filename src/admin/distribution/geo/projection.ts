/**
 * Albers equal-area conic projection (spherical), centred on Algeria.
 * Equal-area keeps the relative size of the wilayas true; Web Mercator would inflate the north
 * by about 15 % compared with the far south.
 */
const RAD = Math.PI / 180
const PHI1 = 22 * RAD // standard parallels
const PHI2 = 34 * RAD
const PHI0 = 28 * RAD // origin
const LAM0 = 1.7 * RAD

const n = (Math.sin(PHI1) + Math.sin(PHI2)) / 2
const C = Math.cos(PHI1) ** 2 + 2 * n * Math.sin(PHI1)
const rho = (phi: number) => Math.sqrt(C - 2 * n * Math.sin(phi)) / n
const RHO0 = rho(PHI0)

/** Scene units per unit-sphere radian: the country ends up about 10 units wide. */
export const SCALE = 30

/** [east, north] in scene units. */
export function project(lon: number, lat: number): [number, number] {
  const r = rho(lat * RAD)
  const theta = n * (lon * RAD - LAM0)
  return [SCALE * r * Math.sin(theta), SCALE * (RHO0 - r * Math.cos(theta))]
}

/** Inverse of project(): scene [east, north] back to [longitude, latitude]. */
export function unproject(x: number, y: number): [number, number] {
  const px = x / SCALE
  const py = RHO0 - y / SCALE
  const r2 = px * px + py * py
  const theta = Math.atan2(px, py)
  return [(LAM0 + theta / n) / RAD, Math.asin((C - r2 * n * n) / (2 * n)) / RAD]
}

/** Scene units per metre on the ground (sphere of mean radius). */
export const UNITS_PER_METRE = SCALE / 6_371_008.8
