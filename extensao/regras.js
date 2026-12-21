// Regras puras: leitura dos dados das lojas e decisões. Sem chrome.* e sem rede, para poder testar.
import { Falha, local, t } from './idioma.js';

export const CONFIG_PADRAO = {
  iniciado: false, // vira true no fim da apresentação
  auto: false, // só liga junto com "autorizado"
  autorizado: null, // quando a pessoa autorizou o resgate automático
  autoLojas: { epic: true, steam: true, gog: true, indiegala: true, amazon: true },
  intervaloHoras: 6,
  lojas: { epic: true, steam: true, gog: true, indiegala: true, amazon: true, outras: true },
  aceitarTermos: false,
  dlc: true,
  notaMinima: 0,
  avisos: true,
  avisarNovas: true,
  avisarExpirando: true,
  avisarResgates: true,
  tema: 'auto',
  idioma: 'auto', // o do Chrome
  compacto: false,
  noBotao: false, // o painel abre preso ao ícone, como um menu, em vez da janela avulsa
};

export const NOME_LOJA = { epic: 'Epic Games', steam: 'Steam', gog: 'GOG', indiegala: 'IndieGala', amazon: 'Amazon Prime' };
// A página de jogos grátis de cada loja.
export const VITRINE = {
  epic: 'https://store.epicgames.com/en-US/free-games',
  steam: 'https://store.steampowered.com/search/?specials=1&maxprice=free',
  gog: 'https://www.gog.com/',
  indiegala: 'https://freebies.indiegala.com/',
  amazon: 'https://luna.amazon.com/claims/home',
};
export const PLATAFORMAS = ['epic', 'steam', 'gog', 'indiegala', 'amazon'];
export const porPrioridade = (a, b) => PLATAFORMAS.indexOf(a.loja) - PLATAFORMAS.indexOf(b.loja) || (a.fim ?? Infinity) - (b.fim ?? Infinity);

// Por que um jogo não foi resgatado. O texto de cada motivo está nos idiomas.
export const MOTIVOS = new Set([
  'sem-login', 'verificacao', 'termos', 'idade', 'total', 'pin', 'vincular', 'regiao', 'precisa-base', 'preco', 'indisponivel',
  'acabou', 'tempo', 'aba-fechada', 'nao-confirmado', 'sem-pacote',
]);

// Nestes casos a página fica aberta e a extensão espera a pessoa resolver.
export const ESPERA_PESSOA = new Set(['verificacao', 'termos', 'idade', 'pin', 'total']);
// Nestes casos não adianta tentar de novo sozinho.
const SEM_NOVA_TENTATIVA = new Set(['regiao', 'precisa-base', 'sem-pacote', 'acabou', 'indisponivel']);

/* ---------- Epic ---------- */

function promocaoGratis(grupos) {
  return (grupos ?? [])
    .flatMap((g) => g.promotionalOffers ?? [])
    .filter((p) => p.discountSetting?.discountPercentage === 0);
}

function enderecoEpic(e) {
  const limpo = (s) => (typeof s === 'string' && s && s !== '[]' ? s.replace(/\/home$/, '') : null);
  const slug =
    limpo(e.productSlug) ??
    limpo(e.offerMappings?.[0]?.pageSlug) ??
    limpo(e.catalogNs?.mappings?.[0]?.pageSlug) ??
    limpo(e.urlSlug);
  if (!slug) return 'https://store.epicgames.com/en-US/free-games';
  const pacote = e.offerType === 'BUNDLE' || (e.categories ?? []).some((c) => c.path === 'bundles');
  return `https://store.epicgames.com/en-US/${pacote ? 'bundles' : 'p'}/${slug.split('/').map(encodeURIComponent).join('/')}`;
}

function imagemEpic(e) {
  for (const tipo of ['OfferImageWide', 'DieselStoreFrontWide', 'Thumbnail', 'OfferImageTall']) {
    const img = e.keyImages?.find((i) => i.type === tipo)?.url;
    if (img?.startsWith('https://')) return img;
  }
  return null;
}

