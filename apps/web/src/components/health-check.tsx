'use client';

import { useEffect, useState } from 'react';
import { Chip } from '@heroui/react';

const API_URL = process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_APP_ZONE !== 'prod'
    ? 'http://localhost:3001'
    : undefined);

export async function checkSystemStatus(apiUrl: string | undefined): Promise<'online' | 'offline'> {
  try {
    if (!apiUrl) throw new Error('ยังไม่ได้ตั้งค่า NEXT_PUBLIC_API_URL');
    const res = await fetch(`${apiUrl}/health`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: unknown = await res.json();
    return typeof data === 'object' && data !== null &&
      'status' in data && data.status === 'ok' &&
      'db' in data && data.db === 'connected' ? 'online' : 'offline';
  } catch {
    return 'offline';
  }
}

export function HealthCheck() {
  const [status, setStatus] = useState<'checking' | 'online' | 'offline'>('checking');

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    async function load() {
      const nextStatus = await checkSystemStatus(API_URL);
      if (active) {
        setStatus(nextStatus);
        timer = setTimeout(load, 30_000);
      }
    }

    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  return (
    <span role="status">
      <Chip size="sm" color={status === 'online' ? 'success' : status === 'offline' ? 'danger' : 'default'} variant="flat">
        {status === 'checking' ? 'กำลังตรวจสอบ' : status === 'online' ? 'ออนไลน์' : 'ออฟไลน์'}
      </Chip>
    </span>
  );
}
