import { t } from './idioma.js';
import { faixaDeVersao, linkDoGithub } from './regras.js';
import { $, botaoCheio, completar, el, icone, pedir, recado, vestir, vista } from './telas/base.js';
import { desenharBiblioteca, prepararBiblioteca } from './telas/biblioteca.js';
import { desenharBreve } from './telas/breve.js';
import { desenharContas } from './telas/contas.js';
import { desenharInicio } from './telas/inicio.js';
import { desenharOfertas, prepararOfertas } from './telas/ofertas.js';

// Aberto pelo ícone, como menu do Chrome (até 800 × 600). Fecha ao clicar fora ou quando uma aba se abre;
// os resgates seguem no fundo.js, sem depender do painel aberto.
const noBotao = new URLSearchParams(location.search).get('modo') === 'botao';
document.documentElement.toggleAttribute('data-botao', noBotao);

const ABAS = ['ofertas', 'breve', 'biblioteca', 'contas'];
const DESENHAR = { ofertas: desenharOfertas, breve: desenharBreve, biblioteca: desenharBiblioteca, contas: (s, c) => desenharContas(s, c, desenhar) };
let aba = 'ofertas';
let estado = {};

function desenhar() {
  const s = estado;
  const c = completar(s.config);
  const focado = vista.raiz.activeElement?.dataset?.foco;
  vestir(c);

  const apresentando = !(c.iniciado || c.confirmado); // "confirmado" é de antes da 1.6
  $('#inicio').hidden = !apresentando;
  $('#painel').hidden = apresentando;
  if (apresentando) {
    desenharInicio(s, c, desenhar);
  } else {
    DESENHAR[aba](s, c);
    desenharVersao(s.atualizacao);
    $('#buscar').disabled = Boolean(s.buscando);
    $('#buscar').classList.toggle('girando', Boolean(s.buscando));
    const semLogin = Object.entries(s.contas ?? {}).some(([l, v]) => v === false && c.lojas[l]);
    $('#aba-contas').classList.toggle('aviso', semLogin);
    $('#aba-contas').title = semLogin ? t('aba.contas-aviso') : '';
  }
  document.body.hidden = false;
  if (focado && !vista.raiz.activeElement?.dataset?.foco) vista.raiz.querySelector(`[data-foco="${CSS.escape(focado)}"]`)?.focus({ preventScroll: true });
}
// Versão nova publicada: uma faixa discreta no topo, em todas as abas, até a pessoa dispensar aquela versão.
function desenharVersao(a) {
  const caixa = $('#versao-nova');
  const mostra = faixaDeVersao(a, chrome.runtime.getManifest().version);
  caixa.hidden = !mostra;
  const baixar = mostra && linkDoGithub(a.baixar);
  const pagina = mostra && linkDoGithub(a.pagina);
  const marca = mostra ? [a.versao, baixar, pagina].join(' ') : '';
  if (caixa.dataset.marca === marca) return;
  caixa.dataset.marca = marca;
  if (!mostra) return caixa.replaceChildren();
  const link = (className, href, textContent) => href && el('a', { className, href, target: '_blank', rel: 'noopener', textContent });
  caixa.replaceChildren(
    el('div', {}, el('strong', { textContent: t('versao.disponivel', a.versao) }),
      el('div', { className: 'acoes' }, link('botao', baixar ?? pagina, t('versao.baixar')), baixar !== pagina && link('texto', pagina, t('versao.novidades')))),
    el('button', { type: 'button', className: 'icone', title: t('versao.dispensar'), ariaLabel: t('versao.dispensar'), foco: 'versao-x', onclick: () => pedir('dispensar-versao', { versao: a.versao }) }, icone('x')));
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
  if (noBotao) vista.raiz.body.scrollTop = 0; // no menu do botão, quem rola é o body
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
  d.documentElement.lang = document.documentElement.lang;
  d.documentElement.dataset.lingua = document.documentElement.dataset.lingua; // os textos já vão traduzidos
  d.title = document.title;
  d.head.append(el('link', { rel: 'stylesheet', href: chrome.runtime.getURL('painel.css') }));
  d.body.append(...document.body.childNodes);
  d.addEventListener('keydown', atalhos);
  vista.raiz = d;
  $('#fixar').hidden = true;
  desenhar();
  document.body.append(el('div', { className: 'solto' }, el('p', { textContent: t('preso.texto') }), botaoCheio(t('preso.voltar'), null, null, () => topo.close())));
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

// O menu do botão não é uma janela: não fica na frente nem se move.
$('#fixar').hidden = noBotao || !('documentPictureInPicture' in window);
$('#fixar').onclick = () => prender().catch((e) => recado(t('preso.erro', e.message), { erro: true }));
$('#buscar').onclick = () => pedir('buscar');
$('#config').onclick = () => pedir('configuracoes');

prepararOfertas(desenhar);
prepararBiblioteca(desenhar);
chrome.storage.onChanged.addListener((_, area) => { if (area === 'local') redesenhar(); });
setInterval(desenhar, 30e3); // a contagem regressiva anda mesmo sem novidade
await redesenhar();
// Se houver versão nova, a extensão se recarrega agora e abre o painel de novo.
await chrome.storage.local.set({ reabrir: Date.now() });
pedir('abriu-painel');
