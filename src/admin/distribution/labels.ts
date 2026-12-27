import { TYPE_LABEL } from '../pages/RemoteQuotes'
import { STATUS } from '../pages/RemoteTraders'
import { NO_TYPE, type PointStatus } from './model'

/** Same wording as the « Commerçants » and « Demandes de devis » pages. */
export const STATUS_LABEL: Record<PointStatus, string> = STATUS
export const TYPE_OPTIONS: Record<string, string> = { ...TYPE_LABEL, [NO_TYPE]: 'Non classé' }
export const typeLabel = (type: string) => (type ? (TYPE_LABEL[type] ?? type) : 'Non classé')

/** Official commercial registry portal (CNRC). A manual search link only: no data is exchanged with it. */
export const REGISTRY_URL = 'https://sidjilcom.cnrc.dz/'
