import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type UserAnswerDocument = UserAnswer & Document;

export interface Answer {
  question: string;
  givenAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
}

/** Bitta test natijasi: kim, qaysi testni ishladi va har savolga nima deb javob berdi. */
@Schema({ timestamps: true })
export class UserAnswer {
  @Prop({ required: true, index: true })
  telegramId: number;

  @Prop({ type: Types.ObjectId, ref: 'TestCollection', required: true })
  testCollection: Types.ObjectId;

  @Prop({
    type: [
      {
        _id: false,
        question: { type: String, required: true },
        givenAnswer: { type: String, required: true },
        correctAnswer: { type: String, required: true },
        isCorrect: { type: Boolean, required: true },
      },
    ],
  })
  answers: Answer[];

  @Prop({ required: true, default: 0 })
  totalScore: number;
}

export const UserAnswerSchema = SchemaFactory.createForClass(UserAnswer);
