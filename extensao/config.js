// Página de configurações, aberta numa aba do navegador.
import { $, completar, pedir, vestir } from './telas/base.js';
import { desenharConfig, prepararConfig } from './telas/config.js';

async function desenhar() {
  const s = await chrome.storage.local.get(null);
  const c = completar(s.config);
  vestir(c);
  if (!pronto) prepararConfig(); // depois do idioma, porque monta textos
  pronto = true;
  desenharConfig(s, c);
  document.body.hidden = false;
}

// O índice acompanha a seção que está à vista.
const links = [...document.querySelectorAll('#indice a')];
const secoes = links.map((a) => $(a.hash));
function acompanhar() {
  const noFim = innerHeight + scrollY >= document.documentElement.scrollHeight - 4 && scrollY > 0;
  const i = noFim ? secoes.length - 1 : Math.max(0, secoes.findLastIndex((x) => x.getBoundingClientRect().top < 140));
  links.forEach((a, n) => (n === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
}
links.forEach((a, n) => {
  a.onclick = (e) => {
    e.preventDefault();
    secoes[n].scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    secoes[n].querySelector('legend').focus({ preventScroll: true });
  };
});
addEventListener('scroll', acompanhar, { passive: true });
addEventListener('resize', acompanhar);

$('#abrir-painel').onclick = () => pedir('painel');
let pronto = false;
chrome.storage.onChanged.addListener((_, area) => { if (area === 'local') desenhar(); });
await desenhar();
acompanhar();
