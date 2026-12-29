# MathBot

Matematik testlar o'tkazadigan Telegram bot: NestJS 11, Telegraf, MongoDB. O'quv loyihasi.

## Bot buyruqlari

| Buyruq | Kim uchun | Nima qiladi |
|---|---|---|
| `/tests` | hamma | Til va testni tanlab, savollarga javob berish |
| `/cancel_test` | hamma | Boshlangan testni bekor qilish |
| `/help` | hamma | Yordam |
| `/addtest` | admin | Yangi test: til, nom, keyin savollar |
| `/save_test` | admin | Qo'shilgan testni saqlash |

Savol formati: `Savol | Variant1, Variant2, Variant3, Variant4 | To'g'ri javob`

Test oxirida bot natija va xatolarni ko'rsatadi, natija bazaga saqlanadi. Boshlangan test xotirada turadi: bot qayta ishga tushsa, uni boshidan boshlash kerak.

## Ishga tushirish

Node.js 20.19 yoki undan yangi versiya va MongoDB kerak.

```bash
docker run -d --name math-bot-mongo -p 27017:27017 mongo:7
npm install
cp .env.example .env   # TG_TOKEN va ADMIN_TELEGRAM_ID ni to'ldiring
npm run start:dev
```

## REST API

Hamma so'rovga `x-api-key: <ADMIN_API_KEY>` sarlavhasi kerak, chunki javoblarda to'g'ri javoblar ham bor.

- `GET /tests`, `GET /tests/:id`, `POST /tests`, `PUT /tests/:id`, `DELETE /tests/:id`
- `GET /tests/languages`, `GET /tests/language/:language`, `GET /tests/search?name=&language=`
- `GET /user-answers/:telegramId`, `GET /user-answers/:telegramId/:testId`

## Test

```bash
npm test   # MongoDB kerak: TEST_MONGODB_URI, odatda mongodb://127.0.0.1:27017/math-bot-test
```

Testlar Telegram'ga ulanmaydi, token kerak emas. `math-bot-test` bazasi har safar tozalanadi.
