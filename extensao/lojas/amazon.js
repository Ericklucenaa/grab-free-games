import { Falha } from '../idioma.js';
import { NOME_LOJA, lerAmazon } from '../regras.js';

// A mesma consulta da página "Claim Games" do Amazon Luna. Sem nome ou sem variável, a Amazon omite os dados da conta.
const CONSULTA = `query OffersContext_Offers_And_Items($pageSize: Int) {
  currentUser { isSignedIn isAmazonPrime isTwitchPrime }
  games: items(collectionType: FREE_GAMES, pageSize: $pageSize) {
    items {
      id
      assets { title externalClaimLink cardMedia { defaultMedia { src1x } } }
      offers { id startTime endTime offerSelfConnection { eligibility { offerState isClaimed canClaim } } }
    }
  }
}`;

// Roda numa página da Amazon: ela só aceita a consulta feita de lá.
async function pedirLista(consulta) {
  const chave = document.querySelector('input[name="csrf-key"]')?.value;
  if (!chave) return null;
  const r = await fetch('/graphql', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'content-type': 'application/json', 'csrf-token': chave, 'client-id': 'CarboniteApp' },
    body: JSON.stringify({ operationName: 'OffersContext_Offers_And_Items', variables: { pageSize: 999 }, extensions: {}, query: consulta }),
  });
  return r.ok ? r.json() : { erro: r.status };
}

// Consulta numa aba que já está na Amazon. Em outro endereço, como o de login, devolve null.
export async function lerNaAba(aba) {
  const [r] = await Promise.race([
    chrome.scripting.executeScript({ target: { tabId: aba }, injectImmediately: true, func: pedirLista, args: [CONSULTA] }).catch(() => []),
    new Promise((ok) => setTimeout(ok, 10000, [])),
  ]);
  if (!r?.result) return null;
  if (r.result.erro) throw new Falha('erro.resposta', NOME_LOJA.amazon, r.result.erro);
  return lerAmazon(r.result);
}

// Abre a página em segundo plano só pelo tempo da consulta.
export async function consultarAmazon() {
  const aba = await chrome.tabs.create({ url: 'https://luna.amazon.com/claims/home', active: false });
  try {
    for (const fim = Date.now() + 20000; Date.now() < fim;) {
      await new Promise((ok) => setTimeout(ok, 300));
      const lista = await lerNaAba(aba.id);
      if (lista) return lista;
    }
    throw new Falha('erro.amazon-lenta');
  } finally {
    await chrome.tabs.remove(aba.id).catch(() => {});
  }
}

// Roda na página do jogo. O botão tem a mesma marca em todos os idiomas.
export function passoAmazon(temCodigo) {
  if (document.readyState === 'loading') return 'andando';
  const eu = (globalThis.__grabZero ??= { clicouEm: 0, vistoEm: 0, fimEm: 0, codigo: null });
  const alvo = (n) => document.querySelector(`[data-a-target="${n}"]`);

  const lerCodigo = () => {
    const textos = [...document.querySelectorAll('input:not([type="hidden"])')].map((i) => i.value);
    textos.push(alvo('ClaimStateClaimCodeContent')?.textContent ?? '');
    for (const x of textos) {
      const c = x.match(/\b[A-Z0-9]{5}(?:-[A-Z0-9]{5}){2,4}|\b(?=[A-Z0-9]*[A-Z])(?=[A-Z0-9]*\d)[A-Z0-9]{12,24}/)?.[0];
      if (c) return c;
    }
    return null;
  };
  // Nas entregas por código, espera o código aparecer antes de fechar a página.
  const pronto = (sinal) => {
    eu.fimEm ||= Date.now();
    eu.codigo = temCodigo ? lerCodigo() : null;
    return !temCodigo || eu.codigo || Date.now() - eu.fimEm > 6000 ? sinal : 'abriu-pedido';
  };

  if (/\/details\/?$/.test(location.pathname)) return alvo('detail-page-thank-you-order-pending-spinner') ? 'pediu' : pronto('concluido');
  if (alvo('sign-in-button')) return 'sem-login';
  const botao = alvo('buy-box_call-to-action');
  if (alvo('LinkAccountModal') || document.querySelector('[role="dialog"] [data-a-target="LinkAccountButton"]')) return 'vincular';
  const caixa = (alvo('buy-box') ?? botao?.parentElement?.parentElement)?.innerText ?? '';
  if (/not available in your country|não está disponível em seu país/i.test(caixa)) return 'regiao';
  if (/no longer available|não está mais disponível/i.test(caixa)) return 'acabou';
  if (/parental control|controle parental/i.test(caixa)) return 'pin';
  // O nome da conta só aparece depois que a Amazon reconhece o login.
  if (!botao || !alvo('user-dropdown-first-name-text')) return 'andando';

  if (!eu.clicouEm) {
    eu.vistoEm ||= Date.now();
    if (botao.disabled || botao.getAttribute('aria-disabled') === 'true') return Date.now() - eu.vistoEm > 2500 ? pronto('ja-tem') : 'andando';
    eu.clicouEm = Date.now();
    botao.click();
    return 'abriu-pedido';
  }
  if (Date.now() - eu.clicouEm > 5000 && !botao.disabled) {
    if (alvo('try-prime-button')) return 'sem-prime';
    if (alvo('LinkAccountButton')) return 'vincular';
  }
  return 'pediu';
}

export const codigoAmazon = () => globalThis.__grabZero?.codigo ?? null;
