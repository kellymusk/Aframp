'use client';

import { formatDate } from '@/lib/utils';

export interface Contact {
  id: string;
  name: string;
  address: string;
  createdAt: string;
}

interface ContactListProps {
  contacts: Contact[];
  onEdit: (contact: Contact) => void;
  onDelete: (id: string) => void;
}

export function ContactList({ contacts, onEdit, onDelete }: ContactListProps) {
  if (contacts.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center">
        <p className="text-sm text-gray-500">No contacts yet</p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200">
      {contacts.map((contact) => (
        <li key={contact.id} className="flex items-center justify-between p-4">
          <div>
            <p className="font-medium text-gray-900">{contact.name}</p>
            <p className="text-sm text-gray-500">{contact.address}</p>
            <p className="text-xs text-gray-400">{formatDate(contact.createdAt)}</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onEdit(contact)}
              aria-label={`Edit ${contact.name}`}
              className="rounded-md border border-gray-300 px-3 py-1 text-sm text-gray-700 hover:bg-gray-50"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Delete ${contact.name}?`)) {
                  onDelete(contact.id);
                }
              }}
              aria-label={`Delete ${contact.name}`}
              className="rounded-md border border-red-300 px-3 py-1 text-sm text-red-600 hover:bg-red-50"
            >
              Delete
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}