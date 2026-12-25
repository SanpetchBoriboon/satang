import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { BudgetCycleSchema, budgetPeriodForDate, budgetPeriodForSchedule, scheduleBudgetCycleChange } from '@expense-planner/shared';
import type { BudgetCycle } from '@expense-planner/shared';
import { Model, type ClientSession } from 'mongoose';
import { FinanceWriteService } from '../common/finance-write.service';
import { assertObjectFields, expectedVersion, handleWriteError, type Owned } from '../common/finance-utils';

function startDayFrom(body: unknown): number {
  assertObjectFields(body, ['startDay']);
  const { startDay } = body as { startDay?: unknown };
  if (typeof startDay !== 'number' || !Number.isInteger(startDay) || startDay < 1 || startDay > 31) {
    throw new BadRequestException('Invalid budget start day');
  }
  return startDay;
}

export const todayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

/**
 * `periodStart` stored on budgets of the period containing `date`.
 * null = the first period, which also owns budgets saved before a salary day existed.
 */
export async function budgetScope(
  cycles: Model<Owned<BudgetCycle>>, userId: string, date: string, session: ClientSession | null,
): Promise<string | null> {
  const record = await cycles.findOne({ userId }).session(session);
  if (!record) return null;
  const cycle = BudgetCycleSchema.parse(record.toObject());
  const { startDate } = budgetPeriodForSchedule(date, cycle);
  return startDate === cycle.changes[0].effectiveDate ? null : startDate;
}

@Injectable()
export class BudgetCycleService implements OnModuleInit {
  constructor(
    @InjectModel('BudgetCycle') private readonly cycles: Model<Owned<BudgetCycle>>,
    private readonly writes: FinanceWriteService,
  ) {}

  async onModuleInit() {
    await this.cycles.init();
  }

  async get(userId: string) {
    const record = await this.cycles.findOne({ userId });
    return record ? { data: BudgetCycleSchema.parse(record.toObject()), version: record.__v } : { data: null, version: null };
  }

  async create(userId: string, body: unknown) {
    const startDay = startDayFrom(body);
    try {
      return await this.writes.run(userId, async (session) => {
        const effectiveDate = budgetPeriodForDate(todayISO(), startDay).startDate;
        const record = new this.cycles({ userId, changes: [{ effectiveDate, startDay }] });
        await record.save({ session });
        return { data: BudgetCycleSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async update(userId: string, ifMatch: string | undefined, body: unknown) {
    const version = expectedVersion(ifMatch);
    const startDay = startDayFrom(body);
    try {
      return await this.writes.run(userId, async (session) => {
        const record = await this.cycles.findOne({ userId }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        const cycle = scheduleBudgetCycleChange(BudgetCycleSchema.parse(record.toObject()), todayISO(), startDay);
        record.set({ changes: cycle.changes });
        await record.save({ session });
        return { data: BudgetCycleSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }
}
