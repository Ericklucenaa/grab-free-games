import {
  ENTREGA, MOTIVOS, NOME_LOJA, PLATAFORMAS, SITUACAO,
  economia, escolhida, expirando, faltaOJogo, foraDaRegiao, jaESua, organizar, passaNoFiltro, quantoFalta, situacao, valeTentar, vencida,
} from '../regras.js';
import {
  $, CURTO, botaoCheio, botaoSuave, botaoTexto, capa, dia, dinheiro, el, encher, filtros, hora, icone, jogos, juntos, linkDoJogo,
  nomeDaLoja, pedir, plural, porLoja, quando, recado, somas, vazio, vista,
} from './base.js';

const filtro = { busca: '', loja: 'todas', ordem: localStorage.getItem('ordem') ?? 'fim' };
const ETAPAS = { 1: 'Abrindo a página', 2: 'Confirmando o pedido', 3: 'Conferindo na sua conta' };
let redesenhar = () => {};

export function descartar(o) {
  pedir('descartar', { id: o.id, valor: true });
  recado(`${o.titulo} descartado`, { botao: 'Desfazer', fazer: () => pedir('descartar', { id: o.id, valor: false }) });
}

function prazo(o) {
  if (!o.fim) return '';
  if (o.soDia) return `até ${dia(o.fim)}`;
  return `${expirando(o) ? '' : 'acaba '}em ${quantoFalta(o.fim - Date.now())}`; // junto de "Expirando" ou de "Disponível"
}

function motivo(o) {
  if (o.motivo === 'vincular') return `Falta ligar sua conta ${ENTREGA[o.entrega]?.nome ?? 'da loja'} à Amazon. É uma vez só.`;
  return MOTIVOS[o.motivo] ?? MOTIVOS.tempo;
}

function acoes(o) {
  const falhou = o.estado === 'atencao' && !o.aba && !['vincular', 'sem-pacote', 'precisa-base'].includes(o.motivo);
  const abrir = (falhou ? botaoSuave : botaoCheio)('Abrir página', `Abrir página: ${o.titulo}`, `abrir ${o.id}`, () => pedir('abrir', { id: o.id }));
  const deNovo = (falhou ? botaoCheio : botaoSuave)('Tentar de novo', `Tentar de novo: ${o.titulo}`, `denovo ${o.id}`, () => pedir('resgatar', { id: o.id }));
  const feito = botaoTexto('Já resgatei', `Já resgatei ${o.titulo}`, `feito ${o.id}`, () => pedir('ja-resgatei', { id: o.id }));
  if (o.estado === 'resgatando') return [feito];
  if (o.motivo === 'vincular') return [abrir, deNovo];
  return falhou ? [deNovo, abrir, feito] : [abrir, feito]; // sem falha, a página está esperando a pessoa
}

const botaoTirar = (o) => el('button', { type: 'button', className: 'icone tirar', title: 'Descartar', ariaLabel: `Descartar ${o.titulo}`, foco: `tirar ${o.id}`, onclick: () => descartar(o) }, icone('x'));

