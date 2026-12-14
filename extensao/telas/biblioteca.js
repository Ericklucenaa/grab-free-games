import { t } from '../idioma.js';
import { NOME_LOJA, economia, jaESua, organizar, origem, paraCsv } from '../regras.js';
import { $, CURTO, botaoSuave, capa, dataInteira, dia, dinheiro, el, encher, filtros, hora, linkDoJogo, nomeDaLoja, porLoja, quando, recado, somas, vazio, vista } from './base.js';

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
  const como = o.estado === 'resgatada' && ['auto', 'manual'].includes(o.por) && t(`livro.${o.por}`);
  return el('li', {}, capa(o, 'mini'),
    el('div', {}, el('strong', {}, linkDoJogo(o, { textContent: o.titulo, foco: `livro ${o.id}` })),
      el('span', { textContent: [nomeDaLoja(o), o.quando > 1 && t('data-e-hora', dataInteira(o.quando), hora(o.quando))].filter(Boolean).join(', ') }),
      el('span', { className: `situacao ${comprovado ? 'verde' : 'cinza'}`, title: origem(o) === 'antigo' ? t('livro.antigo-dica') : '' },
        el('strong', { textContent: o.estado === 'ja-tinha' ? t('situacao.possui') : t(`origem.${origem(o)}`) }), como && origem(o) !== 'voce' && el('span', { textContent: como }))),
    el('span', { className: 'valor', textContent: o.precoCheio ? dinheiro(o.precoCheio, o.moeda) : '' }));
}

const ATIVIDADE = {
  resgatado: (a) => t('feito.resgatado', a.titulo),
  'ja-tinha': (a) => t('feito.ja-tinha', a.titulo),
  marcado: (a) => t('feito.marcado', a.titulo),
  falha: (a) => t('feito.falha', a.titulo),
  pulado: (a) => t('feito.pulado', a.n),
  autorizado: () => t('feito.autorizado'),
  desautorizado: () => t('feito.desautorizado'),
  busca: (a) => [a.n && t('feito.novas', a.n), a.erros?.length && t('feito.sem-resposta', a.erros.map((l) => NOME_LOJA[l] ?? 'GamerPower').join(', '))].filter(Boolean).join(', '),
};
const COR = { resgatado: 'verde', falha: 'vermelho', pulado: 'laranja' };
const atividade = (a) => el('li', {}, el('i', { className: `ponto ${COR[a.tipo] ?? 'cinza'}` }),
  el('div', {}, el('strong', { textContent: ATIVIDADE[a.tipo](a) }), el('span', { textContent: [quando(a.quando), NOME_LOJA[a.loja], t(a.manual ? 'livro.manual' : 'livro.auto')].filter(Boolean).join(', ') })));

export function desenharBiblioteca(s) {
  const suas = Object.values(s.ofertas ?? {}).filter(jaESua);
  const pegos = suas.filter((o) => o.estado === 'resgatada');
  const semPreco = pegos.filter((o) => !o.precoCheio).length;
  const soma = somas(economia(pegos));
  $('#pegos').textContent = pegos.length ? t('livro.resgatados', pegos.length) : t('livro.vazio-titulo');
  $('#total').textContent = soma ? t('livro.total', soma, semPreco) : '';
  encher($('#por-loja'), porLoja(pegos, NOME_LOJA).slice(1), (l) => l.id, (l) => String(l.n), (l) => el('li', {}, el('span', { textContent: l.nome }), el('strong', { textContent: l.n })));

  $('#livros').hidden = $('#exportar').hidden = !suas.length;
  filtros($('#filtros-livro'), porLoja(suas, CURTO), filtro.loja, (id) => { filtro.loja = id; limite = PAGINA; redesenhar(); });
  ultima = organizar(suas.filter(ORIGENS[filtro.origem]), filtro);
  encher($('#estante'), ultima.slice(0, limite), (o) => o.id, (o) => JSON.stringify(o), item);
  const resto = Math.min(PAGINA, ultima.length - limite);
  encher($('#mais'), resto > 0 ? [resto] : [], () => 'mais', String, (n) => botaoSuave(t('livro.mais', n), null, 'mais', () => { limite += PAGINA; redesenhar(); }));
  encher($('#sem-livros'), !suas.length ? ['inicio'] : !ultima.length ? ['filtro'] : [], (x) => x, () => '', (x) => (x === 'inicio' ? vazio(t('livro.comeca'), t('livro.comeca-texto')) : vazio(t('nada.filtro'))));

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
    if (!ultima.length) return recado(t('livro.exportar-vazio'), { erro: true });
    const url = URL.createObjectURL(new Blob([paraCsv(ultima)], { type: 'text/csv;charset=utf-8' }));
    const a = el('a', { href: url, download: `grab-free-games-${new Date().toLocaleDateString('sv')}.csv` });
    vista.raiz.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10e3);
    recado(t('livro.exportado', ultima.length));
  };
}
