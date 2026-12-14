// Apresentação da primeira vez: lojas, contas, avisos e modo de resgate.
import { NOME_LOJA, PLATAFORMAS } from '../regras.js';
import { $, el, encher, pedir, vista } from './base.js';
import { assinaturaDaConta, cartaoDaConta } from './contas.js';

const O_QUE_TEM = { epic: 'Um ou mais jogos por semana', steam: 'Jogos e DLCs com 100% de desconto', gog: 'Promoções de poucos dias', indiegala: 'Jogos independentes', amazon: 'Precisa de assinatura Prime' };
const ULTIMO = 3;
let passo = 1;

export function desenharInicio(s, c, refazer) {
  const f = $('#inicio');
  const ligadas = PLATAFORMAS.filter((l) => c.lojas[l]);
  const automatico = () => f.elements.modo.value === 'auto';
  for (let n = 1; n <= ULTIMO; n++) $(`#passo-${n}`).hidden = n !== passo;
  $('#passo').textContent = `${passo} de ${ULTIMO}`;
  $('#passo-barra').value = passo;
  $('#voltar').hidden = passo === 1;
  $('#avancar').textContent = passo < ULTIMO ? 'Continuar' : automatico() ? 'Autorizar e começar' : 'Começar';
  $('#avancar').disabled = !ligadas.length;
  f.elements.avisos.checked = c.avisos;

  encher($('#escolher'), PLATAFORMAS, (l) => l, (l) => String(c.lojas[l]), (l) =>
    el('label', { className: 'chave' }, el('span', {}, NOME_LOJA[l], el('small', { textContent: O_QUE_TEM[l] })),
      el('input', { type: 'checkbox', role: 'switch', checked: c.lojas[l], foco: `inicio ${l}`, onchange: (e) => pedir('config', { mudanca: { lojas: { [l]: e.target.checked } } }) })));
  if (passo === 2) encher($('#conferir'), ligadas, (l) => l, (l) => assinaturaDaConta(l, s, c), (l) => cartaoDaConta(l, s, c, refazer, true));

  const ir = (n) => {
    passo = n;
    refazer();
    $(`#passo-${n} h1`).focus();
    vista.raiz.defaultView.scrollTo(0, 0);
  };
  $('#voltar').onclick = () => ir(passo - 1);
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (passo < ULTIMO) return ir(passo + 1);
    if (await pedir('comecar', { auto: automatico() })) passo = 1;
  };
  f.onchange = ({ target: t }) => {
    if (t.name === 'avisos') pedir('config', { mudanca: { avisos: t.checked } });
    if (t.name === 'modo') refazer();
  };
}
