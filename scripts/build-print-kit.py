#!/usr/bin/env python3
"""Build the Persian OneByOne print planner and portable Obsidian vault.

Requires reportlab and PyMuPDF. Persian shaping is performed by MuPDF's
HTML text engine, not by manually reversing strings. Run with
ONEBYONE_FONT_DIR=/path/to/Mikhak/fonts python scripts/build-print-kit.py.
"""
from __future__ import annotations

import html
import io
import json
import os
from pathlib import Path
import zipfile

import fitz
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "downloads"
VAULT = ROOT / "templates" / "obsidian"
FONT_DIR = Path(os.environ.get("ONEBYONE_FONT_DIR", ROOT / "public" / "assets" / "fonts"))
REGULAR = FONT_DIR / "Mikhak-Regular.ttf"
MEDIUM = FONT_DIR / "Mikhak-Medium.ttf"
INK = "#171717"
MUTED = "#67645F"
ACCENT = "#EF4B32"
LINE = "#DCD8D1"
PAPER = "#FFFFFF"
SOFT = "#F7F5F1"
WIDTH, HEIGHT = 595.276, 841.89
FA_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")


def num(n):
    return str(n).translate(FA_DIGITS)


def rgb(s):
    return tuple(int(s[i:i+2], 16) / 255 for i in (1, 3, 5))


class PrintBook:
    def __init__(self):
        self.doc = fitz.open()
        self.archive = fitz.Archive(str(FONT_DIR))
        self.page = None
        self.pages = []
        self.w, self.h = WIDTH, HEIGHT

    def new(self, title, subtitle, number, landscape=False):
        self.w, self.h = (HEIGHT, WIDTH) if landscape else (WIDTH, HEIGHT)
        # ReportLab supplies the clean page canvas; MuPDF handles shaped RTL text.
        buf = io.BytesIO()
        bg = canvas.Canvas(buf, pagesize=(self.w, self.h))
        bg.setFillColorRGB(1, 1, 1)
        bg.rect(0, 0, self.w, self.h, stroke=0, fill=1)
        bg.showPage()
        bg.save()
        source = fitz.open(stream=buf.getvalue(), filetype="pdf")
        self.doc.insert_pdf(source)
        source.close()
        self.page = self.doc[-1]
        self.pages.append(title)
        self.text("ONE BY ONE", 36, 25, 180, 25, 15, INK, rtl=False, weight=500)
        self.text("HADES / ONE THING AT A TIME", 36, 48, 235, 16, 8, MUTED, rtl=False)
        self.line(36, 75, self.w-36, 75, ACCENT, 2)
        self.text(title, 36, 91, self.w-72, 48, 27, INK, weight=500)
        self.text(subtitle, 36, 139, self.w-72, 30, 10, MUTED)
        self.line(36, self.h-43, self.w-36, self.h-43, LINE, 0.6)
        self.text("OneByOne · Hades", 36, self.h-36, 160, 20, 8, MUTED, rtl=False)
        self.text(f"برگهٔ {num(number)} از ۶   ·   برنامه‌ات را با تجربهٔ خودت تنظیم کن.", self.w-310, self.h-36, 274, 20, 8, MUTED)

    def text(self, content, x, y, w, h, size=11, color=INK, rtl=True, weight=400, align=None):
        direction = "rtl" if rtl else "ltr"
        align = align or ("right" if rtl else "left")
        # MuPDF resolves left/right alignment from paragraph direction. Map the
        # requested physical alignment explicitly, without changing text order.
        css_align = ({"right": "left", "left": "right"}.get(align, align) if rtl else align)
        css = f"""
        @font-face {{font-family: Mikhak;src: url('{REGULAR.name}');font-weight:400;}}
        @font-face {{font-family: Mikhak;src: url('{MEDIUM.name}');font-weight:500;}}
        * {{box-sizing:border-box;}}
        body {{margin:0;padding:0;direction:{direction};text-align:{css_align};}}
        p {{margin:0;padding:0;font-family:Mikhak;font-size:{size}pt;font-weight:{weight};color:{color};
        direction:{direction};text-align:{css_align};line-height:1.55;}}
        """
        markup = f'<p dir="{direction}" style="text-align:{css_align}">{html.escape(content).replace(chr(10), "<br>")}</p>'
        spare, scale = self.page.insert_htmlbox(fitz.Rect(x,y,x+w,y+h), markup, css=css, archive=self.archive, scale_low=1)
        if spare < 0 or scale < 0.999:
            raise ValueError(f"Text does not fit on page {len(self.doc)}: {content[:60]}")

    def line(self, x1, y1, x2, y2, color=LINE, width=0.6):
        self.page.draw_line((x1,y1),(x2,y2),color=rgb(color),width=width)

    def box(self, x, y, w, h, fill=None, stroke=LINE, radius=None):
        self.page.draw_rect(fitz.Rect(x,y,x+w,y+h), color=rgb(stroke) if stroke else None,
                            fill=rgb(fill) if fill else None, width=0.65, radius=radius)

    def label(self, title, x, y, w, subtitle=None):
        self.text(title, x, y, w, 25, 11, INK, weight=500)
        if subtitle:
            self.text(subtitle, x, y+23, w, 22, 8.5, MUTED)

    def rule_area(self, x, y, w, n=2, spacing=25):
        for i in range(n):
            self.line(x, y+i*spacing, x+w, y+i*spacing)

    def check(self, x, y, size=9):
        self.box(x,y,size,size)

    def field(self, title, x, y, w, h=59, helper=None):
        self.box(x,y,w,h,fill=SOFT)
        self.text(title,x+12,y+8,w-24,22,9,MUTED)
        if helper:
            self.text(helper,x+12,y+30,w-24,h-35,8,MUTED)
        else:
            self.line(x+14,y+h-12,x+w-14,y+h-12)

    def save(self):
        self.doc.set_metadata({"title":"OneByOne | برنامه‌ریز چاپی هادس", "author":"Hades", "subject":"برنامه‌ریزی روزانه و هفتگی؛ اقدام روشن و بازنگری", "keywords":"Hades OneByOne Persian planner RTL"})
        self.doc.set_toc([[1,title,i+1] for i,title in enumerate(self.pages)])
        target = OUT / "OneByOne-Print-Planner.pdf"
        self.doc.save(target, garbage=4, deflate=True)
        self.doc.close()
        return target


