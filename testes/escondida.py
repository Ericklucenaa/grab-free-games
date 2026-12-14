"""Aba de trabalho escondida de verdade. O Playwright faz toda página parecer visível, então aqui o Chromium é
controlado direto pelo protocolo e só o painel e o service worker são tocados."""
import base64, json, os, pathlib, socket, struct, subprocess, sys, tempfile, time, urllib.request
import lojas_falsas as L
from navegador import chromium

raiz = pathlib.Path(__file__).resolve().parent.parent
tmp = pathlib.Path(tempfile.mkdtemp(prefix='grab-free-games-'))
subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=teste', '-keyout', str(tmp / 'k.pem'), '-out', str(tmp / 'c.pem')], check=True, capture_output=True)
porta = L.ligar(tmp / 'c.pem', tmp / 'k.pem'); E = L.E

class Alvo:
    """Cliente mínimo do protocolo do Chrome (WebSocket sem biblioteca)."""
    def __init__(self, url):
        dono, _, caminho = url[5:].partition('/'); h, p = dono.split(':')
        self.s = socket.create_connection((h, int(p)), 30); self.n = 0
        self.s.sendall(f'GET /{caminho} HTTP/1.1\r\nHost: {dono}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {base64.b64encode(os.urandom(16)).decode()}\r\nSec-WebSocket-Version: 13\r\n\r\n'.encode())
        r = b''
        while not r.endswith(b'\r\n\r\n'): r += self.s.recv(1)
        assert b' 101 ' in r, r
    def ler(self, n):
        b = b''
        while len(b) < n: b += self.s.recv(n - len(b))
        return b
    def quadro(self):
        total = b''
        while True:
            a, t = self.ler(2); t &= 127
            if t == 126: t = struct.unpack('>H', self.ler(2))[0]
            elif t == 127: t = struct.unpack('>Q', self.ler(8))[0]
            total += self.ler(t)
            if a & 128: return total
    def roda(self, js):
        self.n += 1
        d = json.dumps({'id': self.n, 'method': 'Runtime.evaluate', 'params': {'expression': js, 'awaitPromise': True, 'returnByValue': True}}).encode(); m = os.urandom(4)
        self.s.sendall(b'\x81' + (bytes([128 | len(d)]) if len(d) < 126 else b'\xfe' + struct.pack('>H', len(d))) + m + bytes(x ^ m[i % 4] for i, x in enumerate(d)))
        while True:
            r = json.loads(self.quadro())
            if r.get('id') == self.n:
                assert 'exceptionDetails' not in r['result'], r
                return r['result']['result'].get('value')

falhas = 0
def confere(nome, ok, extra=''):
    global falhas; falhas += not ok
    print(('ok    ' if ok else 'FALHA ') + nome, '' if ok else extra, flush=True)

nav = subprocess.Popen([chromium(), '--headless=new', f'--user-data-dir={tmp / "perfil"}', '--remote-debugging-port=0', '--no-first-run', '--ignore-certificate-errors',
    f'--disable-extensions-except={raiz / "extensao"}', f'--load-extension={raiz / "extensao"}', f'--host-resolver-rules=MAP * 127.0.0.1:{porta}, EXCLUDE 127.0.0.1', 'about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    arq = tmp / 'perfil' / 'DevToolsActivePort'
    while not arq.exists(): time.sleep(.2)
    time.sleep(3); base = 'http://127.0.0.1:' + arq.read_text().split()[0]
    alvos = lambda: json.loads(urllib.request.urlopen(base + '/json').read())
    sw = Alvo(next(a for a in alvos() if a['type'] == 'service_worker' and a['url'].endswith('fundo.js'))['webSocketDebuggerUrl'])
    pg = Alvo(next(a for a in alvos() if 'painel.html' in a['url'])['webSocketDebuggerUrl'])
    est = lambda: pg.roda('chrome.storage.local.get(null)')
    def ate(f, s=40):
        fim = time.time() + s
        while time.time() < fim:
            if f(): return True
            time.sleep(.25)
        return False
    # Conta o que aconteceu com as janelas; com "esconder", a de trabalho nasce escondida, como atrás de outra
    sw.roda('''(()=>{const w=chrome.windows,criar=w.create.bind(w),mudar=w.update.bind(w);globalThis.v={esconder:false,criadas:0,puxadas:0};
      w.create=async(o)=>{const j=await criar(o);if(o.tabId){v.criadas++;if(v.esconder)await mudar(j.id,{state:'minimized'})}return j};
      w.update=(id,m)=>{if(m.focused&&m.state==='normal')v.puxadas++;return mudar(id,m)}})()''')
    def resgata(slug, titulo, esconder=False, lembrar=False):
        sw.roda(f"Object.assign(v,{{esconder:{str(esconder).lower()},criadas:0,puxadas:0}})")
        if not lembrar: pg.roda("chrome.storage.local.remove('precisaVer')")
        E['epic'] = [L.epic(slug, titulo)]; i = 'epic:ns:' + slug
        pg.roda("chrome.runtime.sendMessage({acao:'buscar'}).then(()=>1)"); ate(lambda: i in est().get('ofertas', {}) and not est()['buscando'], 15)
        t = time.time(); pg.roda(f"chrome.runtime.sendMessage({{acao:'resgatar',id:'{i}'}}).then(()=>1)")
        ok = ate(lambda: est()['ofertas'][i]['estado'] == 'resgatada', 45); dur = round(time.time() - t, 1)
        ate(lambda: not est().get('atual'), 10)
        return ok, sw.roda('v'), dur, est()['ofertas'][i], est().get('diagnostico')
    r = resgata('normal', 'Normal'); confere(f'página comum: resgata sem abrir janela ({r[2]} s)', r[0] and r[1]['criadas'] == 0, r)
    r = resgata('visivel', 'Só À Vista'); confere(f'página que só monta à vista: abre a janela e resgata ({r[2]} s)', r[0] and r[1]['criadas'] == 1, r)
    r = resgata('so-a-vista', 'Conclui À Vista'); confere(f'clique feito escondido: mostra a página e conclui ({r[2]} s)', r[0] and r[1]['criadas'] == 1, r)
    r = resgata('atras', 'Janela Atrás', True); confere(f'janela atrás de outra: vem para a frente e conclui ({r[2]} s)', r[0] and r[1]['criadas'] == 1 and r[1]['puxadas'] == 1, r)
    confere('depois disso já começa à vista', est().get('precisaVer') == {'epic': True}, est().get('precisaVer'))
    confere('abas de trabalho fechadas', not [a for a in alvos() if a['type'] == 'page' and a['url'].startswith('https')], alvos())
finally:
    nav.kill()
print('\nFALHAS:', falhas); sys.exit(bool(falhas))