function cartao(o, st) {
  const trabalhando = st === 'resgatando';
  const texto = trabalhando ? `${ETAPAS[o.etapa ?? 1]}…`
    : st === 'fila' ? null
    : o.estado === 'atencao' ? motivo(o)
    : o.loja === 'steam' && !o.pacote ? MOTIVOS['sem-pacote'] : null;
  const quer = escolhida(o);
  const destino = ENTREGA[o.entrega];
  const origem = [NOME_LOJA[o.loja], o.tipo === 'dlc' && !o.jogoBase && 'DLC', destino && (destino.codigo ? `código para ${destino.nome}` : `vai para ${destino.nome}`)].filter(Boolean).join(', ');
  const tirar = !trabalhando && botaoTirar(o);
  const fim = ['disponivel', 'expirando'].includes(st) && prazo(o);
  return el('article', { className: `jogo${texto ? ' largo' : ''}${quer ? '' : ' deixado'}` },
    capa(o),
    el('label', { className: 'marcar', title: quer ? 'Selecionado para resgatar' : 'Fica de fora' },
      el('input', { type: 'checkbox', checked: quer, disabled: trabalhando || st === 'fila', ariaLabel: `Resgatar ${o.titulo}`, foco: `marcar ${o.id}`, onchange: (e) => pedir('marcar', { ids: [o.id], valor: e.target.checked }) })),
    el('div', { className: 'corpo' },
      el('p', { className: 'origem', textContent: origem, title: origem }),
      el('h3', { title: o.titulo }, linkDoJogo(o, { textContent: o.titulo, foco: `titulo ${o.id}` })),
      o.jogoBase && el('p', { className: 'de-quem', textContent: `DLC de ${o.jogoBase.nome}`, title: `DLC de ${o.jogoBase.nome}` }),
      el('p', { className: 'preco' }, el('strong', { textContent: 'Grátis' }), o.precoCheio && el('s', { textContent: dinheiro(o.precoCheio, o.moeda), ariaLabel: `Preço normal: ${dinheiro(o.precoCheio, o.moeda)}` })),
      el('p', { className: `situacao ${SITUACAO[st].cor}`, title: o.fim ? `Até ${dia(o.fim)}${o.soDia ? '' : `, ${hora(o.fim)}`}` : 'A loja não informou até quando' },
        el('strong', { textContent: SITUACAO[st].nome }), fim && el('span', { textContent: fim })),
      texto && el('p', { className: 'explica', textContent: texto }),
      trabalhando && el('progress', { max: 3, value: o.etapa ?? 1, ariaLabel: `Andamento de ${o.titulo}` }),
      texto ? el('div', { className: 'acoes' }, ...acoes(o), tirar)
        : el('div', { className: 'pe' }, linkDoJogo(o, { className: 'texto', textContent: 'Ver página', ariaLabel: `Ver página: ${o.titulo}`, foco: `ver ${o.id}` }), tirar)));
}

const linha = (o, detalhe, ...acao) =>
  el('li', {}, capa(o, 'mini'), el('div', {}, el('strong', {}, linkDoJogo(o, { textContent: o.titulo, foco: `linha ${o.id}` })), ...[detalhe].flat().map((textContent) => el('span', { textContent }))), el('div', { className: 'pilha' }, ...acao));

/* ---------- Faixas: só o que pede atenção ---------- */

const faixa = (cor, titulo, texto, botoes, fechar) => el('div', { className: `faixa ${cor}` },
  el('div', {}, el('strong', { textContent: titulo }), texto && el('p', { textContent: texto }), botoes.length > 0 && el('div', { className: 'acoes' }, ...botoes)), fechar);

function resumo(s) {
  const r = s.resumo;
  const nomes = (ids) => ids.map((id) => s.ofertas[id]?.titulo).filter(Boolean).join(', ');
  const fora = Object.values(r.pulados).reduce((a, b) => a + b, 0);
  const ganhou = r.ganhos.length;
  const partes = [
    ganhou && `${nomes(r.ganhos)}.`,
    r.jaTinha.length && `${plural(r.jaTinha.length, 'já era seu', 'já eram seus')}: ${nomes(r.jaTinha)}.`,
    r.atencao.length && `${plural(r.atencao.length, 'precisa', 'precisam')} de você: ${nomes(r.atencao)}.`,
    r.falhas.length && `${plural(r.falhas.length, 'falhou', 'falharam')}: ${nomes(r.falhas)}.`,
    fora && `${plural(fora, 'jogo ficou', 'jogos ficaram')} de fora por falta de login.`,
  ].filter(Boolean);
  const tentar = r.falhas.filter((id) => s.ofertas[id] && !jaESua(s.ofertas[id]) && valeTentar(s.ofertas[id]));
  return faixa(ganhou ? 'verde' : r.falhas.length || fora ? 'vermelho' : 'cinza',
    `${ganhou ? plural(ganhou, 'jogo resgatado', 'jogos resgatados') : 'Nenhum jogo novo na conta'}${r.manual ? '' : ', no automático'}`,
    partes.join(' '),
    tentar.length ? [botaoSuave('Tentar de novo', 'Tentar de novo os que falharam', 'resumo-denovo', () => pedir('tentar-falhas'))] : [],
    el('button', { type: 'button', className: 'icone', title: 'Fechar resumo', ariaLabel: 'Fechar resumo', foco: 'resumo-x', onclick: () => pedir('dispensar-resumo') }, icone('x')));
}

