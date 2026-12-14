import { t, textoDoErro } from '../idioma.js';
import { NOME_LOJA, PLATAFORMAS, VITRINE } from '../regras.js';
import { $, botaoTexto, el, encher, pedir, quando } from './base.js';
import { naLista } from './ofertas.js';

const verificando = new Set();
const quantos = (loja, s, c) => naLista(s, c).filter((o) => o.loja === loja).length;

// Só o que dá para afirmar sobre o login em cada loja.
function situacaoDaConta(loja, s) {
  if (verificando.has(loja)) return ['azul', t('contas.verificando')];
  const em = s.contasEm?.[loja] ? t('contas.conferido', quando(s.contasEm[loja])) : '';
  switch (s.contas?.[loja]) {
    case true: return ['verde', t('contas.conectada'), em];
    case false: return ['vermelho', t('contas.login'), em];
    case 'sem-prime': return ['laranja', t('contas.sem-prime'), em];
    default: return ['cinza', t('contas.nao-conferido')];
  }
}

export function cartaoDaConta(loja, s, c, refazer, simples = false) {
  const nome = NOME_LOJA[loja];
  const [cor, texto, em] = situacaoDaConta(loja, s);
  const ligada = c.lojas[loja];
  const conta = s.contas?.[loja];
  const n = quantos(loja, s, c);
  const entrar = t(conta === 'sem-prime' ? 'contas.trocar' : 'entrar');
  const problema = ligada && (s.contasErro?.[loja] ?? s.erros?.[loja]);
  const verificar = async () => {
    verificando.add(loja);
    refazer();
    await pedir('verificar', { loja });
    verificando.delete(loja);
    refazer();
  };
  return el('li', { className: ligada ? '' : 'desligada' },
    el('div', { className: 'cabeca' },
      el('div', {}, el('h3', { textContent: nome }), el('p', { className: `situacao ${cor}` }, el('strong', { textContent: texto }), em && el('span', { textContent: em }))),
      !simples && el('input', { type: 'checkbox', role: 'switch', name: loja, checked: ligada, ariaLabel: t('contas.usar', nome), foco: `ligar ${loja}`, onchange: (e) => pedir('config', { mudanca: { lojas: { [loja]: e.target.checked } } }) })),
    !simples && el('p', { className: 'explica', textContent: !ligada ? t('contas.desligada') : conta === 'sem-prime' ? t('contas.exige-prime') : n ? t('contas.em-ofertas', n) : t('contas.nada-novo') }),
    problema && el('p', { className: 'explica problema', textContent: textoDoErro(problema) }),
    ligada && el('div', { className: 'acoes' },
      conta !== true && botaoTexto(entrar, `${entrar}: ${nome}`, `conta ${loja}`, () => pedir('entrar', { loja }), `botao${conta === false ? '' : ' suave'}`),
      el('button', { type: 'button', className: 'botao suave', textContent: t('contas.verificar'), ariaLabel: t('contas.verificar-qual', nome), foco: `verificar ${loja}`, disabled: verificando.has(loja), onclick: verificar }),
      !simples && el('a', { className: 'texto', href: VITRINE[loja], target: '_blank', rel: 'noopener', textContent: t('contas.ver-loja'), ariaLabel: `${t('contas.ver-loja')}: ${nome}`, foco: `loja ${loja}`, onclick: (e) => { e.preventDefault(); pedir('visitar', { loja }); } })));
}

export const assinaturaDaConta = (loja, s, c) => JSON.stringify([c.lojas[loja], s.contas?.[loja], s.contasEm?.[loja], s.contasErro?.[loja], s.erros?.[loja], verificando.has(loja), quantos(loja, s, c)]);

export function desenharContas(s, c, refazer) {
  encher($('#plataformas'), PLATAFORMAS, (l) => l, (l) => assinaturaDaConta(l, s, c), (l) => cartaoDaConta(l, s, c, refazer));
}
