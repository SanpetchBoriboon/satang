'use client';

import { useEffect } from 'react';
import { fetchDebts, fetchInvestmentPlans, fetchPaymentMethods, fetchRecurring, fetchTransactions } from '@/lib/finance-api';

export default function TransactionsLayout({ children }: { children: React.ReactNode }) {
  // โหลดข้อมูลของทุกแท็บล่วงหน้า — แต่ละหน้าแจ้งข้อผิดพลาดเองเมื่อเปิด
  useEffect(() => {
    void Promise.allSettled([fetchTransactions(), fetchRecurring(), fetchDebts(), fetchPaymentMethods(), fetchInvestmentPlans()]);
  }, []);

  return children;
}
