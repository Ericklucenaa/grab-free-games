import { Falha } from '../idioma.js';
import { NOME_LOJA, lerIndieGala } from '../regras.js';

const PAGINA = 'https://freebies.indiegala.com/';

async function pagina() {
  const r = await fetch(PAGINA, { cache: 'no-store', credentials: 'include', signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Falha('erro.resposta', NOME_LOJA.indiegala, r.status);
  return r.text();
}

export async function listarIndieGala() {
  const ofertas = lerIndieGala(await pagina());
  if (!ofertas.length) throw new Falha('erro.mudou', NOME_LOJA.indiegala);
  return ofertas;
}

// O cabeçalho só traz este trecho para quem não entrou.
export async function entrouNaIndieGala() {
  const html = await pagina();
  if (!html.includes('header-top-user')) throw new Falha('erro.cabecalho', NOME_LOJA.indiegala);
  return !html.includes('header-top-notlogged');
}

// Roda na página do jogo e faz o mesmo pedido do botão "Add to library".
export function passoIndieGala(produto, slug) {
  if (document.readyState === 'loading') return 'andando';
  const eu = (globalThis.__grabZero ??= { resposta: null });
  if (eu.resposta) return eu.resposta;
  if (/just a moment|attention required/i.test(document.title) || document.querySelector('iframe[src*="_Incapsula_"], iframe[src*="captcha"]:not([src*="anchor"])')) return 'verificacao';
  if (document.querySelector('.developer-product-download-button-login')) return 'sem-login';
  const chave = document.querySelector('input[name="csrfmiddlewaretoken"]')?.value;
  if (!chave || location.pathname.replaceAll('/', '') !== slug) return 'andando';
  eu.resposta = 'abriu-pedido';
  fetch(`/developers/ajax/add-to-library/${produto}/${slug}/freebies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': chave, 'X-CSRF-Token': chave, 'X-Requested-With': 'XMLHttpRequest' },
  })
    .then((r) => r.json())
    .then((j) => { eu.resposta = { ok: 'concluido', added: 'ja-tem', login: 'sem-login' }[j?.status] ?? 'nao-confirmado'; })
    .catch(() => { eu.resposta = 'nao-confirmado'; });
  return eu.resposta;
}
