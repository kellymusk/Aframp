import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Merchants',
};

export default function AdminMerchantsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}