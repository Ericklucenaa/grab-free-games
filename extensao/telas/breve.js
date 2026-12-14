import { NOME_LOJA, quantoFalta } from '../regras.js';
import { $, dia, el, encher, hora, icone, imagem, pedir, vazio } from './base.js';

const surpresa = (o) => o.titulo === 'Jogo surpresa';

function proximo(o, ativo, podeAvisar) {
  return el('li', { className: 'proximo' },
    el('div', { className: 'capa' }, imagem(surpresa(o) ? { ...o, imagem: null } : o, surpresa(o) ? 'surpresa' : 'controle')),
    el('div', { className: 'corpo' },
      el('p', { className: 'origem', textContent: NOME_LOJA[o.loja] }),
      el('h3', { textContent: o.titulo }),
      surpresa(o) && el('p', { className: 'explica', textContent: 'A loja só revela o nome quando a oferta começa.' }),
      el('dl', {},
        el('dt', { textContent: 'Começa' }), el('dd', { textContent: `${dia(o.inicio)}, ${hora(o.inicio)}, em ${quantoFalta(o.inicio - Date.now())}` }),
        o.fim && el('dt', { textContent: 'Termina' }), o.fim && el('dd', { textContent: `${dia(o.fim)}, ${hora(o.fim)}` })),
      el('button', { type: 'button', className: `botao ${ativo ? 'ligado' : 'suave'}`, ariaPressed: String(ativo), disabled: !podeAvisar, ariaLabel: `Lembrar de ${o.titulo}, ${dia(o.inicio)}`, foco: `lembrar ${o.id}`, onclick: () => pedir('lembrar', { id: o.id, valor: !ativo }) },
        icone(ativo ? 'ok' : 'sino'), ativo ? 'Lembrete ativo' : 'Lembrar')));
}

export function desenharBreve(s, c) {
  const lista = (s.emBreve ?? []).filter((o) => c.lojas[o.loja] && o.inicio > Date.now());
  const ativo = (o) => Boolean(s.lembretes?.[o.id]);
  encher($('#proximos'), lista, (o) => o.id, (o) => JSON.stringify([o, ativo(o), c.avisos, quantoFalta(o.inicio - Date.now())]), (o) => proximo(o, ativo(o), c.avisos));
  encher($('#sem-proximos'), lista.length ? [] : [1], (x) => x, () => '', () => vazio('Nenhuma oferta anunciada', 'Das lojas que acompanho, só a Epic anuncia antes. Quando sair a próxima, ela aparece aqui.'));
  $('#nota-breve').hidden = !lista.length;
  $('#nota-breve').textContent = c.avisos ? 'O lembrete chega como aviso do Windows quando a oferta começa, com o Chrome aberto.' : 'Para usar lembretes, ligue os avisos em Configurações.';
}
