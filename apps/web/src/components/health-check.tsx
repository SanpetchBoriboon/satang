'use client';

import { useEffect, useState } from 'react';
import { Chip } from '@heroui/react';

export async function checkSystemStatus(): Promise<'online' | 'offline'> {
  try {
    const res = await fetch('/api/health', {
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
      const nextStatus = await checkSystemStatus();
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
