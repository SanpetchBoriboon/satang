'use client';

import { useEffect } from 'react';
import { notifyLoadFailed } from '@/lib/toast';
import { sectionCollections } from '@/local/transaction-section';

export default function TransactionsLayout({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    for (const collection of sectionCollections) {
      void collection.load().catch((error: unknown) => notifyLoadFailed(collection.label, error));
    }
    return () => {
      for (const collection of sectionCollections) collection.clear();
    };
  }, []);

  return children;
}
