import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { PaymentRecordSchema } from '@expense-planner/shared';
import type { PaymentRecord } from '@expense-planner/shared';
import type { Request } from 'express';
import { Model } from 'mongoose';
import { AuthGuard } from '../../auth/auth.guard';
import type { Owned } from '../common/finance-utils';

@Controller('finance/payments')
@UseGuards(AuthGuard)
export class PaymentRecordController {
  constructor(@InjectModel('PaymentRecord') private readonly payments: Model<Owned<PaymentRecord>>) {}

  @Get()
  async list(@Req() req: Request) {
    const records = await this.payments.find({ userId: req.session.userId! }).sort({ paidAt: -1, _id: -1 });
    return records.map((record) => PaymentRecordSchema.parse(record.toObject()));
  }
}
