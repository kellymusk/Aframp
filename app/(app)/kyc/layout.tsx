import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Identity verification',
};

export default function KycLayout({ children }: { children: React.ReactNode }) {
  return children;
}