def daily(b):
    b.new("امروز، یکی‌یکی.", "برنامهٔ روزانه | جای کافی برای زندگیِ خارج از فهرست نگه دار.", 1)
    b.text("تاریخ: ............................      روز: ............................",36,176,523,25,11)
    b.field("زمان در دسترس · دقیقه",395,211,164)
    b.field("تعهدهای ثابت · دقیقه",215.5,211,164)
    b.field("فضای آزاد برای اتفاق‌ها · دقیقه",36,211,164)
    b.label("مهم‌ترین نتیجهٔ امروز",36,289,523)
    b.rule_area(36,340,523)
    # Task table: Persian reading order right to left.
    x,y,w=222,383,337
    b.label("کارهای انتخاب‌شده",x,y,w,"هر ردیف را با یک فعل قابل‌انجام شروع کن.")
    top=435
    b.box(x,top,w,28,fill=SOFT)
    b.text("گام بعدی",x+119,top+4,196,22,9)
    b.text("برآورد",x+65,top+4,48,22,8.5,align="center")
    b.text("واقعی",x+10,top+4,48,22,8.5,align="center")
    for i in range(5):
        yy=top+28+i*37
        b.line(x,yy+37,x+w,yy+37)
        b.check(x+w-16,yy+14)
        b.line(x+120,yy,x+120,yy+37)
        b.line(x+60,yy,x+60,yy+37)
    b.text("برآورد و زمان واقعی را به دقیقه بنویس.",x,top+220,w,22,8.5,MUTED)
    b.label("قرار با خودت",36,383,164,"برای کارهای مهم، زمان رزرو کن.")
    for i in range(6):
        yy=435+i*38
        b.text("از: ........  تا: ........",36,yy,164,20,8.5,MUTED)
        b.line(36,yy+33,200,yy+33)
    b.label("اگر … آنگاه …",36,685,523)
    b.text("اگر ................................................، آنگاه ................................................ .",36,717,523,27,10)
    b.text("پایان روز: چه پیش رفت؟ برای فردا چه چیزی را کوچک‌تر یا جابه‌جا می‌کنم؟",36,754,523,24,9,MUTED)
    b.line(36,786,559,786)


