// Consulta a última versão publicada. Usado pelo fundo.js (sem DOM) e pelas Configurações.
import { MANIFEST_PUBLICADO, ULTIMA_VERSAO, lerManifestPublicado, lerRelease } from './regras.js';

async function pedirJson(url, accept) {
  const r = await fetch(url, { cache: 'no-store', headers: accept ? { Accept: accept } : {}, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

export async function ultimaPublicada() {
  try {
    return lerRelease(await pedirJson(ULTIMA_VERSAO, 'application/vnd.github+json'));
  } catch {
    return lerManifestPublicado(await pedirJson(MANIFEST_PUBLICADO));
  }
}
