import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Payment requests',
};

export default function AdminPaymentRequestsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}