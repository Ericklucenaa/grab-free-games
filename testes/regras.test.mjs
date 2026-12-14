import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONFIG_PADRAO, atualizarConfig, economia, enderecoEpicValido, faltaOJogo, juntar, lerAmazon, lerEpic, lerExtras, lerGog, lerIndieGala, lerSteamBusca, lerSteamDetalhe, lerSteamPrazo, organizar, paraCsv, passaNoFiltro, proximaBusca, quantoFalta, resgatarSozinho, semEntidades, sinalPrincipal, situacao } from '../extensao/regras.js';

const ler = (n) => JSON.parse(readFileSync(new URL(`./dados/${n}`, import.meta.url)));
const AGORA = Date.parse('2026-12-14T02:00:00Z');

test('Epic: separa o grátis de agora do próximo (dados reais)', () => {
  const { agoraGratis, emBreve } = lerEpic(ler('epic.json'), AGORA);
  assert.deepEqual(agoraGratis.map((o) => o.titulo), ['Skull and Bones Deluxe Edition']);
  assert.equal(agoraGratis[0].url, 'https://store.epicgames.com/en-US/p/skull-and-bones--deluxe-edition');
  assert.equal(emBreve[0].titulo, 'Jogo surpresa');
  assert.equal(emBreve[0].inicio, Date.parse('2026-12-17T16:00:00Z'));
});

test('Epic: ignora desconto comum e promoção vencida', () => {
  const item = (pct, fim, preco) => ({ title: 'X', namespace: 'n', id: 'i', urlSlug: 'x', price: { totalPrice: { originalPrice: 1000, discountPrice: preco } },
    promotions: { promotionalOffers: [{ promotionalOffers: [{ startDate: '2026-12-01T00:00:00Z', endDate: fim, discountSetting: { discountPercentage: pct } }] }] } });
  const j = { data: { Catalog: { searchStore: { elements: [item(50, '2026-12-20T00:00:00Z', 500), item(0, '2026-12-10T00:00:00Z', 0), item(0, '2026-12-20T00:00:00Z', 1000)] } } } };
  assert.equal(lerEpic(j, AGORA).agoraGratis.length, 0);
  assert.throws(() => lerEpic({}));
});

test('Steam: lê a busca e o pacote grátis (dados reais)', () => {
  const itens = lerSteamBusca(ler('steam-busca.json').results_html);
  assert.deepEqual(itens.map((i) => i.numero), [844890, 3896600]);
  assert.equal(itens[0].nota, 75);
  assert.equal(itens[1].nota, null);
  const o = lerSteamDetalhe(itens[1], ler('steam-dlc.json'));
  assert.equal(o.pacote, 1949180);
  assert.equal(o.tipo, 'dlc');
  assert.equal(o.precoCheio, 11.99);
  assert.deepEqual(o.jogoBase, { app: 2738170, nome: 'Edge of Memories' });
  assert.equal(lerSteamDetalhe(itens[1], null).pacote, null);
});

test('Steam: prazo na hora do Pacífico', () => {
  const em = (t, agora) => { const x = lerSteamPrazo(`Free to keep when you get it before ${t}.\t\tSome limitations apply.`, Date.parse(agora)); return x && new Date(x).toISOString(); };
  assert.equal(em('25 Dec @ 10:00am', '2026-12-14T12:00Z'), '2026-12-25T18:00:00.000Z');
  assert.equal(em('3 Jan @ 12:30pm', '2026-12-20T12:00Z'), '2027-01-03T20:30:00.000Z');
  assert.equal(em('Jul 12 @ 10:00am', '2026-07-01T12:00Z'), '2026-07-12T17:00:00.000Z'); // horário de verão
  assert.equal(em('10 Dec @ 10:00am', '2026-12-14T12:00Z'), null); // já passou
  assert.equal(lerSteamPrazo('<p>Free to Play</p>'), null);
});

test('DLC de jogo que falta aparece à parte', () => {
  const o = { loja: 'steam', tipo: 'dlc', ativa: true, estado: 'atencao', motivo: 'precisa-base' };
  assert.ok(faltaOJogo(o, CONFIG_PADRAO));
  assert.ok(!faltaOJogo({ ...o, descartada: true }, CONFIG_PADRAO));
  assert.ok(!faltaOJogo({ ...o, estado: 'nova', motivo: null }, CONFIG_PADRAO));
  assert.ok(!faltaOJogo(o, { ...CONFIG_PADRAO, dlc: false }));
});

