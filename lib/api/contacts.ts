import { request, type UUID } from './shared'

/** A payee saved for a merchant on the server (replaces the `aframp_contacts` localStorage list). */
export interface SavedContact {
  id: UUID
  merchant_id: UUID
  name: string
  address: string
  /** When the payee address was last changed, so the UI can flag a swapped address. */
  address_changed_at: string
  created_at: string
  updated_at: string
}

export interface SavedContactInput {
  name: string
  address: string
}

export function listSavedContacts(token: string, signal?: AbortSignal): Promise<SavedContact[]> {
  return request<SavedContact[]>('/contacts', { token, signal })
}

export function createSavedContact(token: string, input: SavedContactInput): Promise<SavedContact> {
  return request<SavedContact>('/contacts', { method: 'POST', token, body: input })
}

export function updateSavedContact(
  token: string,
  id: UUID,
  input: Partial<SavedContactInput>
): Promise<SavedContact> {
  return request<SavedContact>(`/contacts/${id}`, { method: 'PUT', token, body: input })
}

export function deleteSavedContact(token: string, id: UUID): Promise<void> {
  return request<void>(`/contacts/${id}`, { method: 'DELETE', token })
}

/** Legacy localStorage key that held the merchant's contacts before the API migration. */
export const LEGACY_CONTACTS_STORAGE_KEY = 'aframp_contacts'

/**
 * Reads and validates the legacy localStorage contacts list.
 * Returns an empty array when unavailable, unparseable, or containing no valid entries.
 */
export function readLegacyLocalContacts(): SavedContactInput[] {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return []
  }

  let raw: string | null
  try {
    raw = window.localStorage.getItem(LEGACY_CONTACTS_STORAGE_KEY)
  } catch {
    return []
  }

  if (!raw) return []

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }

  if (!Array.isArray(parsed)) return []

  const contacts: SavedContactInput[] = []
  for (const entry of parsed) {
    if (typeof entry !== 'object' || entry === null) continue
    const { name, address } = entry as { name?: unknown; address?: unknown }
    if (typeof name !== 'string' || typeof address !== 'string') continue
    const trimmedName = name.trim()
    const trimmedAddress = address.trim()
    if (!trimmedName || !trimmedAddress) continue
    contacts.push({ name: trimmedName, address: trimmedAddress })
  }

  return contacts
}

/**
 * Uploads any legacy local contacts that are not already present on the server.
 * Does not clear localStorage; callers should clear it only when this resolves to `true`.
 */
export async function migrateLocalContacts(
  token: string,
  localContacts: SavedContactInput[]
): Promise<boolean> {
  if (localContacts.length === 0) return true

  let existing: SavedContact[]
  try {
    existing = await listSavedContacts(token)
  } catch {
    return false
  }

  const existingAddresses = new Set(existing.map((contact) => contact.address.trim().toLowerCase()))

  for (const contact of localContacts) {
    const address = contact.address.trim()
    if (!address) continue
    if (existingAddresses.has(address.toLowerCase())) continue

    try {
      await createSavedContact(token, { name: contact.name.trim(), address })
      existingAddresses.add(address.toLowerCase())
    } catch {
      return false
    }
  }

  return true
}

export const contactsApi = {
  listSavedContacts,
  createSavedContact,
  updateSavedContact,
  deleteSavedContact,
  readLegacyLocalContacts,
  migrateLocalContacts,
}