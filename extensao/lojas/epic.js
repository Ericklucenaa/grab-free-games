import { Falha, idiomaNa } from '../idioma.js';
import { NOME_LOJA, lerEpic } from '../regras.js';

export async function listarEpic(pais) {
  const lista = new URLSearchParams({ locale: idiomaNa('epic'), country: pais, allowCountries: pais });
  const r = await fetch(`https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?${lista}`, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Falha('erro.resposta', NOME_LOJA.epic, r.status);
  return lerEpic(await r.json());
}

// Roda dentro da página da Epic (e do quadro de pagamento), várias vezes por segundo.
// A página é aberta em inglês porque os textos são estáveis; os em português ficam de reserva.
// Cada chamada olha a tela, dá no máximo um clique e devolve um sinal.
// Precisa ser autossuficiente: o Chrome copia só esta função para a página.
export function passoEpic(aceitarTermos) {
  const eu = (globalThis.__resgate ??= { obter: 0, obterEm: 0, pedido: 0 });
  const visivel = (el) => {
    if (!el) return false;
    const c = el.getBoundingClientRect();
    if (c.width <= 40 || c.height <= 40 || c.bottom <= 0 || c.right <= 0) return false;
    return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  const texto = document.body?.innerText ?? '';
  const desafio = [
    ...document.querySelectorAll('iframe[src*="hcaptcha"], iframe[src*="arkoselabs"], [id^="h_captcha_challenge"] iframe, [id^="talon_frame"]'),
  ].some((el) => visivel(el) && el.getBoundingClientRect().height > 120);
  if (desafio) return 'verificacao';

  // Quadro do pedido
  if (window.top !== window || /^\/(purchase|checkout)/.test(location.pathname)) {
    if (!/\/(purchase|checkout)/.test(location.pathname)) return 'andando';
    if (/unavailable in your region|indispon[ií]vel (na|em) sua regi[aã]o/i.test(texto)) return 'regiao';
    if (document.querySelector('.payment-pin-code')) return 'pin';
    const botoes = [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 0);
    const concordo = botoes.find((b) => /^(i accept|eu aceito|aceito|aceitar)$/i.test(b.innerText.trim()));
    if (concordo && !aceitarTermos) return 'termos';
    if (concordo) {
      concordo.click();
      return 'andando';
    }
    // Tela nova: "Add to library", com o preço solto em vez de uma linha de total.
    // Esse clique também aceita o contrato e declara maioridade; a pessoa pediu que fosse automático.
    const juntar = botoes.find((b) => /^(add to library|adicionar ([aà]|na) (sua )?biblioteca)$/i.test(b.innerText.trim()));
    const pedir = juntar ?? botoes.find((b) => /^(place order|(fazer|finalizar|concluir|confirmar|realizar|efetuar|enviar) (o )?pedido)$/i.test(b.innerText.trim()));
    // Um segundo clique só se o botão continuar ali, livre, bem depois do primeiro.
    if (eu.pedido && (eu.repetiu || !pedir || pedir.disabled || Date.now() - eu.pedido < 8000)) return 'pediu';
    if (!pedir || pedir.disabled || pedir.querySelector('.payment-loading--loading')) return 'andando';
    // Trava de segurança: sem um total legível e zerado, não clica.
    const totais = [...texto.matchAll(/(?:^|\n)[ \t]*total\b(?![^\n\d]*(?:econom|desconto|sav|discount|reward|recompensa))[^\n\d]*?\s*[^\n\d]*?(\d[\d.,]*|gr[aá]tis|free)/gi)].map((m) => m[1]);
    if (juntar) {
      // Preço em qualquer moeda, com o símbolo ou a sigla antes ou depois do número, na mesma linha.
      const MOEDA = '(?:[A-Z]{0,3}\\$|[€£¥￥₩₹₺₽₴₫฿₪₱₦₸₡]|\\bR|zł|Kč|kr\\.?|Ft|lei|лв\\.?|RM|Rp|Rs\\.?|S/\\.?|TL|AED|ARS|AUD|BGN|BRL|CAD|CHF|CLP|CNY|COP|CRC|CZK|DKK|EUR|GBP|HKD|HUF|IDR|ILS|INR|JPY|KRW|KZT|MXN|MYR|NOK|NZD|PEN|PHP|PLN|QAR|RON|RUB|SAR|SEK|SGD|THB|TRY|TWD|UAH|USD|UYU|VND|ZAR)';
      const N = '(\\d[\\d.,]*)';
      const PRECO = new RegExp(`${MOEDA}[^\\S\\n]*${N}|${N}[^\\S\\n]*${MOEDA}(?![A-Za-z])`, 'g');
      // Imposto ou taxa zerada não diz nada sobre o preço: a linha dela, ou a de baixo do rótulo, não conta.
      const TAXA = /^(?:sales tax|tax(?:es)?|vat|gst|iva|impostos?|taxas?|fees?)\b(?!.*(?:inclu))/i;
      const linhas = texto.split('\n').map((l) => l.trim()).filter(Boolean);
      const precos = linhas.flatMap((l, i) => (TAXA.test(l) || (TAXA.test(linhas[i - 1] ?? '') && !/\d/.test(linhas[i - 1])) ? [] : [...l.matchAll(PRECO)].map((m) => m[1] ?? m[2])));
      if (precos.length) totais.push(...(precos.some((p) => !/[1-9]/.test(p)) ? ['0'] : precos));
      // Só a palavra "grátis" vale se não houver nenhum número com cara de preço numa moeda desconhecida.
      else if (/\bfree\b|gr[aá]tis|gratuit/i.test(texto) && !/\d[.,]\d{2}(?!\d)/.test(texto)) totais.push('0');
    }
    if (!totais.length) {
      eu.semTotalDesde ??= Date.now();
      return Date.now() - eu.semTotalDesde > 8000 ? 'total' : 'andando';
    }
    if (totais.some((t) => /[1-9]/.test(t))) return 'preco';
    eu.repetiu = Boolean(eu.pedido);
    eu.pedido = Date.now();
    pedir.click();
    return 'pediu';
  }

  // Página do jogo
  if (/just a moment|um momento/i.test(document.title) || document.querySelector('#challenge-form, #challenge-running')) return 'verificacao';
  if (/thanks for your order|obrigad[oa] (pelo|pela) (seu|sua) (pedido|compra)|agradecemos (pelo|o|a) (seu|sua) (pedido|compra)/i.test(texto)) return 'concluido';
  const nav = document.querySelector('egs-navigation');
  if (nav?.getAttribute('isloggedin') === 'false') return 'sem-login';
  if (document.querySelector('[data-testid="AgeSelect"]')) return 'idade';
  const contrato = document.querySelector('input#agree');
  if (contrato) {
    if (!aceitarTermos) return 'termos';
    if (!contrato.checked) contrato.click();
    else [...document.querySelectorAll('button')].find((b) => /^(accept|aceitar|aceito)$/i.test(b.innerText.trim()) && !b.disabled)?.click();
    return 'andando';
  }

  // A Epic não identifica mais o botão principal: ele é o primeiro da página com um destes textos.
  const rotulo = (b) => b.innerText.trim().replace(/\s+/g, ' ').toLowerCase();
  const TEM = /^(in library|owned|(j[aá] )?(est[aá] )?na (sua )?biblioteca|adquirido)$/;
  const PEGAR = /^(get|obter)$/;
  const PAGAR = /^(buy now|comprar agora|comprar|pre-purchase|pr[eé]-(compra|venda|comprar))$/;
  const BASE = /^(requires base game|(requer|exige) (o )?jogo base)$/;
  const principal = [...document.querySelectorAll('button')].find((b) => [TEM, PEGAR, PAGAR, BASE].some((r) => r.test(rotulo(b))));
  if (!principal) {
    const seguir = [...document.querySelectorAll('button')].some((b) => /^(continue|continuar)$/i.test(b.innerText.trim()));
    if (seguir) return 'idade';
    if (/(unavailable|not available|indispon[ií]vel)[^.]{0,80}(region|regi[aã]o)/i.test(texto)) return 'regiao';
    // A Epic deixa o título vazio quando o jogo não existe ou não é vendido aqui.
    eu.vaziaDesde = document.readyState === 'complete' && !document.title ? eu.vaziaDesde ?? Date.now() : null;
    return eu.vaziaDesde && Date.now() - eu.vaziaDesde > 5000 ? 'indisponivel' : 'andando';
  }
  if (TEM.test(rotulo(principal))) return eu.obter ? 'concluido' : 'ja-tem';
  if (document.querySelector('#webPurchaseContainer iframe, iframe[src*="/purchase"], iframe[src*="/checkout"]')) return 'abriu-pedido';
  if (BASE.test(rotulo(principal))) return 'precisa-base';
  // Só "Obter" é de graça. "Comprar" nunca é clicado.
  if (PAGAR.test(rotulo(principal))) return 'preco';
  if (!principal.disabled && eu.obter < 5 && Date.now() - eu.obterEm > 3500) {
    eu.obter += 1;
    eu.obterEm = Date.now();
    principal.click();
  }
  return 'andando';
}

// Quando o resgate trava, guarda o que havia na tela: só textos de botões e do total, nada da conta.
export function retrato() {
  const curto = (s) => s.trim().replace(/\s+/g, ' ').replace(/\S+@\S+/g, '[email]').slice(0, 40);
  const texto = document.body?.innerText ?? '';
  return {
    pagina: location.host + location.pathname,
    escondida: document.hidden,
    pronta: document.readyState,
    titulo: document.title.slice(0, 60),
    miolo: (document.querySelector('main') ?? document.body)?.innerText.trim().replace(/\s+/g, ' ').replace(/\S+@\S+/g, '[email]').slice(0, 260),
    logado: document.querySelector('egs-navigation')?.getAttribute('isloggedin') ?? null,
    botoes: [...document.querySelectorAll('button')].slice(0, 60).map((b) => `${curto(b.innerText)}${b.dataset.testid ? ` #${b.dataset.testid}` : ''}${b.disabled ? ' (desativado)' : ''}`).filter(Boolean).slice(0, 25),
    total: (texto.match(/(?:^|\n)[^\n]*total[^\n]*(?:\n+[^\n]*){0,2}/gi) ?? []).slice(0, 4).map(curto),
    resposta: globalThis.__resgateGog?.resposta ?? null, // a GOG guarda o que respondeu ao pedido
    quadros: [...document.querySelectorAll('iframe')].map((f) => { try { const u = new URL(f.src); return u.host + u.pathname; } catch { return 'vazio'; } }).slice(0, 10),
  };
}