async function copiarEAbrir(o) {
  const copiou = await vista.raiz.defaultView.navigator.clipboard.writeText(o.codigo).then(() => true, () => false);
  if (!copiou) recado('Não consegui copiar o código. Copie daqui do painel.', { erro: true });
  pedir('ativar', { id: o.id });
}
const paraAtivar = (ofertas) => el('section', { className: 'faixa laranja codigos', id: 'ativar' }, el('div', {},
  el('strong', { textContent: 'Falta ativar' }), el('p', { textContent: 'A Amazon entregou um código. Eu copio e abro a página; você confirma.' }),
  el('ul', { className: 'linhas' }, ...ofertas.map((o) => linha(o, `${ENTREGA[o.entrega].nome}: ${o.codigo}`,
    botaoCheio('Ativar', `Ativar ${o.titulo}`, `ativar ${o.id}`, () => copiarEAbrir(o)),
    botaoTexto('Já ativei', `Já ativei ${o.titulo}`, `ativei ${o.id}`, () => pedir('ja-ativei', { id: o.id })))))));

function faixas(s, c, lista) {
  const r = []; // [chave, o que muda o desenho, desenho]
  if (s.resumo && !s.rodada) r.push(['resumo', [s.resumo, s.resumo.falhas.map((id) => s.ofertas[id]?.estado)], () => resumo(s)]);
  const codigos = Object.values(s.ofertas ?? {}).filter((o) => o.codigo);
  if (codigos.length) r.push(['ativar', codigos, () => paraAtivar(codigos)]);
  const deFora = lista.filter((o) => s.contas?.[o.loja] === false && escolhida(o));
  if (deFora.length) {
    const lojas = PLATAFORMAS.filter((l) => deFora.some((o) => o.loja === l));
    r.push(['login', [deFora.length, lojas], () => faixa('vermelho', 'Login necessário', `${plural(deFora.length, 'jogo', 'jogos')} de fora até você entrar em ${juntos(lojas.map((l) => NOME_LOJA[l]))}.`,
      lojas.map((loja) => botaoSuave(lojas.length > 1 ? CURTO[loja] : 'Entrar', `Entrar: ${NOME_LOJA[loja]}`, `entrar ${loja}`, () => pedir('entrar', { loja }))))]);
  }
  for (const [loja, texto] of Object.entries(s.erros ?? {})) {
    if (!c.lojas[loja === 'extras' ? 'outras' : loja]) continue;
    r.push([`erro ${loja}`, texto, () => faixa('vermelho', texto, loja === 'extras' ? 'Dele vêm os jogos de outras lojas.' : 'O que eu já sabia dessa loja continua na lista.', [botaoSuave('Buscar de novo', `Buscar de novo: ${NOME_LOJA[loja] ?? 'GamerPower'}`, `rebuscar ${loja}`, () => pedir('buscar'))])]);
  }
  return r;
}

/* ---------- Tela ---------- */

// O que está na lista agora, antes de busca e filtro.
export const naLista = (s, c) => Object.values(s.ofertas ?? {}).filter((o) => PLATAFORMAS.includes(o.loja) && o.ativa && !jaESua(o) && !o.descartada && !vencida(o) && passaNoFiltro(o, c) && s.contas?.[o.loja] !== 'sem-prime');

const esqueleto = () => el('div', { className: 'jogo esqueleto', ariaHidden: 'true' }, el('div', { className: 'capa' }), el('i'), el('i'), el('i'));
const PESO = { resgatando: 0, acao: 1, falha: 1, fila: 2 };

