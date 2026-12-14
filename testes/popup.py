"""Abre o painel na janela própria, como pelo ícone, e confere tamanho, reabertura, lugar e o modo sempre na frente."""
import pathlib, sys, tempfile
from playwright.sync_api import sync_playwright
from navegador import chromium
raiz = pathlib.Path(__file__).resolve().parent.parent
falhas = 0
def confere(nome, ok, extra=''):
    global falhas; falhas += not ok
    print(('ok    ' if ok else 'FALHA ') + nome, extra)
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(tempfile.mkdtemp(prefix='grab-free-games-'), executable_path=chromium(), headless=False, no_viewport=True, locale='pt-BR',
        args=['--headless=new', '--lang=pt-BR', '--screen-info={1920x1080}', '--host-resolver-rules=MAP * ~NOTFOUND', f'--disable-extensions-except={raiz / "extensao"}', f'--load-extension={raiz / "extensao"}'])
    sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
    eid = sw.url.split('/')[2]; aba = ctx.pages[0]; aba.wait_for_timeout(2500)
    paineis = lambda: [x for x in ctx.pages if 'painel.html' in x.url]
    confere('abre numa janela só', len(paineis()) == 1, [x.url for x in ctx.pages])
    pg = paineis()[0]
    janela = lambda: pg.evaluate('chrome.windows.getCurrent().then(j=>[j.type,j.left,j.top,j.width,j.height,j.state])')
    confere('é uma janela própria, do tamanho certo', janela()[0] == 'popup' and janela()[3] == 440, janela())
    larg = pg.evaluate('[innerWidth, document.documentElement.scrollWidth]')
    confere('nada passa da largura', larg[1] <= larg[0], larg)
    pg.evaluate("chrome.runtime.sendMessage({acao:'comecar',auto:false})"); aba.wait_for_timeout(500)
    pg.evaluate("chrome.runtime.sendMessage({acao:'painel'})"); aba.wait_for_timeout(700)
    confere('clicar de novo não abre outra', len(paineis()) == 1)
    pg.evaluate('chrome.windows.getCurrent().then(j=>chrome.windows.update(j.id,{left:300,top:120,width:620,height:700}))'); aba.wait_for_timeout(1200)
    confere('lembra o lugar', pg.evaluate("chrome.storage.local.get('janela').then(s=>s.janela.width)") == 620, pg.evaluate("chrome.storage.local.get('janela')"))
    pg.locator('#fixar').click(); aba.wait_for_timeout(1200)
    d = 'documentPictureInPicture.window'
    confere('manter na frente: o painel vai para a janela da frente', pg.evaluate(f"!!{d} && !!{d}.document.querySelector('#resgatar') && !document.querySelector('#resgatar') && {d}.getComputedStyle({d}.document.querySelector('.topo')).position === 'sticky'"))
    pg.evaluate("chrome.storage.local.set({ultimaBusca:Date.now(),buscando:false})"); aba.wait_for_timeout(400)
    confere('e continua se atualizando', 'Atualizado hoje' in pg.evaluate(f"{d}.document.querySelector('#situacao').textContent"))
    pg.get_by_role('button', name='Trazer para cá').click(); aba.wait_for_timeout(250)
    confere('volta para a janela de origem', pg.evaluate("!!document.querySelector('#resgatar')"))
    ctx.close()
sys.exit(bool(falhas))
