import { Body, Controller, Delete, Get, Headers, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthGuard } from '../../auth/auth.guard';
import { CategoryService } from './category.service';

@Controller('finance/categories')
@UseGuards(AuthGuard)
export class CategoryController {
  constructor(private readonly categories: CategoryService) {}

  @Get()
  list(@Req() req: Request, @Query('withVersion') withVersion: unknown) {
    return this.categories.categories(req.session.userId!, withVersion);
  }

  @Post()
  create(@Req() req: Request, @Body() body: unknown) {
    return this.categories.createCategory(req.session.userId!, body);
  }

  @Get(':id')
  get(@Req() req: Request, @Param('id') id: string) {
    return this.categories.category(req.session.userId!, id);
  }

  @Put(':id')
  update(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined, @Body() body: unknown) {
    return this.categories.updateCategory(req.session.userId!, id, version, body);
  }

  @Delete(':id')
  delete(@Req() req: Request, @Param('id') id: string, @Headers('if-match') version: string | undefined) {
    return this.categories.deleteCategory(req.session.userId!, id, version);
  }
}
