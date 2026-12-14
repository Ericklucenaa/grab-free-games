import { NOME_LOJA, PLATAFORMAS } from '../regras.js';
import { $, dataInteira, el, pedir } from './base.js';

const SIMPLES = ['avisos', 'avisarNovas', 'avisarExpirando', 'avisarResgates', 'compacto', 'dlc', 'aceitarTermos'];

// Desligado só passa a ligado depois da resposta nesta caixa.
function pedirAutorizacao() {
  const d = $('#autorizar');
  return new Promise((responder) => {
    d.returnValue = '';
    d.onclose = () => responder(d.returnValue === 'sim');
    d.showModal();
  });
}

export function prepararConfig() {
  const extras = { epic: '#extra-epic', steam: '#extra-steam' };
  $('#por-plataforma').replaceChildren(...PLATAFORMAS.map((loja) => {
    const extra = extras[loja] && $(extras[loja]);
    return el('div', { className: 'plataforma' },
      el('label', { className: 'chave' }, el('span', { textContent: NOME_LOJA[loja] }, el('small', { textContent: 'Resgatar no automático' })), el('input', { type: 'checkbox', name: `auto-${loja}`, role: 'switch', ariaLabel: `Resgatar ${NOME_LOJA[loja]} no automático` })),
      ...(extra ? [...extra.children] : []));
  }));
  for (const id of Object.values(extras)) $(id).remove();
  const f = $('#ajustes');
  f.onsubmit = (e) => e.preventDefault();
  f.onchange = async ({ target: t }) => {
    if (t.name === 'auto') {
      if (!t.checked) return pedir('autorizar', { valor: false });
      t.checked = false;
      if (await pedirAutorizacao()) await pedir('autorizar', { valor: true });
      return;
    }
    const valor = t.type === 'checkbox' ? t.checked : t.name === 'tema' ? t.value : Number(t.value);
    pedir('config', { mudanca: t.name === 'outras' ? { lojas: { outras: valor } } : t.name.startsWith('auto-') ? { autoLojas: { [t.name.slice(5)]: valor } } : { [t.name]: valor } });
  };
  $('#rever').onclick = () => pedir('config', { mudanca: { iniciado: false } });
  $('#versao').textContent = `Versão ${chrome.runtime.getManifest().version}`;
}

export function desenharConfig(s, c) {
  const f = $('#ajustes').elements;
  for (const n of SIMPLES) f[n].checked = c[n];
  f.auto.checked = c.auto;
  f.outras.checked = c.lojas.outras;
  f.intervaloHoras.value = c.intervaloHoras;
  f.notaMinima.value = c.notaMinima;
  f.tema.value = c.tema;
  for (const n of ['avisarNovas', 'avisarExpirando', 'avisarResgates']) f[n].disabled = !c.avisos;
  for (const l of PLATAFORMAS) {
    f[`auto-${l}`].checked = c.auto && c.lojas[l] && c.autoLojas[l] !== false;
    f[`auto-${l}`].disabled = !c.auto || !c.lojas[l];
  }
  $('#quando-autorizou').textContent = c.auto && c.autorizado ? `Autorizado por você em ${dataInteira(c.autorizado)}. O que você desmarcou ou descartou fica de fora.` : 'Desligado: só resgato quando você clicar.';
}
