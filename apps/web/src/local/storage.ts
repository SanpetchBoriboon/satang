import { storageKey } from './mode';

interface ArraySchema<T> {
  safeParse(value: unknown): { success: true; data: T[] } | { success: false };
}

interface CollectionSchema<T> {
  array(): ArraySchema<T>;
}

export async function loadLocalCollection<T>(
  key: string,
  label: string,
  schema: CollectionSchema<T>,
  seed: T[],
): Promise<T[]> {
  const raw = localStorage.getItem(storageKey(key));
  if (raw === null) {
    const parsedSeed = schema.array().safeParse(seed);
    if (!parsedSeed.success) throw new Error(`ข้อมูลตั้งต้น${label}ไม่ผ่านการตรวจสอบ`);
    return parsedSeed.data;
  }

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error(`ข้อมูล${label}ในเครื่องเสียหาย`);
  }

  const parsed = schema.array().safeParse(value);
  if (!parsed.success) throw new Error(`ข้อมูล${label}ในเครื่องไม่ถูกต้อง`);
  return parsed.data;
}

export async function saveLocalCollection<T>(
  key: string,
  schema: CollectionSchema<T>,
  items: T[],
): Promise<boolean> {
  const parsed = schema.array().safeParse(items);
  if (!parsed.success) return false;

  try {
    localStorage.setItem(storageKey(key), JSON.stringify(parsed.data));
    return true;
  } catch {
    return false;
  }
}
