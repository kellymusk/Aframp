import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Withdrawals',
};

export default function AdminWithdrawalsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}