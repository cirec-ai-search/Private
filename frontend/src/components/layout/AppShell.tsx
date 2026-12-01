'use client';

import { usePathname } from 'next/navigation';
import Navbar from './Navbar';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isCirecDesk = pathname?.startsWith('/articles');

  if (isCirecDesk) {
    return <main className="w-full min-h-screen bg-slate-50">{children}</main>;
  }

  return (
    <>
      <Navbar />
      <main className="max-w-6xl mx-auto px-4 py-8">{children}</main>
    </>
  );
}
