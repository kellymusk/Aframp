import { useCallback, useEffect, useState } from 'react'
import {
  createContact,
  deleteContact as deleteContactRequest,
  listContacts,
  migrateLocalContacts,
} from '@/lib/api/contacts'

export interface Contact {
  id?: string
  name: string
  address: string
  avatar?: string
  createdAt?: string
}

/**
 * One-time migration entry point: uploads any contacts left over from the
 * localStorage era to the server and clears the local copy only after the
 * upload succeeds. Safe to call on every sign-in; it is a no-op once the
 * local copy has been cleared.
 */
export async function migrateLegacyContacts(): Promise<void> {
  try {
    await migrateLocalContacts()
  } catch (error) {
    console.error('Failed to migrate local contacts:', error)
  }
}

/**
 * Adds a contact, or refreshes the name/avatar of an existing one with the
 * same address. Used after a send completes, when there's no form to go
 * through `useContacts().saveContacts`.
 */
export async function upsertContact(contact: {
  address: string
  name?: string
  avatar?: string
}): Promise<Contact | null> {
  try {
    return await createContact({
      address: contact.address,
      name: contact.name || `${contact.address.slice(0, 6)}...${contact.address.slice(-4)}`,
      ...(contact.avatar ? { avatar: contact.avatar } : {}),
    })
  } catch (error) {
    console.error('Failed to save contact:', error)
    return null
  }
}

export function useContacts() {
  const [contacts, setContacts] = useState<Contact[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        await migrateLegacyContacts()
        const serverContacts = await listContacts()
        if (!cancelled) setContacts(serverContacts)
      } catch (error) {
        console.error('Failed to load contacts:', error)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const saveContacts = useCallback(async (next: Contact[]) => {
    try {
      const saved = await Promise.all(
        next.map((contact) =>
          createContact({
            address: contact.address,
            name: contact.name,
            ...(contact.avatar ? { avatar: contact.avatar } : {}),
          }),
        ),
      )
      setContacts(saved)
    } catch (error) {
      console.error('Failed to save contacts:', error)
    }
  }, [])

  const deleteContact = useCallback(async (id: string) => {
    try {
      await deleteContactRequest(id)
      setContacts((prev) => prev.filter((c) => c.id !== id))
    } catch (error) {
      console.error('Failed to delete contact:', error)
    }
  }, [])

  return { contacts, loading, saveContacts, deleteContact }
}
