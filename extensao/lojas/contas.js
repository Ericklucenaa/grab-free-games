// Diz se há login em cada loja neste navegador. Só a Amazon precisa abrir uma página.
// A Epic não oferece isso: o login dela é conferido na página do primeiro jogo.
import { consultarAmazon } from './amazon.js';
import { entrouNaIndieGala } from './indiegala.js';
import { contaSteam } from './steam.js';

// true: entrou. false: não entrou. 'sem-prime': entrou na Amazon com uma conta sem Prime.
export const TEM_LOGIN = {
  // Toda conta Steam tem ao menos um pacote; sem login a lista vem vazia.
  steam: async () => (await contaSteam()).pacotes.size > 0,
  gog: async () => {
    const r = await fetch('https://www.gog.com/userData.json', { cache: 'no-store', credentials: 'include', signal: AbortSignal.timeout(10000) });
    return (await r.json()).isLoggedIn === true;
  },
  indiegala: entrouNaIndieGala,
  amazon: async () => (await consultarAmazon()).conta,
};

export const PAGINA_LOGIN = {
  epic: 'https://www.epicgames.com/id/login?noHostRedirect=true&redirectUrl=https%3A%2F%2Fstore.epicgames.com%2Fpt-BR%2F',
  steam: 'https://store.steampowered.com/login/',
  gog: 'https://www.gog.com/##openlogin',
  indiegala: 'https://www.indiegala.com/login',
  amazon: 'https://luna.amazon.com/claims/home',
};

// Roda na aba em que a pessoa está entrando na Epic.
export const loginNaEpic = () => ({ true: 'sim', false: 'nao' })[document.querySelector('egs-navigation')?.getAttribute('isloggedin')] ?? null;
export const entrouNaEpic = () => document.querySelector('egs-navigation')?.getAttribute('isloggedin') === 'true';
