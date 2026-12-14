// O GamerPower reúne promoções que as listas oficiais não mostram.
import { Falha } from '../idioma.js';
import { enderecoEpicValido, lerExtras } from '../regras.js';

export async function listarExtras(conhecidas) {
  const r = await fetch('https://www.gamerpower.com/api/giveaways?type=game', { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Falha('erro.resposta', 'GamerPower', r.status);
  const extras = lerExtras(await r.json());
  const prontas = [];
  for (const o of extras) {
    if (o.loja !== 'epic') {
      prontas.push(o);
      continue;
    }
    // O link do GamerPower redireciona para a loja. Só vale se terminar numa página de jogo da Epic.
    let url = conhecidas.find((c) => c.gp === o.gp)?.url;
    if (url) url = enderecoEpicValido(url);
    if (!url) {
      try {
        url = enderecoEpicValido((await fetch(o.url, { credentials: 'omit', signal: AbortSignal.timeout(15000) })).url);
      } catch {
        url = null;
      }
    }
    if (url) prontas.push({ ...o, id: `epic:p:${url.split('/').pop()}`, url });
  }
  return prontas;
}
