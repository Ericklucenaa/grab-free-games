import { t, textoDoErro } from '../idioma.js';
import {
  COR_DA_SITUACAO, ENTREGA, NOME_LOJA, PLATAFORMAS,
  economia, escolhida, expirando, faltaOJogo, foraDaRegiao, jaESua, organizar, passaNoFiltro, quantoFalta, semAviso, situacao, valeTentar, vencida,
} from '../regras.js';
import {
  $, CURTO, botaoCheio, botaoSuave, botaoTexto, capa, dia, dinheiro, el, encher, filtros, hora, icone, juntos, linkDoJogo,
  nomeDaLoja, pedir, porLoja, quando, recado, somas, vazio, vista,
} from './base.js';

const filtro = { busca: '', loja: 'todas', ordem: localStorage.getItem('ordem') ?? 'fim' };
let redesenhar = () => {};

export function descartar(o) {
  pedir('descartar', { id: o.id, valor: true });
  recado(t('descartado', o.titulo), { botao: t('desfazer'), fazer: () => pedir('descartar', { id: o.id, valor: false }) });
}

function prazo(o) {
  if (!o.fim) return '';
  if (o.soDia) return t('prazo.ate', dia(o.fim));
  return t(expirando(o) ? 'prazo.em' : 'prazo.acaba', quantoFalta(o.fim - Date.now())); // junto de "Expirando" ou de "Disponível"
}

function motivo(o) {
  return o.motivo === 'vincular' && ENTREGA[o.entrega] ? t('vincular-loja', ENTREGA[o.entrega].nome) : t(`motivo.${o.motivo ?? 'tempo'}`);
}

function acoes(o) {
  const falhou = o.estado === 'atencao' && !o.aba && !['vincular', 'sem-pacote', 'precisa-base'].includes(o.motivo);
  const abrir = (falhou ? botaoSuave : botaoCheio)(t('abrir-pagina'), `${t('abrir-pagina')}: ${o.titulo}`, `abrir ${o.id}`, () => pedir('abrir', { id: o.id }));
  const deNovo = (falhou ? botaoCheio : botaoSuave)(t('tentar-de-novo'), `${t('tentar-de-novo')}: ${o.titulo}`, `denovo ${o.id}`, () => pedir('resgatar', { id: o.id }));
  const feito = botaoTexto(t('ja-resgatei'), `${t('ja-resgatei')}: ${o.titulo}`, `feito ${o.id}`, () => pedir('ja-resgatei', { id: o.id }));
  if (o.estado === 'resgatando') return [feito];
  if (o.motivo === 'vincular') return [abrir, deNovo];
  return falhou ? [deNovo, abrir, feito] : [abrir, feito]; // sem falha, a página está esperando a pessoa
}

const botaoTirar = (o) => el('button', { type: 'button', className: 'icone tirar', title: t('descartar'), ariaLabel: t('descartar-qual', o.titulo), foco: `tirar ${o.id}`, onclick: () => descartar(o) }, icone('x'));

