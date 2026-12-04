# Robot de fotos: baja fotos reales de Wikimedia Commons, las recorta y arma la vista previa (og.jpg) e íconos.
import json, io, os, sys, urllib.request, urllib.parse
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageFilter
UA = {'User-Agent': 'VibrasPositivasHM-Barberia/1.0 (haroldco45@users.noreply.github.com)'}
SITIO = os.environ.get('SITIO', 'barberia-turnos.netlify.app')
NOMBRE = os.environ.get('NOMBRE', 'LA BARBERÍA')
def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()
def api(params):
    params.update(format='json', formatversion=2)
    return json.loads(get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(params)))
def candidatos(q, n=12):
    d = api(dict(action='query', generator='search', gsrsearch=q + ' filetype:bitmap', gsrnamespace=6, gsrlimit=n,
                 prop='imageinfo', iiprop='url|size|mime|extmetadata', iiurlwidth=1800))
    pages = sorted(d.get('query', {}).get('pages', []), key=lambda p: p.get('index', 99))
    return pages
def info_archivo(nombre):
    d = api(dict(action='query', titles='File:' + nombre, prop='imageinfo', iiprop='url|size|mime|extmetadata', iiurlwidth=1800))
    return d['query']['pages']
fotos = json.load(open('fotos.json'))
usados = set(); creditos = {}
os.makedirs('img', exist_ok=True)
for clave, c in fotos.items():
    if clave.startswith('_'): continue
    pages = info_archivo(c['archivo']) if c.get('archivo') else candidatos(c['buscar'])
    salto = int(c.get('saltar', 0))
    ok = False
    for p in pages:
        ii = (p.get('imageinfo') or [{}])[0]
        if ii.get('mime') not in ('image/jpeg', 'image/png') or ii.get('width', 0) < 900: continue
        if p['title'] in usados: continue
        if salto: salto -= 1; continue
        try:
            im = Image.open(io.BytesIO(get(ii.get('thumburl') or ii['url']))).convert('RGB')
        except Exception as e:
            print('fallo', p['title'], e); continue
        im = ImageOps.fit(im, (c['ancho'], c['alto']), Image.LANCZOS, centering=(0.5, 0.45))
        im.save(f'img/{clave}.jpg', quality=82, optimize=True, progressive=True)
        meta = ii.get('extmetadata', {})
        creditos[clave] = {'archivo': p['title'], 'pagina': ii.get('descriptionurl'),
                           'autor': (meta.get('Artist', {}).get('value') or '')[:200], 'licencia': meta.get('LicenseShortName', {}).get('value')}
        usados.add(p['title']); ok = True
        print(clave, '<-', p['title']); break
    if not ok: print('SIN FOTO para', clave, file=sys.stderr)
json.dump(creditos, open('img/creditos.json', 'w'), ensure_ascii=False, indent=1)

# Fuentes
def fuente(url, tam):
    try: return ImageFont.truetype(io.BytesIO(get(url)), tam)
    except Exception: return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', tam)
OSW = 'https://github.com/google/fonts/raw/main/ofl/oswald/Oswald%5Bwght%5D.ttf'
# Vista previa para compartir el enlace (1200x630)
base = Image.open('img/hero1.jpg').convert('RGB')
og = ImageOps.fit(base, (1200, 630), Image.LANCZOS)
sombra = Image.new('L', (1200, 630)); ds = ImageDraw.Draw(sombra)
for x in range(1200): ds.line([(x, 0), (x, 630)], fill=int(245 * max(0, 1 - x / 1050) ** 0.55))
og = Image.composite(Image.new('RGB', (1200, 630), (15, 13, 12)), og, sombra)
d = ImageDraw.Draw(og)
for i in range(0, 1300, 56):  # franja de barbería
    for j, col in enumerate([(200, 56, 46), (255, 255, 255), (47, 95, 168), (255, 255, 255)]):
        x = i + j * 14; d.polygon([(x, 0), (x + 14, 0), (x + 4, 14), (x - 10, 14)], fill=col)
f1 = fuente(OSW, 104); f2 = fuente(OSW, 44); f3 = fuente(OSW, 30)
d.text((60, 120), NOMBRE, font=f1, fill=(243, 237, 230))
d.text((62, 250), 'PIDE TU TURNO DESDE EL CELULAR', font=f2, fill=(226, 165, 79))
d.text((62, 315), 'Corte · Barba · Mixto', font=f2, fill=(230, 220, 207))
d.rounded_rectangle((60, 470, 60 + d.textlength(SITIO, font=f3) + 48, 530), 30, fill=(226, 165, 79))
d.text((84, 476), SITIO, font=f3, fill=(26, 18, 10))
d.text((62, 560), 'Vibras Positivas HM', font=f3, fill=(168, 157, 146))
og.save('img/og.jpg', quality=86, optimize=True)
# Íconos: foto real recortada con borde dorado
for n in (192, 512):
    ic = ImageOps.fit(Image.open('img/corte.jpg'), (n, n), Image.LANCZOS)
    dd = ImageDraw.Draw(ic); w = max(4, n // 28)
    dd.rectangle((0, 0, n - 1, n - 1), outline=(226, 165, 79), width=w)
    ic.save(f'img/icono-{n}.png', optimize=True)
print('listo')
