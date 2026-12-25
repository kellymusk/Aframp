import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Remittances',
};

export default function RemittancesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}