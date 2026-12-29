import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ParseObjectIdPipe } from '@nestjs/mongoose';
import { ApiKeyGuard } from '../guards/api-key.guard';
import { TestCollection } from '../schema/test-collection.schema';
import { TestCollectionService } from './test-collection.service';

const found = <T>(test: T | null): T => {
  if (!test) throw new NotFoundException('Test topilmadi');
  return test;
};

@UseGuards(ApiKeyGuard)
@Controller('tests')
export class TestCollectionController {
  constructor(private readonly testService: TestCollectionService) {}

  @Post()
  createTest(@Body() data: TestCollection) {
    return this.testService.createTest(data);
  }

  @Get()
  getAllTests() {
    return this.testService.getAllTests();
  }

  // Aniq yo'llar ':id' dan oldin turadi, aks holda 'languages' ham ID deb olinadi
  @Get('languages')
  getAvailableLanguages() {
    return this.testService.getAvailableLanguages();
  }

  @Get('language/:language')
  getTestsByLanguage(@Param('language') language: string) {
    return this.testService.getTestsByLanguage(language);
  }

  @Get('search')
  async getTestByNameAndLanguage(@Query('name') name: string, @Query('language') language: string) {
    return found(await this.testService.getTestByNameAndLanguage(String(name), String(language)));
  }

  @Get(':id')
  async getTestById(@Param('id', ParseObjectIdPipe) id: string) {
    return found(await this.testService.getTestById(id));
  }

  @Put(':id')
  async updateTest(@Param('id', ParseObjectIdPipe) id: string, @Body() updateData: Partial<TestCollection>) {
    return found(await this.testService.updateTest(id, updateData));
  }

  @Delete(':id')
  async deleteTest(@Param('id', ParseObjectIdPipe) id: string) {
    return found(await this.testService.deleteTest(id));
  }
}
