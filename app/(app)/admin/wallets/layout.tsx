import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Wallets',
};

export default function AdminWalletsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}