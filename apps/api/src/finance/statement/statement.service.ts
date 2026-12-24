import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { StatementSchema } from '@expense-planner/shared';
import type { Debt, Statement } from '@expense-planner/shared';
import { randomUUID } from 'node:crypto';
import { Model, type ClientSession } from 'mongoose';
import { FinanceWriteService } from '../common/finance-write.service';
import { expectedVersion, handleWriteError, parseInput, type Owned } from '../common/finance-utils';

const editableFields = ['debtId', 'cycleMonth', 'closingDate', 'dueDate', 'balanceSatang', 'minimumPaymentSatang', 'paidSatang'];

@Injectable()
export class StatementService implements OnModuleInit {
  constructor(
    @InjectModel('Statement') private readonly statements: Model<Owned<Statement>>,
    @InjectModel('Debt') private readonly debts: Model<Owned<Debt>>,
    private readonly writes: FinanceWriteService,
  ) {}

  async onModuleInit() {
    await this.statements.init();
  }

  private async validateDebt(userId: string, debtId: string, session: ClientSession | null) {
    if (!await this.debts.exists({ userId, id: debtId }).session(session)) throw new BadRequestException('Debt not found');
  }

  async list(userId: string) {
    const records = await this.statements.find({ userId }).sort({ cycleMonth: -1, _id: -1 });
    return records.map((record) => ({ data: StatementSchema.parse(record.toObject()), version: record.__v }));
  }

  async create(userId: string, body: unknown) {
    const data = parseInput(body, editableFields, StatementSchema, randomUUID());
    try {
      return await this.writes.run(userId, async (session) => {
        await this.validateDebt(userId, data.debtId, session);
        const record = new this.statements({ ...data, userId });
        await record.save({ session });
        return { data: StatementSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async update(userId: string, id: string, ifMatch: string | undefined, body: unknown) {
    const version = expectedVersion(ifMatch);
    const data = parseInput(body, editableFields, StatementSchema, id);
    try {
      return await this.writes.run(userId, async (session) => {
        const record = await this.statements.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        await this.validateDebt(userId, data.debtId, session);
        record.set({
          debtId: data.debtId, cycleMonth: data.cycleMonth, closingDate: data.closingDate,
          dueDate: data.dueDate, balanceSatang: data.balanceSatang,
          minimumPaymentSatang: data.minimumPaymentSatang, paidSatang: data.paidSatang,
        });
        await record.save({ session });
        return { data: StatementSchema.parse(record.toObject()), version: record.__v };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }

  async delete(userId: string, id: string, ifMatch: string | undefined) {
    const version = expectedVersion(ifMatch);
    try {
      return await this.writes.run(userId, async (session) => {
        const record = await this.statements.findOne({ userId, id }).session(session);
        if (!record) throw new NotFoundException();
        if (record.__v !== version) throw new ConflictException('Record changed; reload and try again');
        const result = await this.statements.deleteOne({ userId, id, __v: version }).session(session);
        if (result.deletedCount !== 1) throw new ConflictException('Record changed; reload and try again');
        return { ok: true };
      });
    } catch (error) {
      return handleWriteError(error);
    }
  }
}