export function desenharOfertas(s, c) {
  const todas = Object.values(s.ofertas ?? {});
  const contas = s.contas ?? {};
  const lista = naLista(s, c);
  const rodada = s.rodada?.ativa ? s.rodada : null;
  const st = new Map(lista.map((o) => [o.id, situacao(o, { contas, fila: rodada?.fila })]));
  const primeira = !lista.length && (Boolean(s.buscando) || !s.ultimaBusca);
  const ligadas = PLATAFORMAS.filter((l) => c.lojas[l]);

  const guardado = somas(economia(todas));
  $('#quantos').textContent = primeira ? 'Procurando jogos grátis' : lista.length ? plural(lista.length, 'jogo grátis', 'jogos grátis') : 'Ofertas';
  $('#economizado').textContent = guardado ? `Você já economizou ${guardado}` : '';
  $('#situacao').textContent = primeira ? '' : s.buscando ? 'Procurando nas lojas…' : s.ultimaBusca ? `Atualizado ${quando(s.ultimaBusca)}` : '';
  encher($('#faixas'), faixas(s, c, lista), (f) => f[0], (f) => JSON.stringify(f[1]), (f) => f[2]());

  // Busca, ordem e filtros só aparecem quando ajudam
  $('#ferramentas').hidden = lista.length < 2;
  const lojas = porLoja(lista, CURTO);
  if (!lojas.some((l) => l.id === filtro.loja)) filtro.loja = 'todas';
  $('#filtros').hidden = lojas.length < 3;
  filtros($('#filtros'), lojas, filtro.loja, (id) => { filtro.loja = id; redesenhar(); });
  const mostra = organizar(lista, filtro).map((o, i) => [o, i]).sort(([a, i], [b, j]) => (PESO[st.get(a.id)] ?? 3) - (PESO[st.get(b.id)] ?? 3) || i - j).map(([o]) => o);

  // A caixa "selecionar todos" age sobre o que está à vista
  const podem = mostra.filter(valeTentar);
  const marcados = podem.filter(escolhida);
  const geral = lista.filter((o) => valeTentar(o) && escolhida(o));
  $('#selecao').hidden = podem.length < 2;
  const t = $('#todos');
  t.checked = marcados.length === podem.length;
  t.indeterminate = marcados.length > 0 && !t.checked;
  t.disabled = Boolean(rodada);
  t.onchange = () => pedir('marcar', { ids: podem.map((o) => o.id), valor: marcados.length !== podem.length });
  $('#marcados').textContent = `${marcados.length} de ${podem.length}`;

  if (primeira) encher($('#grade'), [1, 2, 3, 4], (i) => i, () => '', esqueleto);
  else encher($('#grade'), mostra, (o) => o.id, (o) => JSON.stringify([o, st.get(o.id), prazo(o)]), (o) => cartao(o, st.get(o.id)));
  $('#grade').setAttribute('aria-busy', String(primeira));

  const limpar = () => { filtro.busca = $('#busca').value = ''; filtro.loja = 'todas'; redesenhar(); };
  const nada = primeira || mostra.length ? null
    : !ligadas.length ? ['Nenhuma plataforma ligada', 'Escolha de quais lojas quer receber jogos.', 'Abrir Contas', () => $('#aba-contas').click()]
    : lista.length ? ['Nenhum jogo com esse filtro', '', 'Limpar filtros', limpar]
    : Object.keys(s.erros ?? {}).length ? ['Não consegui ver todas as lojas', 'Busque de novo daqui a pouco.']
    : [todas.some((o) => jaESua(o) && o.ativa) ? 'Você já pegou tudo' : 'Nada de graça agora', s.proximaBusca ? `Procuro de novo ${quando(s.proximaBusca)}.` : ''];
  encher($('#nada'), nada ? [nada] : [], () => 'nada', (n) => JSON.stringify(n), ([titulo, texto, botao, fazer]) => vazio(titulo, texto, botao && botaoSuave(botao, null, 'nada', fazer)));

  const notas = [];
  const ocultas = todas.filter((o) => o.ativa && !jaESua(o) && !o.descartada && !vencida(o) && c.lojas[o.loja] && !passaNoFiltro(o, c) && !foraDaRegiao(o) && !faltaOJogo(o, c));
  if (ocultas.length) notas.push(`${plural(ocultas.length, 'oferta escondida', 'ofertas escondidas')} pelas suas preferências.`);
  const semRegiao = todas.filter((o) => o.ativa && foraDaRegiao(o) && !vencida(o)).length;
  if (semRegiao) notas.push(semRegiao === 1 ? '1 jogo ignorado: indisponível na sua região.' : `${semRegiao} jogos ignorados: indisponíveis na sua região.`);
  $('#notas').textContent = notas.join(' ');

  // DLC grátis de jogo que falta: aparece com o nome do jogo e o caminho até ele
  const semJogo = organizar(todas.filter((o) => faltaOJogo(o, c)), { busca: filtro.busca });
  $('#dlcs').hidden = !semJogo.length || !['todas', 'steam'].includes(filtro.loja);
  $('#dlcs summary span').textContent = semJogo.length;
  $('#ver-dlcs').hidden = $('#dlcs').hidden || lista.length < 3; // com a lista curta elas já estão à vista
  $('#ver-dlcs').textContent = `${plural(semJogo.length, 'DLC grátis pede', 'DLCs grátis pedem')} o jogo principal`;
  encher($('#dlcs ul'), semJogo, (o) => o.id, (o) => JSON.stringify([o, prazo(o)]), (o) => linha(o,
    [o.jogoBase && `Precisa de ${o.jogoBase.nome}`, [o.precoCheio && `De ${dinheiro(o.precoCheio, o.moeda)} por grátis`, prazo(o)].filter(Boolean).join(', ')].filter(Boolean),
    o.jogoBase && botaoTexto('Ver o jogo', `Ver o jogo ${o.jogoBase.nome}`, `base ${o.id}`, () => pedir('abrir-base', { id: o.id })), botaoTirar(o)));

  const outras = organizar(todas.filter((o) => o.ativa && o.loja === 'outras' && !o.descartada && c.lojas.outras && !vencida(o)), { busca: filtro.busca });
  $('#outras').hidden = !outras.length || filtro.loja !== 'todas';
  $('#outras summary span').textContent = outras.length;
  encher($('#outras ul'), outras, (o) => o.id, (o) => JSON.stringify([o, prazo(o)]), (o) => linha(o, [o.lugar, prazo(o)].filter(Boolean).join(', '),
    botaoTexto('Ver página', `Ver página: ${o.titulo}`, `ver ${o.id}`, () => pedir('abrir', { id: o.id })), botaoTirar(o)));

  const fora = todas.filter((o) => o.ativa && o.descartada && !jaESua(o) && !vencida(o));
  $('#descartados').hidden = !fora.length;
  $('#descartados summary span').textContent = fora.length;
  encher($('#descartados ul'), fora, (o) => o.id, (o) => o.titulo, (o) => linha(o, nomeDaLoja(o), botaoTexto('Trazer de volta', `Trazer de volta ${o.titulo}`, `volta ${o.id}`, () => pedir('descartar', { id: o.id, valor: false }))));

  // Rodapé fixo
  const semEntrar = geral.filter((o) => contas[o.loja] === false);
  const prontos = geral.length - semEntrar.length;
  const escondidos = geral.filter((o) => !mostra.includes(o)).length;
  const b = $('#resgatar');
  b.hidden = Boolean(rodada);
  b.disabled = !geral.length;
  b.textContent = primeira ? 'Procurando…' : prontos ? `Resgatar ${jogos(prontos)}` : semEntrar.length ? 'Conferir login e resgatar' : lista.some(valeTentar) ? 'Nenhum jogo selecionado' : 'Nada para resgatar agora';
  $('#progresso').hidden = !rodada;
  if (rodada) {
    $('#progresso progress').max = rodada.total || 1;
    $('#progresso progress').value = rodada.feitos;
    $('#progresso strong').textContent = `Resgatando ${Math.min(rodada.feitos + 1, rodada.total)} de ${rodada.total}`;
    $('#progresso span').textContent = rodada.manual ? 'Pode fechar o painel, eu continuo.' : 'Resgate automático';
  }
  $('#depois').textContent = rodada ? ''
    : escondidos ? `Inclui ${plural(escondidos, 'selecionado', 'selecionados')} fora do filtro.`
    : semEntrar.length && prontos ? `Pulo ${juntos([...new Set(semEntrar.map(nomeDaLoja))])} até você entrar.`
    : c.auto ? 'Automático ligado: os próximos eu pego sozinho.' : 'Só resgato quando você clicar.';
}

export function prepararOfertas(refazer) {
  redesenhar = refazer;
  $('#busca').oninput = (e) => { filtro.busca = e.target.value; refazer(); };
  $('#ordem').value = filtro.ordem;
  if (!$('#ordem').value) $('#ordem').value = filtro.ordem = 'fim';
  $('#ordem').onchange = (e) => { filtro.ordem = e.target.value; localStorage.setItem('ordem', filtro.ordem); refazer(); };
  $('#ver-dlcs').onclick = () => {
    $('#dlcs').open = true;
    $('#dlcs').scrollIntoView({ block: 'start' });
    $('#dlcs summary').focus({ preventScroll: true });
  };
  $('#resgatar').onclick = () => pedir('resgatar-selecionadas');
}
