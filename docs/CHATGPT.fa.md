# OneByOne برای ChatGPT — پیش‌نمایش توسعه‌دهنده

این اتصال بر مبنای MCP (Streamable HTTP، پاسخ JSON و بدون نشست انتقال) ساخته شده است. فعلاً عمومی یا نصب‌شده در ChatGPT نیست. چهار ابزار محدود به حساب: list_tasks، day_summary، list_projects، create_task. خواندن پیش‌فرض است؛ ایجاد کار هم به گزینهٔ فعال‌سازی سرور، مجوز هویت و scope نوشتن نیاز دارد. هیچ ابزار حذف کار، دسترسی به متن مود یا خواب، پرداخت یا دریافت کل بکاپ ارائه نمی‌شود. کارهای جدید در فضای ابری ایجاد می‌شوند و در وب/موبایل از مسیر بررسی آخرین نسخه و ادغام دریافت می‌شوند؛ همگام‌سازی خودکار نیست.

## اتصال آزمایشی

1. روی میزبان HTTPS مستقل، سرور Node/SQLite را طبق LAUNCH.fa.md راه‌اندازی کنید. GitHub Pages بک‌اند ندارد.
2. یک ارائه‌دهندهٔ OAuth 2.1 سازگار با MCP انتخاب کنید که discovery، PKCE، resource indicator، ثبت کلاینت مطابق الزامات ChatGPT و endpoint introspection امن را پشتیبانی کند. شناسه و رمز کلاینت introspection فقط در محیط سرور قرار گیرد. پاسخ introspection باید active، iss مطابق MCP_ISSUER، sub پایدار، exp، aud شامل نشانی دقیق /mcp و scope را برگرداند. هیچ توکنی در چت وارد نشود. این فاز ارائه‌دهندهٔ OAuth را پیاده‌سازی نمی‌کند.
3. MCP_ENABLED=true، MCP_ISSUER، MCP_INTROSPECTION_URL و اعتبارنامهٔ introspection را تنظیم کنید. برای نوشتن، MCP_WRITE_ENABLED=true و scope planner.write علاوه بر planner.read لازم‌اند. بعد از تأیید خارج از برنامهٔ مالکیت حساب و subject، مدیر با دستور زیر حساب موجود را پیوند می‌دهد؛ اتصال خودکار صرفاً با تطبیق ایمیل انجام نمی‌شود.

```sh
node --env-file=.env server/mcp-link.mjs link ACCOUNT_EMAIL VERIFIED_SUBJECT read
# برای pilot نوشتن پس از رضایت کاربر: revoke سپس link با write
node --env-file=.env server/mcp-link.mjs revoke ACCOUNT_EMAIL
```

4. کاربر می‌تواند در تنظیمات حساب، اتصال ChatGPT را قطع کند. سرور هر بار توکن را بررسی می‌کند؛ حذف پیوند بلافاصله درخواست‌های بعدی را رد می‌کند.
5. در ChatGPT Plugins گزینهٔ Add custom MCP server (در صورت دسترسی حساب) را باز کنید و URL واقعی HTTPS ختم‌شده به /mcp را با OAuth وارد کنید. ابزارها را اسکن و با حساب آزمایشی بررسی کنید. امکان ابزارهای نوشتن تابع پشتیبانی و مجوزهای محصول است.
6. بستهٔ قابل توزیع را با نشانی واقعی بسازید: node scripts/package-plugin.mjs https://YOUR-HOST/mcp . فایل در dist-plugin ساخته می‌شود؛ مانیفست و skill موجودند. انتشار نیازمند ثبت اتصال، تنظیم هویت، بررسی امنیت و تأیید OpenAI است. هیچ شناسهٔ نصب یا سرور ساختگی درج نشده است.

## منابع
- https://developers.openai.com/plugins/build/mcp-server
- https://developers.openai.com/plugins/build/auth
- https://developers.openai.com/plugins/build/plugins
- https://developers.openai.com/plugins/build/app-quickstart

## محدودیت‌های آزمایشی
پروتکل محدود به initialize، ping، tools/list و tools/call است؛ GET SSE پشتیبانی نمی‌شود. برای عمومی‌سازی از SDK رسمی MCP و IdP تولیدی بررسی‌شده استفاده کنید؛ جریان OAuth واقعی با ChatGPT هنوز تست نشده است. متن کار می‌تواند دادهٔ شخصی باشد؛ فقط با رضایت صاحب حساب پیوند برقرار کنید. عملیات ایجاد شناسهٔ درخواست پایدار دارد و با revision ذخیره می‌شود؛ حذف و تغییر کارهای موجود خارج از ابزارهای این نسخه است. 
