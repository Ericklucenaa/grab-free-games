// Idioma da interface: o do Chrome, se for um destes, inglês para os demais, ou o que a pessoa escolher.
import en from './idiomas/en.js';
import es from './idiomas/es.js';
import pt from './idiomas/pt.js';

const TEXTOS = { en, pt, es };
// Formato de datas e preços num Chrome de outro idioma, e como cada loja chama o idioma.
const LUGAR = {
  en: { local: 'en-GB', html: 'en', epic: 'en-US', steam: 'english' },
  pt: { local: 'pt-BR', html: 'pt-BR', epic: 'pt-BR', steam: 'brazilian' },
  es: { local: 'es', html: 'es', epic: 'es-ES', steam: 'spanish' },
};
export let lingua = 'en';
export let local = 'en-GB'; // formato de datas, horas e preços

export function usarIdioma(escolha, navegador = 'en') {
  const doNavegador = navegador.toLowerCase().split('-')[0];
  lingua = [escolha, doNavegador].find((x) => Object.hasOwn(TEXTOS, x)) ?? 'en';
  // Inglês num Chrome de outro idioma: datas com o dia antes do mês e o mês por extenso servem em qualquer país.
  local = doNavegador === lingua ? navegador : LUGAR[lingua].local;
  return lingua;
}
export const idiomaNa = (loja) => LUGAR[lingua][loja];

export function t(chave, ...dados) {
  const x = TEXTOS[lingua][chave];
  return typeof x === 'function' ? x(...dados) : x ?? chave;
}

// Um erro é gravado pela chave do texto, para aparecer no idioma em uso quando a pessoa o vê.
export class Falha extends Error {
  constructor(...texto) {
    super(t(...texto));
    this.texto = texto;
  }
}
export const textoDoErro = (x) => (Array.isArray(x) ? t(...x) : x);

// Preenche a página: data-t troca o texto do elemento, e data-t-title, por exemplo, troca o atributo title.
export function traduzir(raiz) {
  raiz.documentElement.lang = LUGAR[lingua].html;
  for (const e of raiz.querySelectorAll('[data-t]')) {
    const no = [...e.childNodes].find((x) => x.nodeType === 3 && x.data.trim());
    if (no) no.data = t(e.dataset.t) + (/\s$/.test(no.data) ? ' ' : ''); // os filhos, como ícones e notas, ficam
    else e.prepend(t(e.dataset.t));
  }
  for (const a of ['title', 'aria-label', 'placeholder']) {
    for (const e of raiz.querySelectorAll(`[data-t-${a}]`)) e.setAttribute(a, t(e.getAttribute(`data-t-${a}`)));
  }
}
