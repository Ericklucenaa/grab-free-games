import { Falha } from '../idioma.js';
import { NOME_LOJA, lerGog } from '../regras.js';

// O resgate é pedido de dentro da loja: a aba abre a página inicial e faz o pedido lá.
export const PAGINA_GOG = 'https://www.gog.com/en/';
export const RESGATE_GOG = 'https://www.gog.com/giveaway/claim';

// A promoção aparece na página inicial. Sem promoção, a lista vem vazia.
export async function listarGog() {
  const r = await fetch('https://www.gog.com/en/', { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Falha('erro.resposta', NOME_LOJA.gog, r.status);
  return lerGog(await r.text());
}

// Roda dentro da aba da GOG, repetida a cada passo; o pedido sai uma vez só.
// A resposta é lida direto do pedido, e não da tela: o Chrome novo e extensões
// de visualizar JSON trocam o texto da página e escondiam o "Giveaway has ended".
export function passoGog(endereco) {
  if (document.readyState === 'loading') return 'andando';
  const g = globalThis;
  if (g.__resgateGog?.erroEm && Date.now() - g.__resgateGog.erroEm > 3000) g.__resgateGog = null; // falha de rede: tenta de novo
  if (!g.__resgateGog) {
    const estado = { sinal: 'abriu-pedido' };
    g.__resgateGog = estado;
    fetch(endereco, { credentials: 'include', cache: 'no-store' })
      .then(async (r) => {
        const texto = (await r.text()).trim();
        let dados = null;
        try { dados = JSON.parse(texto); } catch { /* resposta que não é JSON */ }
        const msg = String(dados?.message ?? dados?.error ?? (dados ? '' : texto));
        if (r.status === 401 || r.status === 403 || /unauthori[sz]ed|log ?in|sign ?in/i.test(msg)) estado.sinal = 'sem-login';
        else if (/already/i.test(msg)) estado.sinal = 'ja-tem';
        else if (/ended|expired|not found|no (active )?giveaway|not active/i.test(msg)) estado.sinal = 'acabou';
        else if (r.ok && dados && typeof dados === 'object' && !msg) estado.sinal = 'concluido';
        else estado.sinal = 'nao-confirmado';
        estado.resposta = `${r.status} ${texto.slice(0, 200)}`;
      })
      .catch(() => { estado.erroEm = Date.now(); });
  }
  return g.__resgateGog.sinal;
}
