'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { ContactForm } from '@/components/contacts/contact-form'
import { ContactList } from '@/components/contacts/contact-list'
import { QuickSend } from '@/components/contacts/quick-send'
import {
  listSavedContacts,
  createSavedContact,
  updateSavedContact,
  deleteSavedContact,
  type SavedContact,
} from '@/lib/api/contacts'
import { captureError } from '@/lib/observability'

function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem('auth_token')
}

export default function ContactsPage() {
  const [contacts, setContacts] = useState<SavedContact[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [formError, setFormError] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)

  const loadContacts = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const token = getAuthToken()
      const data = await listSavedContacts(token)
      setContacts(data)
    } catch (error) {
      captureError(error, { context: 'Failed to load contacts' })
      setLoadError('Failed to load contacts. Please try again.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadContacts()
  }, [loadContacts])

  async function handleSubmit(values: { name: string; address: string }) {
    setFormError('')
    try {
      const token = getAuthToken()
      if (editingId) {
        const updated = await updateSavedContact(editingId, values, token)
        setContacts((prev) => prev.map((c) => (c.id === editingId ? updated : c)))
        setEditingId(null)
      } else {
        const created = await createSavedContact(values, token)
        setContacts((prev) => [created, ...prev])
      }
    } catch (error) {
      captureError(error, { context: 'Failed to save contact' })
      setFormError('Failed to save contact. Please try again.')
    }
  }

  async function handleDelete(id: string) {
    setFormError('')
    try {
      const token = getAuthToken()
      await deleteSavedContact(id, token)
      setContacts((prev) => prev.filter((c) => c.id !== id))
      if (editingId === id) setEditingId(null)
    } catch (error) {
      captureError(error, { context: 'Failed to delete contact' })
      setFormError('Failed to delete contact. Please try again.')
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white"></div>
      </div>
    )
  }

  const trimmedQuery = searchQuery.trim().toLowerCase()
  const filteredContacts = trimmedQuery
    ? contacts.filter(
        (c) =>
          c.name.toLowerCase().includes(trimmedQuery) ||
          c.address.toLowerCase().includes(trimmedQuery)
      )
    : contacts

  return (
    <div>
      <header className="flex items-center gap-4">
        <Link
          href="/send"
          aria-label="Back to Send money"
          className="text-dim hover:text-bright transition-colors"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Contacts</h1>
          <p className="text-dim mt-1 text-sm">Save and manage recipient addresses</p>
        </div>
      </header>

      <div className="mt-6 max-w-2xl space-y-6">
        {loadError && (
          <Alert variant="destructive">
            <AlertDescription>{loadError}</AlertDescription>
          </Alert>
        )}

        <ContactForm
          contacts={contacts}
          editingContact={contacts.find((c) => c.id === editingId) ?? null}
          error={formError}
          onSubmit={handleSubmit}
          onCancelEdit={() => {
            setEditingId(null)
            setFormError('')
          }}
        />

        <ContactList
          contacts={contacts}
          onEdit={(contact) => {
            setEditingId(contact.id)
            setFormError('')
          }}
          onDelete={handleDelete}
        />

        {contacts.length > 0 && <QuickSend contacts={contacts} />}
      </div>
    </div>
  )
}
