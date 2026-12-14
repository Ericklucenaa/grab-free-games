import { Falha } from '../idioma.js';
import { NOME_LOJA, lerGog } from '../regras.js';

// A GOG responde ao pedido de resgate com um texto curto em JSON.
export const RESGATE_GOG = 'https://www.gog.com/giveaway/claim';

// A promoção aparece na página inicial. Sem promoção, a lista vem vazia.
export async function listarGog() {
  const r = await fetch('https://www.gog.com/en/', { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Falha('erro.resposta', NOME_LOJA.gog, r.status);
  return lerGog(await r.text());
}

export function passoGog() {
  if (document.readyState === 'loading') return 'andando';
  const t = (document.body?.innerText ?? '').trim();
  if (t === '{}') return 'concluido';
  if (/already claimed/i.test(t)) return 'ja-tem';
  if (/unauthorized|log ?in/i.test(t)) return 'sem-login';
  if (/ended|not found|no giveaway/i.test(t)) return 'acabou';
  return 'andando';
}
