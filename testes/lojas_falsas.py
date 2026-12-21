"""Cópias mínimas da Epic e da Steam, servidas por HTTPS local só para os testes."""
import json, pathlib, re, ssl, threading
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

iso = lambda d: (datetime.now(timezone.utc) + timedelta(hours=d)).strftime('%Y-%m-%dT%H:%M:%S.000Z')
MOEDA = {'BR': 'BRL', 'DE': 'EUR'}
# Telas de pagamento de outros países: (o que aparece, pode confirmar?)
FORA = {
    'fora-euro': ('Price|59,99 €|Sale Discount|-59,99 €|VAT included if applicable|0,00 €', True), 'fora-iene': ('Price|¥4,200|¥0', True), 'fora-zloty': ('Cena|199,00 zł|0,00 zł', True), 'fora-sigla': ('TRY 0.00', True), 'fora-rand': ('R 899.00|R 0.00', True),
    'fora-imposto': ('Price|$59.99|Sales Tax|$0.00', False), 'fora-imposto2': ('$59.99|Tax $0.00', False), 'fora-euro-pago': ('59,99 €|Free returns', False), 'fora-desconhecida': ('XYZ 59.99|Feel free to ask', False),
}
def epic(slug, titulo, ini=-24, fim=70, cheio=9990):
    promo = [{'promotionalOffers': [{'startDate': iso(ini), 'endDate': iso(fim), 'discountSetting': {'discountPercentage': 0}}]}]
    return {'title': titulo, 'namespace': 'ns', 'id': slug, 'offerType': 'BASE_GAME', 'productSlug': slug, 'keyImages': [],
            'price': {'totalPrice': {'originalPrice': cheio, 'discountPrice': 0, 'currencyCode': MOEDA[E['pais']], 'currencyInfo': {'decimals': 2}}},
            'promotions': {'promotionalOffers': promo if ini < 0 else [], 'upcomingPromotionalOffers': promo if ini > 0 else []}}

E = {'logado': True, 'epic': [], 'donos': set(), 'pedidos': [], 'pacotes': [], 'steam_logado': True, 'steam_volta': False, 'steam_visitas': 0, 'steam_prazo': '', 'steam': [], 'captcha_ok': False, 'termos_ok': False, 'epic_fora': False, 'ig': [], 'ig_donos': set(), 'ig_logado': True, 'ig_paginas': [], 'amazon': 'sim', 'amazon_jogos': [], 'amazon_donos': set(), 'amazon_paginas': [], 'epic_ligada': False, 'extras': [], 'gog': [], 'gog_logado': True, 'pais': 'BR', 'pedidos_pais': set()}
# O GitHub responde com a versão instalada: nada de versão nova até o teste pedir.
INSTALADA = json.loads((pathlib.Path(__file__).resolve().parent.parent / 'extensao' / 'manifest.json').read_text(encoding='utf-8'))['version']
def release(v, zip=True):
    base = 'https://github.com/Ericklucenaa/grab-free-games/releases'
    return {'tag_name': f'v{v}', 'html_url': f'{base}/tag/v{v}', 'assets': [{'name': f'grab-free-games-{v}.zip', 'browser_download_url': f'{base}/download/v{v}/grab-free-games-{v}.zip'}] if zip else []}
E.update(github=release(INSTALADA), github_manifest={'version': INSTALADA}, github_pedidos=0)

