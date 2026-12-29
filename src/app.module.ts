import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { MongooseModule } from "@nestjs/mongoose";
import { TestCollectionModule } from './test-collection/test-collection.module';
import { BotModule } from './bot/bot.module';
import { UserAnswerModule } from "./user-answer/user-answer.module";

@Module({
  imports: [
    ConfigModule.forRoot({ envFilePath: ".env", isGlobal: true }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ uri: config.getOrThrow<string>("MONGODB_URI") }),
    }),
    TestCollectionModule,
    BotModule,
    UserAnswerModule
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
