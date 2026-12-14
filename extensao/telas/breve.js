import { t } from '../idioma.js';
import { NOME_LOJA, quantoFalta } from '../regras.js';
import { $, dia, el, encher, hora, icone, imagem, pedir, tituloDe, vazio } from './base.js';

function proximo(o, ativo, podeAvisar) {
  return el('li', { className: 'proximo' },
    el('div', { className: 'capa' }, imagem(o.surpresa ? { ...o, imagem: null } : o, o.surpresa ? 'surpresa' : 'controle')),
    el('div', { className: 'corpo' },
      el('p', { className: 'origem', textContent: NOME_LOJA[o.loja] }),
      el('h3', { textContent: tituloDe(o) }),
      o.surpresa && el('p', { className: 'explica', textContent: t('breve.surpresa') }),
      el('dl', {},
        el('dt', { textContent: t('breve.comeca') }), el('dd', { textContent: t('breve.quando', dia(o.inicio), hora(o.inicio), quantoFalta(o.inicio - Date.now())) }),
        o.fim && el('dt', { textContent: t('breve.termina') }), o.fim && el('dd', { textContent: `${dia(o.fim)}, ${hora(o.fim)}` })),
      el('button', { type: 'button', className: `botao ${ativo ? 'ligado' : 'suave'}`, ariaPressed: String(ativo), disabled: !podeAvisar, ariaLabel: t('breve.lembrar-qual', tituloDe(o), dia(o.inicio)), foco: `lembrar ${o.id}`, onclick: () => pedir('lembrar', { id: o.id, valor: !ativo }) },
        icone(ativo ? 'ok' : 'sino'), ativo ? t('breve.ativo') : t('breve.lembrar'))));
}

export function desenharBreve(s, c) {
  const lista = (s.emBreve ?? []).filter((o) => c.lojas[o.loja] && o.inicio > Date.now());
  const ativo = (o) => Boolean(s.lembretes?.[o.id]);
  encher($('#proximos'), lista, (o) => o.id, (o) => JSON.stringify([o, ativo(o), c.avisos, quantoFalta(o.inicio - Date.now())]), (o) => proximo(o, ativo(o), c.avisos));
  encher($('#sem-proximos'), lista.length ? [] : [1], (x) => x, () => '', () => vazio(t('breve.vazio'), t('breve.vazio-texto')));
  $('#nota-breve').hidden = !lista.length;
  $('#nota-breve').textContent = c.avisos ? t('breve.nota') : t('breve.nota-desligada');
}
