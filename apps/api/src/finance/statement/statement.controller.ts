import { Body, Controller, Delete, Get, Headers, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard } from '../../auth/auth.guard';
import { StatementService } from './statement.service';

@Controller('finance/statements')
@UseGuards(AuthGuard)
export class StatementController {
  constructor(private readonly statements: StatementService) {}

  @Get()
  list(@Req() req: Request) {
    return this.statements.list(req.session.userId!);
  }

  @Post()
  create(@Req() req: Request, @Body() body: unknown) {
    return this.statements.create(req.session.userId!, body);
  }

  @Put(':id')
  update(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined, @Body() body: unknown) {
    return this.statements.update(req.session.userId!, id, version, body);
  }

  @Delete(':id')
  delete(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined) {
    return this.statements.delete(req.session.userId!, id, version);
  }
}
