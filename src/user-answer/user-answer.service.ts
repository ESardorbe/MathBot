import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import { Answer, UserAnswer, UserAnswerDocument } from "../schema/user-answer.schema";

@Injectable()
export class UserAnswerService {
  constructor(
    @InjectModel(UserAnswer.name) private readonly userAnswerModel: Model<UserAnswerDocument>
  ) {}

  // ✅ Tugagan test natijasini saqlash
  async saveResult(telegramId: number, testId: Types.ObjectId | string, answers: Answer[]) {
    return this.userAnswerModel.create({
      telegramId,
      testCollection: new Types.ObjectId(testId),
      answers,
      totalScore: answers.filter((answer) => answer.isCorrect).length,
    });
  }

  // ✅ Foydalanuvchining barcha natijalarini olish
  async getUserAnswers(telegramId: number) {
    return this.userAnswerModel.find({ telegramId }).sort({ createdAt: -1 }).exec();
  }

  // ✅ Ma'lum bir test bo‘yicha foydalanuvchining natijalarini olish
  async getUserAnswersByTest(telegramId: number, testId: string) {
    return this.userAnswerModel
      .find({ telegramId, testCollection: new Types.ObjectId(testId) })
      .sort({ createdAt: -1 })
      .exec();
  }
}