PAGINA = """<!doctype html><meta charset=utf-8><title>{t}</title><egs-navigation isloggedin="{log}"></egs-navigation><h1>{t}</h1>
<button>Discover</button><button>Show more</button><button id=cta style="width:200px;height:40px">{cta}</button><button>Wishlist</button><button>Add to Cart</button><button>Get</button><div id=webPurchaseContainer></div><p id=fim></p>
<script>cta.onclick=()=>{{ {abre} }};
function quadro(){{const f=document.createElement('iframe');f.src='/{tela}?slug={s}';f.style='width:500px;height:400px';webPurchaseContainer.replaceChildren(f)}}
onmessage=()=>{{webPurchaseContainer.replaceChildren();cta.textContent='In Library';cta.disabled=true}}</script>"""
PEDIDO = """<!doctype html><meta charset=utf-8><body><p>Resumo do pedido</p><p>Preço R$ 99,90</p><p>Subtotal R$ 99,90</p><p>Total</p><p>{total}</p>
<button style="width:200px;height:40px">FAZER PEDIDO</button><div id=d></div><script>
document.querySelector('button').onclick=async()=>{{ {pedir} }};
async function envia(){{await fetch('/pedir?slug={s}',{{method:'POST'}});parent.postMessage('ok','*')}}</script>"""

UUID = 'a1db8f5b-f9c3-4004-84fc-ce90d0bb5872'
AMAZON = """<!doctype html><meta charset=utf-8><input type='hidden' name='csrf-key' value='ck'/>%(conta)s<h1>Jogo</h1>
<div data-a-target="buy-box"><button data-a-target="buy-box_call-to-action" %(off)s>Obter jogo</button></div><button data-a-target="LinkAccountButton">Link account</button><div id=d></div>
<script>document.querySelector('[data-a-target=buy-box_call-to-action]').onclick=async(e)=>{
if(!%(ligada)s){d.innerHTML='<div role=dialog data-a-target=LinkAccountModal>Vincule sua conta</div>';return}
e.target.disabled=true;await fetch('/pegar-amazon?id=%(id)s',{method:'POST'});
history.pushState({},'','/claims/%(slug)s/dp/%(id)s/details');
setTimeout(()=>{d.innerHTML='<h1>Sucesso</h1>'+(%(codigo)s?'<input type=text readonly value=YRXG7D62AF07ADCE5B>':'')},700)}</script>"""

