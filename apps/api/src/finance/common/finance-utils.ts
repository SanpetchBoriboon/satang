import { BadRequestException, ConflictException } from '@nestjs/common';
import { Error as MongooseError, mongo, Types } from 'mongoose';

export type Owned<T> = T & { userId: Types.ObjectId; __v: number };
type Validator<T> = { safeParse(value: unknown): { success: true; data: T } | { success: false } };

export function assertObjectFields(value: unknown, fields: readonly string[]): void {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('Invalid request body');
  if (Object.keys(value).some((key) => !fields.includes(key))) throw new BadRequestException('Unknown field');
}

export function parseInput<T>(body: unknown, fields: readonly string[], schema: Validator<T>, id?: string): T {
  assertObjectFields(body, fields);
  const input = body as Record<string, unknown>;
  if (Object.values(input).some((value) => typeof value === 'string' && value.length > 200)) {
    throw new BadRequestException('Field is too long');
  }
  const parsed = schema.safeParse(id === undefined ? input : { ...input, id });
  if (!parsed.success) throw new BadRequestException('Invalid finance data');
  return parsed.data;
}

export function expectedVersion(value: string | undefined): number {
  if (!value || !/^"(0|[1-9]\d*)"$/.test(value)) throw new BadRequestException('If-Match must contain a quoted version');
  const version = Number(value.slice(1, -1));
  if (!Number.isSafeInteger(version)) throw new BadRequestException('Invalid version');
  return version;
}

export function versionedView(value: unknown): boolean {
  if (value === undefined) return false;
  if (value !== 'true') throw new BadRequestException('withVersion must be true');
  return true;
}

export function handleWriteError(error: unknown): never {
  if (error instanceof mongo.MongoServerError && error.code === 11000) throw new ConflictException('Record already exists');
  if (error instanceof MongooseError.VersionError) throw new ConflictException('Record changed; reload and try again');
  if (error instanceof MongooseError.ValidationError) throw new BadRequestException('Invalid finance data');
  throw error;
}
