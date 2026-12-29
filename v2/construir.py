# Genera v2/index.html a partir de dashboard.html: la mateixa lògica, amb el disseny i la navegació de la 2.0.
# Cal tornar-lo a executar cada vegada que es canviï dashboard.html:  python3 v2/construir.py
import hashlib, pathlib
ARREL = pathlib.Path(__file__).resolve().parent.parent
html = (ARREL / 'dashboard.html').read_bytes().decode('utf-8')
nl = '\r\n' if '\r\n' in html else '\n'
versio = lambda f: hashlib.sha1((ARREL / 'v2' / f).read_bytes()).hexdigest()[:8]

def canvia(vell, nou):
    global html
    assert html.count(vell) == 1, (vell, html.count(vell))
    html = html.replace(vell, nou)

canvia('<head>', '<head>' + nl + '    <base href="../">' + nl + '    <meta name="robots" content="noindex">')
canvia('</head>', f'    <link rel="stylesheet" href="v2/v2.css?v={versio("v2.css")}">{nl}</head>')
canvia('</body>', f'    <script src="v2/v2.js?v={versio("v2.js")}"></script>{nl}</body>')
(ARREL / 'v2' / 'index.html').write_bytes(html.encode('utf-8'))
print('v2/index.html generat')
