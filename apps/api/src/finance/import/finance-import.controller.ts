import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard } from '../../auth/auth.guard';
import { FinanceImportService } from './finance-import.service';

@Controller('finance/import')
@UseGuards(AuthGuard)
export class FinanceImportController {
  constructor(private readonly imports: FinanceImportService) {}

  @Get('status')
  status(@Req() req: Request) {
    return this.imports.status(req.session.userId!);
  }

  @Post('preview')
  preview(@Req() req: Request, @Body() body: unknown) {
    return this.imports.preview(req.session.userId!, body);
  }

  @Post('start-fresh')
  startFresh(@Req() req: Request, @Body() body: unknown) {
    return this.imports.startFresh(req.session.userId!, body);
  }

  @Post()
  import(@Req() req: Request, @Body() body: unknown) {
    return this.imports.import(req.session.userId!, body);
  }
}
