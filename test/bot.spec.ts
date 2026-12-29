import { INestApplication } from "@nestjs/common";
import { getConnectionToken } from "@nestjs/mongoose";
import { Test } from "@nestjs/testing";
import { Connection } from "mongoose";
import * as request from "supertest";
import { Telegraf } from "telegraf";
import { AppModule } from "../src/app.module";
import { BotService } from "../src/bot/bot.service";

const ADMIN = 100;
const KEY = { "x-api-key": "sinov-kalit" };

describe("MathBot", () => {
  let app: INestApplication;
  let db: Connection;
  let bot: Telegraf;
  let sent: { chat: number; text: string; keyboard: string }[] = [];
  let blocked = 0;
  let updateId = 0;

  const http = () => request(app.getHttpServer());
  const texts = (chat: number) => sent.filter((m) => m.chat === chat).map((m) => m.text);
  const last = (chat: number) => texts(chat).at(-1);

  const say = (id: number, text: string) =>
    bot.handleUpdate({
      update_id: ++updateId,
      message: {
        message_id: updateId,
        date: 0,
        text,
        chat: { id, type: "private", first_name: "Ali" },
        from: { id, is_bot: false, first_name: "Ali" },
        ...(text.startsWith("/") ? { entities: [{ type: "bot_command", offset: 0, length: text.length }] } : {}),
      },
    } as never);

  async function until(check: () => boolean) {
    const end = Date.now() + 8000;
    while (!check()) {
      if (Date.now() > end) throw new Error("Kutilgan xabar kelmadi");
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }

  async function choose(id: number) {
    await say(id, "/tests");
    await say(id, "uz");
    await say(id, "Qo'shish");
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    bot = (module.get(BotService) as unknown as { bot: Telegraf }).bot;
    // Telegram o'rniga: xabarlarni yozib oladi, internetga chiqmaydi
    bot.launch = async () => {};
    bot.botInfo = { id: 1, is_bot: true, first_name: "Bot", username: "math_bot" } as never;
    // ctx.telegram har xabarda yangidan yaratiladi, shuning uchun prototip almashtiriladi
    const api = Object.getPrototypeOf(Object.getPrototypeOf(bot.telegram));
    jest.spyOn(api, "callApi").mockImplementation(async (_method: unknown, payload: any) => {
      if (payload.chat_id === blocked) throw new Error("403: bot was blocked by the user");
      sent.push({ chat: payload.chat_id, text: payload.text, keyboard: JSON.stringify(payload.reply_markup ?? {}) });
      return {};
    });
    app = module.createNestApplication();
    await app.init();
    db = app.get<Connection>(getConnectionToken());
    await db.dropDatabase();
  });

  beforeEach(() => {
    sent = [];
  });

  afterAll(async () => {
    await db?.dropDatabase();
    await app?.close();
  });

  it("testni faqat admin qo'shadi, noto'g'ri savol qabul qilinmaydi", async () => {
    await say(1, "/addtest");
    expect(last(1)).toMatch(/ruxsat yo‘q/);

    await say(ADMIN, "/addtest");
    await say(ADMIN, "UZ");
    await say(ADMIN, "Qo'shish");
    await say(ADMIN, "/save_test");
    expect(last(ADMIN)).toMatch(/Kamida bitta savol/);
    await say(ADMIN, "2+2 | 1, 2, 3, 5 | 4");
    expect(last(ADMIN)).toMatch(/variantlar ichida/);
    await say(ADMIN, "2+2 | 1, 2, 3, 4 | 4");
    await say(ADMIN, "3+3 | 5, 6, 7, 8 | 6");
    await say(ADMIN, "/save_test");
    expect(last(ADMIN)).toMatch(/muvaffaqiyatli saqlandi/);
  });

  it("testni boshidan oxirigacha ishlaydi va natijani saqlaydi", async () => {
    const started = Date.now();
    await choose(1);
    expect(Date.now() - started).toBeLessThan(1000); // sanoq botni to'xtatib turmaydi
    await say(1, "shoshqaloq xabar");
    await until(() => !!last(1)?.includes("1. 2+2"));
    expect(texts(1).filter((text) => text.startsWith("⏳"))).toEqual(["⏳ 3", "⏳ 2", "⏳ 1"]);

    await say(1, "4");
    expect(last(1)).toContain("2. 3+3");
    await say(1, "5");
    expect(last(1)).toContain("2 ta savoldan 1 tasiga");
    expect(last(1)).toContain("Sizning javobingiz: 5\n✅ To‘g‘ri javob: 6");

    const saved = await http().get("/user-answers/1").set(KEY).expect(200);
    expect(saved.body).toHaveLength(1);
    expect(saved.body[0]).toMatchObject({ telegramId: 1, totalScore: 1, answers: [{ isCorrect: true }, { givenAnswer: "5", isCorrect: false }] });
    const byTest = await http().get(`/user-answers/1/${saved.body[0].testCollection}`).set(KEY).expect(200);
    expect(byTest.body).toHaveLength(1);
  });

  it("sanoq paytida bekor qilinsa, savol kelmaydi", async () => {
    await choose(2);
    await say(2, "/cancel_test");
    await new Promise((resolve) => setTimeout(resolve, 1300));
    expect(last(2)).toMatch(/bekor qilindi/);
  });

  it("botni bloklagan foydalanuvchi boshqalarga xalaqit bermaydi", async () => {
    blocked = 3;
    await say(3, "/start");
    await say(4, "/help");
    expect(last(4)).toContain("/tests");
    expect(last(4)).not.toContain("/addtest");
  });

  it("REST yo'llari kalitsiz yopiq", async () => {
    for (const path of ["/tests", "/user-answers/1"]) {
      await http().get(path).expect(403);
      await http().get(path).set("x-api-key", "boshqa").expect(403);
    }
    await http().post("/tests").send({}).expect(403);
    delete process.env.ADMIN_API_KEY;
    await http().get("/tests").set("x-api-key", "").expect(403);
    process.env.ADMIN_API_KEY = KEY["x-api-key"];
  });

  it("REST: til, qidiruv, o'zgartirish va o'chirish", async () => {
    expect((await http().get("/tests/languages").set(KEY).expect(200)).body).toEqual(["uz"]);
    expect((await http().get("/tests/language/uz").set(KEY).expect(200)).body).toHaveLength(1);
    const { body } = await http().get("/tests/search").query({ name: "Qo'shish", language: "uz" }).set(KEY).expect(200);
    await http().get("/tests/search").query({ name: "yo'q", language: "uz" }).set(KEY).expect(404);
    await http().get("/tests/xato-id").set(KEY).expect(400);

    const updated = await http().put(`/tests/${body._id}`).set(KEY).send({ name: "Yangi nom" }).expect(200);
    expect(updated.body.name).toBe("Yangi nom");
    await http().delete(`/tests/${body._id}`).set(KEY).expect(200);
    await http().get(`/tests/${body._id}`).set(KEY).expect(404);
  });
});
