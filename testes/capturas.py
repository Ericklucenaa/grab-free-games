"""Capturas do painel com as ofertas reais do dia (só consulta, sem login). Os estados são montados no armazenamento.
Uso: capturas.py <pasta> [en|pt|es]"""
import pathlib, sys, tempfile, time
from playwright.sync_api import sync_playwright
from navegador import chromium
raiz = pathlib.Path(__file__).resolve().parent.parent
sai = pathlib.Path(sys.argv[1]); sai.mkdir(exist_ok=True)
pt = sys.argv[2:] == ['pt']
NOMES = {'Continuar': 'Continue', 'Começar': 'Start', 'Em breve': 'Upcoming', 'Biblioteca': 'Library', 'Contas': 'Accounts', 'Ofertas': 'Deals', 'Configurações': 'Settings', 'Sobre': 'About', 'Resgate': 'Claiming', 'Resgate automático': 'Automatic claim'}
es = sys.argv[2:] == ['es']
if es: NOMES = {'Continuar': 'Continuar', 'Começar': 'Empezar', 'Em breve': 'Próximas', 'Biblioteca': 'Biblioteca', 'Contas': 'Cuentas', 'Ofertas': 'Ofertas', 'Configurações': 'Configuración', 'Sobre': 'Acerca de', 'Resgate': 'Reclamar', 'Resgate automático': 'Modo automático'}
T = lambda x: x if pt else NOMES[x]
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(tempfile.mkdtemp(prefix='grab-free-games-'), executable_path=chromium(), headless=False, viewport={'width': 424, 'height': 780}, locale='pt-BR' if pt else 'es-MX' if es else 'en-US', timezone_id='America/Sao_Paulo' if pt else 'America/New_York', device_scale_factor=1.5, color_scheme='dark',
        args=['--headless=new', f"--lang={'pt-BR' if pt else 'es-MX' if es else 'en-US'}", f'--disable-extensions-except={raiz / "extensao"}', f'--load-extension={raiz / "extensao"}'])
    sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
    pg = ctx.new_page(); erros = []; pg.on('pageerror', lambda e: erros.append(str(e))); pg.on('console', lambda m: erros.append(m.text) if m.type == 'error' and 'net::' not in m.text else None)
    pg.goto(f'chrome-extension://{sw.url.split("/")[2]}/painel.html')
    tema = lambda t: pg.emulate_media(color_scheme=t)
    def foto(n, inteira=False): pg.wait_for_timeout(450); pg.screenshot(path=str(sai / f'{n}.png'), full_page=inteira)
    muda = lambda js: (pg.evaluate('async()=>{const s=await chrome.storage.local.get(null);const o=Object.values(s.ofertas);' + js + ';await chrome.storage.local.set(s)}'), pg.wait_for_timeout(300))
    aba = lambda n: pg.get_by_role('tab', name=n).click()
    foto('01-inicio-1')
    pg.get_by_role('button', name=T('Continuar')).click(); foto('02-inicio-2')
    pg.get_by_role('button', name=T('Continuar')).click(); foto('03-inicio-3')
    pg.get_by_role('button', name=T('Começar'), exact=True).click(); foto('04-carregando')
    for _ in range(80):
        if pg.evaluate("chrome.storage.local.get(['ultimaBusca','buscando']).then(s=>!!s.ultimaBusca&&!s.buscando)"): break
        time.sleep(.5)
    if not pt:  # ofertas e preços dos Estados Unidos ou do México
        pg.evaluate("chrome.storage.local.set({pais:{codigo:'" + ('MX' if es else 'US') + "',em:Date.now()}}).then(()=>chrome.runtime.sendMessage({acao:'buscar'}))"); time.sleep(1)
        for _ in range(80):
            if pg.evaluate("chrome.storage.local.get('buscando').then(s=>!s.buscando)"): break
            time.sleep(.5)
    pg.wait_for_timeout(1500)
    foto('05-ofertas-login')
    muda("""s.contas={epic:true,steam:true,gog:true,indiegala:true,amazon:true};s.contasEm={epic:Date.now(),steam:Date.now()};const g=o.filter(x=>x.loja==='indiegala');g[1].marcada=false;g[3].marcada=false;g[4].descartada=true;const a=o.filter(x=>x.loja==='amazon');a[0].imagem=null;a[1].fim=Date.now()+5.2*36e5""")
    muda("const d=o.filter(x=>x.tipo==='dlc');if(d[0])Object.assign(d[0],{estado:'atencao',motivo:'precisa-base'});if(d[1])Object.assign(d[1],{fim:Date.now()+3*36e5})")
    foto('06-ofertas'); foto('06b-ofertas-inteira', True); tema('light'); foto('07-ofertas-claro')
    pg.set_viewport_size({'width': 980, 'height': 780}); foto('08-larga'); tema('dark'); pg.set_viewport_size({'width': 360, 'height': 640}); foto('09-estreita')
    print('largura', pg.evaluate('[document.documentElement.scrollWidth, innerWidth]')); pg.set_viewport_size({'width': 424, 'height': 780})
    muda("s.config={...s.config,compacto:true}"); foto('10-compacto'); muda("s.config={...s.config,compacto:false}")
    muda("""const e=o.filter(x=>x.loja==='epic'&&x.ativa);const ig=o.filter(x=>x.loja==='indiegala'&&x.marcada&&!x.descartada);Object.assign(e[0],{estado:'resgatando',etapa:2});Object.assign(e[1],{estado:'atencao',motivo:'verificacao',aba:1});Object.assign(e[2],{estado:'atencao',motivo:'tempo'});
      s.rodada={ativa:true,manual:true,total:13,feitos:4,fila:ig.map(x=>x.id)}""")
    foto('11-resgatando'); foto('11b-resgatando-inteira', True)
    muda("""s.rodada=null;const t=Date.now();let i=0;for(const x of o){if(!['steam','amazon','epic'].includes(x.loja))continue;i++;Object.assign(x,{estado:i%7===0?'ja-tinha':'resgatada',motivo:null,quando:t-i*36e5*9,confirmacao:i%5===0?'voce':i===4?null:'loja',por:i%2?'auto':'manual',etapa:null,aba:null})}
      const w=o.find(x=>x.entrega==='gog');if(w)w.codigo='TESTE12345CODIGO';const ep=o.filter(x=>x.loja==='epic'&&x.ativa);const falhou=o.filter(x=>x.loja==='indiegala')[0];Object.assign(falhou,{estado:'atencao',motivo:'nao-confirmado'});
      s.resumo={quando:t,manual:false,ganhos:ep.slice(0,2).map(x=>x.id),jaTinha:[ep[2].id],atencao:[],falhas:[falhou.id],pulados:{}};
      s.atividades=[{quando:t,tipo:'resgatado',loja:'epic',titulo:ep[0].titulo},{quando:t-1e5,tipo:'falha',loja:'indiegala',titulo:falhou.titulo},{quando:t-3e5,tipo:'pulado',loja:'gog',n:2},{quando:t-9e7,tipo:'busca',n:5,erros:['gog']},{quando:t-9e7-1,tipo:'autorizado',manual:true}];
      s.contas={...s.contas,gog:false,amazon:'sem-prime'};s.contasEm={epic:t,steam:t,gog:t,amazon:t};s.contasErro={indiegala:['erro.rede','IndieGala']}""")
    foto('12-resumo')
    aba(T('Em breve')); foto('13-breve')
    aba(T('Biblioteca')); foto('14-biblioteca'); foto('14b-biblioteca-inteira', True); tema('light'); foto('15-biblioteca-clara'); tema('dark')
    aba(T('Contas')); foto('16-contas', True)
    with ctx.expect_page() as nova: pg.get_by_role('button', name=T('Configurações')).click()
    painel, pg = pg, nova.value; pg.on('pageerror', lambda e: erros.append(str(e))); pg.set_viewport_size({'width': 1280, 'height': 860}); tema('dark'); foto('17-config'); tema('light'); foto('18-config-clara', True); tema('dark')
    pg.locator('#indice').get_by_text(T('Sobre'), exact=True).click(); pg.wait_for_timeout(600); foto('18b-config-fim'); pg.locator('#indice').get_by_text(T('Resgate'), exact=True).click(); pg.wait_for_timeout(600)
    pg.get_by_role('switch', name=T('Resgate automático')).click(); foto('19-autorizar'); pg.keyboard.press('Escape')
    pg.set_viewport_size({'width': 390, 'height': 780}); foto('20-config-estreita', True); print('largura config', pg.evaluate('[document.documentElement.scrollWidth, innerWidth]'))
    pg.close(); pg = painel
    pg.set_viewport_size({'width': 424, 'height': 780}); muda("s.ofertas={};s.atividades=[];s.emBreve=[];s.resumo=null;s.contas={}"); aba(T('Ofertas')); foto('21-vazio'); aba(T('Em breve')); foto('22-vazio-breve'); aba(T('Biblioteca')); foto('23-vazio-biblioteca')
    print('erros', erros)
    ctx.close()
