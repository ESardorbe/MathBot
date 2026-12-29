import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { Telegraf, Context, Markup } from "telegraf";
import { ConfigService } from "@nestjs/config";
import { TestCollectionService } from "../test-collection/test-collection.service";
import { UserAnswerService } from "../user-answer/user-answer.service";
import { Answer } from "../schema/user-answer.schema";

interface Session {
  step?: string;
  testName?: string;
  language?: string;
  questions?: {
    question: string;
    type: string;
    options?: string[];
    correctAnswer: string;
  }[];
  currentQuestionIndex?: number;
  currentTest?: any;
  tests?: any[];
  answers?: Answer[];
}

@Injectable()
export class BotService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(BotService.name);
  private bot: Telegraf<Context>;
  private sessions = new Map<number, Session>();
  private adminIds: number[];

  constructor(
    private readonly configService: ConfigService,
    private readonly testCollectionService: TestCollectionService,
    private readonly userAnswerService: UserAnswerService
  ) {
    const token = this.configService.get<string>("TG_TOKEN");
    if (!token) {
      throw new Error(
        "Telegram token (TG_TOKEN) is not defined in the configuration."
      );
    }

    this.adminIds = this.configService
      .get<string>("ADMIN_TELEGRAM_ID", "")
      .split(",")
      .map((id) => id.trim())
      .filter((id) => id && !isNaN(Number(id)))
      .map(Number);

    this.bot = new Telegraf(token);
    this.setupBotCommands();
    // Bitta foydalanuvchidagi xato (masalan, u botni bloklagan) butun botni to'xtatmasin
    this.bot.catch((error) => this.logger.error("Xabarni qayta ishlashda xatolik", error));
  }

  onApplicationBootstrap() {
    this.bot.launch(() => this.logger.log("Bot ishga tushdi")).catch((error) => {
      this.logger.error(`Bot ishga tushmadi: ${error.message}`);
      process.exitCode = 1;
      process.kill(process.pid, "SIGTERM");
    });
  }

  onModuleDestroy() {
    try {
      this.bot.stop();
    } catch {
      // Bot hali ishga tushmagan bo'lsa, to'xtatadigan narsa yo'q
    }
  }

  public setupBotCommands() {
    this.bot.start(async (ctx) => {
      await ctx.reply(
        `Assalomu alaykum, ${ctx.from.first_name}! 😊\n\n📌 Matematik testlar botiga xush kelibsiz.\n\n📝 Buyruqlar:\n/tests - Test to‘plamlarini ko‘rish\n/cancel_test - Testni bekor qilish\n/addtest - Test qo‘shish\n/help - Yordam`
      );
    });

    this.bot.command("tests", async (ctx) => {
      try {
        const availableLanguages =
          await this.testCollectionService.getAvailableLanguages();
        if (!availableLanguages.length) {
          return ctx.reply("❌ Hozircha test mavjud emas.");
        }

        await ctx.reply(
          "🌍 Iltimos, tilni tanlang:",
          Markup.keyboard(availableLanguages.map((lang) => [lang]))
            .oneTime()
            .resize()
        );
        this.sessions.set(ctx.from.id, { step: "select_language" });
      } catch (error) {
        console.error("❌ Xatolik /tests buyruqda:", error);
        await ctx.reply("⚠️ Xatolik yuz berdi, iltimos qayta urinib ko‘ring.");
      }
    });

    this.bot.command("addtest", async (ctx) => {
      if (!this.isAdmin(ctx.from.id)) {
        return ctx.reply("⛔ Sizda ruxsat yo‘q!");
      }
      await ctx.reply("🌍 Test tili qanday bo‘lishini tanlang: UZ / RU");
      this.sessions.set(ctx.from.id, {
        step: "adding_language",
        questions: [],
      });
    });

    this.bot.command("help", async (ctx) => {
      await ctx.reply(
        "📝 /tests - test tanlash va ishlash\n🚫 /cancel_test - boshlangan testni bekor qilish\n\nSavolga tugmani bosib yoki javobni yozib javob bering. Natija va xatolar oxirida chiqadi." +
          (this.isAdmin(ctx.from.id) ? "\n\n➕ /addtest - yangi test qo‘shish\n💾 /save_test - qo‘shilgan testni saqlash" : "")
      );
    });

    this.bot.command("cancel_test", async (ctx) => {
      if (this.sessions.has(ctx.from.id)) {
        this.sessions.delete(ctx.from.id);

        await ctx.reply("🚫 Test bekor qilindi.", {
          reply_markup: { remove_keyboard: true },
        });
      } else {
        await ctx.reply("⚠️ Siz hozir hech qanday test ishlamayapsiz.");
      }
    });

    this.bot.on("text", async (ctx) => {
      const session = this.sessions.get(ctx.from.id);
      if (!session) return;

      switch (session.step) {
        case "select_language":
          session.language = ctx.message.text.trim().toLowerCase();
          try {
            const tests = await this.testCollectionService.getTestsByLanguage(
              session.language
            );
            if (!tests.length) {
              await ctx.reply("❌ Ushbu tilda testlar topilmadi.");
              return this.sessions.delete(ctx.from.id);
            }

            await ctx.reply(
              "📚 Testni tanlang:",
              Markup.keyboard(tests.map((t) => [t.name]))
                .oneTime()
                .resize()
            );
            session.step = "select_test";
            session.tests = tests;
          } catch (error) {
            console.error("❌ Xatolik: getTestsByLanguage ishlamayapti", error);
            await ctx.reply("⚠️ Xatolik yuz berdi, iltimos qayta urinib ko‘ring.");
          }
          break;

        case "select_test":
          const selectedTest = session.tests?.find(
            (t) =>
              t.name.toLowerCase() === ctx.message.text.trim().toLowerCase()
          );

          if (!selectedTest) {
            return ctx.reply(
              "⚠️ Noto‘g‘ri test nomi. Iltimos, mavjud testlardan birini tanlang."
            );
          }

          if (!selectedTest.questions || selectedTest.questions.length === 0) {
            return ctx.reply("❌ Ushbu testda savollar mavjud emas.");
          }

          // Sanoq paytida kelgan xabar testni ikkinchi marta boshlamasin
          session.step = "starting";
          await ctx.reply(`✅ Siz '${selectedTest.name}' testini tanladingiz.`);

          // Kutilmaydi: aks holda sanoq tugaguncha bot boshqa hech kimga javob bermaydi
          void this.startTest(ctx, session, selectedTest).catch((error) =>
            this.logger.error("Testni boshlashda xatolik", error)
          );
          break;

        case "answering_questions":
          if (
            !session.currentTest ||
            session.currentQuestionIndex === undefined
          ) {
            return ctx.reply("⚠️ Xatolik yuz berdi, testni qayta boshlang.");
          }

          const test = session.currentTest;
          const questionIndex = session.currentQuestionIndex;
          const currentQuestion = test.questions[questionIndex];

          const givenAnswer = ctx.message.text.trim();
          const answers = (session.answers ??= []);
          answers.push({
            question: currentQuestion.question,
            givenAnswer,
            correctAnswer: currentQuestion.correctAnswer,
            isCorrect: givenAnswer.toLowerCase() === currentQuestion.correctAnswer.toLowerCase(),
          });

          session.currentQuestionIndex++;

          if (session.currentQuestionIndex < test.questions.length) {
            await this.askQuestion(ctx, session);
          } else {
            this.sessions.delete(ctx.from.id);
            const wrongAnswers = answers.filter((item) => !item.isCorrect);
            let errorMessage = "";
            if (wrongAnswers.length > 0) {
              errorMessage =
                "❌ Xatolar:\n\n" +
                wrongAnswers
                  .map(
                    (item, i) =>
                      `${i + 1}. ${item.question}\n❌ Sizning javobingiz: ${item.givenAnswer}\n✅ To‘g‘ri javob: ${item.correctAnswer}\n`
                  )
                  .join("\n");
            } else {
              errorMessage =
                "🎉 Siz barcha savollarga to‘g‘ri javob berdingiz!";
            }

            await ctx.reply(
              `🏁 Test tugadi! Siz ${test.questions.length} ta savoldan ${answers.length - wrongAnswers.length} tasiga to‘g‘ri javob berdingiz.\n\n${errorMessage}`,
              {
                reply_markup: { remove_keyboard: true },
              }
            );

            await this.userAnswerService.saveResult(ctx.from.id, test._id, answers);
          }
          break;
      }

      switch (session.step) {
        case "adding_language":
          const lang = ctx.message.text.trim().toLowerCase();
          if (!["uz", "ru"].includes(lang)) {
            return ctx.reply(
              "⚠️ Noto‘g‘ri til! Faqat 'UZ' yoki 'RU' ni tanlang."
            );
          }
          session.language = lang;
          session.step = "adding_test_name";
          await ctx.reply("📝 1️⃣ Testlar to‘plami nomini kiriting:");
          break;

        case "adding_test_name":
          session.testName = ctx.message.text.trim();
          session.step = "adding_questions";
          await ctx.reply(
            "✏️ 2️⃣ Endi savollarni kiritishni boshlang:\n\nSavol | Variant1, Variant2, Variant3, Variant4 | To‘g‘ri javob\n\nTugatish uchun /save_test buyrug‘ini bosing."
          );
          break;

        case "adding_questions":
          if (ctx.message.text === "/save_test") {
            if (!session.questions || session.questions.length === 0) {
              return ctx.reply("❌ Kamida bitta savol kiritishingiz kerak!");
            }
            await this.testCollectionService.createTest({
              name: session.testName!,
              language: session.language!,
              questions: session.questions!.map((q) => ({
                question: q.question,
                type: q.type as "multiple-choice" | "numeric",
                options: q.options,
                correctAnswer: q.correctAnswer,
              })),
            });

            await ctx.reply(`✅ Test '${session.testName}' muvaffaqiyatli saqlandi!`);
            this.sessions.delete(ctx.from.id);
          } else {
            const parts = ctx.message.text.split("|").map((p) => p.trim());
            if (parts.length !== 3) {
              return ctx.reply("⚠️ Noto‘g‘ri format! To‘g‘ri kiriting.");
            }

            const questionText = parts[0];
            const options = parts[1].split(",").map((o) => o.trim());
            const correctAnswer = parts[2];

            if (options.length !== 4) {
              return ctx.reply("⚠️ 4 ta variant kiritish shart!");
            }
            if (!options.some((option) => option.toLowerCase() === correctAnswer.toLowerCase())) {
              return ctx.reply("⚠️ To‘g‘ri javob variantlar ichida bo‘lishi kerak!");
            }

            session.questions!.push({
              question: questionText,
              type: "multiple-choice",
              options,
              correctAnswer,
            });
            await ctx.reply(
              "✅ Savol qo‘shildi! Yangi savol kiriting yoki /save_test buyrug‘ini bosing."
            );
          }
          break;
      }
    });
  }

  private async startTest(ctx: Context, session: Session, test: Session["currentTest"]) {
    // 3, 2, 1 sanash
    for (let i = 3; i > 0; i--) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      // Sanoq paytida /cancel_test yoki yangi buyruq berilgan bo'lishi mumkin
      if (this.sessions.get(ctx.from!.id) !== session) return;
      await ctx.reply(`⏳ ${i}`);
    }

    session.step = "answering_questions";
    session.currentQuestionIndex = 0;
    session.currentTest = test;
    session.answers = [];
    await this.askQuestion(ctx, session);
  }

  private async askQuestion(ctx: Context, session: Session) {
    if (!session.currentTest || session.currentQuestionIndex === undefined) {
      return ctx.reply("⚠️ Xatolik yuz berdi, test qayta ishga tushiring.");
    }

    const question =
      session.currentTest.questions[session.currentQuestionIndex];
    if (!question) {
      return ctx.reply("⚠️ Xatolik yuz berdi, test qayta ishga tushiring.");
    }

    const questionNumber = session.currentQuestionIndex + 1;

    if (question.type === "multiple-choice") {
      await ctx.reply(
        ` ${questionNumber}. ${question.question}\n\n${question.options
          ?.map((opt: string, idx: number) => `${idx + 1}. ${opt}`)
          .join("\n")}`,
        Markup.keyboard(question.options!).oneTime().resize()
      );
    } else {
      await ctx.reply(` ${questionNumber}. ${question.question}`);
    }

  }

  private isAdmin(userId: number): boolean {
    return this.adminIds.includes(userId);
  }
}
