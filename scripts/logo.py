"""Genera el logo de Nk's Bikers (SVG maestro + PNG de la app). Uso: python3 scripts/logo.py"""
import math, pathlib, subprocess

C = 512

def flame(angle, r0, length, width, sway):
    a = math.radians(angle)
    def p(r, off=0.0):
        d = a + math.radians(off)
        return f"{C + r*math.sin(d):.1f} {C - r*math.cos(d):.1f}"
    return (f"M{p(r0,-width)} C{p(r0+length*.45,-width*1.1)} {p(r0+length*.55,sway)} {p(r0+length,sway*1.3)} "
            f"C{p(r0+length*.62,sway+width*.9)} {p(r0+length*.4,width*1.2)} {p(r0,width)} Z")

def ring():
    outer = [flame(i*22.5, 318, 150 if i % 2 == 0 else 104, 10, 9) for i in range(16)]
    inner = [flame(i*22.5+11, 318, 76, 7, 6) for i in range(16)]
    return (f'<g fill="url(#fuego)">{"".join(f"<path d=\"{d}\"/>" for d in outer)}</g>'
            f'<g fill="#FFC233">{"".join(f"<path d=\"{d}\"/>" for d in inner)}</g>'
            f'<circle cx="{C}" cy="{C}" r="322" fill="none" stroke="url(#fuego)" stroke-width="22"/>')

# Ala izquierda; la derecha es su reflejo.
WING = ("M492 540 C430 520 372 470 352 400 C338 350 340 300 356 252 C300 292 262 340 250 398 "
        "C238 376 236 348 242 322 C206 374 200 440 224 492 C204 486 188 470 178 450 "
        "C180 516 214 566 268 590 C246 596 226 592 210 584 C240 634 292 660 350 654 "
        "C334 670 314 678 294 680 C366 708 450 670 492 612 Z")
FEATHERS = ["M470 560 C404 548 352 496 338 420", "M462 598 C388 604 318 570 282 516",
            "M452 628 C398 656 346 646 312 626"]
BODY = ("M512 388 C488 420 470 470 472 530 C474 590 494 630 512 652 "
        "C530 630 550 590 552 530 C554 470 536 420 512 388 Z")
HEAD = ("M512 418 C478 402 470 362 484 332 C478 306 486 272 514 250 C512 274 518 288 530 296 "
        "C534 272 548 258 566 250 C558 276 562 298 560 314 C572 322 590 330 606 350 "
        "C584 346 570 350 560 358 C560 390 540 412 512 418 Z")
TAIL = ["M512 620 C478 672 488 740 512 812 C536 740 546 672 512 620 Z",
        "M486 622 C438 660 420 718 430 778 C444 728 474 700 506 672 Z",
        "M538 622 C586 660 604 718 594 778 C580 728 550 700 518 672 Z"]

def phoenix():
    feathers = "".join(f'<path d="{d}" fill="none" stroke="#FFD166" stroke-width="10" stroke-linecap="round"/>' for d in FEATHERS)
    wing = f'<path d="{WING}" fill="url(#ave)"/>{feathers}'
    tail = "".join(f'<path d="{d}" fill="url(#ave)"/>' for d in TAIL)
    return (f'{tail}<g>{wing}</g><g transform="translate(1024 0) scale(-1 1)">{wing}</g>'
            f'<path d="{BODY}" fill="url(#ave)"/><path d="{HEAD}" fill="url(#ave)"/>'
            '<path d="M522 334 L546 330 L532 346 Z" fill="#14100E"/>')

DEFS = ('<defs><linearGradient id="ave" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#FFB000"/><stop offset=".55" stop-color="#FF6A00"/><stop offset="1" stop-color="#E03A00"/></linearGradient>'
        '<radialGradient id="fuego" gradientUnits="userSpaceOnUse" cx="512" cy="512" r="470">'
        '<stop offset=".65" stop-color="#FF8A00"/><stop offset=".82" stop-color="#F24E00"/><stop offset="1" stop-color="#B81D00"/></radialGradient></defs>')

def svg(body, bg=True):
    back = '<rect width="1024" height="1024" fill="#14100E"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">{DEFS}{back}{body}</svg>'

def render(name, content, size=1024):
    src = pathlib.Path(f"assets/{name}.svg"); src.write_text(content)
    subprocess.run(["rsvg-convert", "-w", str(size), "-h", str(size), str(src), "-o", f"assets/{name}.png"], check=True)

full = ring() + phoenix()
render("icon", svg(full))
render("logo", svg(full, bg=False))
# Android recorta los bordes del icono adaptable: se reduce al área segura.
render("android-icon-foreground", svg(f'<g transform="translate(174 174) scale(.66)">{full}</g>', bg=False))
render("favicon", svg(full), 48)
