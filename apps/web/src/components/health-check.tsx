'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button, Card, CardBody, Chip, Spinner } from '@heroui/react';
import type { HealthStatus } from '@expense-planner/shared';

const API_URL = process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_APP_ZONE !== 'prod'
    ? 'http://localhost:3001'
    : undefined);

export function HealthCheck() {
  const [data, setData] = useState<HealthStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (!API_URL) throw new Error('ยังไม่ได้ตั้งค่า NEXT_PUBLIC_API_URL');
      const res = await fetch(`${API_URL}/health`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setData((await res.json()) as HealthStatus);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Card shadow="none" className="rounded-3xl border border-border bg-surface shadow-sm">
      <CardBody className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">API health</span>
          {loading ? (
            <Spinner size="sm" />
          ) : error ? (
            <Chip size="sm" color="danger" variant="flat">
              ออฟไลน์
            </Chip>
          ) : (
            <Chip size="sm" color="success" variant="flat">
              ออนไลน์
            </Chip>
          )}
        </div>
        <pre className="overflow-x-auto rounded-md bg-canvas p-3 text-xs text-muted">
          {error ? `error: ${error}` : JSON.stringify(data, null, 2)}
        </pre>
        <Button className="min-h-11" variant="flat" onPress={load} isDisabled={loading}>
          ตรวจสอบอีกครั้ง
        </Button>
      </CardBody>
    </Card>
  );
}
