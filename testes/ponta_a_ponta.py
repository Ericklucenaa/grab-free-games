"""Carrega a extensão num Chromium isolado e resgata nas lojas falsas. Não toca em conta nenhuma."""
import json, pathlib, re, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright
import lojas_falsas as L
from navegador import chromium

raiz = pathlib.Path(__file__).resolve().parent.parent
tmp = pathlib.Path(tempfile.mkdtemp(prefix='grab-free-games-'))
subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=teste', '-keyout', str(tmp / 'k.pem'), '-out', str(tmp / 'c.pem')], check=True, capture_output=True)
porta = L.ligar(tmp / 'c.pem', tmp / 'k.pem')
E = L.E
E['epic'] = [L.epic('normal', 'Jogo Normal'), L.epic('pago', 'Total Cobrado'), L.epic('virou-pago', 'Virou Pago'), L.epic('meu', 'Já Tenho'), L.epic('surpresa', 'Mystery Game 2', 90, 120, 0)]
E['donos'] = {'meu'}
E['steam'] = [dict(app=100, t='Jogo &amp; Cia', tipo='game', nota=90), dict(app=200, t='Pacote Extra', tipo='dlc', nota=80, base=999), dict(app=10, t='Da Biblioteca', tipo='game', nota=80)]

E['ig'] = ['horta', 'antigo']; E['ig_donos'] = {'antigo'}
E['amazon_jogos'] = [('am.item.1', 'Vai Pra Epic', 'vai-epic'), ('am.item.2', 'Outro Da Epic', 'outro-epic'), ('am.item.3', 'No App', 'app-aga'), ('am.item.4', 'Com Codigo', 'codigo-gog'), ('am.item.5', 'Ja Peguei', 'peguei-aga')]; E['amazon_donos'] = {'am.item.5'}
gp = lambda i, t, plat, slug: dict(id=i, title=t, platforms=plat, type='Game', worth='$4.99', thumbnail='', end_date='N/A', open_giveaway_url=f'https://www.gamerpower.com/open/{slug}')
E['extras'] = [gp(1, 'Zi (Epic Games) Giveaway', 'PC, Epic Games Store', 'zi-123'), gp(2, 'Jogo Normal (Epic Games) Giveaway', 'PC, Epic Games Store', 'normal'), gp(3, 'GigaBash (Stove) Giveaway', 'PC', 'giga'), gp(4, 'Alien (GOG) Giveaway', 'PC, GOG', 'alien')]

falhas = 0
def loja(nome, liga):
    aba('Contas'); pg.get_by_role('switch', name=f'Usar {nome}').set_checked(liga); pg.wait_for_timeout(300); aba('Ofertas')
def aba(nome): pg.get_by_role('tab', name=nome).click()
def ajustes():
    with ctx.expect_page() as nova: pg.get_by_role('button', name='Configurações').click()
    nova.value.on('pageerror', lambda e: erros.append(str(e))); nova.value.locator('#ajustes').wait_for(); return nova.value
def confere(nome, ok, extra=''):
    global falhas; falhas += not ok
    print(('ok    ' if ok else 'FALHA ') + nome, '' if ok else extra, flush=True)

