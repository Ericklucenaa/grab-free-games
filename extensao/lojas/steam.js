import { Falha, lingua } from '../idioma.js';
import { NOME_LOJA, lerSteamBusca, lerSteamDetalhe, lerSteamPrazo } from '../regras.js';

const LOJA = 'https://store.steampowered.com';
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

async function pegar(caminho, opcoes) {
  const r = await fetch(LOJA + caminho, { cache: 'no-store', signal: AbortSignal.timeout(20000), ...opcoes });
  if (!r.ok) throw new Falha('erro.resposta', NOME_LOJA.steam, r.status);
  return r.json();
}

// O país da conta ou, sem login, o da conexão. Toda página da Steam traz; esta é a menor delas.
export async function paisNaSteam() {
  const r = await fetch(`${LOJA}/about/`, { cache: 'no-store', credentials: 'include', signal: AbortSignal.timeout(10000) });
  return (await r.text()).match(/country_code(?:&quot;|")\s*:\s*(?:&quot;|")([A-Z]{2})\b/)?.[1] ?? null;
}

// Só a página do jogo diz até quando é grátis. Sem isso a oferta continua valendo, só que sem prazo.
async function prazo(app, pais) {
  try {
    const r = await fetch(`${LOJA}/app/${app}/?l=english&cc=${pais}`, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(15000) });
    return r.ok ? lerSteamPrazo(await r.text()) : null;
  } catch {
    return null;
  }
}

export async function listarSteam(antes, pais) {
  const onde = `cc=${pais}&l=${lingua === 'pt' ? 'brazilian' : 'english'}`;
  const itens = [];
  for (let inicio = 0; inicio < 150; inicio += 50) {
    const j = await pegar(`/search/results/?query&start=${inicio}&count=50&maxprice=free&specials=1&infinite=1&${onde}`, { credentials: 'omit' });
    if (j.success !== 1 || typeof j.results_html !== 'string') throw new Falha('erro.mudou', NOME_LOJA.steam);
    itens.push(...lerSteamBusca(j.results_html));
    if (inicio + 50 >= j.total_count) break;
  }
  const ofertas = [];
  for (const item of itens) {
    let detalhe = null;
    if (item.tipo === 'app') {
      try {
        detalhe = await pegar(`/api/appdetails?appids=${item.numero}&${onde}`, { credentials: 'omit' });
      } catch {
        // Sem o detalhe a oferta ainda aparece, só não dá para resgatar sozinho.
      }
      await pausa(250);
    }
    const o = lerSteamDetalhe(item, detalhe);
    if (o.app && o.pacote) o.fim = (await prazo(o.app, pais)) ?? antes[o.id]?.fim ?? null;
    ofertas.push(o);
  }
  return ofertas;
}

// O que já existe na conta logada neste navegador. Deslogado, a Steam devolve listas vazias.
export async function contaSteam() {
  const j = await pegar(`/dynamicstore/userdata/?t=${Date.now()}`, { credentials: 'include' });
  return { apps: new Set(j.rgOwnedApps ?? []), pacotes: new Set(j.rgOwnedPackages ?? []) };
}

// Roda dentro da página do jogo. Envia o mesmo formulário do botão "Adicionar à conta".
export function passoSteam(pacote) {
  if (location.pathname.startsWith('/agecheck') || document.querySelector('.agegate_birthday_selector')) return 'idade';
  if (document.readyState === 'loading') return 'andando';
  if (globalThis.__grabZero) return 'pediu';
  if (location.pathname.startsWith('/freelicense')) return 'pediu';
  if (!document.querySelector('#account_pulldown')) return 'sem-login';
  const form = document.querySelector(`form[name="add_to_cart_${Number(pacote)}"]`);
  if (!form) return 'preco';
  const acao = new URL(form.getAttribute('action'), location.href);
  const preco = form.parentElement.querySelector('.discount_final_price, .game_purchase_price')?.textContent ?? '';
  if (acao.origin !== location.origin || !acao.pathname.startsWith('/freelicense/addfreelicense') || /[1-9]/.test(preco)) return 'preco';
  globalThis.__grabZero = true;
  form.submit();
  return 'pediu';
}