export function lerEpic(json, agora = Date.now()) {
  const lista = json?.data?.Catalog?.searchStore?.elements;
  if (!Array.isArray(lista)) throw new Falha('erro.mudou', NOME_LOJA.epic);
  const agoraGratis = [];
  const emBreve = [];
  for (const e of lista) {
    const preco = e.price?.totalPrice;
    const casas = preco?.currencyInfo?.decimals ?? 2;
    const base = {
      id: `epic:${e.namespace}:${e.id}`,
      loja: 'epic',
      titulo: e.title,
      tipo: e.offerType === 'ADD_ON' || e.offerType === 'DLC' ? 'dlc' : 'jogo',
      url: enderecoEpic(e),
      imagem: imagemEpic(e),
      precoCheio: preco?.originalPrice ? preco.originalPrice / 10 ** casas : null,
      ...(preco?.currencyCode && { moeda: preco.currencyCode }),
      nota: null,
    };
    const ativa = promocaoGratis(e.promotions?.promotionalOffers).find(
      (p) => Date.parse(p.startDate) <= agora && agora < Date.parse(p.endDate),
    );
    if (ativa && (preco?.discountPrice ?? 0) === 0) {
      agoraGratis.push({ ...base, fim: Date.parse(ativa.endDate) });
      continue;
    }
    const proxima = promocaoGratis(e.promotions?.upcomingPromotionalOffers)
      .filter((p) => Date.parse(p.startDate) > agora)
      .sort((a, b) => Date.parse(a.startDate) - Date.parse(b.startDate))[0];
    if (proxima) {
      emBreve.push({
        ...base,
        surpresa: /mystery game/i.test(e.title), // o nome de verdade só sai na hora
        inicio: Date.parse(proxima.startDate),
        fim: Date.parse(proxima.endDate),
      });
    }
  }
  emBreve.sort((a, b) => a.inicio - b.inicio);
  return { agoraGratis, emBreve };
}

/* ---------- Steam ---------- */

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function semEntidades(s) {
  return s.replace(/&(#x?[\da-f]+|\w+);/gi, (tudo, c) => {
    if (c[0] === '#') {
      const n = /^#x/i.test(c) ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : tudo;
    }
    return ENTIDADES[c.toLowerCase()] ?? tudo;
  });
}

export function lerSteamBusca(html) {
  const linhas = String(html).split(/<a\s+href="(?=https:\/\/store\.steampowered\.com\/(?:app|sub|bundle)\/)/).slice(1);
  const itens = [];
  for (const l of linhas) {
    if (!/data-price-final="0"/.test(l) || !/data-discount="100"/.test(l)) continue;
    const [, tipo, numero] = l.match(/^https:\/\/store\.steampowered\.com\/(app|sub|bundle)\/(\d+)/) ?? [];
    if (!numero) continue;
    const titulo = semEntidades(l.match(/<span class="title">([^<]*)</)?.[1] ?? '').trim();
    const nota = l.match(/data-tooltip-html="[^"]*?(\d{1,3})%/)?.[1];
    const imagem = semEntidades(l.match(/<img src="(https:\/\/[^"]+)"/)?.[1] ?? '');
    itens.push({ tipo, numero: Number(numero), titulo, nota: nota ? Number(nota) : null, imagem: imagem || null });
  }
  return itens;
}

export function lerSteamDetalhe(item, resposta) {
  const oferta = {
    id: `steam:${item.tipo}:${item.numero}`,
    loja: 'steam',
    titulo: item.titulo,
    tipo: 'jogo',
    url: `https://store.steampowered.com/${item.tipo}/${item.numero}/`,
    imagem: item.imagem,
    precoCheio: null,
    nota: item.nota,
    fim: null,
    app: item.tipo === 'app' ? item.numero : null,
    pacote: null,
    jogoBase: null,
  };
  const d = resposta?.[item.numero]?.data;
  if (item.tipo !== 'app' || !d) return oferta;
  const gratis = (d.package_groups ?? [])
    .flatMap((g) => g.subs ?? [])
    .find((s) => s.is_free_license === true && s.price_in_cents_with_discount === 0);
  return {
    ...oferta,
    titulo: d.name ? semEntidades(d.name) : oferta.titulo,
    tipo: d.type === 'game' ? 'jogo' : 'dlc',
    imagem: d.header_image?.startsWith('https://') ? d.header_image : oferta.imagem,
    precoCheio: d.price_overview?.initial ? d.price_overview.initial / 100 : null,
    ...(d.price_overview?.currency && { moeda: d.price_overview.currency }),
    pacote: gratis?.packageid ?? null,
    jogoBase: d.fullgame ? { app: Number(d.fullgame.appid), nome: semEntidades(d.fullgame.name) } : null,
  };
}

