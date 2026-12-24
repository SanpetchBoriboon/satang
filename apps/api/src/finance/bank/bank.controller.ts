import { Controller, Get, UseGuards } from '@nestjs/common';
import { THAI_BANKS } from '@expense-planner/shared';
import { AuthGuard } from '../../auth/auth.guard';

@Controller('finance/banks')
@UseGuards(AuthGuard)
export class BankController {
  @Get()
  banks() {
    return THAI_BANKS;
  }
}
