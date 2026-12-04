# Baja miniaturas de varias opciones para escoger fotos a mano (luego se fijan en fotos.json)
import json, io, os, urllib.request, urllib.parse
from PIL import Image, ImageOps
UA = {'User-Agent': 'VibrasPositivasHM-Barberia/1.0 (haroldco45@users.noreply.github.com)'}
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
os.makedirs('cand', exist_ok=True); lista = {}
for i, q in enumerate(json.load(open('candidatos.json'))):
    p = dict(action='query', generator='search', gsrsearch=q + ' filemime:image/jpeg', gsrnamespace=6, gsrlimit=12, prop='imageinfo', iiprop='url|size', iiurlwidth=400, format='json', formatversion=2)
    pages = sorted(json.loads(get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(p))).get('query', {}).get('pages', []), key=lambda x: x.get('index', 99))
    j = 0
    for pg in pages:
        ii = pg['imageinfo'][0]
        if ii.get('width', 0) < 1000: continue
        try: im = Image.open(io.BytesIO(get(ii['thumburl']))).convert('RGB')
        except Exception: continue
        ImageOps.fit(im, (300, 300)).save(f'cand/{i}-{j}.jpg', quality=70); lista[f'{i}-{j}'] = pg['title'][5:]; j += 1
        if j == 8: break
json.dump(lista, open('cand/lista.json', 'w'), ensure_ascii=False, indent=1)