E['steam_prazo'] = f"<p>Free to keep when you get it before {L.daqui(6)}.</p>"
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(str(tmp / 'perfil'), executable_path=chromium(), headless=False, viewport={'width': 424, 'height': 780}, locale='pt-BR', accept_downloads=True,
        args=['--headless=new', '--lang=pt-BR', f'--disable-extensions-except={raiz / "extensao"}', f'--load-extension={raiz / "extensao"}', '--ignore-certificate-errors', f'--host-resolver-rules=MAP * 127.0.0.1:{porta}'])
    sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
    eid = sw.url.split('/')[2]
    pg = ctx.new_page(); erros = []; pg.wait_for_timeout(1500)
    confere('ao instalar, o painel abre sozinho numa janela', sum('painel.html' in x.url for x in ctx.pages) == 1, [x.url for x in ctx.pages])
    [x.close() for x in ctx.pages if 'painel.html' in x.url]
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.goto(f'chrome-extension://{eid}/painel.html')
    est = lambda: pg.evaluate('chrome.storage.local.get(null)')
    of = lambda i: est()['ofertas'].get(i, {})
    def ate(f, s=40):
        fim = time.time() + s
        while time.time() < fim:
            try:
                if f(): return True
            except Exception as e:  # trocar o idioma recarrega a página no meio da conferência
                if 'context was destroyed' not in str(e): raise
            pg.wait_for_timeout(250)
        return False

    sw.on('console', lambda m: print('   [fundo]', m.text) if 'extras' in m.text or m.type == 'error' else None)
    confere('busca sozinha ao instalar', ate(lambda: est().get('ultimaBusca')))
    confere('primeira vez: abre a apresentação', pg.locator('#inicio').is_visible() and not pg.locator('#painel').is_visible())
    seletor = pg.locator('#inicio [name=idioma]'); confere('primeira tela: idioma do Chrome já escolhido', seletor.input_value() == 'pt' and seletor.is_visible())
    for codigo, botao in (('es', 'Continuar'), ('en', 'Continue'), ('pt', 'Continuar')):
        seletor.select_option(codigo); confere(f'primeira tela troca para {codigo}', ate(lambda: est()['config'].get('idioma') == codigo and pg.locator('#avancar').inner_text() == botao and pg.evaluate('document.documentElement.lang')[:2] == codigo, 8))
    pg.get_by_role('button', name='Continuar').click(); confere('apresentação mostra as contas', pg.get_by_role('button', name='Verificar login: Steam').is_visible())
    pg.get_by_role('button', name='Continuar').click(); pg.locator('#inicio [value=auto]').check()
    confere('modo automático pede autorização no botão', pg.locator('#avancar').inner_text() == 'Autorizar e começar')
    pg.locator('#inicio [name=modo]:not([value=auto])').check(); pg.get_by_role('button', name='Começar', exact=True).click(); pg.locator('#painel').wait_for()
    confere('escolheu manual: automático fica desligado', est()['config']['iniciado'] and not est()['config']['auto'])
    pg.evaluate("chrome.runtime.sendMessage({acao:'config',mudanca:{auto:true,autorizado:1}})"); pg.wait_for_timeout(300)
    confere('automático não liga sem autorização', not est()['config']['auto'] and not est()['config']['autorizado'])
    confere('DLC sem o jogo: mostra o nome dela, o do jogo e o prazo', all(t in pg.locator('#dlcs').inner_text() for t in ('DLCs de jogos que você não tem 1', 'Pacote Extra', 'Precisa de Jogo Base', 'De R$', 'por grátis, acaba em 5 dias')) and pg.locator('#grade').get_by_text('Pacote Extra').count() == 0, pg.locator('#dlcs').inner_text())
    pg.locator('#ver-dlcs').click(); confere('atalho no topo leva às DLCs', pg.evaluate("(e=>e.getBoundingClientRect().top<innerHeight&&document.activeElement===e)(document.querySelector('#dlcs summary'))"))
    with ctx.expect_page() as nova: pg.get_by_role('button', name='Ver o jogo Jogo Base').click()
    confere('e leva ao jogo principal', '/app/999/' in nova.value.url, nova.value.url); nova.value.close()
    confere('jogo da biblioteca da Steam já sai marcado', of('steam:app:10').get('estado') == 'ja-tinha')
    confere('título com & aparece certo', pg.get_by_text('Jogo & Cia').count() == 1)
    aba('Em breve'); confere('próximo grátis aparece', pg.get_by_text('Jogo surpresa').count() == 1)
    pg.get_by_role('button', name='Lembrar de Jogo surpresa').click()
    confere('lembrete fica ligado e com alarme', ate(lambda: pg.get_by_text('Lembrete ativo').is_visible(), 5) and pg.evaluate("chrome.alarms.get('lembrete|epic:ns:surpresa').then(a=>a.scheduledTime>Date.now()+3600e3)"), est()['lembretes'])
    aba('Ofertas')

    pg.wait_for_timeout(3000)
    confere('não resgata nada antes da escolha', not E['pedidos'] and not E['pacotes'] and not E['gog'] and E['ig_donos'] == {'antigo'} and E['amazon_donos'] == {'am.item.5'})
    confere('filtros mostram as plataformas com quantidade', [x.replace('\n', ' ') for x in pg.locator('#filtros button').all_inner_texts()] == ['Todas 13', 'Epic 5', 'Steam 1', 'GOG 1', 'IndieGala 2', 'Amazon 4'], pg.locator('#filtros button').all_inner_texts())
    antes = pg.locator('#resgatar').inner_text(); [loja(n, False) for n in ('IndieGala', 'GOG', 'Amazon Prime')]; pg.wait_for_timeout(600)
    confere('desmarcar muda o total do botão', antes == 'Resgatar 13 jogos' and pg.locator('#resgatar').inner_text() == 'Resgatar 6 jogos', (antes, pg.locator('#resgatar').inner_text()))
    confere('marcar ou desmarcar não resgata', not E['pedidos'] and not E['pacotes'])
    # Escolha jogo a jogo
    E['ig'].append('chato'); E['ig'].append('depois'); pg.evaluate("chrome.runtime.sendMessage({acao:'buscar'})"); loja('IndieGala', True)
    ate(lambda: of('indiegala:depois')); ate(lambda: not est()['buscando'])
    pg.get_by_role('checkbox', name='Resgatar Gala depois').uncheck()
    confere('desmarcar um jogo muda o total', ate(lambda: pg.locator('#marcados').inner_text() == '9 de 10', 5) and of('indiegala:depois')['marcada'] is False, pg.locator('#marcados').inner_text())
    pg.locator('#filtros').get_by_role('button', name='IndieGala').click()
    confere('filtro por plataforma', pg.locator('#grade .jogo').count() == 4 and pg.locator('#marcados').inner_text() == '3 de 4' and 'fora do filtro' in pg.locator('#depois').inner_text(), pg.locator('#depois').inner_text())
    pg.locator('#filtros').get_by_role('button', name='Todas').click(); pg.locator('#busca').fill('HORTÁ')
    confere('busca por nome, sem ligar para acento', pg.locator('#grade h3').all_inner_texts() == ['Gala horta'], pg.locator('#grade h3').all_inner_texts()); pg.locator('#busca').fill('')
    pg.locator('#ordem').select_option('nome'); nomes = pg.locator('#grade h3').all_inner_texts()
    confere('ordena por nome', nomes == sorted(nomes, key=lambda t: t.lower().replace('á', 'a')) and len(nomes) == 10, nomes); pg.locator('#ordem').select_option('fim')
    pg.get_by_role('button', name='Descartar Gala chato').click()
    confere('descartar tira da lista e oferece desfazer', ate(lambda: pg.locator('#descartados summary').inner_text() == 'Descartados 1' and pg.get_by_text('Gala chato descartado').is_visible(), 5) and pg.get_by_role('checkbox', name='Resgatar Gala chato').count() == 0)
    pg.get_by_role('button', name='Desfazer').click()
    confere('desfazer traz de volta', ate(lambda: pg.get_by_role('checkbox', name='Resgatar Gala chato').count() == 1 and not of('indiegala:chato')['descartada'], 5))
    pg.get_by_role('button', name='Descartar Gala chato').click(); ate(lambda: of('indiegala:chato')['descartada'], 5)
    pg.locator('#todos').click(); ate(lambda: pg.locator('#todos').is_checked(), 5); pg.locator('#todos').click()
    confere('desmarcar todos trava o botão', ate(lambda: pg.locator('#resgatar').inner_text() == 'Nenhum jogo selecionado' and pg.locator('#resgatar').is_disabled(), 5), pg.locator('#resgatar').inner_text())
    pg.locator('#todos').click(); ate(lambda: of('indiegala:depois')['marcada'], 5)
    aba('Contas')
    with ctx.expect_page() as vit: pg.get_by_role('link', name='Ver loja: IndieGala').click()
    confere('link abre a loja', vit.value.url == 'https://freebies.indiegala.com/', vit.value.url); vit.value.close(); E['ig_paginas'].clear(); aba('Ofertas')
    pg.get_by_role('checkbox', name='Resgatar Gala depois').uncheck(); loja('IndieGala', False); pg.wait_for_timeout(500)
    with ctx.expect_page() as jogo: pg.get_by_role('link', name='Ver página: Jogo Normal').click()
    confere('link abre a página do jogo', '/p/normal' in jogo.value.url, jogo.value.url); jogo.value.close()
    inicio = time.time() * 1000; pg.locator('#resgatar').click()
    confere('resgata as plataformas marcadas com um clique', ate(lambda: all(of(i).get('estado') in ('resgatada', 'ja-tinha', 'atencao') for i in ('epic:ns:normal', 'epic:ns:pago', 'epic:ns:virou-pago', 'epic:ns:meu', 'steam:app:100')) and not est()['atual'], 120), {k: (v['estado'], v['motivo']) for k, v in est()['ofertas'].items()})
    tempos = {o['titulo']: round((o['quando'] - inicio) / 1000, 1) for o in est()['ofertas'].values() if o.get('quando')}
    print('       segundos desde o início:', tempos)
    confere('Epic: resgatou o de R$ 0,00', of('epic:ns:normal')['estado'] == 'resgatada')
    confere('Epic: total cobrado não vira pedido', of('epic:ns:pago')['motivo'] == 'preco' and 'pago' not in E['pedidos'], of('epic:ns:pago'))
    confere('Epic: "Comprar agora" não é clicado', of('epic:ns:virou-pago')['motivo'] == 'preco')
    confere('Epic: reconhece o que já tinha', of('epic:ns:meu')['estado'] == 'ja-tinha')
    confere('Epic: um pedido só', sorted(E['pedidos']) == ['normal', 'zi-123'], E['pedidos'])
    confere('Epic: pega o extra fora da lista semanal, sem repetir', of('epic:p:zi-123').get('estado') == 'resgatada' and not of('epic:p:normal'))
    ate(lambda: not est()['rodada'])
    confere('resumo no fim, com cada falha, o motivo e o que já era seu', ate(lambda: pg.get_by_text('jogos resgatados', exact=False).first.is_visible(), 5) and all(t in pg.locator('#faixas').inner_text() for t in ('Jogo Normal', 'Já Tenho', 'Total Cobrado', 'Virou Pago', 'O preço não está mais zerado')), pg.locator('#faixas').inner_text())
    confere('falha no resumo tem link para a página', pg.locator('#faixas').get_by_role('button', name='Abrir página: Virou Pago').count() == 1)
    confere('anota quem pediu e quem confirmou', (of('epic:ns:normal')['por'], of('epic:ns:normal')['confirmacao']) == ('manual', 'loja'), of('epic:ns:normal'))
    pg.get_by_role('button', name='Fechar resumo').click(); confere('resumo fecha', ate(lambda: not pg.locator('#faixas').get_by_text('Virou Pago').count(), 5))
    confere('plataforma desmarcada fica de fora', E['ig_donos'] == {'antigo'} and of('indiegala:horta')['estado'] == 'nova' and not E['amazon_paginas'])
    loja('IndieGala', True); pg.wait_for_timeout(500); pg.locator('#resgatar').click()
    confere('IndieGala: resgata', ate(lambda: of('indiegala:horta').get('estado') == 'resgatada') and E['ig_donos'] == {'horta', 'antigo'} and not E['ig_paginas'].count('chato'), (of('indiegala:horta'), E['ig_donos']))
    confere('IndieGala: reconhece o que já tinha', ate(lambda: of('indiegala:antigo').get('estado') == 'ja-tinha'), of('indiegala:antigo'))
    ate(lambda: not est()['rodada'])
    confere('desmarcado e descartado não são resgatados', E['ig_donos'] == {'horta', 'antigo'} and of('indiegala:depois')['estado'] == 'nova' and of('indiegala:chato')['estado'] == 'nova', E['ig_donos'])
    E['ig'].append('nova'); pg.evaluate("chrome.runtime.sendMessage({acao:'buscar'})"); ate(lambda: of('indiegala:nova')); pg.wait_for_timeout(1500); ate(lambda: not est()['buscando'])
    confere('automático desligado: jogo novo espera o clique', of('indiegala:nova')['estado'] == 'nova' and 'nova' not in E['ig_donos'])
    cf = ajustes(); confere('configurações abrem numa aba à parte', cf.url.endswith('config.html') and cf.locator('#indice a').count() == 5 and pg.locator('#painel').is_visible())
    padrao = cf.evaluate("import('./regras.js').then(r=>r.CONFIG_PADRAO)"); lidos = cf.evaluate("Object.fromEntries([...document.querySelectorAll('#ajustes [type=checkbox]')].map(x=>[x.name,x.checked]))")
    confere('cada chave mostra o valor gravado', all(lidos[k] == est()['config'].get(k, padrao[k]) for k in ('auto', 'avisos', 'avisarNovas', 'avisarExpirando', 'avisarResgates', 'compacto', 'dlc', 'aceitarTermos')), lidos)
    n = len(ctx.pages); pg.get_by_role('button', name='Configurações').click(); pg.wait_for_timeout(500); confere('e clicar de novo não abre outra', len(ctx.pages) == n)
    cf.locator('#indice').get_by_text('Sobre').click(); confere('índice leva à seção', ate(lambda: cf.locator('#indice [aria-current]').inner_text() == 'Sobre' and cf.evaluate("document.activeElement.textContent") == 'Sobre', 5))
    cf.get_by_role('switch', name='Resgate automático').click(); cf.get_by_role('button', name='Agora não').click(); pg.wait_for_timeout(300)
    confere('"Agora não" mantém desligado', not est()['config']['auto'] and not cf.get_by_role('switch', name='Resgate automático').is_checked())
    cf.get_by_role('switch', name='Resgate automático').click(); cf.get_by_role('button', name='Autorizar', exact=True).click()
    confere('autorizado: pega o jogo novo sozinho', ate(lambda: of('indiegala:nova').get('estado') == 'resgatada') and of('indiegala:nova')['por'] == 'auto' and bool(est()['config']['autorizado']), of('indiegala:nova'))
    ate(lambda: not est()['rodada']); aba('Ofertas')
    confere('registra o que fez sozinho', any(a['tipo'] == 'resgatado' and a['loja'] == 'indiegala' and not a['manual'] for a in est()['atividades']) and any(a['tipo'] == 'autorizado' for a in est()['atividades']), est()['atividades'][:4])
    confere('nem pela busca automática seguinte', E['ig_donos'] == {'horta', 'antigo', 'nova'} and of('indiegala:chato')['descartada'], E['ig_donos'])
    confere('outras lojas: só mostra o link', pg.get_by_text('GigaBash').count() == 1 and of('outras:gp:3')['estado'] == 'nova')
    confere('GOG: desmarcada não resgata', not E['gog'] and of('gog:gp:4')['estado'] == 'nova')
    ate(lambda: not est()['rodada'])
    loja('Amazon Prime', True); ate(lambda: not est()['buscando']); pg.wait_for_timeout(1500); ate(lambda: not est()['buscando'])
    confere('Amazon: o que já era seu sai marcado', of('amazon:5').get('estado') == 'ja-tinha', of('amazon:5'))
    pg.locator('#resgatar').click()
    confere('Amazon: resgata no app e confere', ate(lambda: of('amazon:3').get('estado') == 'resgatada') and 'am.item.3' in E['amazon_donos'], of('amazon:3'))
    confere('Amazon: guarda o código da GOG', ate(lambda: of('amazon:4').get('estado') == 'resgatada') and of('amazon:4').get('codigo') == 'YRXG7D62AF07ADCE5B', of('amazon:4'))
    confere('Amazon: conta Epic não ligada avisa e pula as outras', ate(lambda: of('amazon:1').get('motivo') == 'vincular' and of('amazon:2').get('motivo') == 'vincular') and len([x for x in E['amazon_paginas'] if x.endswith('-epic')]) == 1, (of('amazon:1'), of('amazon:2'), E['amazon_paginas']))
    ate(lambda: not est()['rodada'])
    confere('painel mostra o código para ativar', pg.get_by_text('GOG: YRXG7D62AF07ADCE5B').count() == 1)
    with ctx.expect_page() as ga: pg.get_by_role('button', name='Ativar: Com Codigo', exact=True).click()
    confere('"Ativar" abre a GOG com o código', ga.value.url == 'https://www.gog.com/redeem/YRXG7D62AF07ADCE5B', ga.value.url); ga.value.close()
    pg.get_by_role('button', name='Já ativei: Com Codigo').click()
    confere('"Já ativei" tira da lista', ate(lambda: not pg.get_by_text('Falta ativar').is_visible(), 5))
    E['epic_ligada'] = True; pg.locator('#resgatar').click()
    confere('Amazon: depois de ligar a conta, resgata os da Epic', ate(lambda: of('amazon:1').get('estado') == 'resgatada' and of('amazon:2').get('estado') == 'resgatada'), (of('amazon:1'), of('amazon:2')))
    ate(lambda: not est()['rodada'])
    confere('Steam: pegou o pacote grátis e conferiu', of('steam:app:100')['estado'] == 'resgatada' and E['pacotes'] == [101], E['pacotes'])
    ate(lambda: not est()['atual'])
    confere('abas de trabalho fechadas', len([x for x in ctx.pages if 'http' in x.url[:4]]) == 0, [x.url for x in ctx.pages])

    def novo(slug, titulo):
        E['epic'] = [L.epic(slug, titulo)]
        pg.evaluate("chrome.runtime.sendMessage({acao:'buscar'})")
    # Aba escondida e janela atrás de outra: testes/escondida.py
    novo('vazia', 'Página Vazia')
    confere('página vazia: desiste logo e explica', ate(lambda: of('epic:ns:vazia').get('motivo') == 'indisponivel', 15), of('epic:ns:vazia'))
    ate(lambda: not est()['atual'])
    E['epic'] = [L.epic('regiao', 'Fora do Brasil'), L.epic('biblio-pago', 'Biblioteca Paga')]
    pg.evaluate("chrome.runtime.sendMessage({acao:'buscar'})")
    confere('fora da região: ignora rápido e some da lista', ate(lambda: of('epic:ns:regiao').get('motivo') == 'regiao', 8) and ate(lambda: pg.locator('#grade').get_by_text('Fora do Brasil').count() == 0 and pg.locator('#tela-ofertas').get_by_text('jogo ignorado').count() == 1, 5), [(x.evaluate('e=>e.parentElement.outerHTML.slice(0,300)')) for x in pg.get_by_text('Fora do Brasil').all() + pg.get_by_text('jogo ignorado').all()])
    confere('"Add to library" com preço não é clicado', ate(lambda: of('epic:ns:biblio-pago').get('motivo') == 'preco') and 'biblio-pago' not in E['pedidos'], of('epic:ns:biblio-pago'))
    ate(lambda: not est()['atual'])
    novo('travado', 'Botão Desconhecido')
    confere('botão desconhecido: desiste e guarda o retrato', ate(lambda: of('epic:ns:travado').get('motivo') == 'tempo', 70) and 'Mistério' in str(est()['diagnostico'][0]), est().get('diagnostico'))
    ate(lambda: not est()['atual']); pg.evaluate("chrome.runtime.sendMessage({acao:'resgatar',id:'epic:ns:travado'})")
    ate(lambda: of('epic:ns:travado').get('estado') == 'resgatando'); pg.get_by_role('button', name='Já resgatei: Botão Desconhecido').click()
    confere('"Já resgatei" encerra na hora', ate(lambda: not est()['atual'], 5) and of('epic:ns:travado')['estado'] == 'resgatada' and of('epic:ns:travado')['confirmacao'] == 'voce', of('epic:ns:travado'))
    novo('captcha', 'Com Captcha')
    confere('captcha: para e chama a pessoa', ate(lambda: of('epic:ns:captcha').get('motivo') == 'verificacao') and 'captcha' not in E['pedidos'])
    confere('captcha: painel leva até a página', pg.get_by_role('button', name='Abrir página').first.is_visible())
    E['captcha_ok'] = True
    confere('captcha: segue depois de resolvido', ate(lambda: of('epic:ns:captcha').get('estado') == 'resgatada'))
    ate(lambda: not est()['atual'])
    novo('termos', 'Com Contrato')
    confere('contrato: não aceita sozinho', ate(lambda: of('epic:ns:termos').get('motivo') == 'termos') and 'termos' not in E['pedidos'])
    E['termos_ok'] = True
    confere('contrato: segue depois do aceite', ate(lambda: of('epic:ns:termos').get('estado') == 'resgatada'))
    ate(lambda: not est()['atual'])
    novo('ilegivel', 'Total Ilegível')
    confere('total ilegível: não confirma, chama a pessoa', ate(lambda: of('epic:ns:ilegivel').get('motivo') == 'total') and 'ilegivel' not in E['pedidos'])
    [x.close() for x in ctx.pages if 'ilegivel' in x.url]
    confere('aba fechada no meio: explica', ate(lambda: of('epic:ns:ilegivel').get('motivo') == 'aba-fechada'))
    ate(lambda: not est()['atual'])
    E['logado'] = False; novo('deslogado', 'Sem Login')
    confere('Epic sem login: pula e mostra no painel', ate(lambda: est()['contas'].get('epic') is False and est()['pulados'].get('epic') == 1 and of('epic:ns:deslogado')['estado'] == 'nova') and ate(lambda: pg.get_by_role('button', name='Entrar: Epic Games').is_visible(), 3), (est()['contas'], est()['pulados']))
    ate(lambda: not est()['atual'] and not est()['rodada'])
    E['epic_fora'] = True; pg.evaluate("chrome.runtime.sendMessage({acao:'buscar'})")
    confere('loja fora do ar: erro claro e oferta mantida', ate(lambda: pg.locator('#faixas').get_by_text('erro 503').count() == 1) and bool(of('epic:ns:deslogado')))
    E['logado'] = True; aba('Contas'); pg.get_by_role('button', name='Verificar login: Epic Games').click()
    confere('verificar login da Epic', ate(lambda: est()['contas'].get('epic') is True and pg.locator('#plataformas li').first.get_by_text('Conectada').is_visible(), 20), (est()['contas'], est()['contasErro']))
    loja('GOG', True); pg.wait_for_timeout(500); pg.locator('#resgatar').click()
    confere('GOG: marcada resgata', ate(lambda: of('gog:gp:4').get('estado') == 'resgatada'), of('gog:gp:4'))
    ate(lambda: not est()['atual'] and not est()['buscando'])
    cf.get_by_role('switch', name='Aceitar contratos à parte').check(); pg.wait_for_timeout(300); aba('Ofertas'); E['epic_fora'] = False; E['logado'] = True; E['termos_ok'] = False
    novo('contrato', 'Contrato Autorizado')
    confere('contrato: aceita se a pessoa autorizou', ate(lambda: of('epic:ns:contrato').get('estado') == 'resgatada'), of('epic:ns:contrato'))
    ate(lambda: not est()['atual'] and not est()['buscando'])
    E['ig_logado'] = False; E['ig'] = [f'n{i}' for i in range(6)]; pg.evaluate("chrome.storage.local.set({precisaVer:{}})"); E['ig_paginas'] = []; E['amazon'] = 'sem-prime'; E['amazon_jogos'] += [('am.item.9', 'So Prime', 'prime-aga')]; E['amazon_paginas'] = []
    pg.evaluate("chrome.runtime.sendMessage({acao:'buscar'})")
    ate(lambda: not est()['rodada'] and not est()['buscando'] and est()['contas'].get('indiegala') is False)
    confere('IndieGala sem login: pula sem abrir nenhuma página', est()['pulados'].get('indiegala') == 6 and not E['ig_paginas'] and all(o['estado'] == 'nova' for k, o in est()['ofertas'].items() if re.search(r'gala:n\d', k)), (est()['pulados'], E['ig_paginas']))
    aba('Contas'); confere('Amazon sem Prime: pula e explica', not E['amazon_paginas'] and pg.locator('#plataformas').get_by_text('Conectada, sem Prime').count() == 1 and pg.get_by_text('So Prime').count() == 0, (E['amazon_paginas'], est()['contas']))
    confere('aviso de login traz a plataforma', 'entrar|indiegala' in pg.evaluate("chrome.notifications.getAll()"), pg.evaluate("chrome.notifications.getAll()"))
    aba('Ofertas'); confere('painel mostra quantos ficaram de fora', pg.locator('#faixas').get_by_text('6 jogos de fora até você entrar em IndieGala').count() == 1, pg.locator('#faixas').inner_text())
    with ctx.expect_page() as nova: pg.get_by_role('button', name='Entrar: IndieGala').click()
    nova.value.wait_for_load_state(); pg.wait_for_timeout(1000)
    confere('enquanto não entra, nada acontece', 'n0' not in E['ig_donos'])
    E['ig_logado'] = True; nova.value.reload()
    confere('depois do login, resgata os pulados sozinha', ate(lambda: {f'n{i}' for i in range(6)} <= E['ig_donos'] and not est()['rodada'], 60) and not est()['pulados'].get('indiegala'), (E['ig_donos'], est()['pulados']))
    # Login da Steam vencido: uma visita à loja renova. Se a pessoa saiu mesmo, tenta uma vez só.
    ate(lambda: not est()['buscando'] and not est()['rodada']); E['steam'].append(dict(app=300, t='Depois de Um Dia', tipo='game', nota=90)); E['steam_logado'] = False; E['steam_volta'] = True; E['steam_visitas'] = 0
    pg.evaluate("chrome.storage.local.remove('renovouSteam').then(()=>chrome.runtime.sendMessage({acao:'buscar'}))")
    confere('login da Steam vencido: renova e resgata', ate(lambda: of('steam:app:300').get('estado') == 'resgatada') and E['steam_visitas'] == 1 and est()['contas']['steam'] is True, (of('steam:app:300'), E['steam_visitas'], est()['contas']))
    confere('a página da renovação fecha sozinha', ate(lambda: not any(x.url == 'https://store.steampowered.com/' for x in ctx.pages), 5), [x.url for x in ctx.pages])
    ate(lambda: not est()['buscando'] and not est()['rodada']); E['steam'].append(dict(app=400, t='Saiu Mesmo', tipo='game', nota=90)); E['steam_logado'] = E['steam_volta'] = False
    pg.evaluate("chrome.storage.local.remove('renovouSteam').then(()=>chrome.runtime.sendMessage({acao:'buscar'}))"); ate(lambda: of('steam:app:400')); ate(lambda: est()['contas']['steam'] is False and not est()['rodada'] and not est()['buscando'])
    pg.evaluate("chrome.runtime.sendMessage({acao:'verificar'})"); pg.wait_for_timeout(1500)
    confere('saiu da Steam: tenta uma vez e pede o login', E['steam_visitas'] == 2 and est()['contas']['steam'] is False and of('steam:app:400')['estado'] == 'nova', (E['steam_visitas'], est()['contas'], of('steam:app:400')))
    E['steam_logado'] = True; aba('Contas'); pg.get_by_role('button', name='Verificar login: Steam').click(); confere('verificar login da Steam', ate(lambda: est()['contas']['steam'] is True, 10)); aba('Ofertas')
    confere('DLC sem o jogo base: explica', ate(lambda: of('steam:app:200').get('motivo') == 'precisa-base'), of('steam:app:200'))
    # Lembrete e último dia: adianta o relógio do que está gravado
    pg.evaluate("chrome.storage.local.get(['lembretes','emBreve']).then(s=>chrome.storage.local.set({emBreve:[],lembretes:{'epic:ns:surpresa':{titulo:'Mystery Game 2',surpresa:true,loja:'epic',inicio:Date.now()}}})).then(()=>chrome.alarms.create('lembrete|epic:ns:surpresa',{when:Date.now()+500}))")
    confere('lembrete toca quando a oferta começa', ate(lambda: 'lembrete|epic:ns:surpresa' in pg.evaluate('chrome.notifications.getAll()'), 60) and not est()['lembretes'], (pg.evaluate('chrome.notifications.getAll()'), est()['lembretes']))
    ate(lambda: not est()['buscando'] and not est()['rodada'])
    cf.get_by_role('switch', name='Resgate automático').click(); pg.wait_for_timeout(400); confere('automático desliga sem pergunta', not est()['config']['auto'])
    E['epic'] = [L.epic('ultimo', 'Último Dia', fim=5)]; pg.evaluate("chrome.runtime.sendMessage({acao:'buscar'})")
    confere('avisa no último dia', ate(lambda: 'expirando' in pg.evaluate('chrome.notifications.getAll()') and of('epic:ns:ultimo').get('avisouFim')), pg.evaluate('chrome.notifications.getAll()'))
    aba('Ofertas'); confere('mostra que está expirando', ate(lambda: pg.locator('#grade').get_by_text('Expirando').count() >= 1, 5), pg.locator('#grade').inner_text())
    # Biblioteca
    aba('Biblioteca'); n = sum(o['estado'] == 'resgatada' for o in est()['ofertas'].values())
    confere('biblioteca conta os resgatados', pg.locator('#pegos').inner_text() == f'{n} jogos resgatados', (n, pg.locator('#pegos').inner_text()))
    pg.locator('#origem').select_option('voce'); confere('separa os marcados por você', pg.locator('#estante li').count() == 1 and 'Botão Desconhecido' in pg.locator('#estante').inner_text(), pg.locator('#estante').inner_text()); pg.locator('#origem').select_option('tudo')
    with pg.expect_download() as baixa: pg.get_by_role('button', name='Exportar').click()
    csv = pathlib.Path(baixa.value.path()).read_text(encoding='utf-8-sig').splitlines()
    confere('exporta a planilha', csv[0].startswith('"Jogo";"Plataforma"') and len(csv) == 1 + sum(o['estado'] in ('resgatada', 'ja-tinha') for o in est()['ofertas'].values()) and any('"Marcado por você"' in x for x in csv), csv[:3])
    confere('café aponta para a página certa', pg.locator('#cafe').get_attribute('href') == 'https://buymeacoffee.com/ShiftF13')
    # Teclado e tema
    pg.get_by_role('tab', name='Biblioteca').focus(); pg.keyboard.press('ArrowRight'); confere('setas trocam de aba', pg.locator('#tela-contas').is_visible() and pg.evaluate('document.activeElement.id') == 'aba-contas')
    cf.locator('label:has([value=claro])').click(); confere('tema claro nas duas páginas', ate(lambda: cf.evaluate("document.documentElement.dataset.tema") == 'claro' and pg.evaluate("getComputedStyle(document.documentElement).backgroundColor") == 'rgb(243, 244, 246)', 5), pg.evaluate("getComputedStyle(document.documentElement).backgroundColor"))
    ctx.grant_permissions(['clipboard-read', 'clipboard-write']); cf.bring_to_front(); cf.get_by_role('button', name='Copiar diagnóstico').click(); cf.get_by_text('Diagnóstico copiado').wait_for(); d = json.loads(cf.evaluate('navigator.clipboard.readText()'))
    confere('diagnóstico: diz a versão e os problemas, sem os códigos', d['versao'] and d['ofertas'] and d['paginas'] and 'codigo' not in json.dumps(d).replace('codigos', ''), list(d))
    cf.get_by_role('button', name='Rever apresentação').click(); confere('rever apresentação leva ao painel', ate(lambda: pg.locator('#inicio').is_visible(), 5)); pg.evaluate("chrome.runtime.sendMessage({acao:'comecar',auto:false})")
    # Outros países e outro idioma
    confere('no Brasil, pergunta pelas ofertas do Brasil', {x[1:] for x in E['pedidos_pais']} == {('BR', 'pt-BR'), ('BR', 'brazilian')} and of('steam:app:100')['moeda'] == of('epic:ns:normal')['moeda'] == 'BRL', E['pedidos_pais'])
    total = pg.evaluate("chrome.storage.local.get('ofertas').then(s=>Object.keys(s.ofertas).length)")
    cf.locator('[name=idioma]').select_option('en')
    confere('trocar o idioma muda as duas páginas e mantém tudo', ate(lambda: cf.locator('h1').inner_text() == 'Settings' and cf.title() == 'Grab Free Games settings' and pg.get_by_role('tab', name='Deals').is_visible() and pg.evaluate('document.documentElement.lang') == 'en', 8) and total == pg.evaluate("chrome.storage.local.get('ofertas').then(s=>Object.keys(s.ofertas).length)"), (cf.title(), pg.locator('#abas').inner_text()))
    sobrou = re.compile(r'[ãõçáéíóúâêô]|\b(jogos?|loja|você|para|seus?)\b', re.I); titulos = [o['titulo'] for o in est()['ofertas'].values()]
    def em_ingles(x):
        texto = x.evaluate("document.body.innerText+' '+[...document.querySelectorAll('[title],[aria-label],[placeholder]')].map(e=>[e.title,e.ariaLabel,e.placeholder].join(' ')).join(' ')")
        for k in sorted([*titulos, 'Jogo Base', 'Português'], key=len, reverse=True): texto = texto.replace(k, '')
        return sobrou.findall(texto), texto
    for n in ('Upcoming', 'Library', 'Accounts', 'Deals'):
        aba(n); pg.wait_for_timeout(200); r = em_ingles(pg); confere(f'nada em português em {n}', not r[0], r)
    r = em_ingles(cf); confere('nada em português em Settings', not r[0], r)
    cf.locator('[name=idioma]').select_option('es'); confere('em espanhol também', ate(lambda: cf.locator('h1').inner_text() == 'Configuración' and pg.get_by_role('tab', name='Próximas').is_visible() and pg.evaluate('document.documentElement.lang') == 'es', 8))
    for n in ('Próximas', 'Biblioteca', 'Cuentas', 'Ofertas'): aba(n); pg.wait_for_timeout(150); confere(f'{n}: cabe na largura, em espanhol', pg.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    tam = cf.viewport_size; cf.set_viewport_size({'width': 390, 'height': 780}); sobra = cf.evaluate("(()=>{const p=document.querySelector('#pais'),r=document.createRange();r.selectNodeContents(p);return r.getBoundingClientRect().right-p.parentElement.getBoundingClientRect().right})()"); confere('país cabe na linha em tela estreita', sobra <= .5, sobra); cf.set_viewport_size(tam)
    cf.locator('[name=idioma]').select_option('en'); ate(lambda: pg.get_by_role('tab', name='Deals').is_visible(), 8)
    E['pais'] = 'DE'; E['pedidos_pais'].clear(); E['logado'] = True; E['epic_fora'] = False; E['epic'] = [L.epic(k, k) for k in L.FORA]
    pg.evaluate("chrome.storage.local.remove('pais').then(()=>chrome.runtime.sendMessage({acao:'buscar'}))"); ate(lambda: of('epic:ns:fora-euro')); ate(lambda: not est()['buscando'])
    confere('na Alemanha, ofertas e preços de lá, em inglês', {x[1:] for x in E['pedidos_pais']} == {('DE', 'en-US'), ('DE', 'english')} and of('epic:ns:fora-euro')['moeda'] == 'EUR' and '€99.90' in pg.locator('#grade').inner_text(), (E['pedidos_pais'], of('epic:ns:fora-euro'), pg.locator('#grade').inner_text()[:300]))
    confere('configurações mostram o país', ate(lambda: cf.locator('#pais').inner_text() == 'Germany', 5), cf.locator('#pais').inner_text())
    pg.evaluate("chrome.runtime.sendMessage({acao:'verificar',loja:'epic'})"); pg.evaluate("chrome.runtime.sendMessage({acao:'resgatar-selecionadas'})"); ate(lambda: est()['rodada'], 5); ate(lambda: not est()['rodada'], 180)
    for k, (tela, pode) in L.FORA.items(): confere(f'{k}: {"confirma" if pode else "não confirma"}', (of(f'epic:ns:{k}').get('estado') == 'resgatada') == pode == (k in E['pedidos']), (tela, of(f'epic:ns:{k}')))
    confere('histórico mantido', sum(o['estado'] == 'resgatada' for o in est()['ofertas'].values()) >= 7)
    confere('agenda a próxima busca', pg.evaluate("chrome.alarms.get('busca').then(a=>a.scheduledTime>Date.now())"))
    # Versão nova no GitHub, servida pelas lojas falsas
    av = lambda: est().get('atualizacao') or {}
    confere('confere a versão sozinho ao instalar', av().get('versao') == L.INSTALADA and E['github_pedidos'] >= 1 and not pg.locator('#versao-nova').is_visible(), (av(), E['github_pedidos']))
    pg.evaluate("chrome.runtime.sendMessage({acao:'config',mudanca:{avisos:true}})")
    nova = '9.9.9'; E['github'] = L.release(nova); zipe = E['github']['assets'][0]['browser_download_url']; pedidos = E['github_pedidos']
    pg.evaluate("chrome.runtime.sendMessage({acao:'buscar'})"); ate(lambda: est()['buscando'], 3); ate(lambda: not est()['buscando'], 30); pg.wait_for_timeout(500)
    confere('não consulta o GitHub de novo no mesmo dia', E['github_pedidos'] == pedidos, E['github_pedidos'])
    pg.evaluate("chrome.runtime.sendMessage({acao:'checar-atualizacao'})")
    confere('versão nova: grava o link do zip', ate(lambda: av().get('versao') == nova and av().get('baixar') == zipe, 10), av())
    confere('versão nova: notifica uma vez', ate(lambda: 'atualizacao' in pg.evaluate('chrome.notifications.getAll()') and av().get('avisada') == nova, 10), (av(), pg.evaluate('chrome.notifications.getAll()')))
    fv = pg.locator('#versao-nova')
    confere('versão nova: faixa no topo, Baixar leva ao zip', ate(lambda: fv.is_visible(), 5) and nova in fv.inner_text() and fv.get_by_role('link', name='Download').get_attribute('href') == zipe
            and fv.get_by_role('link', name='What’s new').get_attribute('href') == E['github']['html_url'], fv.inner_html())
    aba('Library'); confere('a faixa aparece em todas as abas', fv.is_visible()); aba('Deals')
    confere('configurações mostram a versão nova e baixam o zip', ate(lambda: cf.locator('#baixar-nova').is_visible() and cf.locator('#baixar-nova').get_attribute('href') == zipe and cf.locator('#ver-novidades').is_visible(), 5))
    pg.evaluate("chrome.notifications.clear('atualizacao')"); pg.evaluate("chrome.runtime.sendMessage({acao:'checar-atualizacao'})"); pg.wait_for_timeout(1500)
    confere('a mesma versão não notifica de novo', 'atualizacao' not in pg.evaluate('chrome.notifications.getAll()'))
    fv.get_by_role('button', name='Hide this version').click()
    confere('dispensar esconde a faixa daquela versão', ate(lambda: not fv.is_visible() and av().get('dispensada') == nova, 5) and cf.locator('#baixar-nova').is_visible())
    E['github'] = None; E['github_manifest'] = {'version': '9.9.10'}
    pg.evaluate("chrome.runtime.sendMessage({acao:'checar-atualizacao'})")
    confere('sem a API, vale o manifest publicado e a página de releases', ate(lambda: av().get('versao') == '9.9.10' and av().get('baixar') == 'https://github.com/Ericklucenaa/grab-free-games/releases', 10)
            and ate(lambda: fv.is_visible(), 5) and fv.get_by_role('link', name='What’s new').count() == 0, av())
    confere('painel sem erros', not erros, erros)
    ctx.close()
print('\nFALHAS:', falhas); sys.exit(bool(falhas))
