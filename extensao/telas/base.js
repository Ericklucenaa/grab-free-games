// Peças usadas por todas as telas.
import { lingua, local, t, traduzir, usarIdioma } from '../idioma.js';
import { CONFIG_PADRAO, NOME_LOJA } from '../regras.js';

export const vista = { raiz: document }; // a raiz muda quando o painel fica preso na frente
export const $ = (s) => vista.raiz.querySelector(s);

export function el(tag, props = {}, ...filhos) {
  const { foco, ...resto } = props;
  const e = Object.assign(document.createElement(tag), resto);
  if (foco) e.dataset.foco = foco; // para devolver o foco do teclado depois de redesenhar
  e.append(...filhos.filter((f) => f !== null && f !== undefined && f !== false && f !== ''));
  return e;
}

// A configuração gravada, completada com o padrão, e o tema aplicado à página.
export function completar(g = {}) {
  return { ...CONFIG_PADRAO, ...g, lojas: { ...CONFIG_PADRAO.lojas, ...g.lojas }, autoLojas: { ...CONFIG_PADRAO.autoLojas, ...g.autoLojas } };
}
export function vestir(c) {
  const html = vista.raiz.documentElement;
  if (html.dataset.lingua !== usarIdioma(c.idioma, chrome.i18n.getUILanguage())) {
    if (html.dataset.lingua) return location.reload(); // trocou o idioma com a página aberta
    html.dataset.lingua = lingua;
    traduzir(vista.raiz);
  }
  html.dataset.tema = c.tema;
  html.toggleAttribute('data-compacto', c.compacto);
}

const TRACOS = {
  x: ['M6 6l12 12', 'M18 6L6 18'],
  ok: ['M5 12.5l4.5 4.5L19 7.5'],
  sino: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.94 1.94 0 0 0 3.4 0'],
  controle: ['M6 12h4', 'M8 10v4', 'M15 13h.01', 'M18 11h.01', 'M17.3 5H6.7a4 4 0 0 0-4 3.6C2.6 9.4 2 14.5 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.4-1.4A2 2 0 0 1 9.8 16h4.4a2 2 0 0 1 1.4.6L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.5-.6-6.6-.7-7.4a4 4 0 0 0-4-3.6z'],
  surpresa: ['M9 9a3 3 0 1 1 4.5 2.6c-.9.5-1.5 1.1-1.5 2.4', 'M12 18h.01'],
};
export function icone(nome) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  for (const d of TRACOS[nome]) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    s.append(p);
  }
  return s;
}

/* ---------- Pedidos ao motor, sem falha escondida ---------- */

export async function pedir(acao, dados) {
  try {
    const r = await chrome.runtime.sendMessage({ acao, ...dados });
    if (r?.erro) throw new Error(r.erro);
    return true;
  } catch (e) {
    if (!/context invalidated|channel closed|port closed/i.test(e.message)) recado(t('nao-deu', e.message), { erro: true });
    return false;
  }
}

let sumindo = null;
export function recado(texto, { erro = false, botao, fazer } = {}) {
  const r = $('#recado');
  clearTimeout(sumindo);
  r.classList.toggle('erro', erro);
  const b = botao && el('button', { type: 'button', className: 'texto', textContent: botao, onclick: () => { fazer(); r.hidden = true; } });
  r.replaceChildren(el('span', { textContent: texto }), ...(b ? [b] : []));
  r.hidden = false;
  sumindo = setTimeout(() => { r.hidden = true; }, 8000);
}

/* ---------- Texto ---------- */

export const dinheiro = (v, moeda = 'BRL') => v.toLocaleString(local, { style: 'currency', currency: moeda });
export const somas = (e) => Object.entries(e).sort().map(([m, v]) => dinheiro(v, m)).join(' + ');
export const juntos = (nomes) => new Intl.ListFormat(local).format(nomes);
export const nomeDaLoja = (o) => NOME_LOJA[o.loja] ?? o.lugar ?? t('outra-loja');
export const tituloDe = (o) => (o.surpresa ? t('surpresa') : o.titulo);

