import { Controller, Get, Param, ParseIntPipe, UseGuards } from "@nestjs/common";
import { ParseObjectIdPipe } from "@nestjs/mongoose";
import { ApiKeyGuard } from "../guards/api-key.guard";
import { UserAnswerService } from "./user-answer.service";

@UseGuards(ApiKeyGuard)
@Controller("user-answers")
export class UserAnswerController {
  constructor(private readonly userAnswerService: UserAnswerService) {}

  // ✅ Foydalanuvchining barcha natijalarini olish
  @Get(":userId")
  async getUserAnswers(@Param("userId", ParseIntPipe) userId: number) {
    return this.userAnswerService.getUserAnswers(userId);
  }

  // ✅ Ma'lum bir test bo‘yicha foydalanuvchining natijalarini olish
  @Get(":userId/:testId")
  async getUserAnswersByTest(
    @Param("userId", ParseIntPipe) userId: number,
    @Param("testId", ParseObjectIdPipe) testId: string
  ) {
    return this.userAnswerService.getUserAnswersByTest(userId, testId);
  }
}
