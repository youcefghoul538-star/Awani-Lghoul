import { requireSupabase } from '../lib/supabase'
import type { Lang } from '../types'

export interface RemoteRetailOrderInput {
  customer: { fullName: string; phone: string; wilaya: string; address: string; notes?: string }
  lines: { kind: 'product' | 'bundle'; refId: string; qty: number }[]
  lang: Lang
}

export interface RemoteQuoteInput {
  business: { companyName: string; contactName: string; phone: string; email?: string; wilaya: string; businessType: string; address?: string; notes?: string }
  lines: { productId: string; qty: number }[]
  lang: Lang
}

export type RemoteErrorKey = 'err.remoteStock' | 'err.remoteMissing' | 'err.remoteRate' | 'err.remoteInvalid' | 'err.remoteNetwork' | 'err.remoteOther'

/** Carries a translation key so the storefront shows the message in the visitor's language. */
export class RemoteError extends Error {
  readonly key: RemoteErrorKey
  constructor(key: RemoteErrorKey, detail = '') {
    super(detail || key)
    this.name = 'RemoteError'
    this.key = key
  }
}

function toError(error: { message?: string; details?: string; hint?: string }): RemoteError {
  const raw = [error.message, error.details, error.hint].filter(Boolean).join(' — ')
  const key: RemoteErrorKey = /INSUFFICIENT_STOCK/i.test(raw)
    ? 'err.remoteStock'
    : /NOT_FOUND/i.test(raw)
      ? 'err.remoteMissing'
      : /RATE_LIMIT/i.test(raw)
        ? 'err.remoteRate'
        : /VALIDATION/i.test(raw)
          ? 'err.remoteInvalid'
          : /Failed to fetch|NetworkError|fetch failed/i.test(raw)
            ? 'err.remoteNetwork'
            : 'err.remoteOther'
  if (key === 'err.remoteOther') console.error('[order]', raw)
  return new RemoteError(key, raw)
}

export async function createRetailOrderRemote(input: RemoteRetailOrderInput): Promise<{ ref: string; receiptToken: string; total: number }> {
  const { data, error } = await requireSupabase().rpc('create_retail_order', {
    p_customer: input.customer,
    p_lines: input.lines,
    p_lang: input.lang,
  })
  if (error) throw toError(error)
  if (!data || typeof data.ref !== 'string' || typeof data.receipt_token !== 'string') {
    throw new RemoteError('err.remoteOther')
  }
  return { ref: data.ref, receiptToken: data.receipt_token, total: Number(data.total ?? 0) }
}

export async function submitQuoteRemote(input: RemoteQuoteInput): Promise<{ ref: string }> {
  const { data, error } = await requireSupabase().rpc('submit_quote_request', {
    p_business: input.business,
    p_lines: input.lines,
    p_lang: input.lang,
  })
  if (error) throw toError(error)
  if (!data || typeof data.ref !== 'string') throw new RemoteError('err.remoteOther')
  return { ref: data.ref }
}

export interface RemoteReceipt {
  ref: string
  status: string
  total: number
  lines: { name: string; qty: number; unitPrice: number }[]
}

/** Server-side receipt (needs the secret token returned at checkout). Returns null when it cannot be verified. */
export async function fetchOrderReceiptRemote(ref: string, token: string): Promise<RemoteReceipt | null> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null
  const { data, error } = await requireSupabase().rpc('order_receipt', { p_ref: ref, p_token: token })
  if (error || !data || typeof data.ref !== 'string' || !Array.isArray(data.lines)) return null
  return {
    ref: data.ref,
    status: String(data.status ?? ''),
    total: Number(data.total ?? 0),
    lines: data.lines.map((l: { name?: unknown; qty?: unknown; unit_price?: unknown }) => ({ name: String(l.name ?? ''), qty: Number(l.qty ?? 0), unitPrice: Number(l.unit_price ?? 0) })),
  }
}
