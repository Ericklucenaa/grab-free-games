// Idioma da interface: português para quem usa o Chrome em português, inglês para os demais, ou o que a pessoa escolher.
import en from './idiomas/en.js';
import pt from './idiomas/pt.js';

const TEXTOS = { en, pt };
export let lingua = 'en';
export let local = 'en-GB'; // formato de datas, horas e preços

export function usarIdioma(escolha, navegador = 'en') {
  lingua = TEXTOS[escolha] ? escolha : /^pt\b/i.test(navegador) ? 'pt' : 'en';
  // Inglês num Chrome de outro idioma: datas com o dia antes do mês e o mês por extenso servem em qualquer país.
  local = navegador.toLowerCase().startsWith(lingua) ? navegador : { en: 'en-GB', pt: 'pt-BR' }[lingua];
  return lingua;
}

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
  raiz.documentElement.lang = lingua === 'pt' ? 'pt-BR' : 'en';
  for (const e of raiz.querySelectorAll('[data-t]')) {
    const no = [...e.childNodes].find((x) => x.nodeType === 3 && x.data.trim());
    if (no) no.data = t(e.dataset.t) + (/\s$/.test(no.data) ? ' ' : ''); // os filhos, como ícones e notas, ficam
    else e.prepend(t(e.dataset.t));
  }
  for (const a of ['title', 'aria-label', 'placeholder']) {
    for (const e of raiz.querySelectorAll(`[data-t-${a}]`)) e.setAttribute(a, t(e.getAttribute(`data-t-${a}`)));
  }
}