def weekly(b):
    b.new("یک هفته، با جا برای نفس‌کشیدن.","برنامهٔ هفتگی | اول تعهدهای ثابت، بعد کارهای مهم، بعد فضای آزاد.",2,True)
    b.text("هفتهٔ شروع‌شده از: ............................      نتیجهٔ مهم این هفته: ................................................................................",36,175,770,24,10)
    days=["شنبه","یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه"]
    gap=7
    col=(770-6*gap)/7
    for i,day in enumerate(days):
        x=b.w-36-col-i*(col+gap)
        b.box(x,216,col,231)
        b.box(x,216,col,35,fill=SOFT)
        b.text(day,x+5,222,col-10,26,12,weight=500,align="center")
        b.text("تاریخ: ..............",x+8,260,col-16,21,8.5,MUTED)
        b.text("قرارهای ثابت",x+8,291,col-16,22,9)
        b.rule_area(x+8,326,col-16,2,26)
        b.text("یک گام مهم",x+8,363,col-16,22,9)
        b.rule_area(x+8,399,col-16,2,26)
    b.field("ظرفیت کارِ قابل‌برنامه‌ریزی · دقیقه",562,468,244,65)
    b.field("مجموع برآوردِ کارها · دقیقه",299,468,244,65)
    b.field("چه چیزی را آگاهانه به بعد می‌سپارم؟",36,468,244,65)


def review(b):
    b.new("هفته را ببند. مسیر را روشن کن.","مرور هفتگی | پیشرفت را ببین؛ بعد تصمیم بگیر چه چیزی تغییر کند.",3)
    b.text("هفتهٔ: ............................      زمان مرور: ............................",36,178,523,26,11)
    blocks=[
        (221,"چه چیزی واقعاً جلو رفت؟","نتیجه و کارِ تمام‌شده را ثبت کن؛ کوچک هم حساب می‌شود.",3),
        (352,"چه چیزی متوقف ماند و چرا؟","ابهام، زمان ناکافی، وابستگی، تغییر اولویت یا مانع دیگر را مشخص کن.",3),
        (483,"برآوردهایم چقدر به واقعیت نزدیک بودند؟","یک کار را انتخاب کن: برآورد … دقیقه | واقعی … دقیقه | تغییر بعدی …",2),
        (589,"برای هفتهٔ بعد چه تصمیمی می‌گیرم؟","هر کارِ باز را آگاهانه انتخاب کن: ادامه، کوچک‌ترکردن، واگذاری، حذف.",3)
    ]
    for y,title,sub,n in blocks:
        b.label(title,36,y,523,sub)
        b.rule_area(36,y+64,523,n,24)
    b.field("یک تغییر کوچک برای هفتهٔ بعد",36,724,523,59)


def action(b):
    b.new("از «باید» به «وقتی که…».","کارت اقدام | آرزو را به یک رفتار روشن در یک موقعیت مشخص وصل کن.",4)
    steps=[
        (187,"خواسته","یک خواستهٔ مهم و شدنی انتخاب کن. چه چیزی را می‌خواهم جلو ببرم؟"),
        (284,"نتیجه","اگر جلو برود، چه نتیجهٔ مشخصی برایم دارد؟"),
        (381,"مانع","کدام مانع درونیِ اصلی ممکن است جلویم را بگیرد؟"),
        (478,"برنامه","اگر آن مانع یا نشانه ظاهر شود، دقیقاً چه کار کوچکی انجام می‌دهم؟")
    ]
    for y,title,sub in steps:
        b.text(title,480,y,79,25,13,ACCENT,weight=500)
        b.text(sub,36,y+3,425,27,10)
        b.rule_area(36,y+53,523,2,24)
    b.box(36,596,523,98,fill=SOFT)
    b.text("جملهٔ اقدام من",50,607,495,25,12,weight=500)
    b.text("اگر ........................................................................................................",50,640,495,24,10)
    b.text("آنگاه ...................................................................................................... .",50,669,495,24,10)
    b.text("نمونه: اگر بعد از صبحانه پشت میز نشستم، فایل پروژه را باز می‌کنم و پنج دقیقه طرح اولیه می‌نویسم.",36,713,523,43,9.5,MUTED)
    b.text("این صفحه از ساختار WOOP و برنامه‌های اگر/آنگاه الهام گرفته است. انتخاب گام و زمان با توست.",36,767,523,26,8.5,MUTED)


