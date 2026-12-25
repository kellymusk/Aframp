'use client';

import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Contact } from '@/types/contact';

export interface ContactFormValues {
  name: string;
  address: string;
}

export interface ContactFormProps {
  initialValues?: ContactFormValues;
  contacts: Contact[];
  editingId?: string | null;
  onSubmit: (values: ContactFormValues) => void;
  onCancel: () => void;
}

const EMPTY_VALUES: ContactFormValues = { name: '', address: '' };

export function isValidStellarAddress(address: string): boolean {
  return /^G[A-Z2-7]{55}$/.test(address.trim());
}

export function ContactForm({
  initialValues,
  contacts,
  editingId = null,
  onSubmit,
  onCancel,
}: ContactFormProps) {
  const [name, setName] = useState(initialValues?.name ?? EMPTY_VALUES.name);
  const [address, setAddress] = useState(
    initialValues?.address ?? EMPTY_VALUES.address,
  );
  const [error, setError] = useState<string | null>(null);

  const isEditing = editingId !== null;

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedName = name.trim();
    const trimmedAddress = address.trim();

    if (!trimmedName) {
      setError('Name is required.');
      return;
    }

    if (!trimmedAddress) {
      setError('Address is required.');
      return;
    }

    if (!isValidStellarAddress(trimmedAddress)) {
      setError('Please enter a valid Stellar address.');
      return;
    }

    const duplicate = contacts.some(
      (contact) =>
        contact.address === trimmedAddress && contact.id !== editingId,
    );

    if (duplicate) {
      setError('A contact with this address already exists.');
      return;
    }

    setError(null);
    onSubmit({ name: trimmedName, address: trimmedAddress });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-2">
        <Label htmlFor="contact-name">Name</Label>
        <Input
          id="contact-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Enter contact name"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="contact-address">Stellar Address</Label>
        <Input
          id="contact-address"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder="G..."
        />
      </div>

      <div className="flex gap-2">
        <Button type="submit">{isEditing ? 'Save Changes' : 'Add Contact'}</Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export default ContactForm;