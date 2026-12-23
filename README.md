# RentCar shabloni

## Shablonni sozlash

Bu loyiha avtomobil ijarasi xizmati uchun umumiy sayt shablonidir. `index.html` ichidagi telefon, ijtimoiy tarmoq, xizmat hududi, ijara shartlari va namunaviy xizmat narxlarini o‘zingiznikiga almashtiring. Namunaviy avtopark va kunlik narxlar `index.html` hamda `supabase/schema.sql` fayllarida bor; ikkala joyda ham mos ravishda yangilang.

Bronlar va admin panel uchun alohida Supabase bazasi yarating, `supabase/schema.sql` faylini ishga tushiring va `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` qiymatlarini yangi deploy sozlamalariga kiriting. `ADMIN_SESSION_SECRET` kamida 32 belgidan iborat bo‘lsin.

## Local preview and API

Regenerate the CSS after changing Tailwind classes with `npm install` and `npm run build:css`. VS Code Live Server can preview the HTML, but it does not run Vercel's `/api/*` functions, so booking requests return `405 Method Not Allowed` there.

To run the full app locally, configure the new project's environment variables and run `npx vercel dev`.

Keep `.env.local` and all Supabase secret keys out of Git.
# Rentcar2
# Rentcar2