def habits(b):
    b.new("عادت، با یک شروع کوچک.","پیگیری چهار هفته | وقفه را ثبت کن و برنامه را تنظیم کن؛ لازم نیست از صفر شروع کنی.",5)
    b.text("از شنبهٔ: ............................      نشانه‌ها: ✓ انجام شد  |  ○ استراحتِ برنامه‌ریزی‌شده  |  × انجام نشد",36,177,523,29,9)
    days=["شنبه","یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه"]
    for k in range(2):
        y=225+k*245
        b.text(f"عادت {num(k+1)}: .................................................................................",36,y,523,27,12,weight=500)
        b.text("نشانهٔ شروع: .....................................    کوچک‌ترین انجامِ قابل‌قبول: .....................................",36,y+39,523,25,9.5)
        gx,gy,gw,gh=36,y+79,523,132
        labelw=63
        col=(gw-labelw)/7
        row=26.4
        b.box(gx,gy,gw,gh)
        b.box(gx,gy,gw,row,fill=SOFT)
        for i in range(1,5):b.line(gx,gy+i*row,gx+gw,gy+i*row)
        b.line(gx+gw-labelw,gy,gx+gw-labelw,gy+gh)
        for j,day in enumerate(days):
            xx=gx+gw-labelw-(j+1)*col
            if j<6:b.line(xx,gy,xx,gy+gh)
            b.text(day,xx+2,gy+3,col-4,22,8.5,align="center")
        for i in range(4):b.text(f"هفتهٔ {num(i+1)}",gx+gw-labelw+3,gy+(i+1)*row+3,labelw-6,22,9,align="center")
    b.label("بعد از چهار هفته",36,725,523,"کدام نشانه کمک کرد؟ آیا گامِ شروع باید کوچک‌تر شود؟")
    b.rule_area(36,781,523)


def guide(b):
    b.new("برنامه‌ات، در دستِ خودت.","راهنمای کوتاه | هر صفحه یک ابزار است؛ لازم نیست همه را هم‌زمان استفاده کنی.",6)
    rows=[
        (187,"صبح","ظرفیت واقعی روز را بنویس. یک نتیجهٔ مهم انتخاب کن و کارها را به گام‌های کوچک تبدیل کن."),
        (267,"هنگام کار","برای کار انتخاب‌شده زمان رزرو کن. استراحت و مدت تمرکز را با نیازت تنظیم کن؛ زمان واحدی برای همه وجود ندارد."),
        (347,"پایان روز","زمان واقعی و نتیجه را ثبت کن. کارِ ناتمام را آگاهانه به روز دیگر ببر یا کوچک‌تر کن."),
        (427,"پایان هفته","به کارهای تمام‌شده و مانع‌ها نگاه کن. فقط یک تغییر مشخص برای هفتهٔ بعد انتخاب کن.")
    ]
    for y,title,body in rows:
        b.text(title,460,y,99,30,14,ACCENT,weight=500)
        b.text(body,36,y,405,65,11)
        b.line(36,y+67,559,y+67)
    b.text("بر پایهٔ پژوهش؛ قابل‌تنظیم برای زندگی تو",36,523,523,29,14,weight=500)
    b.text("این ابزار از پژوهش‌های برنامه‌ریزی، نیت اجرایی و پایش پیشرفت استفاده می‌کند. اثربخشی خودِ OneByOne هنوز در مطالعهٔ مستقل سنجیده نشده است. تعداد کارها، فضای آزاد و طول جلسه، تنظیم‌های شخصی‌اند.",36,560,523,72,10,MUTED)
    b.text("منابع پایه",36,650,523,25,11,weight=500)
    refs=[
        "Aeon et al. (2021) · Time management · doi.org/10.1371/journal.pone.0245066",
        "Sheeran et al. (2024/2025) · Planning · doi.org/10.1080/10463283.2024.2334563",
        "Harkin et al. (2016) · Progress monitoring · doi.org/10.1037/bul0000025",
        "Wang et al. (2021) · Mental contrasting · doi.org/10.3389/fpsyg.2021.565202",
    ]
    for i,ref in enumerate(refs):
        b.text(ref,36,680+i*23,523,22,8.3,MUTED,rtl=False)
        doi = ref.split("doi.org/")[1]
        b.page.insert_link({"kind":fitz.LINK_URI,"from":fitz.Rect(36,680+i*23,559,702+i*23),"uri":"https://doi.org/"+doi})
    b.text("چاپ: اندازهٔ واقعی ۱۰۰٪ · کاغذ A4 · صفحهٔ هفته افقی است · برای استفادهٔ دوباره، هر صفحه را جدا چاپ کن.",36,774,523,23,8,MUTED)


def build_pdf():
    for font in (REGULAR,MEDIUM):
        if not font.is_file():
            raise FileNotFoundError(f"Missing {font.name}; set ONEBYONE_FONT_DIR to the Mikhak TTF directory.")
    OUT.mkdir(parents=True,exist_ok=True)
    b=PrintBook()
    for create in (daily,weekly,review,action,habits,guide):create(b)
    return b.save()


def zip_vault():
    dest=OUT/"OneByOne-Obsidian.zip"
    with zipfile.ZipFile(dest,"w",zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for f in sorted(VAULT.rglob("*")):
            if f.is_file():
                z.write(f,Path("OneByOne-Obsidian")/f.relative_to(VAULT))
    return dest


if __name__ == "__main__":
    print(build_pdf())
    print(zip_vault())
