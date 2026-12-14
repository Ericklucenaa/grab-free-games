import { CONFIG_PADRAO } from './regras.js';
import { $, botaoCheio, el, pedir, recado, vista } from './telas/base.js';
import { desenharBiblioteca, prepararBiblioteca } from './telas/biblioteca.js';
import { desenharBreve } from './telas/breve.js';
import { desenharConfig, prepararConfig } from './telas/config.js';
import { desenharContas } from './telas/contas.js';
import { desenharInicio } from './telas/inicio.js';
import { desenharOfertas, prepararOfertas } from './telas/ofertas.js';

const ABAS = ['ofertas', 'breve', 'biblioteca', 'contas', 'config'];
const DESENHAR = { ofertas: desenharOfertas, breve: desenharBreve, biblioteca: desenharBiblioteca, contas: (s, c) => desenharContas(s, c, desenhar), config: desenharConfig };
let aba = 'ofertas';
let estado = {};

function desenhar() {
  const s = estado;
  const g = s.config ?? {};
  const c = { ...CONFIG_PADRAO, ...g, lojas: { ...CONFIG_PADRAO.lojas, ...g.lojas }, autoLojas: { ...CONFIG_PADRAO.autoLojas, ...g.autoLojas } };
  const focado = vista.raiz.activeElement?.dataset?.foco;
  const html = vista.raiz.documentElement;
  html.dataset.tema = c.tema;
  html.toggleAttribute('data-compacto', c.compacto);

  const apresentando = !(c.iniciado || c.confirmado); // "confirmado" é de antes da 1.6
  $('#inicio').hidden = !apresentando;
  $('#painel').hidden = apresentando;
  if (apresentando) {
    desenharInicio(s, c, desenhar);
  } else {
    DESENHAR[aba](s, c);
    $('#buscar').disabled = Boolean(s.buscando);
    $('#buscar').classList.toggle('girando', Boolean(s.buscando));
    const semLogin = Object.entries(s.contas ?? {}).some(([l, v]) => v === false && c.lojas[l]);
    $('#aba-contas').classList.toggle('aviso', semLogin);
    $('#aba-contas').title = semLogin ? 'Falta entrar em uma loja' : '';
  }
  document.body.hidden = false;
  if (focado && !vista.raiz.activeElement?.dataset?.foco) vista.raiz.querySelector(`[data-foco="${CSS.escape(focado)}"]`)?.focus({ preventScroll: true });
}
async function redesenhar() {
  estado = await chrome.storage.local.get(null);
  desenhar();
}

/* ---------- Abas ---------- */

function irPara(nova, focar = false) {
  aba = nova;
  for (const a of ABAS) {
    const b = $(`#aba-${a}`);
    b.setAttribute('aria-selected', String(a === nova));
    b.tabIndex = a === nova ? 0 : -1;
    $(`#tela-${a}`).hidden = a !== nova;
  }
  $('#caixa').hidden = nova !== 'ofertas';
  if (focar) $(`#aba-${nova}`).focus();
  vista.raiz.defaultView.scrollTo(0, 0);
  desenhar();
}
for (const a of ABAS) $(`#aba-${a}`).onclick = () => irPara(a);
$('#abas').onkeydown = (e) => {
  const i = ABAS.indexOf(aba);
  const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: ABAS.length - 1 }[e.key];
  if (n === undefined) return;
  e.preventDefault();
  irPara(ABAS[(n + ABAS.length) % ABAS.length], true);
};
// A barra "/" leva à busca, como na maioria dos sites.
function atalhos(e) {
  if (e.key !== '/' || e.ctrlKey || e.altKey || /INPUT|SELECT/.test(e.target.tagName)) return;
  const campo = { ofertas: '#busca', biblioteca: '#busca-livro' }[aba];
  if (!campo || !$(campo).checkVisibility()) return;
  e.preventDefault();
  $(campo).focus();
}
document.addEventListener('keydown', atalhos);

/* ---------- Sempre na frente ---------- */

async function prender() {
  const topo = await documentPictureInPicture.requestWindow({ width: Math.max(380, innerWidth), height: innerHeight });
  const d = topo.document;
  d.documentElement.lang = 'pt-BR';
  d.title = 'De Graça';
  d.head.append(el('link', { rel: 'stylesheet', href: chrome.runtime.getURL('painel.css') }));
  d.body.append(...document.body.childNodes);
  d.addEventListener('keydown', atalhos);
  vista.raiz = d;
  $('#fixar').hidden = true;
  desenhar();
  document.body.append(el('div', { className: 'solto' }, el('p', { textContent: 'O painel está preso na frente das outras janelas.' }), botaoCheio('Trazer para cá', null, null, () => topo.close())));
  const { id } = await chrome.windows.getCurrent();
  await chrome.windows.update(id, { state: 'minimized' }).catch(() => {});
  topo.addEventListener('pagehide', () => {
    document.body.replaceChildren(...d.body.childNodes);
    vista.raiz = document;
    $('#fixar').hidden = false;
    redesenhar();
    // Fechou no X: fecha tudo. Pediu para voltar: a janela de origem já está à vista.
    setTimeout(() => { if (document.hidden) window.close(); }, 400);
  });
}

$('#fixar').hidden = !('documentPictureInPicture' in window);
$('#fixar').onclick = () => prender().catch((e) => recado(`Não consegui prender na frente: ${e.message}`, { erro: true }));
$('#buscar').onclick = () => pedir('buscar');

prepararOfertas(desenhar);
prepararBiblioteca(desenhar);
prepararConfig();
chrome.storage.onChanged.addListener((_, area) => { if (area === 'local') redesenhar(); });
setInterval(desenhar, 30e3); // a contagem regressiva anda mesmo sem novidade
await redesenhar();
// Se houver versão nova, a extensão se recarrega agora e abre o painel de novo.
await chrome.storage.local.set({ reabrir: Date.now() });
pedir('abriu-painel');
