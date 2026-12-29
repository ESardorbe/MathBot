// Testlar .env faylini emas, shu qiymatlarni ishlatadi: haqiqiy baza va botga ulanib ketmasin.
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI ?? "mongodb://127.0.0.1:27017/math-bot-test";
process.env.TG_TOKEN = "1:sinov";
process.env.ADMIN_TELEGRAM_ID = "100";
process.env.ADMIN_API_KEY = "sinov-kalit";