function cartao(o, st) {
  const trabalhando = st === 'resgatando';
  const texto = trabalhando ? t(`etapa.${o.etapa ?? 1}`)
    : st === 'fila' ? null
    : o.estado === 'atencao' ? motivo(o)
    : o.loja === 'steam' && !o.pacote ? t('motivo.sem-pacote') : null;
  const quer = escolhida(o);
  const destino = ENTREGA[o.entrega];
  const origem = [NOME_LOJA[o.loja], o.tipo === 'dlc' && !o.jogoBase && 'DLC', destino && (t(destino.codigo ? 'codigo-para' : 'vai-para', destino.nome))].filter(Boolean).join(', ');
  const tirar = !trabalhando && botaoTirar(o);
  const fim = ['disponivel', 'expirando'].includes(st) && prazo(o);
  return el('article', { className: `jogo${texto ? ' largo' : ''}${quer ? '' : ' deixado'}` },
    capa(o),
    el('label', { className: 'marcar', title: t(quer ? 'selecionado-dica' : 'de-fora-dica') },
      el('input', { type: 'checkbox', checked: quer, disabled: trabalhando || st === 'fila', ariaLabel: t('resgatar-qual', o.titulo), foco: `marcar ${o.id}`, onchange: (e) => pedir('marcar', { ids: [o.id], valor: e.target.checked }) })),
    el('div', { className: 'corpo' },
      el('p', { className: 'origem', textContent: origem, title: origem }),
      el('h3', { title: o.titulo }, linkDoJogo(o, { textContent: o.titulo, foco: `titulo ${o.id}` })),
      o.jogoBase && el('p', { className: 'de-quem', textContent: t('dlc-de', o.jogoBase.nome), title: t('dlc-de', o.jogoBase.nome) }),
      el('p', { className: 'preco' }, el('strong', { textContent: t('gratis') }), o.precoCheio && el('s', { textContent: dinheiro(o.precoCheio, o.moeda), ariaLabel: t('preco-normal', dinheiro(o.precoCheio, o.moeda)) })),
      el('p', { className: `situacao ${COR_DA_SITUACAO[st]}`, title: o.fim ? t('prazo.dica', o.soDia ? dia(o.fim) : quando(o.fim)) : t('prazo.nenhum') },
        el('strong', { textContent: t(`situacao.${st}`) }), fim && el('span', { textContent: fim })),
      texto && el('p', { className: 'explica', textContent: texto }),
      trabalhando && el('progress', { max: 3, value: o.etapa ?? 1, ariaLabel: t('andamento-de', o.titulo) }),
      texto ? el('div', { className: 'acoes' }, ...acoes(o), tirar)
        : el('div', { className: 'pe' }, linkDoJogo(o, { className: 'texto', textContent: t('ver-pagina'), ariaLabel: `${t('ver-pagina')}: ${o.titulo}`, foco: `ver ${o.id}` }), tirar)));
}

const linha = (o, detalhe, ...acao) =>
  el('li', {}, capa(o, 'mini'), el('div', {}, el('strong', {}, linkDoJogo(o, { textContent: o.titulo, foco: `linha ${o.id}` })), ...[detalhe].flat().map((textContent) => el('span', { textContent }))), el('div', { className: 'pilha' }, ...acao));

/* ---------- Faixas: só o que pede atenção ---------- */

const faixa = (cor, titulo, texto, botoes, fechar) => el('div', { className: `faixa ${cor}` },
  el('div', {}, el('strong', { textContent: titulo }), texto && el('p', { textContent: texto }), botoes.length > 0 && el('div', { className: 'acoes' }, ...botoes)), fechar);

// O que o resumo ainda tem a dizer. Fora da região e afins não contam como falha
// (resumos antigos podem tê-los na lista de falhas).
function oQueFicou(s) {
  const r = s.resumo;
  const vivos = (ids) => ids.filter((id) => s.ofertas[id] && !semAviso(s.ofertas[id]));
  return { ganhos: r.ganhos, jaTinha: r.jaTinha, atencao: vivos(r.atencao), falhas: vivos(r.falhas), fora: Object.values(r.pulados ?? {}).reduce((a, b) => a + b, 0) };
}
const temAlgo = (f) => f.ganhos.length || f.jaTinha.length || f.atencao.length || f.falhas.length || f.fora;

// Uma linha por jogo que não entrou: a situação, o porquê, e o que fazer agora.
function linhaDoProblema(o, falhou) {
  const resolvido = jaESua(o);
  const tentar = falhou && valeTentar(o) && !resolvido;
  const st = resolvido ? 'resgatado' : falhou ? 'falha' : 'acao';
  const acoes = resolvido ? [] : [
    tentar && botaoSuave(t('tentar-de-novo'), `${t('tentar-de-novo')}: ${o.titulo}`, `resumo-denovo ${o.id}`, () => pedir('resgatar', { id: o.id })),
    (tentar ? botaoTexto : botaoSuave)(t('abrir-pagina'), `${t('abrir-pagina')}: ${o.titulo}`, `resumo-abrir ${o.id}`, () => pedir('abrir', { id: o.id })),
  ].filter(Boolean);
  return el('li', {}, capa(o, 'mini'),
    el('div', {},
      el('strong', {}, linkDoJogo(o, { textContent: o.titulo, foco: `resumo-linha ${o.id}` })),
      el('p', { className: `situacao ${COR_DA_SITUACAO[st]}` }, el('strong', { textContent: t(`situacao.${st}`) }), el('span', { textContent: nomeDaLoja(o) })),
      !resolvido && el('p', { className: 'porque', textContent: motivo(o) }),
      acoes.length > 0 && el('div', { className: 'pilha' }, ...acoes)));
}