class P(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def sai(self, corpo, tipo='text/html; charset=utf-8', cod=200, qualquer_origem=False):
        b = corpo.encode() if isinstance(corpo, str) else json.dumps(corpo).encode()
        self.send_response(cod); self.send_header('Content-Type', tipo if isinstance(corpo, str) else 'application/json')
        if qualquer_origem: self.send_header('Access-Control-Allow-Origin', '*')  # como a API do GitHub e o raw
        self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        u = urlparse(self.path); corpo = self.rfile.read(int(self.headers.get('Content-Length') or 0)).decode()
        if u.path.startswith('/developers/ajax/add-to-library/'):
            assert self.headers['X-CSRFToken'] == 'chave' and self.headers['Origin'] == 'https://freebies.indiegala.com'
            _, _, _, _, produto, s, dev = u.path.split('/'); assert (produto, dev) == (UUID, 'freebies')
            if not E['ig_logado']: return self.sai({'status': 'login', 'code': 'e100'})
            if s in E['ig_donos']: return self.sai({'status': 'added', 'code': 'e300'})
            E['ig_donos'].add(s); return self.sai({'status': 'ok', 'code': ''})
        if u.path == '/graphql':
            # O site real recusa pedido vindo de fora da página
            if self.headers['Origin'] != 'https://luna.amazon.com' or self.headers['csrf-token'] != 'ck': return self.sai('Invalid CORS request', cod=403)
            dentro = E['amazon'] != 'nao'; prime = E['amazon'] == 'sim'
            item = lambda x: {'id': x[0], 'assets': {'title': x[1], 'externalClaimLink': f'https://gaming.amazon.com/{x[2]}/dp/{x[0]}?ref_=a'}, 'offers': [{'id': 'o', 'startTime': iso(-9), 'endTime': iso(200), 'offerSelfConnection': {'eligibility': {'offerState': 'LIVE', 'isClaimed': x[0] in E['amazon_donos'], 'canClaim': prime and x[0] not in E['amazon_donos']} if dentro else None}}]}
            return self.sai({'data': {'currentUser': {'isSignedIn': dentro, 'isAmazonPrime': prime, 'isTwitchPrime': False}, 'games': {'items': [item(x) for x in E['amazon_jogos']]}}})
        if u.path == '/pegar-amazon': E['amazon_donos'].add(parse_qs(u.query)['id'][0]); return self.sai('{}')
        if u.path == '/pedir':
            s = parse_qs(u.query)['slug'][0]; E['pedidos'].append(s); E['donos'].add(s); return self.sai('{}')
        if u.path.startswith('/freelicense/addfreelicense'):
            q = parse_qs(corpo); assert q['sessionid'] == ['abc']
            E['pacotes'].append(int(q['subid'][0])); return self.sai('<p>ok</p>')
        self.sai('x', cod=404)
    def do_GET(self):
        u = urlparse(self.path); h = self.headers['Host'].split(':')[0]; c = u.path
        if h == 'api.github.com' and c == '/repos/Ericklucenaa/grab-free-games/releases/latest':
            E['github_pedidos'] += 1
            return self.sai(E['github'], qualquer_origem=True) if E['github'] else self.sai({'message': 'API rate limit exceeded'}, cod=403, qualquer_origem=True)
        if h == 'raw.githubusercontent.com' and c == '/Ericklucenaa/grab-free-games/main/extensao/manifest.json':
            return self.sai(E['github_manifest'], qualquer_origem=True)
        if c == '/about/': return self.sai(f'<!doctype html><div data-userinfo="{{&quot;logged_in&quot;:false,&quot;country_code&quot;:&quot;{E["pais"]}&quot;}}"></div>')
        if c in ('/freeGamesPromotions', '/search/results/', '/api/appdetails'):
            q = parse_qs(u.query); E['pedidos_pais'].add((c, (q.get('country') or q['cc'])[0], (q.get('locale') or q['l'])[0]))
        if c == '/freeGamesPromotions':
            if E['epic_fora']: return self.sai('erro', cod=503)
            return self.sai({'data': {'Catalog': {'searchStore': {'elements': E['epic']}}}})
        if h == 'www.gog.com' and c == '/': return self.sai('<script id="gogcom-store-state" type="application/json">{}</script>')
        if 'steam' in h and c == '/':  # abrir a loja renova o login, se ele só venceu
            E['steam_visitas'] += 1; E['steam_logado'] = E['steam_logado'] or E['steam_volta']; return self.sai('<!doctype html><title>Steam</title>')
        if c == '/userData.json': return self.sai({'isLoggedIn': E['gog_logado']})
        if h == 'freebies.indiegala.com':
            cab = '<div class="header-top-user">' + ('' if E['ig_logado'] else '<div class="header-top-notlogged">Login</div>') + '</div>'
            if c == '/': return self.sai('<!doctype html>' + cab + ''.join(f'<div class="products-col-inner x"><a class="fit-click" href="https://{h}/{x}" title="t"></a><img data-img-src="https://www.indiegalacdn.com/imgs/devs/freebies/products/{UUID}/prodmain/1.png"/><div class="left product-title">Gala {x}</div></div>' for x in E['ig']))
            E['ig_paginas'].append(c[1:])
            return self.sai('<!doctype html>' + cab + '<input name="csrfmiddlewaretoken" type="hidden" value="chave">' + ('' if E['ig_logado'] else '<a class="developer-product-download-button-login" href="#">ADD TO LIBRARY</a>'))
        if h == 'luna.amazon.com':
            conta = '<button data-a-target="sign-in-button">Entrar</button>' if E['amazon'] == 'nao' else '<p data-a-target="user-dropdown-first-name-text">Eu</p>' + ('<button data-a-target="try-prime-button">Try Prime</button>' if E['amazon'] == 'sem-prime' else '')
            m = re.match(r'/claims/([\w-]+)/dp/([\w.-]+?)(/details)?$', c)
            if not m: return self.sai("<!doctype html><input type='hidden' name='csrf-key' value='ck'/>" + conta)
            E['amazon_paginas'].append(m[1]); tem = m[2] in E['amazon_donos']
            return self.sai(AMAZON % {'conta': conta, 'id': m[2], 'slug': m[1], 'off': 'disabled' if tem else '', 'ligada': str(E['epic_ligada'] or not m[1].endswith('-epic')).lower(), 'codigo': str(m[1].endswith('-gog')).lower()})
        if c == '/api/giveaways': return self.sai(E['extras'] or {'status': 0})
        if c.startswith('/open/'):
            self.send_response(301); self.send_header('Location', c.replace('/open/', 'https://store.epicgames.com/p/')); self.send_header('Content-Length', '0'); self.end_headers(); return
        if c == '/giveaway/claim': E['gog'].append(1); return self.sai({} if len(E['gog']) == 1 else {'message': 'Already claimed'})
        if c == '/checkout':
            s = parse_qs(u.query)['slug'][0]
            if s in FORA: return self.sai('<!doctype html><meta charset=utf-8>' + ''.join(f'<p>{x}</p>' for x in FORA[s][0].split('|')) + f'<button style="width:200px;height:40px" onclick="fetch(`/pedir?slug={s}`,{{method:`POST`}}).then(()=>parent.postMessage(`ok`,`*`))">Add to library</button>')
            pedir = 'envia()' if s != 'captcha' else "d.innerHTML='<iframe src=/hcaptcha style=width:300px;height:300px></iframe>';const t=setInterval(async()=>{if((await (await fetch('/resolvido')).text())==='1'){clearInterval(t);d.innerHTML='';envia()}},300)"
            if s in ('so-a-vista', 'atras'): pedir = 'requestAnimationFrame(envia)'  # clicar escondido não basta
            # Pagamento novo: sem total e com o captcha já carregado, só que invisível
            return self.sai(PEDIDO.format(s=s, total='R$124.99' if s == 'biblio-pago' else 'R$0.00', pedir=pedir).replace('FAZER PEDIDO', 'Add to library').replace('<p>Preço R$ 99,90</p><p>Subtotal R$ 99,90</p><p>Total</p>', '<div style="opacity:0"><iframe src="/hcaptcha" style="width:300px;height:300px"></iframe></div>'))
        if c == '/purchase':
            s = parse_qs(u.query)['slug'][0]
            pedir = 'envia()'
            if s == 'captcha': pedir = "d.innerHTML='<iframe src=/hcaptcha style=width:300px;height:300px></iframe>';const t=setInterval(async()=>{if((await (await fetch('/resolvido')).text())==='1'){clearInterval(t);d.innerHTML='';envia()}},300)"
            return self.sai(PEDIDO.format(s=s, total='R$ 99,90' if s == 'pago' else 'a calcular' if s == 'ilegivel' else 'R$ 0,00', pedir=pedir))
        if c == '/resolvido': return self.sai('1' if E['captcha_ok'] else '0')
        if c == '/termos': return self.sai('1' if E['termos_ok'] else '0')
        if h == 'store.epicgames.com' and '/p/' not in c: return self.sai(f'<!doctype html><egs-navigation isloggedin="{str(E["logado"]).lower()}"></egs-navigation>')
        m = re.match(r'/en-US/p/([\w-]+)$', c)
        if m:
            s = m[1]
            cta = 'Na Biblioteca' if s in E['donos'] else 'Buy Now' if s == 'virou-pago' else 'Obter' if s == 'normal' else 'Get'
            abre = 'quadro()'
            if s == 'termos': abre = "const i=document.createElement('input');i.id='agree';i.type='checkbox';document.body.append(i);const t=setInterval(async()=>{if((await (await fetch('/termos')).text())==='1'){clearInterval(t);i.remove();quadro()}},300)"
            if s == 'contrato': abre = "const i=document.createElement('input');i.id='agree';i.type='checkbox';const b=document.createElement('button');b.textContent='Aceitar';b.onclick=()=>{if(i.checked){i.remove();b.remove();quadro()}};document.body.append(i,b)"
            if s == 'regiao': return self.sai('<!doctype html><meta charset=utf-8><button>Descobrir</button><h1>Este conteúdo está indisponível no momento em sua plataforma ou região.</h1>')
            if s == 'vazia': return self.sai('<!doctype html><button>Discover</button><main>404</main>')
            pagina = PAGINA.format(tela='checkout' if s in FORA or s in ('normal', 'zi-123', 'visivel', 'captcha', 'biblio-pago', 'so-a-vista', 'atras') else 'purchase', t=s, s=s, cta=cta, log='true' if E['logado'] else 'false', abre=abre)
            # Página que só se monta quando está à vista, como as que esperam requestAnimationFrame
            if s == 'visivel': pagina = pagina.replace('<button>Get</button>', '').replace('<script>', "<script>cta.textContent='';requestAnimationFrame(()=>{cta.textContent='Get'});", 1)
            if s == 'travado': pagina = pagina.replace('>Get<', '>Mistério<')
            return self.sai(pagina)
        if c == '/search/results/':
            linhas = ''.join(f'<a href="https://store.steampowered.com/app/{a["app"]}/X/" data-ds-appid="{a["app"]}"><div><img src="https://store.steampowered.com/i.jpg"><span class="title">{a["t"]}</span><span data-tooltip-html="Boas&lt;br&gt;{a["nota"]}% das 10 análises"></span><div data-price-final="0" data-discount="100"></div></div></a>' for a in E['steam'])
            return self.sai({'success': 1, 'results_html': linhas, 'total_count': len(E['steam'])})
        if c == '/api/appdetails':
            n = parse_qs(u.query)['appids'][0]; a = next(x for x in E['steam'] if str(x['app']) == n)
            d = {'type': a['tipo'], 'name': a['t'], 'price_overview': {'initial': 3799, 'currency': MOEDA[E['pais']]}, 'package_groups': [{'subs': [{'packageid': a['app'] + 5, 'is_free_license': False, 'price_in_cents_with_discount': 3799}, {'packageid': a['app'] + 1, 'is_free_license': True, 'price_in_cents_with_discount': 0}]}]}
            if a.get('base'): d['fullgame'] = {'appid': str(a['base']), 'name': 'Jogo Base'}
            return self.sai({n: {'success': True, 'data': d}})
        if c == '/dynamicstore/userdata/':
            return self.sai({'rgOwnedApps': [10, 20] if E['steam_logado'] else [], 'rgOwnedPackages': [1, *E['pacotes']] if E['steam_logado'] else []})
        m = re.match(r'/app/(\d+)/', c)
        if m and 'steam' in h:
            n = int(m[1]); conta = '<a id=account_pulldown>eu</a>' if E['steam_logado'] else ''
            f = lambda p, preco, ac: f'<div><form name="add_to_cart_{p}" action="{ac}" method=POST><input type=hidden name=sessionid value=abc><input type=hidden name=subid value={p}></form><div class="discount_final_price">{preco}</div></div>'
            return self.sai('<!doctype html>' + conta + E['steam_prazo'] + f(n + 5, 'R$ 37,99', 'https://store.steampowered.com/cart/') + f(n + 1, 'R$ 0,00', 'https://store.steampowered.com/freelicense/addfreelicense/'))
        self.sai('nada', cod=404 if c.endswith('jpg') else 200)

def daqui(dias):
    """Data no formato e no fuso da Steam."""
    from datetime import datetime, timedelta
    from zoneinfo import ZoneInfo
    t = datetime.now(ZoneInfo('America/Los_Angeles')) + timedelta(days=dias, minutes=-30)
    return f"{t.day} {t:%b} @ {t.hour % 12 or 12}:{t:%M}{'am' if t.hour < 12 else 'pm'}"

ThreadingHTTPServer.request_queue_size = 128
def ligar(cert, chave):
    s = ThreadingHTTPServer(('127.0.0.1', 0), P)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); ctx.load_cert_chain(cert, chave)
    s.socket = ctx.wrap_socket(s.socket, server_side=True)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s.server_address[1]
