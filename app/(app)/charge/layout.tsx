import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Charge',
};

export default function ChargeLayout({ children }: { children: React.ReactNode }) {
  return children;
}