test('filtros e resgate sozinho', () => {
  const c = { ...CONFIG_PADRAO, auto: true, autorizado: 1 };
  const o = { loja: 'steam', tipo: 'jogo', nota: 60, estado: 'nova' };
  assert.equal(CONFIG_PADRAO.auto, false);
  assert.ok(!resgatarSozinho(o, { ...c, autoLojas: { steam: false } }));
  assert.ok(resgatarSozinho(o, c));
  assert.ok(!resgatarSozinho(o, { ...c, auto: false }));
  assert.ok(!resgatarSozinho(o, { ...c, autorizado: null }));
  assert.ok(!passaNoFiltro(o, { ...c, notaMinima: 70 }));
  assert.ok(passaNoFiltro({ ...o, tipo: 'dlc' }, c));
  assert.ok(!passaNoFiltro({ ...o, tipo: 'dlc', motivo: 'precisa-base' }, c));
  assert.ok(!passaNoFiltro({ ...o, tipo: 'dlc' }, { ...c, dlc: false }));
  assert.ok(!passaNoFiltro(o, { ...c, lojas: { ...c.lojas, steam: false } }));
  assert.ok(!passaNoFiltro({ ...o, loja: 'itch' }, c));
  assert.ok(!resgatarSozinho({ ...o, estado: 'resgatada' }, c));
  assert.ok(!resgatarSozinho({ ...o, estado: 'atencao', motivo: 'precisa-base' }, c));
  assert.ok(resgatarSozinho({ ...o, estado: 'atencao', motivo: 'tempo' }, c));
  assert.ok(!resgatarSozinho({ ...o, fim: 5 }, c, 6));
  assert.ok(!resgatarSozinho({ ...o, marcada: false }, c));
  assert.ok(!resgatarSozinho({ ...o, descartada: true }, c));
});

test('histórico sobrevive e loja fora do ar não apaga ofertas', () => {
  const antes = { a: { id: 'a', loja: 'epic', estado: 'resgatada', quando: 1 }, b: { id: 'b', loja: 'steam', estado: 'nova', fim: null }, d: { id: 'd', loja: 'epic', estado: 'nova', marcada: false, descartada: true }, c: { id: 'c', loja: 'epic', estado: 'nova' } };
  const r = juntar(antes, [{ id: 'a', loja: 'epic' }, { id: 'd', loja: 'epic' }], ['epic'], AGORA);
  assert.deepEqual([r.d.marcada, r.d.descartada, r.a.marcada], [false, true, true]);
  assert.equal(r.a.estado, 'resgatada');
  assert.ok(r.b);
  assert.ok(!r.c);
});

test('sinais, agenda e entidades', () => {
  assert.equal(sinalPrincipal(['andando', 'pediu']), 'pediu');
  assert.equal(sinalPrincipal(['pediu', 'preco']), 'preco');
  assert.equal(sinalPrincipal([]), 'andando');
  assert.equal(proximaBusca(CONFIG_PADRAO, [{ inicio: AGORA + 1000 }], AGORA), AGORA + 1000 + 300e3);
  assert.equal(proximaBusca(CONFIG_PADRAO, [], AGORA), AGORA + 6 * 3600e3);
  assert.equal(semEntidades('Tom &amp; Jerry&#39;s &foo; &#x1F3AE;'), "Tom & Jerry's &foo; 🎮");
});

test('IndieGala: lê os cartões da página de grátis (dados reais)', () => {
  const o = lerIndieGala(readFileSync(new URL('./dados/indiegala.html', import.meta.url), 'utf8'));
  assert.deepEqual(o.map((x) => x.slug), ['my-darkest-witch', 'ancient-evil', 'mysterious-house', 'last-room', 'best-plumber', 'battle-ram', 'leaper', 'die-young-prologue']);
  assert.equal(o[1].produto, 'a095a1a9-53c9-45f7-b9f0-8031ed3287f8');
  assert.equal(o[7].titulo, 'Die Young: Prologue');
  assert.deepEqual(lerIndieGala('<p>nada</p>'), []);
});

test('Amazon: jogos, destino e situação da conta (dados reais)', () => {
  const j = ler('amazon.json');
  const { conta, ofertas } = lerAmazon(j, AGORA);
  assert.equal(conta, false);
  assert.equal(ofertas.length, 10);
  const wb = ofertas.find((o) => o.titulo === 'WarBreeds');
  assert.equal(wb.entrega, 'gog');
  assert.equal(wb.url, 'https://luna.amazon.com/claims/warbreeds-gog/dp/amzn1.pg.item.886d058d-6e68-4f53-8e58-3044de3e6bb4');
  assert.equal(lerAmazon(j, Date.parse('2030-01-01')).ofertas.length, 0);
  const com = (u) => lerAmazon({ data: { ...j.data, currentUser: { isSignedIn: true, ...u } } }, AGORA).conta;
  assert.equal(com({ isAmazonPrime: true }), true);
  assert.equal(com({ isAmazonPrime: false, isTwitchPrime: false }), 'sem-prime');
  assert.throws(() => lerAmazon({ errors: [] }));
});

