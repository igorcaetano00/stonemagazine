"""Gera as imagens de marca do Stone Magazine: uma por editoria, OG geral, logo e favicon.
Textura de veios de pedra procedural (sem fotos de terceiros)."""
import math, random, sys, os
import cairocffi as cairo
from PIL import Image

OUT = sys.argv[1]
W, H = 1200, 675
COPPER = (0xC0/255, 0x5A/255, 0x24/255)
PAPER = (0xF5/255, 0xF7/255, 0xFA/255)

def hexrgb(h):
    h = h.lstrip("#"); return tuple(int(h[i:i+2], 16)/255 for i in (0, 2, 4))

EDS = [
    ("mercado", "MERCADO", "MARKET", "#2C4A66", "#122334", 11),
    ("arquitetura", "ARQUITETURA & DESIGN", "ARCHITECTURE & DESIGN", "#7A8794", "#2E3944", 23),
    ("exportacao", "EXPORTAÇÃO BR · US", "EXPORTS BR · US", "#9A5A2E", "#3A2410", 37),
    ("tecnologia", "TECNOLOGIA & MÁQUINAS", "TECH & MACHINERY", "#3C4F60", "#18222D", 41),
    ("feiras", "FEIRAS & EVENTOS", "TRADE SHOWS", "#2F5D52", "#10221C", 53),
]

def veios(ctx, seed, claro=True):
    rnd = random.Random(seed)
    # veios principais: curvas longas e finas, como mármore/quartzito
    for i in range(34):
        x0 = rnd.uniform(-200, W)
        y0 = rnd.uniform(-100, H + 100)
        ang = rnd.uniform(-0.55, -0.15)
        comp = rnd.uniform(600, 1500)
        x3 = x0 + math.cos(ang) * comp
        y3 = y0 + math.sin(ang) * comp + rnd.uniform(-120, 120)
        cx1, cy1 = x0 + comp * 0.33, y0 + rnd.uniform(-180, 180)
        cx2, cy2 = x0 + comp * 0.66, y3 + rnd.uniform(-180, 180)
        a = rnd.uniform(0.03, 0.16) if i % 5 else rnd.uniform(0.18, 0.30)
        largura = rnd.uniform(0.6, 2.4) if i % 7 else rnd.uniform(3, 7)
        ctx.set_source_rgba(1, 1, 1, a) if claro else ctx.set_source_rgba(0, 0, 0, a)
        ctx.set_line_width(largura)
        ctx.move_to(x0, y0); ctx.curve_to(cx1, cy1, cx2, cy2, x3, y3); ctx.stroke()
    # veio de cobre (assinatura da marca)
    ctx.set_source_rgba(*COPPER, 0.55)
    ctx.set_line_width(2.2)
    y = rnd.uniform(H * 0.35, H * 0.65)
    ctx.move_to(-20, y + 120)
    ctx.curve_to(W * 0.3, y - 60, W * 0.6, y + 90, W + 20, y - 140)
    ctx.stroke()

def estratos(ctx):
    ctx.set_source_rgba(1, 1, 1, 0.05)
    ctx.set_line_width(1)
    for yy in range(0, H, 3):
        ctx.move_to(0, yy + 0.5); ctx.line_to(W, yy + 0.5)
    ctx.stroke()

def fundo(ctx, c1, c2, seed):
    g = cairo.LinearGradient(0, 0, W, H)
    g.add_color_stop_rgb(0, *hexrgb(c1)); g.add_color_stop_rgb(1, *hexrgb(c2))
    ctx.set_source(g); ctx.paint()
    veios(ctx, seed)
    estratos(ctx)
    # vinheta para legibilidade do texto
    v = cairo.LinearGradient(0, H * 0.45, 0, H)
    v.add_color_stop_rgba(0, 0, 0, 0, 0); v.add_color_stop_rgba(1, 0, 0, 0, 0.45)
    ctx.set_source(v); ctx.paint()

def texto(ctx, s, fam, tam, x, y, cor=(1, 1, 1), alpha=1):
    ctx.select_font_face(fam, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(tam); ctx.set_source_rgba(*cor, alpha)
    ctx.move_to(x, y); ctx.show_text(s)
    return ctx.text_extents(s)

def wordmark(ctx, x, y, tam, cor_stone=(1, 1, 1), cor_mag=COPPER, a_mag=1):
    e = texto(ctx, "STONE", "Libre Franklin Black", tam, x, y, cor_stone)
    texto(ctx, "MAGAZINE", "Libre Franklin SemiBold", tam, x + e[4], y, cor_mag, a_mag)

def salvar(surface, nome, q=84):
    png = os.path.join(OUT, nome.replace(".jpg", ".tmp.png"))
    surface.write_to_png(png)
    Image.open(png).convert("RGB").save(os.path.join(OUT, nome), quality=q, progressive=True)
    os.remove(png)

for eid, pt, en, c1, c2, seed in EDS:
  for k in (1, 2, 3):
    s = cairo.ImageSurface(cairo.FORMAT_RGB24, W, H); ctx = cairo.Context(s)
    fundo(ctx, c1, c2, seed * k + k * 101)
    wordmark(ctx, 56, 86, 30, cor_mag=(1, 1, 1), a_mag=0.7)
    ctx.set_source_rgb(*COPPER); ctx.rectangle(56, H - 132, 64, 6); ctx.fill()
    texto(ctx, pt, "Libre Franklin ExtraBold", 50, 56, H - 74)
    texto(ctx, en, "Libre Franklin SemiBold", 22, 58, H - 38, alpha=0.7)
    salvar(s, f"{eid}-{k}.jpg")
    # miniatura quadrada só com a textura (sem texto), para listas laterais
    t = cairo.ImageSurface(cairo.FORMAT_RGB24, 240, 240); tc = cairo.Context(t)
    tc.scale(240 / 420, 240 / 420); tc.translate(-700, -60)
    fundo(tc, c1, c2, seed * k + k * 101)
    salvar(t, f"{eid}-{k}-t.jpg", q=80)

# OG geral
s = cairo.ImageSurface(cairo.FORMAT_RGB24, W, H); ctx = cairo.Context(s)
fundo(ctx, "#13294A", "#0B1626", 7)
wordmark(ctx, 70, H / 2 + 10, 92)
texto(ctx, "Rochas naturais · Arquitetura · Construção", "Libre Franklin SemiBold", 30, 74, H / 2 + 70, alpha=0.85)
texto(ctx, "BRASIL · USA", "Libre Franklin ExtraBold", 22, 74, H / 2 + 112, COPPER)
salvar(s, "og.jpg")

# Logo 600x120 (fundo branco, para o Google)
s = cairo.ImageSurface(cairo.FORMAT_RGB24, 600, 120); ctx = cairo.Context(s)
ctx.set_source_rgb(1, 1, 1); ctx.paint()
wordmark(ctx, 18, 80, 58, cor_stone=hexrgb("#122334"))
s.write_to_png(os.path.join(OUT, "logo.png"))

# Favicon SVG
with open(os.path.join(OUT, "favicon.svg"), "w") as f:
    f.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#0F1E33"/>'
            '<path d="M6 44 C 22 30, 38 52, 58 22" stroke="#C05A24" stroke-width="5" fill="none" stroke-linecap="round"/>'
            '<text x="32" y="38" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="30" fill="#F5F7FA">S</text></svg>')
print("imagens geradas")
