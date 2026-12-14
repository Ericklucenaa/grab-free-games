import { NOME_LOJA, PLATAFORMAS, VITRINE } from '../regras.js';
import { $, botaoTexto, el, encher, jogos, pedir, quando } from './base.js';
import { naLista } from './ofertas.js';

const verificando = new Set();
const quantos = (loja, s, c) => naLista(s, c).filter((o) => o.loja === loja).length;

// Só o que dá para afirmar sobre o login em cada loja.
function situacaoDaConta(loja, s) {
  if (verificando.has(loja)) return ['azul', 'Verificando…'];
  const em = s.contasEm?.[loja] ? `, conferido ${quando(s.contasEm[loja])}` : '';
  switch (s.contas?.[loja]) {
    case true: return ['verde', 'Conectada', em];
    case false: return ['vermelho', 'Login necessário', em];
    case 'sem-prime': return ['laranja', 'Conectada, sem Prime', em];
    default: return ['cinza', 'Login ainda não conferido'];
  }
}

export function cartaoDaConta(loja, s, c, refazer, simples = false) {
  const nome = NOME_LOJA[loja];
  const [cor, texto, em] = situacaoDaConta(loja, s);
  const ligada = c.lojas[loja];
  const conta = s.contas?.[loja];
  const n = quantos(loja, s, c);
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
      el('div', {}, el('h3', { textContent: nome }), el('p', { className: `situacao ${cor}` }, el('strong', { textContent: texto }), em && el('span', { textContent: em.slice(2) }))),
      !simples && el('input', { type: 'checkbox', role: 'switch', name: loja, checked: ligada, ariaLabel: `Usar ${nome}`, foco: `ligar ${loja}`, onchange: (e) => pedir('config', { mudanca: { lojas: { [loja]: e.target.checked } } }) })),
    !simples && el('p', { className: 'explica', textContent: !ligada ? 'Desligada: não aparece em Ofertas nem é resgatada.' : conta === 'sem-prime' ? 'Os jogos da Amazon exigem assinatura Prime, então eu pulo.' : n ? `${jogos(n)} em Ofertas.` : 'Nada novo agora.' }),
    problema && el('p', { className: 'explica problema', textContent: problema }),
    ligada && el('div', { className: 'acoes' },
      conta !== true && botaoTexto(conta === 'sem-prime' ? 'Trocar conta' : 'Entrar', `${conta === 'sem-prime' ? 'Trocar conta' : 'Entrar'}: ${nome}`, `conta ${loja}`, () => pedir('entrar', { loja }), `botao${conta === false ? '' : ' suave'}`),
      el('button', { type: 'button', className: 'botao suave', textContent: 'Verificar', ariaLabel: `Verificar login: ${nome}`, foco: `verificar ${loja}`, disabled: verificando.has(loja), onclick: verificar }),
      !simples && el('a', { className: 'texto', href: VITRINE[loja], target: '_blank', rel: 'noopener', textContent: 'Ver loja', ariaLabel: `Ver loja: ${nome}`, foco: `loja ${loja}`, onclick: (e) => { e.preventDefault(); pedir('visitar', { loja }); } })));
}

export const assinaturaDaConta = (loja, s, c) => JSON.stringify([c.lojas[loja], s.contas?.[loja], s.contasEm?.[loja], s.contasErro?.[loja], s.erros?.[loja], verificando.has(loja), quantos(loja, s, c)]);

export function desenharContas(s, c, refazer) {
  encher($('#plataformas'), PLATAFORMAS, (l) => l, (l) => assinaturaDaConta(l, s, c), (l) => cartaoDaConta(l, s, c, refazer));
}