test('GOG: acha a promoção na página inicial', () => {
  const pagina = (secoes, props) => `<script id="gogcom-store-state" type="application/json">${JSON.stringify({ 'https://x/v1/pages/home?l=en': { body: { sections: secoes } }, 'https://x/v1/pages/home/sections/7?c=1': { body: { properties: props } } })}</script>`;
  const jogo = { product: { title: 'Dead Age 2', slug: 'dead_age_2', coverHorizontal: 'https://i/x.jpg' }, endDate: '2026-12-16T00:00:00Z' };
  const s = [{ sectionType: 'GIVEAWAY_SECTION', sectionId: '7' }];
  assert.equal(lerGog(pagina(s, jogo), AGORA)[0].url, 'https://www.gog.com/en/game/dead_age_2');
  assert.deepEqual(lerGog(pagina(s, jogo), Date.parse('2027-01-01')), []);
  assert.deepEqual(lerGog(pagina([], jogo), AGORA), []);
  assert.throws(() => lerGog('<p></p>'));
});

test('extras: acha os da Epic fora da lista semanal (dados reais)', () => {
  const o = lerExtras(ler('gamerpower.json'), AGORA);
  assert.deepEqual(o.filter((x) => x.loja === 'epic').map((x) => x.titulo).sort(), ['Julai', 'PInlody Midnight Gold', 'Skull and Bones Deluxe Edition', 'Wondering Heart', 'Zi']);
  assert.ok(!o.some((x) => /itch|gala/i.test(x.lugar) || /Horn|Sharknado/.test(x.titulo)));
  assert.equal(o.find((x) => x.titulo === 'GigaBash').lugar, 'Stove');
  assert.deepEqual(lerExtras({ status: 0 }), []);
  assert.equal(enderecoEpicValido('https://store.epicgames.com/p/julai-03ca17'), 'https://store.epicgames.com/en-US/p/julai-03ca17');
  assert.equal(enderecoEpicValido('https://store.epicgames.com.golpe.com/p/x'), null);
  assert.equal(enderecoEpicValido('https://store.epicgames.com/purchase?x=1'), null);
});

test('quem já usava o automático continua; quem nunca clicou precisa autorizar', () => {
  assert.deepEqual(atualizarConfig({ confirmado: true, auto: true }, 9), { iniciado: true, auto: true, autorizado: 9 });
  assert.deepEqual(atualizarConfig({ confirmado: true, auto: false }, 9), { iniciado: true, auto: false, autorizado: null });
  assert.deepEqual(atualizarConfig({ confirmado: false, auto: true }, 9), { iniciado: false, auto: false, autorizado: null });
  assert.deepEqual(atualizarConfig({ auto: true, autorizado: 3 }, 9), { auto: true, autorizado: 3 });
});

test('situação de cada jogo', () => {
  const o = { id: 'a', loja: 'epic', estado: 'nova', fim: AGORA + 3 * 864e5 };
  assert.equal(situacao(o, {}, AGORA), 'disponivel');
  assert.equal(situacao({ ...o, fim: AGORA + 3600e3 }, {}, AGORA), 'expirando');
  assert.equal(situacao(o, { contas: { epic: false } }, AGORA), 'login');
  assert.equal(situacao(o, { fila: ['a'] }, AGORA), 'fila');
  assert.equal(situacao({ ...o, estado: 'atencao', motivo: 'verificacao' }, {}, AGORA), 'acao');
  assert.equal(situacao({ ...o, estado: 'atencao', motivo: 'tempo' }, {}, AGORA), 'falha');
  assert.equal(situacao({ ...o, estado: 'ja-tinha' }, {}, AGORA), 'possui');
  assert.deepEqual([35 * 60e3, 14 * 3600e3 + 20 * 60e3, 48 * 3600e3].map(quantoFalta), ['35 min', '14 h 20 min', '2 dias']);
});

test('busca, ordem, economia e planilha', () => {
  const l = [{ titulo: 'Zi', loja: 'epic', fim: 5, precoCheio: 10, estado: 'resgatada' }, { titulo: 'Ábaco', loja: 'steam', fim: null, precoCheio: 8, moeda: 'USD', estado: 'resgatada' }, { titulo: 'Meio', loja: 'epic', fim: 2, estado: 'ja-tinha', precoCheio: 99 }];
  const nomes = (f) => organizar(l, f).map((o) => o.titulo);
  assert.deepEqual(nomes({}), ['Meio', 'Zi', 'Ábaco']);
  assert.deepEqual(nomes({ busca: ' abaco' }), ['Ábaco']);
  assert.deepEqual(nomes({ loja: 'epic', ordem: 'nome' }), ['Meio', 'Zi']);
  assert.deepEqual(nomes({ ordem: 'preco' }), ['Meio', 'Ábaco', 'Zi']);
  assert.deepEqual(economia(l), { BRL: 10, USD: 8 });
  const csv = paraCsv([{ titulo: '=SOMA("a";1)', loja: 'gog', estado: 'resgatada', confirmacao: 'voce', por: 'manual', quando: null, url: 'https://x' }]);
  assert.ok(csv.startsWith('\ufeff"Jogo";'));
  assert.ok(csv.includes('"\'=SOMA(""a"";1)";"GOG";"Resgatado";"";"Marcado por você";"Manual"'));
});
