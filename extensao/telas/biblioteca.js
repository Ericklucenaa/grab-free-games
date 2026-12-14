import { NOME_LOJA, ORIGEM, economia, jaESua, organizar, origem, paraCsv } from '../regras.js';
import { $, CURTO, botaoSuave, capa, dataInteira, dia, dinheiro, el, encher, filtros, hora, jogos, linkDoJogo, nomeDaLoja, plural, porLoja, quando, recado, somas, vazio, vista } from './base.js';

const PAGINA = 40;
const filtro = { busca: '', loja: 'todas', ordem: 'recentes', origem: 'tudo' };
let limite = PAGINA;
let ultima = [];
let redesenhar = () => {};

const ORIGENS = {
  tudo: () => true,
  loja: (o) => o.estado === 'resgatada' && origem(o) === 'loja',
  voce: (o) => origem(o) === 'voce',
  antigo: (o) => o.estado === 'resgatada' && origem(o) === 'antigo',
  possui: (o) => o.estado === 'ja-tinha',
};

function item(o) {
  const comprovado = o.estado === 'resgatada' && origem(o) === 'loja';
  const como = o.estado === 'resgatada' && { auto: 'automático', manual: 'a seu pedido' }[o.por];
  return el('li', {}, capa(o, 'mini'),
    el('div', {}, el('strong', {}, linkDoJogo(o, { textContent: o.titulo, foco: `livro ${o.id}` })),
      el('span', { textContent: [nomeDaLoja(o), o.quando > 1 && `${dataInteira(o.quando)} às ${hora(o.quando)}`].filter(Boolean).join(', ') }),
      el('span', { className: `situacao ${comprovado ? 'verde' : 'cinza'}`, title: origem(o) === 'antigo' ? 'Resgatado antes de a extensão anotar quem confirmou' : '' },
        el('strong', { textContent: o.estado === 'ja-tinha' ? 'Já possui' : ORIGEM[origem(o)] }), como && origem(o) !== 'voce' && el('span', { textContent: como }))),
    el('span', { className: 'valor', textContent: o.precoCheio ? dinheiro(o.precoCheio, o.moeda) : '' }));
}

const ATIVIDADE = {
  resgatado: (a) => `${a.titulo} resgatado`,
  'ja-tinha': (a) => `${a.titulo} já era seu`,
  marcado: (a) => `${a.titulo} marcado por você como resgatado`,
  falha: (a) => `${a.titulo} não foi resgatado`,
  pulado: (a) => `${jogos(a.n)} de fora: falta entrar na conta`,
  autorizado: () => 'Resgate automático autorizado',
  desautorizado: () => 'Resgate automático desligado',
  busca: (a) => [a.n && plural(a.n, 'oferta nova', 'ofertas novas'), a.erros?.length && `sem resposta de ${a.erros.map((l) => NOME_LOJA[l] ?? 'GamerPower').join(', ')}`].filter(Boolean).join(', '),
};
const COR = { resgatado: 'verde', falha: 'vermelho', pulado: 'laranja' };
const atividade = (a) => el('li', {}, el('i', { className: `ponto ${COR[a.tipo] ?? 'cinza'}` }),
  el('div', {}, el('strong', { textContent: ATIVIDADE[a.tipo](a) }), el('span', { textContent: [quando(a.quando), NOME_LOJA[a.loja], a.manual ? 'a seu pedido' : 'automático'].filter(Boolean).join(', ') })));

export function desenharBiblioteca(s) {
  const suas = Object.values(s.ofertas ?? {}).filter(jaESua);
  const pegos = suas.filter((o) => o.estado === 'resgatada');
  const semPreco = pegos.filter((o) => !o.precoCheio).length;
  const soma = somas(economia(pegos));
  $('#pegos').textContent = pegos.length ? plural(pegos.length, 'jogo resgatado', 'jogos resgatados') : 'Biblioteca';
  $('#total').textContent = soma ? `${soma} economizados${semPreco ? `, sem contar ${jogos(semPreco)} sem preço informado` : ''}` : '';
  encher($('#por-loja'), porLoja(pegos, NOME_LOJA).slice(1), (l) => l.id, (l) => String(l.n), (l) => el('li', {}, el('span', { textContent: l.nome }), el('strong', { textContent: l.n })));

  $('#livros').hidden = $('#exportar').hidden = !suas.length;
  filtros($('#filtros-livro'), porLoja(suas, CURTO), filtro.loja, (id) => { filtro.loja = id; limite = PAGINA; redesenhar(); });
  ultima = organizar(suas.filter(ORIGENS[filtro.origem]), filtro);
  encher($('#estante'), ultima.slice(0, limite), (o) => o.id, (o) => JSON.stringify(o), item);
  const resto = Math.min(PAGINA, ultima.length - limite);
  encher($('#mais'), resto > 0 ? [resto] : [], () => 'mais', String, (n) => botaoSuave(`Mostrar mais ${n}`, null, 'mais', () => { limite += PAGINA; redesenhar(); }));
  encher($('#sem-livros'), !suas.length ? ['inicio'] : !ultima.length ? ['filtro'] : [], (x) => x, () => '', (x) => (x === 'inicio' ? vazio('Sua biblioteca começa aqui', 'Cada jogo resgatado fica registrado com data, loja e valor.') : vazio('Nenhum jogo com esse filtro')));

  const atividades = (s.atividades ?? []).slice(0, 60);
  $('#atividade').hidden = !atividades.length;
  encher($('#atividade ul'), atividades, (a) => `${a.quando} ${a.tipo} ${a.titulo ?? a.loja ?? ''}`, (a) => dia(a.quando), atividade);
}

export function prepararBiblioteca(refazer) {
  redesenhar = refazer;
  const mudou = () => { limite = PAGINA; refazer(); };
  $('#busca-livro').oninput = (e) => { filtro.busca = e.target.value; mudou(); };
  $('#ordem-livro').onchange = (e) => { filtro.ordem = e.target.value; mudou(); };
  $('#origem').onchange = (e) => { filtro.origem = e.target.value; mudou(); };
  $('#exportar').onclick = () => {
    if (!ultima.length) return recado('Não há jogos nesta lista para exportar.', { erro: true });
    const url = URL.createObjectURL(new Blob([paraCsv(ultima)], { type: 'text/csv;charset=utf-8' }));
    const a = el('a', { href: url, download: `de-graca-${new Date().toLocaleDateString('sv')}.csv` });
    vista.raiz.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10e3);
    recado(`Planilha com ${jogos(ultima.length)} nos seus downloads.`);
  };
}