// A página diz "Free to keep when you get it before 25 Dec @ 10:00am.", sem o ano e na hora do Pacífico (sede da Steam).
const MESES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const horaLa = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', hourCycle: 'h23' });
export function lerSteamPrazo(html, agora = Date.now()) {
  const m = String(html).match(/Free to keep when you get it before\s+(?:(\d{1,2}) ([a-z]{3})|([a-z]{3})[a-z]* (\d{1,2})),?(?: (\d{4}))?\s*@\s*(\d{1,2}):(\d{2})\s*(am|pm)/i);
  const mes = MESES.indexOf((m?.[2] ?? m?.[3] ?? '').toLowerCase());
  if (mes < 0) return null;
  const hora = (Number(m[6]) % 12) + (m[8].toLowerCase() === 'pm' ? 12 : 0);
  const em = (ano) => {
    const base = Date.UTC(ano, mes, Number(m[1] ?? m[4]), hora, Number(m[7]));
    return [7, 8].map((fuso) => base + fuso * 36e5).find((t) => Number(horaLa.format(t)) === hora) ?? base + 8 * 36e5;
  };
  const ano = Number(m[5]) || new Date(agora).getUTCFullYear();
  const fim = !m[5] && em(ano) < agora - 60 * 864e5 ? em(ano + 1) : em(ano); // em dezembro, "3 Jan" é do ano que vem
  return fim > agora ? fim : null;
}

/* ---------- GOG ---------- */

export function lerGog(html, agora = Date.now()) {
  const texto = String(html).match(/<script id="gogcom-store-state" type="application\/json">([\s\S]*?)<\/script>/)?.[1];
  if (!texto) throw new Falha('erro.mudou', NOME_LOJA.gog);
  const estado = Object.entries(JSON.parse(texto)).map(([k, v]) => [k.split('?')[0], v?.body]);
  const secoes = estado.find(([k, b]) => /\/v1\/pages\/[^/]+$/.test(k) && Array.isArray(b?.sections))?.[1].sections ?? [];
  const secao = secoes.find((x) => x?.sectionType === 'GIVEAWAY_SECTION')?.sectionId;
  const p = secao && estado.find(([k]) => k.endsWith(`/sections/${secao}`))?.[1]?.properties;
  const jogo = p?.product;
  const fim = Date.parse(p?.endDate) || null;
  if (!jogo?.title || (fim && fim <= agora)) return [];
  const imagem = jogo.coverHorizontal ?? jogo.image;
  return [{
    id: `gog:${jogo.slug ?? jogo.id}`,
    loja: 'gog',
    titulo: jogo.title,
    tipo: 'jogo',
    url: /^[\w-]+$/.test(jogo.slug ?? '') ? `https://www.gog.com/en/game/${jogo.slug}` : 'https://www.gog.com/',
    imagem: typeof imagem === 'string' && imagem.startsWith('https://') ? imagem : null,
    precoCheio: null,
    nota: null,
    fim,
  }];
}

/* ---------- IndieGala ---------- */