export function dia(x) {
  const d = new Date(x);
  const meiaNoite = (x) => new Date(x).setHours(0, 0, 0, 0);
  const faltam = Math.round((meiaNoite(d) - meiaNoite(Date.now())) / 864e5);
  if (faltam === 0) return t('dia.hoje');
  if (faltam === 1) return t('dia.amanha');
  if (faltam === -1) return t('dia.ontem');
  if (faltam > 1 && faltam < 7) return d.toLocaleDateString(local, { weekday: 'long' }).replace('-feira', '');
  const year = Math.abs(faltam) > 300 ? 'numeric' : undefined;
  return d.toLocaleDateString(local, lingua === 'pt' ? { day: '2-digit', month: '2-digit', year } : { day: 'numeric', month: 'short', year });
}
export const hora = (x) => new Date(x).toLocaleTimeString(local, { hour: lingua === 'pt' ? '2-digit' : 'numeric', minute: '2-digit' });
export const quando = (x) => `${dia(x)}, ${hora(x)}`;
export const dataInteira = (x) => new Date(x).toLocaleDateString(local, lingua === 'pt' ? undefined : { dateStyle: 'medium' });

/* ---------- Peças ---------- */

export const botaoTexto = (textContent, ariaLabel, foco, onclick, classe = 'texto') => el('button', { type: 'button', className: classe, textContent, ariaLabel, foco, onclick });
export const botaoCheio = (...a) => botaoTexto(...a, 'botao');
export const botaoSuave = (...a) => botaoTexto(...a, 'botao suave');

// Todo jogo leva à página dele. O clique passa pela extensão, que mantém o painel à vista.
export const linkDoJogo = (o, props, ...filhos) =>
  el('a', { href: o.url, target: '_blank', rel: 'noopener', onclick: (e) => { e.preventDefault(); pedir('abrir', { id: o.id }); }, ...props }, ...filhos);

// Sem capa, ou se a imagem não carregar, entra um desenho com o nome da loja.
export function imagem(o, desenho = 'controle') {
  const semCapa = () => el('span', { className: 'sem-capa' }, icone(desenho), el('span', { textContent: nomeDaLoja(o) }));
  if (!o.imagem) return semCapa();
  const i = el('img', { alt: '', loading: 'lazy', decoding: 'async', src: o.imagem });
  i.onerror = () => i.replaceWith(semCapa());
  return i;
}
export const capa = (o, classe = 'capa') => linkDoJogo(o, { className: classe, tabIndex: -1, ariaHidden: 'true', title: t('abrir-jogo') }, imagem(o));

export const vazio = (titulo, texto, ...acoes) => el('div', { className: 'vazio' }, el('h2', { textContent: titulo }), texto && el('p', { textContent: texto }), ...acoes);

// Troca só os itens que mudaram: imagens não piscam e o foco fica onde estava.
const feitos = new WeakMap();
export function encher(no, itens, chave, assinatura, fazer) {
  const antes = feitos.get(no) ?? new Map();
  const agora = new Map();
  for (const i of itens) {
    const k = chave(i);
    const a = assinatura(i);
    const velho = antes.get(k);
    agora.set(k, velho?.a === a ? velho : { a, no: fazer(i) });
  }
  feitos.set(no, agora);
  const nos = [...agora.values()].map((x) => x.no);
  if (nos.length !== no.children.length || nos.some((n, i) => no.children[i] !== n)) no.replaceChildren(...nos);
}

// Filtros por plataforma, com a quantidade de cada uma.
export function filtros(no, lojas, atual, escolher) {
  encher(no, lojas, (l) => l.id, (l) => JSON.stringify([l, l.id === atual]), (l) =>
    el('button', { type: 'button', className: 'ficha', ariaPressed: String(l.id === atual), foco: `${no.id} ${l.id}`, onclick: () => escolher(l.id) }, l.nome, el('span', { textContent: l.n })));
}
export const porLoja = (ofertas, nomes) => [
  { id: 'todas', nome: t('todas'), n: ofertas.length },
  ...Object.entries(nomes).map(([id, nome]) => ({ id, nome, n: ofertas.filter((o) => o.loja === id).length })).filter((l) => l.n),
];
export const CURTO = { epic: 'Epic', steam: 'Steam', gog: 'GOG', indiegala: 'IndieGala', amazon: 'Amazon' };