function resumo(s) {
  const r = s.resumo;
  const f = oQueFicou(s);
  const nomes = (ids) => ids.map((id) => s.ofertas[id]?.titulo).filter(Boolean).join(', ');
  const ganhou = f.ganhos.length;
  // Quem falhou ou espera por você aparece na lista abaixo, com o motivo; o texto não repete.
  const partes = [
    ganhou && `${nomes(f.ganhos)}.`,
    f.jaTinha.length && t('resumo.ja-tinha', f.jaTinha.length, nomes(f.jaTinha)),
    f.fora && t('resumo.fora', f.fora),
  ].filter(Boolean);
  const problemas = [...f.falhas.map((id) => [s.ofertas[id], true]), ...f.atencao.map((id) => [s.ofertas[id], false])];
  const tentar = f.falhas.filter((id) => !jaESua(s.ofertas[id]) && valeTentar(s.ofertas[id]));
  const cor = ganhou ? 'verde' : f.falhas.length || f.fora ? 'vermelho' : f.atencao.length ? 'laranja' : 'cinza';
  const titulo = ganhou ? t('resumo.ganhou', ganhou)
    : f.falhas.length ? t('resumo.falhas-titulo', f.falhas.length)
    : f.atencao.length ? t('resumo.atencao-titulo', f.atencao.length)
    : t('resumo.nenhum');
  const caixa = faixa(cor, `${titulo}${r.manual ? '' : t('resumo.automatico')}`, partes.join(' '),
    tentar.length > 1 ? [botaoSuave(t('tentar-de-novo'), t('resumo.tentar'), 'resumo-denovo', () => pedir('tentar-falhas'))] : [],
    el('button', { type: 'button', className: 'icone', title: t('resumo.fechar'), ariaLabel: t('resumo.fechar'), foco: 'resumo-x', onclick: () => pedir('dispensar-resumo') }, icone('x')));
  if (problemas.length) caixa.firstChild.append(el('ul', { className: 'linhas problemas' }, ...problemas.map(([o, falhou]) => linhaDoProblema(o, falhou))));
  return caixa;
}

async function copiarEAbrir(o) {
  const copiou = await vista.raiz.defaultView.navigator.clipboard.writeText(o.codigo).then(() => true, () => false);
  if (!copiou) recado(t('ativar.sem-copia'), { erro: true });
  pedir('ativar', { id: o.id });
}
const paraAtivar = (ofertas) => el('section', { className: 'faixa laranja codigos', id: 'ativar' }, el('div', {},
  el('strong', { textContent: t('ativar.titulo') }), el('p', { textContent: t('ativar.texto') }),
  el('ul', { className: 'linhas' }, ...ofertas.map((o) => linha(o, `${ENTREGA[o.entrega].nome}: ${o.codigo}`,
    botaoCheio(t('ativar.botao'), `${t('ativar.botao')}: ${o.titulo}`, `ativar ${o.id}`, () => copiarEAbrir(o)),
    botaoTexto(t('ativar.feito'), `${t('ativar.feito')}: ${o.titulo}`, `ativei ${o.id}`, () => pedir('ja-ativei', { id: o.id })))))));

