import type {
  CollaboratorFacets,
  CollaboratorListItem,
  CollaboratorSignature,
  Level,
  SignatureStatus,
} from '../types/api'
import { httpClient, unwrap, unwrapPage } from './api-client'

/** Campo ausente = não mexe; null = volta a seguir o AD; texto = vale o digitado. */
export interface CollaboratorOverrides {
  name?: string | null
  informedMobile?: string | null
}

export interface CollaboratorFilters {
  search?: string
  area?: string
  team?: string
  level?: Level | ''
  status?: SignatureStatus | ''
  page: number
  pageSize: number
}

/** Tira filtros vazios para não mandar `area=` na URL. */
function cleanParams(filters: CollaboratorFilters) {
  return Object.fromEntries(
    Object.entries(filters).filter(([, v]) => v !== '' && v !== undefined)
  )
}

export const collaboratorService = {
  list: (filters: CollaboratorFilters) =>
    unwrapPage<CollaboratorListItem>(
      httpClient.get('/v1/collaborators', { params: cleanParams(filters) })
    ),
  facets: () =>
    unwrap<CollaboratorFacets>(httpClient.get('/v1/collaborators/facets')),
  getSignature: (id: string) =>
    unwrap<CollaboratorSignature>(
      httpClient.get(`/v1/collaborators/${encodeURIComponent(id)}`)
    ),
  updateOverrides: (id: string, overrides: CollaboratorOverrides) =>
    unwrap<CollaboratorSignature>(
      httpClient.patch(
        `/v1/collaborators/${encodeURIComponent(id)}/overrides`,
        overrides
      )
    ),
}
