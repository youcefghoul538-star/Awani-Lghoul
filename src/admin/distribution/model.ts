import type { AdminTrader } from '../remote/repo'
import { phoneKey } from '../remote/repo'
import type { Quote } from '../../types'
import { regionCode, wilayaAt, type Division } from './geo/geometry'

/** Same three statuses as the wholesale contacts (traders.status). */
export type PointStatus = AdminTrader['status']

export interface DistributionPoint {
  id: string
  name: string
  ownerName: string
  phone: string
  /** Official wilaya (01–69) that geographically contains the coordinates. */
  wilayaCode: string
  /** Wilaya written on the contact record (may differ, e.g. a record not yet moved to a 2026 wilaya). */
  declaredWilayaCode: string
  address: string
  latitude: number
  longitude: number
  status: PointStatus
  /** Business type from the quote request form (retailer, reseller…), or '' when unknown. */
  type: string
  createdAt: string
  /** Set for real contacts: id of the existing « Commerçants » record. */
  traderId?: string
  demo?: boolean
}

export interface Coords {
  latitude: number
  longitude: number
}

/** A real wholesale contact, located or not. */
export interface Contact {
  trader: AdminTrader
  declaredWilayaCode: string
  address: string
  type: string
  point: DistributionPoint | null
}

/** "19 - Sétif" → "19" */
export const codeOfWilaya = (value: string): string => /^\s*(\d{1,2})/.exec(value)?.[1].padStart(2, '0') ?? ''

/** Joins traders with their latest quote request (same phone) and the coordinates saved on this device. */
export function buildContacts(traders: AdminTrader[], quotes: Quote[], coords: Record<string, Coords>): Contact[] {
  const newest = [...quotes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const byPhone = new Map<string, { address?: string; type?: string }>()
  for (const q of newest) {
    const k = phoneKey(q.business.phone)
    if (!k) continue
    const cur = byPhone.get(k) ?? {}
    cur.address ||= q.business.address
    cur.type ||= q.business.businessType
    byPhone.set(k, cur)
  }
  return traders.map((trader) => {
    const extra = byPhone.get(phoneKey(trader.phone))
    const declaredWilayaCode = codeOfWilaya(trader.wilaya)
    const c = coords[trader.id]
    const address = extra?.address ?? ''
    const type = extra?.type ?? ''
    const point: DistributionPoint | null = c
      ? {
          id: trader.id,
          traderId: trader.id,
          name: trader.businessName,
          ownerName: trader.contactName,
          phone: trader.phone,
          wilayaCode: wilayaAt(c.longitude, c.latitude) ?? declaredWilayaCode,
          declaredWilayaCode,
          address,
          latitude: c.latitude,
          longitude: c.longitude,
          status: trader.status,
          type,
          createdAt: trader.createdAt,
        }
      : null
    return { trader, declaredWilayaCode, address, type, point }
  })
}

export interface Filters {
  wilaya: string
  status: PointStatus | ''
  type: string
}
export const NO_TYPE = 'none'

export function filterPoints(points: DistributionPoint[], f: Filters, division: Division): DistributionPoint[] {
  return points.filter(
    (p) =>
      (!f.wilaya || regionCode(p.wilayaCode, division) === f.wilaya) &&
      (!f.status || p.status === f.status) &&
      (!f.type || (p.type || NO_TYPE) === f.type),
  )
}

export interface Kpis {
  distributors: number
  contacts: number
  coveredWilayas: number
  activePoints: number
  newLocations: number
}

const NEW_WINDOW_MS = 30 * 86_400_000

/** « Distributor » = wholesale contact marked « Client actif ». */
export function computeKpis(
  records: { status: PointStatus; wilayaCode: string; createdAt: string }[],
  points: DistributionPoint[],
  division: Division,
  now = Date.now(),
): Kpis {
  const active = records.filter((r) => r.status === 'active')
  return {
    distributors: active.length,
    contacts: records.length,
    coveredWilayas: new Set(active.filter((r) => r.wilayaCode).map((r) => regionCode(r.wilayaCode, division))).size,
    activePoints: points.filter((p) => p.status === 'active').length,
    // new contact records, whether or not they have been located yet
    newLocations: records.filter((r) => now - Date.parse(r.createdAt) <= NEW_WINDOW_MS).length,
  }
}

/** Accepts "36.19, 5.41" as copied from a map application. Latitude first. */
export function parseCoords(text: string): Coords | null {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text)
  if (!m) return null
  return { latitude: Number(m[1]), longitude: Number(m[2]) }
}