function faixas(s, c, lista) {
  const r = []; // [chave, o que muda o desenho, desenho]
  if (s.resumo && !s.rodada && temAlgo(oQueFicou(s))) {
    const ids = [...s.resumo.falhas, ...s.resumo.atencao];
    r.push(['resumo', [s.resumo, ids.map((id) => [s.ofertas[id]?.estado, s.ofertas[id]?.motivo])], () => resumo(s)]);
  }
  const codigos = Object.values(s.ofertas ?? {}).filter((o) => o.codigo);
  if (codigos.length) r.push(['ativar', codigos, () => paraAtivar(codigos)]);
  const deFora = lista.filter((o) => s.contas?.[o.loja] === false && escolhida(o));
  if (deFora.length) {
    const lojas = PLATAFORMAS.filter((l) => deFora.some((o) => o.loja === l));
    r.push(['login', [deFora.length, lojas], () => faixa('vermelho', t('login.titulo'), t('login.texto', deFora.length, juntos(lojas.map((l) => NOME_LOJA[l]))),
      lojas.map((loja) => botaoSuave(lojas.length > 1 ? CURTO[loja] : t('entrar'), `${t('entrar')}: ${NOME_LOJA[loja]}`, `entrar ${loja}`, () => pedir('entrar', { loja }))))]);
  }
  for (const [loja, texto] of Object.entries(s.erros ?? {})) {
    if (!c.lojas[loja === 'extras' ? 'outras' : loja]) continue;
    r.push([`erro ${loja}`, texto, () => faixa('vermelho', textoDoErro(texto), t(loja === 'extras' ? 'erro-faixa.extras' : 'erro-faixa.loja'), [botaoSuave(t('buscar-de-novo'), `${t('buscar-de-novo')}: ${NOME_LOJA[loja] ?? 'GamerPower'}`, `rebuscar ${loja}`, () => pedir('buscar'))])]);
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
  $('#quantos').textContent = primeira ? t('quantos.procurando') : lista.length ? t('quantos.jogos', lista.length) : t('aba.ofertas');
  $('#economizado').textContent = guardado ? t('economizou', guardado) : '';
  $('#situacao').textContent = primeira ? '' : s.buscando ? t('situacao-busca.procurando') : s.ultimaBusca ? t('situacao-busca.atualizado', quando(s.ultimaBusca)) : '';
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
  const todos = $('#todos');
  todos.checked = marcados.length === podem.length;
  todos.indeterminate = marcados.length > 0 && !todos.checked;
  todos.disabled = Boolean(rodada);
  todos.onchange = () => pedir('marcar', { ids: podem.map((o) => o.id), valor: marcados.length !== podem.length });
  $('#marcados').textContent = t('marcados', marcados.length, podem.length);

  if (primeira) encher($('#grade'), [1, 2, 3, 4], (i) => i, () => '', esqueleto);
  else encher($('#grade'), mostra, (o) => o.id, (o) => JSON.stringify([o, st.get(o.id), prazo(o)]), (o) => cartao(o, st.get(o.id)));
  $('#grade').setAttribute('aria-busy', String(primeira));

  const limpar = () => { filtro.busca = $('#busca').value = ''; filtro.loja = 'todas'; redesenhar(); };
  const nada = primeira || mostra.length ? null
    : !ligadas.length ? [t('nada.sem-plataforma'), t('nada.sem-plataforma-texto'), t('nada.abrir-contas'), () => $('#aba-contas').click()]
    : lista.length ? [t('nada.filtro'), '', t('nada.limpar'), limpar]
    : Object.keys(s.erros ?? {}).length ? [t('nada.erro'), t('nada.erro-texto')]
    : [todas.some((o) => jaESua(o) && o.ativa) ? t('nada.pegou-tudo') : t('nada.nada'), s.proximaBusca ? t('nada.proxima', quando(s.proximaBusca)) : ''];
  encher($('#nada'), nada ? [nada] : [], () => 'nada', (n) => JSON.stringify(n), ([titulo, texto, botao, fazer]) => vazio(titulo, texto, botao && botaoSuave(botao, null, 'nada', fazer)));

  const notas = [];
  const ocultas = todas.filter((o) => o.ativa && !jaESua(o) && !o.descartada && !vencida(o) && c.lojas[o.loja] && !passaNoFiltro(o, c) && !foraDaRegiao(o) && !faltaOJogo(o, c));
  if (ocultas.length) notas.push(t('notas.escondidas', ocultas.length));
  $('#notas').textContent = notas.join(' ');

  // Fora da região: não pede nada, mas dá para ver quais foram, por quê, e abrir a página
  const semRegiao = organizar(todas.filter((o) => o.ativa && foraDaRegiao(o) && !o.descartada && !vencida(o)), { busca: filtro.busca });
  $('#regiao').hidden = !semRegiao.length || !['todas', ...new Set(semRegiao.map((o) => o.loja))].includes(filtro.loja);
  $('#regiao summary').textContent = t('notas.regiao', semRegiao.length);
  encher($('#regiao ul'), semRegiao, (o) => o.id, (o) => JSON.stringify([o.titulo, o.motivo, o.loja]), (o) => linha(o, [nomeDaLoja(o), motivo(o)],
    botaoTexto(t('ver-pagina'), `${t('ver-pagina')}: ${o.titulo}`, `regiao ${o.id}`, () => pedir('abrir', { id: o.id })), botaoTirar(o)));

  // DLC grátis de jogo que falta: aparece com o nome do jogo e o caminho até ele
  const semJogo = organizar(todas.filter((o) => faltaOJogo(o, c)), { busca: filtro.busca });
  $('#dlcs').hidden = !semJogo.length || !['todas', 'steam'].includes(filtro.loja);
  $('#dlcs summary span').textContent = semJogo.length;
  $('#ver-dlcs').hidden = $('#dlcs').hidden || lista.length < 3; // com a lista curta elas já estão à vista
  $('#ver-dlcs').textContent = t('dlcs.atalho', semJogo.length);
  encher($('#dlcs ul'), semJogo, (o) => o.id, (o) => JSON.stringify([o, prazo(o)]), (o) => linha(o,
    [o.jogoBase && t('dlcs.precisa', o.jogoBase.nome), [o.precoCheio && t('dlcs.preco', dinheiro(o.precoCheio, o.moeda)), prazo(o)].filter(Boolean).join(', ')].filter(Boolean),
    o.jogoBase && botaoTexto(t('dlcs.ver'), t('dlcs.ver-qual', o.jogoBase.nome), `base ${o.id}`, () => pedir('abrir-base', { id: o.id })), botaoTirar(o)));

  const outras = organizar(todas.filter((o) => o.ativa && o.loja === 'outras' && !o.descartada && c.lojas.outras && !vencida(o)), { busca: filtro.busca });
  $('#outras').hidden = !outras.length || filtro.loja !== 'todas';
  $('#outras summary span').textContent = outras.length;
  encher($('#outras ul'), outras, (o) => o.id, (o) => JSON.stringify([o, prazo(o)]), (o) => linha(o, [nomeDaLoja(o), prazo(o)].filter(Boolean).join(', '),
    botaoTexto(t('ver-pagina'), `${t('ver-pagina')}: ${o.titulo}`, `ver ${o.id}`, () => pedir('abrir', { id: o.id })), botaoTirar(o)));

  const fora = todas.filter((o) => o.ativa && o.descartada && !jaESua(o) && !vencida(o));
  $('#descartados').hidden = !fora.length;
  $('#descartados summary span').textContent = fora.length;
  encher($('#descartados ul'), fora, (o) => o.id, (o) => o.titulo, (o) => linha(o, nomeDaLoja(o), botaoTexto(t('descartados.volta'), t('descartados.volta-qual', o.titulo), `volta ${o.id}`, () => pedir('descartar', { id: o.id, valor: false }))));

  // Rodapé fixo
  const semEntrar = geral.filter((o) => contas[o.loja] === false);
  const prontos = geral.length - semEntrar.length;
  const escondidos = geral.filter((o) => !mostra.includes(o)).length;
  const b = $('#resgatar');
  b.hidden = Boolean(rodada);
  b.disabled = !geral.length;
  b.textContent = primeira ? t('botao.procurando') : prontos ? t('botao.resgatar', prontos) : semEntrar.length ? t('botao.conferir') : lista.some(valeTentar) ? t('botao.nenhum') : t('botao.nada');
  $('#progresso').hidden = !rodada;
  if (rodada) {
    $('#progresso progress').max = rodada.total || 1;
    $('#progresso progress').value = rodada.feitos;
    $('#progresso strong').textContent = t('rodada.titulo', Math.min(rodada.feitos + 1, rodada.total), rodada.total);
    $('#progresso span').textContent = t(rodada.manual ? 'rodada.manual' : 'rodada.auto');
  }
  $('#depois').textContent = rodada ? ''
    : escondidos ? t('depois.escondidos', escondidos)
    : semEntrar.length && prontos ? t('depois.pulo', juntos([...new Set(semEntrar.map(nomeDaLoja))]))
    : t(c.auto ? 'depois.auto' : 'depois.manual');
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