export function lerIndieGala(html) {
  const ofertas = [];
  for (const cartao of String(html).split('products-col-inner').slice(1)) {
    const slug = cartao.match(/class="fit-click" href="https:\/\/freebies\.indiegala\.com\/([\w-]+)\/?"/)?.[1];
    const [imagem, produto] = cartao.match(/https:\/\/www\.indiegalacdn\.com\/imgs\/devs\/freebies\/products\/([\da-f-]{36})\/[^"]+/) ?? [];
    const titulo = semEntidades(cartao.match(/product-title">([^<]+)</)?.[1] ?? '').trim();
    if (!slug || !produto || !titulo) continue;
    ofertas.push({ id: `indiegala:${slug}`, loja: 'indiegala', titulo, tipo: 'jogo', url: `https://freebies.indiegala.com/${slug}`, slug, produto, imagem, precoCheio: null, nota: null, fim: null });
  }
  return ofertas;
}

/* ---------- Amazon (Prime) ---------- */

// O final do endereço diz para onde o jogo vai.
export const ENTREGA = {
  epic: { nome: 'Epic Games' },
  aga: { nome: 'Amazon Games' },
  gog: { nome: 'GOG', codigo: (c) => `https://www.gog.com/redeem/${c}` },
  microsoft: { nome: 'Microsoft Store', codigo: () => 'https://account.microsoft.com/billing/redeem' },
  legacy: { nome: 'Legacy Games', codigo: (c, o) => o.url },
};

export function lerAmazon(json, agora = Date.now()) {
  const itens = json?.data?.games?.items;
  const eu = json?.data?.currentUser;
  if (!Array.isArray(itens) || typeof eu?.isSignedIn !== 'boolean') throw new Falha('erro.mudou', NOME_LOJA.amazon);
  const ofertas = [];
  let podeAlgum = false;
  for (const item of itens) {
    const [, slug, id] = String(item.assets?.externalClaimLink ?? '').match(/^https:\/\/[\w.]+\/(?:claims\/)?([\w-]+)\/dp\/([\w.-]+)/) ?? [];
    const valendo = (item.offers ?? []).filter((o) => Date.parse(o.startTime) <= agora && agora < Date.parse(o.endTime));
    if (!slug || !item.assets.title || !valendo.length) continue;
    const situacao = valendo.map((o) => o.offerSelfConnection?.eligibility).filter(Boolean);
    podeAlgum ||= situacao.some((x) => x.canClaim === true);
    const imagem = item.assets.cardMedia?.defaultMedia?.src1x;
    const entrega = slug.split('-').pop();
    ofertas.push({
      id: `amazon:${id.split('.').pop()}`,
      loja: 'amazon',
      titulo: item.assets.title.trim(),
      tipo: 'jogo',
      url: `https://luna.amazon.com/claims/${slug}/dp/${id}`,
      entrega: ENTREGA[entrega] ? entrega : null,
      imagem: imagem?.startsWith('https://') ? imagem : null,
      precoCheio: null,
      nota: null,
      fim: Math.max(...valendo.map((o) => Date.parse(o.endTime))),
      jaTem: situacao.some((x) => x.isClaimed === true),
    });
  }
  const temPrime = eu.isAmazonPrime || eu.isTwitchPrime || podeAlgum;
  return { conta: !eu.isSignedIn ? false : temPrime ? true : 'sem-prime', ofertas };
}

/* ---------- Extras (GamerPower) ---------- */

export function enderecoEpicValido(url) {
  const u = new URL(url);
  const slug = u.pathname.match(/^(?:\/[a-z]{2}(?:-[A-Z]{2})?)?\/p\/([\w-]+)$/)?.[1];
  return u.origin === 'https://store.epicgames.com' && slug ? `https://store.epicgames.com/en-US/p/${slug}` : null;
}

export function lerExtras(lista, agora = Date.now()) {
  if (!Array.isArray(lista)) return []; // sem promoções, a resposta vem como objeto de aviso
  const ofertas = [];
  for (const g of lista) {
    if (g.type !== 'Game' || !g.open_giveaway_url?.startsWith('https://www.gamerpower.com/')) continue;
    const onde = `${g.platforms} ${g.title}`;
    // itch.io não interessa, e a IndieGala é lida direto da loja. Celular e VR ficam de fora.
    if (!/\bPC\b/.test(g.platforms) || /itch\.?io|indie ?gala/i.test(onde)) continue;
    const fim = /^\d{4}-/.test(g.end_date) ? Date.parse(`${g.end_date.replace(' ', 'T')}Z`) : null;
    if (fim && fim <= agora) continue;
    const loja = /epic games/i.test(onde) ? 'epic' : /\bgog\b/i.test(onde) ? 'gog' : 'outras';
    const valor = Number(String(g.worth).replace(/[^\d.]/g, ''));
    ofertas.push({
      id: `${loja}:gp:${g.id}`,
      gp: g.id,
      loja,
      lugar: g.title.match(/\(([^()]+)\)(?: key)? giveaway$/i)?.[1] ?? null,
      titulo: semEntidades(g.title).replace(/\s*\([^()]*\)\s*(key )?giveaway$/i, '').replace(/ giveaway$/i, ''),
      tipo: 'jogo',
      url: g.open_giveaway_url,
      imagem: g.thumbnail?.startsWith('https://') ? g.thumbnail : null,
      precoCheio: valor || null,
      moeda: 'USD',
      nota: null,
      fim,
      soDia: true, // o horário exato não é informado
    });
  }
  return ofertas;
}

/* ---------- Decisões ---------- */

export const jaESua = (o) => o.estado === 'resgatada' || o.estado === 'ja-tinha';
// O que a pessoa desmarcou ou descartou nunca é resgatado, nem no automático.
export const escolhida = (o) => o.marcada !== false && !o.descartada;
// Passou do prazo, ou a loja respondeu que a promoção acabou antes da data anunciada.
export const vencida = (o, agora = Date.now()) => Boolean((o.fim && o.fim <= agora) || (o.estado === 'atencao' && o.motivo === 'acabou'));

// A loja não vende o jogo aqui: some da lista e não é tentado de novo.
export const foraDaRegiao = (o) => o.estado === 'atencao' && (o.motivo === 'regiao' || o.motivo === 'indisponivel');

// Resultados que não são falha: o jogo não serve para esta conta agora. O resumo não avisa deles.
export const SEM_AVISO = new Set(['regiao', 'indisponivel', 'precisa-base', 'acabou']);
export const semAviso = (o) => Boolean(o && o.estado === 'atencao' && SEM_AVISO.has(o.motivo));

// DLC grátis de um jogo que a pessoa ainda não tem: não dá para resgatar, mas vale mostrar.
export const faltaOJogo = (o, config, agora = Date.now()) =>
  Boolean(o.ativa && o.tipo === 'dlc' && o.motivo === 'precisa-base' && config.dlc && config.lojas[o.loja] && !o.descartada && !jaESua(o) && !vencida(o, agora));

export const valeTentar = (o) => !(o.estado === 'atencao' && SEM_NOVA_TENTATIVA.has(o.motivo));

export function passaNoFiltro(o, config) {
  if (foraDaRegiao(o)) return false;
  if (!config.lojas[o.loja]) return false;
  if (o.tipo === 'dlc' && (!config.dlc || o.motivo === 'precisa-base')) return false;
  if (o.loja === 'steam' && config.notaMinima && (o.nota ?? 0) < config.notaMinima) return false;
  return true;
}

export function resgatarSozinho(o, config, agora = Date.now()) {
  return (
    config.auto &&
    config.autorizado &&
    config.autoLojas?.[o.loja] !== false &&
    escolhida(o) &&
    !jaESua(o) &&
    !vencida(o, agora) &&
    passaNoFiltro(o, config) &&
    valeTentar(o)
  );
}

const GUARDAR = (v) => ({
  estado: v?.estado ?? 'nova', motivo: v?.motivo ?? null, quando: v?.quando ?? null, codigo: v?.codigo ?? null, marcada: v?.marcada ?? true, descartada: v?.descartada ?? false,
  por: v?.por ?? null, confirmacao: v?.confirmacao ?? null, etapa: v?.etapa ?? null, avisouFim: v?.avisouFim ?? false,
});

// Junta a lista nova com o que já se sabe, sem perder o histórico de resgates.
export function juntar(antigas, novas, lojasLidas, agora = Date.now()) {
  const r = {};
  for (const [id, o] of Object.entries(antigas)) {
    if (jaESua(o)) r[id] = { ...o, ativa: false };
    else if (!lojasLidas.includes(o.gp ? 'extras' : o.loja) && !vencida(o, agora)) r[id] = o;
  }
  for (const o of novas) {
    const v = antigas[o.id];
    r[o.id] = { ...o, ...GUARDAR(v), vistaEm: v?.vistaEm ?? agora, ativa: true };
  }
  return r;
}

// Vários quadros (frames) da Epic respondem ao mesmo tempo. Vale o sinal mais importante.
const ORDEM = ['concluido', 'ja-tem', 'preco', 'regiao', 'indisponivel', 'precisa-base', 'sem-login', 'sem-prime', 'vincular', 'verificacao', 'pin', 'termos', 'idade', 'total', 'pediu', 'abriu-pedido', 'andando'];
export function sinalPrincipal(sinais) {
  return ORDEM.find((s) => sinais.includes(s)) ?? 'andando';
}

export function proximaBusca(config, emBreve, agora = Date.now()) {
  const rotina = agora + config.intervaloHoras * 3600e3;
  // A Epic troca os jogos em hora marcada: vale acordar logo depois.
  const troca = config.lojas.epic ? emBreve.map((o) => o.inicio + 5 * 60e3).filter((t) => t > agora) : [];
  return Math.min(rotina, ...troca);
}

// Antes da 1.6, o clique em Resgatar já valia como autorização para os próximos. Quem usava assim continua assim.
export function atualizarConfig(config, agora = Date.now()) {
  const { confirmado, ...c } = config;
  if (confirmado === undefined) return c;
  const auto = Boolean(confirmado && c.auto !== false);
  return { ...c, iniciado: Boolean(confirmado), auto, autorizado: auto ? agora : null };
}

// O que o clique no ícone abre. Vazio deixa o clique com o fundo.js, que abre a janela avulsa.
export const PAINEL_NO_BOTAO = 'painel.html?modo=botao';
export const popupDoBotao = (config) => (config?.noBotao ? PAINEL_NO_BOTAO : '');

/* ---------- O que o painel mostra ---------- */

const DIA = 864e5;
export const expirando = (o, agora = Date.now()) => Boolean(o.fim && o.fim > agora && o.fim - agora < DIA);

export const COR_DA_SITUACAO = {
  disponivel: 'verde',
  expirando: 'laranja',
  fila: 'azul',
  resgatando: 'azul',
  resgatado: 'verde',
  possui: 'cinza',
  acao: 'laranja',
  login: 'vermelho',
  falha: 'vermelho',
};
const PEDE_PESSOA = new Set([...ESPERA_PESSOA, 'vincular', 'sem-pacote', 'precisa-base']);

export function situacao(o, { contas = {}, fila = [] } = {}, agora = Date.now()) {
  if (o.estado === 'resgatada') return 'resgatado';
  if (o.estado === 'ja-tinha') return 'possui';
  if (o.estado === 'resgatando') return 'resgatando';
  if (fila.includes(o.id)) return 'fila';
  if (o.estado === 'atencao') return PEDE_PESSOA.has(o.motivo) ? 'acao' : 'falha';
  if (contas[o.loja] === false) return 'login';
  return expirando(o, agora) ? 'expirando' : 'disponivel';
}

// "14 h 20 min", "3 dias"
export function quantoFalta(ms) {
  const min = Math.max(1, Math.ceil(ms / 60e3));
  if (min < 60) return t('falta.minutos', min);
  const h = Math.floor(min / 60);
  return h < 48 ? t('falta.horas', h, min % 60) : t('falta.dias', Math.floor(h / 24));
}

const simples = (t) => String(t).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// Quanto vale um dólar, por alto. Serve só para pôr preços de moedas diferentes em ordem e nunca aparece na tela.
const POR_DOLAR = { ARS: 1400, AUD: 1.5, BRL: 5.5, CAD: 1.4, CHF: 0.8, CLP: 950, CNY: 7, COP: 4000, CRC: 500, CZK: 21, DKK: 6.4, EUR: 0.86, GBP: 0.75, HKD: 7.8, HUF: 340, IDR: 16500, ILS: 3.4, INR: 88, JPY: 150, KRW: 1400, KZT: 520, MXN: 18.5, MYR: 4.2, NOK: 10, NZD: 1.7, PEN: 3.5, PHP: 58, PLN: 3.7, RON: 4.4, RUB: 80, SAR: 3.75, SEK: 9.5, SGD: 1.3, THB: 32, TRY: 42, TWD: 31, UAH: 42, UYU: 40, VND: 26000, ZAR: 17 };
const peso = (o) => (o.precoCheio ? o.precoCheio / (POR_DOLAR[o.moeda ?? 'BRL'] ?? 1) : -1);
const ORDENS = {
  fim: (a, b) => (a.fim ?? Infinity) - (b.fim ?? Infinity) || 0,
  preco: (a, b) => peso(b) - peso(a),
  nome: (a, b) => a.titulo.localeCompare(b.titulo, local),
  recentes: (a, b) => (b.quando ?? 0) - (a.quando ?? 0),
};
export function organizar(ofertas, { busca = '', loja = 'todas', ordem = 'fim' } = {}) {
  const termo = simples(busca.trim());
  return ofertas
    .filter((o) => (loja === 'todas' || o.loja === loja) && (!termo || simples(o.titulo).includes(termo)))
    .sort((a, b) => ORDENS[ordem](a, b) || ORDENS.nome(a, b));
}

// Soma do preço normal do que foi resgatado, separada por moeda. Jogo sem preço informado fica de fora.
// Até a 1.1 a moeda só era anotada quando não era o real.
export function economia(ofertas) {
  const e = {};
  for (const o of ofertas) if (o.estado === 'resgatada' && o.precoCheio) e[o.moeda ?? 'BRL'] = (e[o.moeda ?? 'BRL'] ?? 0) + o.precoCheio;
  return e;
}

export const origem = (o) => o.confirmacao ?? (o.estado === 'ja-tinha' ? 'loja' : 'antigo');

export function paraCsv(ofertas) {
  const { separador, decimal, colunas, auto, manual } = t('csv');
  // Aspas protegem o separador; o apóstrofo impede que a planilha leia um título como fórmula.
  const campo = (v) => `"${String(v ?? '').replace(/^(?=[=+\-@\t\r])/, "'").replaceAll('"', '""')}"`;
  const linhas = ofertas.map((o) => [
    o.titulo, NOME_LOJA[o.loja] ?? o.lugar ?? t('outra-loja'), t(`situacao.${situacao(o)}`), o.quando > 1 ? new Date(o.quando).toLocaleString(local) : '',
    t(`origem.${origem(o)}`), { auto, manual }[o.por] ?? '', o.precoCheio ? o.precoCheio.toFixed(2).replace('.', decimal) : '', o.precoCheio ? o.moeda ?? 'BRL' : '', o.url,
  ]);
  return '\ufeff' + [colunas, ...linhas].map((l) => l.map(campo).join(separador)).join('\r\n');
}

/* ---------- Atualizações ---------- */

// "v2.3.0" é mais nova que "2.2.1"? Compara número a número; texto estranho não conta como nova.
export function versaoMaisNova(publicada, instalada) {
  const partes = (v) => String(v ?? '').trim().replace(/^v/i, '').split('.').map((x) => (/^\d+$/.test(x) ? Number(x) : NaN));
  const a = partes(publicada);
  const b = partes(instalada);
  if (a.some(Number.isNaN) || b.some(Number.isNaN)) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }
  return false;
}

// Onde saem as versões novas. A API do GitHub e o raw respondem a qualquer origem, sem permissão extra.
const REPOSITORIO = 'Ericklucenaa/grab-free-games';
export const ULTIMA_VERSAO = `https://api.github.com/repos/${REPOSITORIO}/releases/latest`;
export const VERSOES = `https://github.com/${REPOSITORIO}/releases`;
// Se a API recusar (limite de 60 consultas por hora por rede), vale a versão do manifest publicado.
export const MANIFEST_PUBLICADO = `https://raw.githubusercontent.com/${REPOSITORIO}/main/extensao/manifest.json`;
export const linkDoGithub = (u) => (typeof u === 'string' && /^https:\/\/github\.com\//.test(u) ? u : null);

// Da release: a versão, a página com as novidades e o zip para baixar direto (ou a página, se não houver zip).
export function lerRelease(j) {
  const versao = String(j?.tag_name ?? '').trim().replace(/^v/i, '');
  if (!versao) throw new Error('release sem versão');
  const pagina = linkDoGithub(j.html_url) ?? VERSOES;
  const zip = (Array.isArray(j.assets) ? j.assets : []).find((a) => a?.name === `grab-free-games-${versao}.zip`);
  return { versao, pagina, baixar: linkDoGithub(zip?.browser_download_url) ?? pagina };
}
export function lerManifestPublicado(j) {
  const versao = String(j?.version ?? '').trim();
  if (!versao) throw new Error('manifest sem versão');
  return { versao, pagina: VERSOES, baixar: VERSOES };
}

// Confere uma vez por dia; se a última tentativa falhou, tenta de novo em 3 horas.
export function precisaChecar(a, agora = Date.now()) {
  if (!a?.em || a.em > agora) return true;
  return agora - a.em >= (a.erro ? 3 * 36e5 : 864e5);
}
export const temVersaoNova = (a, instalada) => Boolean(a?.versao) && versaoMaisNova(a.versao, instalada);
// A notificação sai uma vez por versão: só para uma mais nova que a instalada e que a última avisada.
export const avisarVersao = (a, instalada) => temVersaoNova(a, instalada) && (!a.avisada || versaoMaisNova(a.versao, a.avisada));
// A faixa do painel fica enquanto houver versão nova, até a pessoa dispensar aquela versão.
export const faixaDeVersao = (a, instalada) => temVersaoNova(a, instalada) && a.versao !== a.dispensada;
