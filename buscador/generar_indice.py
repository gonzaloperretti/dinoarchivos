# Regenera buscador/indice.json a partir de las páginas .htm.
# Uso, desde la raíz del repo:  python3 buscador/generar_indice.py .
import sys, json, re, pathlib
from html.parser import HTMLParser
root = pathlib.Path(sys.argv[1])
class P(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True); s.stack=[]; s.cap=None; s.buf={'title':[], 'body':[]}
    def handle_starttag(s, tag, attrs):
        if tag in ('br','img','input','meta','link','hr','wbr','area','col','param','source','embed'): 
            if s.cap: s.buf[s.cap].append(' ')
            return
        a = dict(attrs); i = a.get('id')
        tgt = 'title' if i=='sites-page-title' else 'body' if i=='sites-canvas-main-content' else None
        s.stack.append((tag, tgt))
        if tgt and not s.cap: s.cap = tgt
        if tag in ('script','style'): s.stack[-1] = (tag, '__skip')
        if s.cap and tag in ('p','div','li','tr','td','h1','h2','h3','h4','table'): s.buf[s.cap].append(' ')
    def handle_endtag(s, tag):
        while s.stack:
            t, tgt = s.stack.pop()
            if tgt == s.cap and tgt: s.cap = None
            if t == tag: break
    def handle_data(s, d):
        if s.cap and not any(t=='__skip' for _,t in s.stack): s.buf[s.cap].append(d)
import collections, html as H, os
names = collections.defaultdict(collections.Counter)
for p in root.rglob('*.htm'):
    if 'externos' in p.parts or '.git' in p.parts: continue
    for href, txt in re.findall(r'<a[^>]*href="([^"#?]+\.htm)"[^>]*>(.*?)</a>', p.read_text('utf-8'), re.S):
        txt = re.sub(r'\s+',' ',H.unescape(re.sub(r'<[^>]+>','',txt))).strip().lstrip('>').strip()
        if txt:
            tgt = os.path.normpath(os.path.join(str(p.parent.relative_to(root)), href)).replace(os.sep,'/')
            names[tgt][txt]+=1
def nice(rel, fallback):
    for n,_ in (names.get(rel) or {}).most_common() if names.get(rel) else []:
        if not re.match(r'(?i)(leer|ver |clic|click|aqu|ac[aá]\b|here|link|enlace)', n) and len(n) > 1: return n
    return fallback
out = []
for p in sorted(root.rglob('*.htm')):
    rel = p.relative_to(root).as_posix()
    if rel.startswith(('externos/','.git')) or rel in ('system.htm','buscar.htm','index.htm') or rel.startswith('system/'): continue
    x = P(); x.feed(p.read_text('utf-8'))
    title = re.sub(r'\s+',' ',''.join(x.buf['title'])).strip()
    body = re.sub(r'\s+',' ',''.join(x.buf['body'])).strip()
    if not title:
        m = re.search(r'<title>([^<]*)</title>', p.read_text('utf-8')); title = (m.group(1) if m else rel).replace(' - DinoArchivos','')
    top = rel.split('/')[0]; top = top if top.endswith('.htm') else top + '.htm'
    SECT = {'arboles':'Competencias','busquedas':'Búsquedas','eventos':'Eventos','inventarios':'Inventarios','mapas':'Mapas','zonas':'Zonas'}
    sec = SECT.get(top[:-4]) or nice(top, top[:-4])
    if top == rel: sec = ''
    t0 = SECT.get(rel[:-4])
    if rel in ('index.htm','home.htm'): sec = ''
    out.append({'u': rel, 't': t0 or nice(rel, title), 's': sec, 'x': body})
(root/'buscador').mkdir(exist_ok=True)
(root/'buscador'/'indice.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',',':')), 'utf-8')
print(len(out), 'páginas', round(len((root/'buscador'/'indice.json').read_bytes())/1024), 'KB', sum(1 for o in out if len(o['x'])<20), 'casi vacías')
print([ (o['u'],o['t'],o['x'][:80]) for o in out[:3]])
