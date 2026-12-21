import { ultimaPublicada } from './atualizacao.js';
import { t, usarIdioma } from './idioma.js';
import { codigoAmazon, consultarAmazon, lerNaAba, passoAmazon } from './lojas/amazon.js';
import { PAGINA_LOGIN, TEM_LOGIN, entrouNaEpic, loginNaEpic } from './lojas/contas.js';
import { listarEpic, passoEpic, retrato } from './lojas/epic.js';
import { listarExtras } from './lojas/extras.js';
import { PAGINA_GOG, RESGATE_GOG, listarGog, passoGog } from './lojas/gog.js';
import { listarIndieGala, passoIndieGala } from './lojas/indiegala.js';
import { contaSteam, listarSteam, paisNaSteam, passoSteam } from './lojas/steam.js';
import {
  CONFIG_PADRAO, ENTREGA, ESPERA_PESSOA, MOTIVOS, NOME_LOJA, SEM_AVISO, VERSOES, VITRINE,
  atualizarConfig, avisarVersao, escolhida, popupDoBotao, precisaChecar, expirando, jaESua, juntar, linkDoGithub, passaNoFiltro, porPrioridade, proximaBusca, resgatarSozinho, sinalPrincipal, valeTentar, vencida,
} from './regras.js';

const INICIAL = { config: CONFIG_PADRAO, ofertas: {}, emBreve: [], erros: {}, ultimaBusca: null, proximaBusca: null, buscando: false, atual: null, contas: {}, contasEm: {}, contasErro: {}, pulados: {}, rodada: null, resumo: null, atividades: [], lembretes: {}, atualizacao: null };
const LIMITE = 45e3;
const PASSO = 400;
const SEM_AVANCO = 4e3; // parado numa aba escondida por este tempo, a página vai para uma janelinha visível
const LIMITE_PESSOA = 4 * 60e3;
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- Estado (uma gravação por vez) ---------- */

async function ler() {
  const s = await chrome.storage.local.get(INICIAL);
  s.config = { ...CONFIG_PADRAO, ...s.config, lojas: { ...CONFIG_PADRAO.lojas, ...s.config.lojas }, autoLojas: { ...CONFIG_PADRAO.autoLojas, ...s.config.autoLojas } };
  usarIdioma(s.config.idioma, chrome.i18n.getUILanguage());
  return s;
}

let fila = Promise.resolve();
function mudar(fn) {
  const vez = fila.then(async () => {
    const s = await ler();
    const novo = fn(s);
    if (novo) await chrome.storage.local.set(novo);
    await selo({ ...s, ...novo });
  });
  fila = vez.catch((e) => console.error('[Grab Free Games]', e));
  return vez;
}
const marcar = (id, dados) =>
  mudar((s) => (s.ofertas[id] ? { ofertas: { ...s.ofertas, [id]: { ...s.ofertas[id], ...dados } } } : null));

// Registro do que a extensão fez, com ou sem a pessoa por perto.
const registrar = (dados) => mudar((s) => ({ atividades: [{ quando: Date.now(), ...dados }, ...s.atividades].slice(0, 300) }));

// Sem login, ou sem Prime na Amazon, não há o que resgatar na loja.
const contaServe = (s, loja) => s.contas[loja] !== false && s.contas[loja] !== 'sem-prime';

async function selo(s) {
  const abertas = Object.values(s.ofertas).filter((o) => o.ativa && o.loja !== 'outras' && escolhida(o) && !jaESua(o) && !vencida(o) && passaNoFiltro(o, s.config) && contaServe(s, o.loja));
  const pede = abertas.some((o) => o.estado === 'atencao') || Object.values(s.ofertas).some((o) => o.codigo);
  await chrome.action.setBadgeBackgroundColor({ color: pede ? '#FFB067' : '#98EB78' });
  await chrome.action.setBadgeTextColor({ color: '#101114' });
  await chrome.action.setBadgeText({ text: pede ? '!' : abertas.length ? String(abertas.length) : '' });
}

async function avisar(id, titulo, mensagem, fica = false, preferencia = null) {
  const { config } = await ler();
  if (!config.avisos || (preferencia && !config[preferencia])) return;
  await chrome.notifications.create(id, { type: 'basic', iconUrl: 'icones/128.png', title: titulo, message: mensagem, requireInteraction: fica });
}

/* ---------- Trabalho em fila: uma busca ou um resgate por vez ---------- */

let trabalho = Promise.resolve();
const emFila = (fn) => (trabalho = trabalho.then(fn).catch((e) => console.error('[Grab Free Games]', e)));

// As ofertas e os preços mudam de país para país. A Steam diz qual é, e a resposta vale por um dia.
async function descobrirPais() {
  const { pais } = await chrome.storage.local.get('pais');
  if (pais && Date.now() - pais.em < 20 * 36e5) return pais.codigo;
  const codigo = await paisNaSteam().catch(() => null);
  if (codigo) await chrome.storage.local.set({ pais: { codigo, em: Date.now() } });
  return codigo ?? pais?.codigo ?? new Intl.Locale(chrome.i18n.getUILanguage()).region ?? 'US';
}

const nomes = (ofertas) => t('aviso.e-mais', ofertas.slice(0, 6).map((o) => o.titulo).join(', '), Math.max(0, ofertas.length - 6));

async function buscar(manual = false) {
  const { ofertas: antes, config } = await ler();
  await mudar(() => ({ buscando: true }));
  const pais = await descobrirPais();
  const erros = {};
  const novas = [];
  const lidas = [];
  let emBreve = null;
  let extras = [];
  try {
    await Promise.all([
      listarEpic(pais)
        .then((r) => { novas.push(...r.agoraGratis); emBreve = r.emBreve; lidas.push('epic'); })
        .catch((e) => { erros.epic = mensagemDeRede(e, 'epic'); }),
      listarSteam(antes, pais)
        .then((r) => { novas.push(...r); lidas.push('steam'); })
        .catch((e) => { erros.steam = mensagemDeRede(e, 'steam'); }),
      listarGog()
        .then((r) => { novas.push(...r); lidas.push('gog'); })
        .catch((e) => { erros.gog = mensagemDeRede(e, 'gog'); }),
      listarIndieGala()
        .then((r) => { novas.push(...r); lidas.push('indiegala'); })
        .catch((e) => { erros.indiegala = mensagemDeRede(e, 'indiegala'); }),
      config.lojas.amazon && consultarAmazon() // abre uma página, então só com a plataforma marcada
        .then((r) => { novas.push(...r.ofertas); lidas.push('amazon'); return anotarConta('amazon', r.conta); })
        .catch((e) => { erros.amazon = mensagemDeRede(e, 'amazon'); }),
      listarExtras(Object.values(antes))
        .then((r) => { extras = r; lidas.push('extras'); })
        .catch((e) => { erros.extras = mensagemDeRede(e, 'extras'); }),
    ]);
    const jaListadas = new Set(novas.map((o) => o.url));
    const gogDireto = novas.some((o) => o.loja === 'gog');
    novas.push(...extras.filter((o) => !jaListadas.has(o.url) && !(gogDireto && o.loja === 'gog')));
    // O que já está na biblioteca da Steam não precisa de resgate.
    if (lidas.includes('steam') && novas.some((o) => o.loja === 'steam')) {
      const conta = await contaDaSteam().catch(() => null);
      if (conta?.apps.size) {
        for (const o of novas) {
          if (o.app && conta.apps.has(o.app)) o.jaTem = true;
          o.semBase = Boolean(o.jogoBase && !conta.apps.has(o.jogoBase.app));
        }
      }
    }
  } finally {
    await mudar((s) => {
      const ofertas = juntar(s.ofertas, novas, lidas);
      for (const o of Object.values(ofertas)) {
        if (o.jaTem && !jaESua(o)) Object.assign(o, { estado: 'ja-tinha', motivo: null, quando: Date.now(), confirmacao: 'loja' });
        if (o.semBase && !jaESua(o)) Object.assign(o, { estado: 'atencao', motivo: 'precisa-base' });
        else if (o.semBase === false && o.motivo === 'precisa-base') Object.assign(o, { estado: 'nova', motivo: null });
        delete o.jaTem;
        delete o.semBase;
      }
      return { ofertas, emBreve: emBreve ?? s.emBreve, erros, buscando: false, ultimaBusca: Date.now() };
    });
    await agendar();
    await agendarLembretes();
  }

  const s = await ler();
  const novidade = Object.values(s.ofertas).filter((o) => !antes[o.id] && o.ativa && !jaESua(o) && passaNoFiltro(o, s.config) && contaServe(s, o.loja));
  if (novidade.length || Object.keys(erros).length) await registrar({ tipo: 'busca', manual, n: novidade.length, erros: Object.keys(erros) });
  const contar = novidade.filter((o) => !resgatarSozinho(o, s.config)); // o que vai ser resgatado já ganha aviso próprio
  if (contar.length) {
    await avisar('novidades', t('aviso.novidades', contar.length), nomes(contar), false, 'avisarNovas');
  }
}

function mensagemDeRede(e, loja) {
  if (e?.name === 'TimeoutError' || e instanceof TypeError) return ['erro.rede', NOME_LOJA[loja] ?? 'GamerPower'];
  return e.texto ?? e.message;
}

/* ---------- Contas ---------- */

// O login da Steam no navegador vale 24 horas e só se renova quando uma página dela abre. Sem isso, quem
// passa um dia sem visitar a loja parece deslogado. A página abre escondida e fecha sozinha.
let renovando = null;
const renovarSteam = () => (renovando ??= (async () => {
  await chrome.storage.local.set({ renovouSteam: Date.now() });
  const aba = await chrome.tabs.create({ url: 'https://store.steampowered.com/', active: false });
  try {
    for (const fim = Date.now() + 20e3; Date.now() < fim;) {
      await pausa(PASSO);
      const a = await chrome.tabs.get(aba.id).catch(() => null);
      if (!a || (a.status === 'complete' && a.url?.startsWith('https://store.steampowered.com/'))) break;
    }
  } finally {
    await chrome.tabs.remove(aba.id).catch(() => {});
  }
})().finally(() => { renovando = null; }));

// Tenta renovar se a conta estava conectada ou vai ser usada agora, no máximo uma vez por dia. A pedido da pessoa, sempre.
async function contaDaSteam({ vaiUsar = false, insistir = false } = {}) {
  const conta = await contaSteam();
  if (conta.pacotes.size) return conta;
  const { config, contas } = await ler();
  const { renovouSteam = 0 } = await chrome.storage.local.get('renovouSteam');
  if (!config.lojas.steam || (!insistir && (!(contas.steam || vaiUsar) || Date.now() - renovouSteam < 20 * 36e5))) return conta;
  await renovarSteam();
  return contaSteam();
}

async function verificarContas(lojas, insistir = false) {
  const visto = {};
  const falhou = {};
  const { contas } = await ler();
  // A Amazon precisa abrir uma página: só vale a pena ao resgatar, e se antes a conta não servia.
  const ver = lojas ? lojas.filter((l) => l !== 'amazon' || contas.amazon !== true) : Object.keys(TEM_LOGIN).filter((l) => l !== 'amazon');
  await Promise.all(ver.filter((l) => TEM_LOGIN[l]).map(async (l) => {
    try {
      visto[l] = l === 'steam' ? (await contaDaSteam({ vaiUsar: Boolean(lojas), insistir })).pacotes.size > 0 : await TEM_LOGIN[l]();
    } catch (e) {
      falhou[l] = mensagemDeRede(e, l); // fica valendo o que já se sabia
    }
  }));
  await mudar((s) => {
    const contas = { ...s.contas, ...visto };
    const contasErro = { ...s.contasErro, ...falhou };
    for (const l of Object.keys(visto)) delete contasErro[l];
    const contasEm = { ...s.contasEm, ...Object.fromEntries(Object.keys(visto).map((l) => [l, Date.now()])) };
    // Na Epic vale o que se viu no último resgate.
    if (contas.epic === undefined && Object.values(s.ofertas).some((o) => o.loja === 'epic' && jaESua(o))) contas.epic = true;
    return { contas, contasErro, contasEm };
  });
}
const anotarConta = (loja, logado) => mudar((s) => {
  const { [loja]: _, ...contasErro } = s.contasErro;
  return { contas: { ...s.contas, [loja]: logado }, contasEm: { ...s.contasEm, [loja]: Date.now() }, contasErro };
});

// A pedido da pessoa. A Epic e a Amazon só mostram o login dentro da página, que abre por um instante.
async function verificar(loja) {
  if (loja === 'epic') {
    const aba = await chrome.tabs.create({ url: VITRINE.epic, active: false });
    try {
      for (const fim = Date.now() + 15e3; Date.now() < fim;) {
        await pausa(PASSO);
        const visto = (await naPagina(aba.id, { func: loginNaEpic }))[0];
        if (visto) return await anotarConta('epic', visto === 'sim');
      }
      await mudar((s) => ({ contasErro: { ...s.contasErro, epic: ['erro.epic-login'] } }));
    } finally {
      await chrome.tabs.remove(aba.id).catch(() => {});
    }
  } else if (loja === 'amazon') {
    await consultarAmazon().then((r) => anotarConta('amazon', r.conta), (e) => mudar((s) => ({ contasErro: { ...s.contasErro, amazon: mensagemDeRede(e, 'amazon') } })));
  } else if (TEM_LOGIN[loja]) {
    await verificarContas([loja], true);
  }
}

// Abre a página de login e, quando a pessoa entra, resgata o que tinha ficado para trás.
async function entrar(loja) {
  if (!PAGINA_LOGIN[loja]) return;
  const aba = await chrome.tabs.create({ url: PAGINA_LOGIN[loja], active: true });
  const { entrando = {} } = await chrome.storage.session.get('entrando');
  await chrome.storage.session.set({ entrando: { ...entrando, [aba.id]: loja } });
}

async function conferirEntrada(aba) {
  const { entrando = {} } = await chrome.storage.session.get('entrando');
  const loja = entrando[aba];
  if (!loja) return;
  const entrou = loja === 'epic' ? (await naPagina(aba, { func: entrouNaEpic })).includes(true)
    : loja === 'amazon' ? (await lerNaAba(aba).catch(() => null))?.conta
    : await TEM_LOGIN[loja]().catch(() => false);
  if (!entrou) return;
  const { entrando: agora = {} } = await chrome.storage.session.get('entrando');
  if (!agora[aba]) return; // outro evento da mesma aba já cuidou disso
  delete agora[aba];
  await chrome.storage.session.set({ entrando: agora });
  await anotarConta(loja, entrou);
  const s = await ler();
  if (s.pulados[loja] && s.config.lojas[loja]) void emFila(async () => resgatarLista(paraResgatar(await ler(), [loja]), true));
}

// Um aviso só, no fim da rodada, com todas as plataformas que ficaram sem login.
async function avisarSemLogin(pulados, manual) {
  const lojas = Object.keys(pulados);
  if (!lojas.length) return;
  const { avisosLogin = {} } = await chrome.storage.local.get('avisosLogin');
  // No automático, no máximo um lembrete por plataforma a cada três dias.
  const lembrar = manual ? lojas : lojas.filter((l) => Date.now() - (avisosLogin[l] ?? 0) > 3 * 864e5);
  if (!lembrar.length) return;
  await chrome.storage.local.set({ avisosLogin: { ...avisosLogin, ...Object.fromEntries(lembrar.map((l) => [l, Date.now()])) } });
  const total = lembrar.reduce((soma, l) => soma + pulados[l], 0);
  await avisar(`entrar|${lembrar.join(',')}`, t('aviso.entrar', lembrar.map((l) => NOME_LOJA[l]).join(', ')), t('aviso.pulados', total), true);
}

async function avisarVinculo(o, manual) {
  const { avisosLogin = {} } = await chrome.storage.local.get('avisosLogin');
  const chave = `vincular:${o.entrega}`;
  if (!manual && Date.now() - (avisosLogin[chave] ?? 0) < 3 * 864e5) return;
  await chrome.storage.local.set({ avisosLogin: { ...avisosLogin, [chave]: Date.now() } });
  const loja = ENTREGA[o.entrega]?.nome ?? t('aviso.da-loja');
  await avisar(`abrir|${o.id}`, t('aviso.vincular', loja), t('aviso.vincular-texto', loja), true);
}

/* ---------- Resgate ---------- */

const paraResgatar = (s, lojas) =>
  Object.values(s.ofertas)
    .filter((o) => o.ativa && RESGATES[o.loja] && (!lojas || lojas.includes(o.loja)) && escolhida(o) && !jaESua(o) && !vencida(o) && passaNoFiltro(o, s.config) && valeTentar(o))
    .sort(porPrioridade)
    .map((o) => o.id);

// Cada loja tem a própria fila, e as filas andam ao mesmo tempo. Loja sem login é pulada inteira.
async function resgatarLista(pedidos, manual = false) {
  const { ofertas } = await ler();
  const ids = pedidos.filter((id) => ofertas[id]);
  const porLoja = Map.groupBy(ids, (id) => ofertas[id].loja);
  const ganhos = [];
  const pulados = {};
  const r = { quando: Date.now(), manual, ganhos: [], jaTinha: [], atencao: [], falhas: [], ignorados: [] };
  const tirarDaFila = (quais) => mudar((s) => s.rodada && { rodada: { ...s.rodada, fila: s.rodada.fila.filter((x) => !quais.includes(x)) } });
  const contarFeitos = (n) => mudar((s) => s.rodada && { rodada: { ...s.rodada, feitos: s.rodada.feitos + n } });
  const largar = async (quais) => { await tirarDaFila(quais); await contarFeitos(quais.length); };
  try {
    await mudar(() => ({ resumo: null, rodada: { ativa: true, manual, total: ids.length, feitos: 0, fila: ids } }));
    await verificarContas([...porLoja.keys()], manual);
    const { contas } = await ler();
    await Promise.all([...porLoja].map(async ([loja, daLoja]) => {
      if (TEM_LOGIN[loja] && contas[loja] === false) {
        pulados[loja] = daLoja.length;
        return await largar(daLoja);
      }
      if (contas[loja] === 'sem-prime') return await largar(daLoja);
      const semVinculo = new Set(); // sem a conta ligada, os outros jogos da mesma loja também não vão
      for (const [i, id] of daLoja.entries()) {
        await tirarDaFila([id]);
        const o = (await ler()).ofertas[id];
        if (!o || jaESua(o) || vencida(o) || ativos.has(id)) {
          await contarFeitos(1);
          continue;
        }
        if (o.entrega && semVinculo.has(o.entrega)) {
          await marcar(id, { estado: 'atencao', motivo: 'vincular' });
          r.atencao.push(id);
          await contarFeitos(1);
          continue;
        }
        // Se a loja pedir a pessoa, a página fica esperando por ela e a fila segue para o próximo.
        const { promise: soltou, resolve: soltar } = Promise.withResolvers();
        const sinal = await Promise.race([resgatar(o, soltar, manual).then((x) => x.sinal), soltou]);
        await contarFeitos(1);
        if (sinal === 'sem-login') {
          pulados[loja] = daLoja.length - i;
          await anotarConta(loja, false);
          await largar(daLoja.slice(i + 1));
          break;
        }
        if (sinal === 'sem-prime') {
          await anotarConta(loja, 'sem-prime');
          await largar(daLoja.slice(i + 1));
          break;
        }
        if (sinal === 'concluido') ganhos.push(o);
        (sinal === 'concluido' ? r.ganhos : sinal === 'ja-tem' ? r.jaTinha : sinal === 'vincular' || ESPERA_PESSOA.has(sinal) ? r.atencao : SEM_AVISO.has(sinal) ? r.ignorados : sinal === 'cancelado' ? [] : r.falhas).push(id);
        if (sinal === 'vincular') {
          semVinculo.add(o.entrega);
          await avisarVinculo(o, manual);
        }
        if (sinal === 'concluido' || sinal === 'ja-tem') await anotarConta(loja, true);
      }
    }));
  } finally {
    await mudar((s) => {
      const resto = { ...s.pulados };
      for (const l of porLoja.keys()) delete resto[l];
      // Enquanto a fila andava, a pessoa pode ter resolvido o que estava esperando por ela.
      const resolvidos = r.atencao.filter((id) => s.ofertas[id]?.estado === 'resgatada');
      const novo = { ...r, pulados, ganhos: [...r.ganhos, ...resolvidos], atencao: r.atencao.filter((id) => !resolvidos.includes(id)) };
      // Só fora da região, DLC sem o jogo ou oferta encerrada: não há nada a contar.
      const temNovidade = novo.ganhos.length || novo.jaTinha.length || novo.atencao.length || novo.falhas.length || Object.keys(pulados).length;
      const resumo = !ids.length ? s.resumo : temNovidade ? novo : null;
      return { rodada: null, pulados: { ...resto, ...pulados }, resumo };
    });
  }
  for (const [loja, n] of Object.entries(pulados)) await registrar({ tipo: 'pulado', manual, loja, n });
  if (ganhos.length) {
    await avisar('resgatados', t('aviso.resgatados', ganhos.length), ganhos.map((o) => `${o.titulo} (${NOME_LOJA[o.loja]})`).join(', '), false, 'avisarResgates');
  }
  await avisarSemLogin(pulados, manual);
}

const ativos = new Map(); // id da oferta -> { cancelado }
const contarAtivos = () => mudar(() => ({ atual: ativos.size || null }));

async function resgatar(o, soltar, manual) {
  const controle = { cancelado: false, soltar };
  ativos.set(o.id, controle);
  await contarAtivos();
  await marcar(o.id, { estado: 'resgatando', motivo: null, etapa: 1 });
  let r;
  try {
    r = await RESGATES[o.loja](o, controle);
  } catch (e) {
    console.error('[Grab Free Games]', e);
    r = { sinal: 'tempo' };
  }
  ativos.delete(o.id);
  await contarAtivos();
  if (controle.cancelado) return { sinal: 'cancelado' };
  if (r.sinal === 'concluido' || r.sinal === 'ja-tem') {
    await marcar(o.id, { estado: r.sinal === 'concluido' ? 'resgatada' : 'ja-tinha', motivo: null, quando: Date.now(), aba: null, etapa: null, por: r.sinal === 'concluido' ? (manual ? 'manual' : 'auto') : null, confirmacao: 'loja', ...(r.codigo && { codigo: r.codigo }) });
    await registrar({ tipo: r.sinal === 'concluido' ? 'resgatado' : 'ja-tinha', manual, loja: o.loja, titulo: o.titulo });
    // Estava esperando a pessoa quando a rodada acabou: o resumo acompanha.
    await mudar((s) => s.resumo?.atencao.includes(o.id) && { resumo: { ...s.resumo, atencao: s.resumo.atencao.filter((x) => x !== o.id), ganhos: [...s.resumo.ganhos, o.id] } });
    if (r.codigo) await avisar(`ativar|${o.id}`, t('aviso.ativar', o.titulo), t('aviso.ativar-texto', ENTREGA[o.entrega].nome), true);
  } else if (r.sinal === 'sem-login' || r.sinal === 'sem-prime') {
    await marcar(o.id, { estado: 'nova', motivo: null, aba: null, etapa: null }); // quem precisa de atenção é a conta, não o jogo
  } else {
    const motivo = MOTIVOS.has(r.sinal) ? r.sinal : 'tempo';
    await marcar(o.id, { estado: 'atencao', motivo, aba: r.aba ?? null, etapa: null });
    await registrar({ tipo: 'falha', manual, loja: o.loja, titulo: o.titulo, motivo });
  }
  return r;
}

async function resgatarSteam(o, controle) {
  if (!o.pacote) return { sinal: 'sem-pacote' };
  const antes = await contaSteam();
  if (antes.pacotes.has(o.pacote) || antes.apps.has(o.app)) return { sinal: 'ja-tem' };
  if (o.jogoBase && antes.apps.size && !antes.apps.has(o.jogoBase.app)) return { sinal: 'precisa-base' };
  // Só vale como resgatado se a própria Steam listar o pacote na conta.
  const conferir = async () => {
    const c = await contaSteam();
    return c.pacotes.has(o.pacote) || c.apps.has(o.app);
  };
  return conduzir(o, controle, { func: passoSteam, args: [o.pacote] }, conferir);
}

// Entrega direta é conferida na lista da Amazon. Entrega por código espera a página mostrar o código.
async function resgatarAmazon(o, controle) {
  const temCodigo = Boolean(ENTREGA[o.entrega]?.codigo);
  const conferir = (aba) => lerNaAba(aba).then((r) => r.ofertas.some((x) => x.id === o.id && x.jaTem), () => false);
  return conduzir(o, controle, { func: passoAmazon, args: [temCodigo], codigo: temCodigo && codigoAmazon }, temCodigo ? undefined : conferir);
}

const RESGATES = {
  steam: resgatarSteam,
  indiegala: (o, controle) => conduzir(o, controle, { func: passoIndieGala, args: [o.produto, o.slug] }),
  amazon: resgatarAmazon,
  gog: (o, controle) => conduzir({ ...o, url: PAGINA_GOG }, controle, { func: passoGog, args: [RESGATE_GOG] }),
  epic: async (o, controle) => conduzir(o, controle, { quadros: true, func: passoEpic, args: [(await ler()).config.aceitarTermos] }),
};

// Roda uma função na página. Um quadro que não responde não pode segurar o resto.
async function naPagina(aba, { quadros = false, func, args = [] }) {
  try {
    const r = await Promise.race([
      chrome.scripting.executeScript({ target: { tabId: aba, allFrames: quadros }, injectImmediately: true, func, args }),
      pausa(3000).then(() => []),
    ]);
    return r.map((q) => q.result).filter(Boolean);
  } catch {
    return []; // página trocando de endereço
  }
}

// Algumas páginas só terminam de montar quando estão à vista.
async function deixarVisivel(aba) {
  try {
    const j = await chrome.windows.create({ tabId: aba, focused: false, type: 'popup', width: 960, height: 720 });
    return { id: j.id, desde: Date.now(), naFrente: false };
  } catch {
    return null;
  }
}

// A janelinha pode nascer atrás de outra, e aí a página continua escondida. Nesse caso ela vem para a frente.
async function garantirVisivel(v, aba) {
  if (!v || v.naFrente || Date.now() - v.desde < 1200) return false;
  v.desde = Date.now();
  if (!(await naPagina(aba, { func: () => document.hidden })).includes(true)) return false;
  v.naFrente = true;
  v.volta = (await chrome.windows.getLastFocused().catch(() => null))?.id;
  await chrome.windows.update(v.id, { focused: true, state: 'normal' }).catch(() => {});
  return true;
}

// Abre a página em segundo plano e repete o "passo" até a loja dar um resultado.
async function conduzir(o, controle, injecao, conferir) {
  const { precisaVer = {} } = await chrome.storage.local.get('precisaVer');
  const aba = await chrome.tabs.create({ url: o.url, active: false });
  let visivel = precisaVer[o.loja] ? await deixarVisivel(aba.id) : null;
  let fim = Date.now() + LIMITE;
  let mudouEm = Date.now();
  let anterior = 'andando';
  let avisou = null;
  let pediuEm = 0;
  let conferiuEm = 0;
  let recarregou = false;
  let ajudouVer = false;
  let manter = false;
  let etapa = 1;
  const sair = async (sinal, extra) => {
    if (['concluido', 'ja-tem'].includes(sinal) && ajudouVer) await chrome.storage.local.set({ precisaVer: { ...precisaVer, [o.loja]: true } });
    if (!['concluido', 'ja-tem', 'cancelado', 'sem-login'].includes(sinal)) await guardarRetrato(o, sinal, aba.id, injecao.quadros);
    const codigo = injecao.codigo ? (await naPagina(aba.id, { func: injecao.codigo }))[0] : null;
    return { sinal, codigo, ...extra };
  };
  try {
    while (Date.now() < fim) {
      await pausa(PASSO);
      if (controle.cancelado) return await sair('cancelado');
      try {
        await chrome.tabs.get(aba.id);
      } catch {
        return { sinal: 'aba-fechada' };
      }
      let sinal = sinalPrincipal(await naPagina(aba.id, injecao));
      if (sinal !== anterior) {
        anterior = sinal;
        mudouEm = Date.now();
        const agora = { 'abriu-pedido': 2, pediu: 3 }[sinal] ?? 1;
        if (agora > etapa) {
          etapa = agora;
          await marcar(o.id, { etapa });
        }
      }
      const parado = Date.now() - mudouEm;

      // Depois do pedido a página muda; quem decide é a conferência na conta.
      if (conferir && pediuEm && sinal === 'andando') sinal = 'pediu';
      if (await garantirVisivel(visivel, aba.id)) ajudouVer = true;
      if (sinal === 'pediu') {
        pediuEm ||= Date.now();
        // O clique já foi, mas a página pode precisar estar à vista para concluir.
        if (Date.now() - pediuEm > SEM_AVANCO && !visivel) {
          visivel = await deixarVisivel(aba.id);
          ajudouVer = Boolean(visivel);
        }
        if (conferir) {
          if (Date.now() - conferiuEm > 1000) {
            conferiuEm = Date.now();
            if (await conferir(aba.id)) return await sair('concluido');
          }
          if (Date.now() - pediuEm > 15e3) return await sair('nao-confirmado');
        } else if (Date.now() - pediuEm > 6e3 && !recarregou) {
          recarregou = true; // a página recarregada mostra se o jogo entrou na biblioteca
          await chrome.tabs.reload(aba.id).catch(() => {});
        }
        continue;
      }
      if (sinal === 'ja-tem' && pediuEm) return await sair('concluido');
      if (ESPERA_PESSOA.has(sinal)) {
        if (avisou !== sinal) {
          avisou = sinal;
          fim = Date.now() + LIMITE_PESSOA;
          await marcar(o.id, { estado: 'atencao', motivo: sinal, aba: aba.id });
          await avisar(`abrir|${o.id}`, o.titulo, t(`motivo.${sinal}`), true);
          controle.soltar(sinal);
        }
        continue;
      }
      if (sinal !== 'andando' && sinal !== 'abriu-pedido') return await sair(sinal);
      if (avisou) {
        avisou = null;
        fim = Math.max(fim, Date.now() + LIMITE);
        await marcar(o.id, { estado: 'resgatando', motivo: null });
      }
      if (parado > SEM_AVANCO && !visivel) {
        visivel = await deixarVisivel(aba.id);
        mudouEm = Date.now();
        ajudouVer = Boolean(visivel);
      } else if (parado > 15e3 && !recarregou) {
        recarregou = true;
        mudouEm = Date.now();
        await chrome.tabs.reload(aba.id).catch(() => {});
      }
    }
    manter = Boolean(avisou);
    if (avisou) return await sair(avisou, { aba: aba.id });
    return await sair(pediuEm ? 'nao-confirmado' : 'tempo');
  } finally {
    if (!manter) await chrome.tabs.remove(aba.id).catch(() => {});
    if (!manter && visivel?.volta) await chrome.windows.update(visivel.volta, { focused: true }).catch(() => {});
  }
}

async function guardarRetrato(o, sinal, aba, quadros) {
  const visto = await naPagina(aba, { quadros, func: retrato });
  const { diagnostico = [] } = await chrome.storage.local.get('diagnostico');
  await chrome.storage.local.set({ diagnostico: [{ titulo: o.titulo, loja: o.loja, sinal, quando: new Date().toISOString(), visto }, ...diagnostico].slice(0, 8) });
}

async function resgatarAutomatico() {
  const s = await ler();
  const ids = Object.values(s.ofertas)
    .filter((o) => o.ativa && RESGATES[o.loja] && resgatarSozinho(o, s.config))
    .sort(porPrioridade)
    .map((o) => o.id);
  if (ids.length) await resgatarLista(ids);
}
const rotina = (manual = false) => emFila(async () => {
  if (await atualizar()) return;
  void checarAtualizacao(); // fora da fila: a consulta ao GitHub não segura busca nem resgate
  await buscar(manual);
  await resgatarAutomatico();
  await avisarPrazo();
});

// Versão nova no GitHub: confere uma vez por dia e avisa uma vez por versão, com o link do zip.
let checando = null;
const checarAtualizacao = (forcar = false) => (checando ??= conferirVersao(forcar).finally(() => { checando = null; }));
async function conferirVersao(forcar) {
  const antes = (await ler()).atualizacao;
  if (!forcar && !precisaChecar(antes)) return;
  let achou;
  try {
    achou = await ultimaPublicada();
  } catch (e) {
    console.warn('[Grab Free Games] versão nova', e.message);
    await mudar((s) => ({ atualizacao: { ...s.atualizacao, em: Date.now(), erro: true } }));
    return;
  }
  await mudar((s) => ({ atualizacao: { ...s.atualizacao, ...achou, em: Date.now(), erro: false } }));
  const { atualizacao: a, config } = await ler();
  if (!config.avisos || !avisarVersao(a, chrome.runtime.getManifest().version)) return;
  await chrome.notifications.create('atualizacao', {
    type: 'basic', iconUrl: 'icones/128.png', title: t('aviso.versao', a.versao), message: t('aviso.versao-texto'),
    buttons: [{ title: t('versao.baixar') }, { title: t('versao.novidades') }],
  });
  await mudar((s) => ({ atualizacao: { ...s.atualizacao, avisada: a.versao } }));
}
// O zip baixa direto pelo link do GitHub; "Ver novidades" abre a página da release.
async function abrirVersao(qual) {
  const { atualizacao: a } = await ler();
  const url = linkDoGithub(a?.[qual]) ?? VERSOES;
  await chrome.tabs.create({ url, active: true });
}

// Avisa uma vez quando falta menos de um dia para uma oferta acabar.
async function avisarPrazo() {
  const { ofertas, config } = await ler();
  if (!config.avisos || !config.avisarExpirando) return;
  const faltam = Object.values(ofertas).filter((o) => o.ativa && o.fim && !o.avisouFim && escolhida(o) && !jaESua(o) && !vencida(o) && passaNoFiltro(o, config) && valeTentar(o));
  const perto = faltam.filter((o) => expirando(o));
  if (perto.length) {
    await mudar((s) => ({ ofertas: { ...s.ofertas, ...Object.fromEntries(perto.filter((o) => s.ofertas[o.id]).map((o) => [o.id, { ...s.ofertas[o.id], avisouFim: true }])) } }));
    await avisar('expirando', t('aviso.ultimo-dia', perto.length), nomes(perto));
  }
  const proximo = Math.min(...faltam.filter((o) => !expirando(o)).map((o) => o.fim - 864e5 + 60e3));
  if (Number.isFinite(proximo)) await chrome.alarms.create('prazo', { when: proximo });
}

/* ---------- Lembretes ---------- */

// Os alarmes são refeitos a partir do que está gravado; a data acompanha o anúncio da loja.
async function agendarLembretes() {
  await mudar((s) => ({ lembretes: Object.fromEntries(Object.entries(s.lembretes)
    .map(([id, l]) => [id, { ...l, inicio: s.emBreve.find((o) => o.id === id)?.inicio ?? l.inicio }])
    .filter(([, l]) => l.inicio > Date.now() - 3 * 864e5)) }));
  const { lembretes } = await ler();
  for (const [id, l] of Object.entries(lembretes)) await chrome.alarms.create(`lembrete|${id}`, { when: l.inicio + 2 * 60e3 });
}

async function lembrar({ id, valor }) {
  const o = (await ler()).emBreve.find((x) => x.id === id);
  await mudar((s) => {
    const { [id]: _, ...lembretes } = s.lembretes;
    if (valor && o) lembretes[id] = { titulo: o.titulo, surpresa: o.surpresa, loja: o.loja, inicio: o.inicio };
    return { lembretes };
  });
  if (valor) await agendarLembretes();
  else await chrome.alarms.clear(`lembrete|${id}`);
}

const tocarLembrete = (id) => emFila(async () => {
  const l = (await ler()).lembretes[id];
  if (!l) return;
  await lembrar({ id, valor: false });
  await buscar();
  await avisar(`lembrete|${id}`, t('aviso.lembrete', l.surpresa ? t('surpresa') : l.titulo), t('aviso.lembrete-texto', NOME_LOJA[l.loja]), true);
  await resgatarAutomatico();
});

// Instalada pela pasta, a extensão se recarrega quando os arquivos mudam de versão.
async function atualizar() {
  if (ativos.size) return false;
  try {
    const disco = await (await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' })).json();
    if (disco.version === chrome.runtime.getManifest().version) return false;
  } catch {
    return false;
  }
  if (await painelAberto()) await chrome.storage.local.set({ reabrir: Date.now() });
  chrome.runtime.reload();
  return true;
}

async function agendar() {
  const s = await ler();
  const quando = proximaBusca(s.config, s.emBreve);
  await chrome.alarms.create('busca', { when: quando });
  await mudar(() => ({ proximaBusca: quando }));
}

async function ativar(id) {
  const o = (await ler()).ofertas[id];
  const endereco = o?.codigo && ENTREGA[o.entrega]?.codigo?.(o.codigo, o);
  if (endereco) await chrome.tabs.create({ url: endereco, active: true });
}

async function abrir(id) {
  const o = (await ler()).ofertas[id];
  if (!o) return;
  if (o.aba) {
    try {
      const aba = await chrome.tabs.update(o.aba, { active: true });
      await chrome.windows.update(aba.windowId, { focused: true });
      return;
    } catch {
      // a aba já foi fechada: abre outra
    }
  }
  await mostrarPagina(o.url);
}

/* ---------- Janela do painel ---------- */

const PAINEL = chrome.runtime.getURL('painel.html');
const painelAberto = async () => (await chrome.runtime.getContexts({ contextTypes: ['TAB'], documentUrls: [PAINEL] }))[0];

// Abre a página no navegador e deixa o painel flutuando por cima dela.
async function mostrarPagina(url) {
  const aba = await chrome.tabs.create({ url, active: true });
  await chrome.windows.update(aba.windowId, { focused: true }).catch(() => {});
  const painel = await painelAberto();
  if (!painel || painel.windowId === aba.windowId) return;
  const j = await chrome.windows.get(painel.windowId).catch(() => null);
  if (j && j.state !== 'minimized') await chrome.windows.update(j.id, { focused: true }).catch(() => {});
}

// Com a opção "Abrir no botão da extensão", o clique no ícone abre o painel como menu (setPopup)
// e o onClicked deixa de ser chamado. Sem ela, o clique cai no onClicked e abre a janela avulsa.
async function ajustarBotao(config) {
  config ??= (await ler()).config;
  await chrome.action.setPopup({ popup: popupDoBotao(config) }).catch((e) => console.warn('[Grab Free Games] botão', e.message));
}
chrome.storage.onChanged.addListener((mudou, area) => {
  if (area === 'local' && mudou.config && Boolean(mudou.config.oldValue?.noBotao) !== Boolean(mudou.config.newValue?.noBotao)) void ajustarBotao(mudou.config.newValue ?? {});
});

let abrindo = null;
const abrirPainel = () => (abrindo ??= montarPainel().finally(() => { abrindo = null; }));
async function montarPainel() {
  // No modo do botão, o painel abre no ícone. Sem janela do Chrome em foco, ou em Chrome antigo, vai a janela avulsa.
  if ((await ler()).config.noBotao) {
    try {
      await chrome.action.openPopup();
      return;
    } catch (e) {
      console.warn('[Grab Free Games] menu do botão', e.message);
    }
  }
  const aberto = await painelAberto();
  if (aberto) {
    const j = await chrome.windows.get(aberto.windowId);
    await chrome.tabs.update(aberto.tabId, { active: true });
    await chrome.windows.update(j.id, { focused: true, ...(j.state === 'minimized' && { state: 'normal' }) });
    return;
  }
  const { janela } = await chrome.storage.local.get('janela');
  const atual = await chrome.windows.getLastFocused().catch(() => null);
  const altura = Math.min(820, Math.max(520, (atual?.height ?? 900) - 110));
  const padrao = { width: 440, height: altura, ...(atual?.width > 500 && { left: atual.left + atual.width - 468, top: atual.top + 84 }) };
  // Um lugar fora da tela, como o de um monitor desligado, faz o Chrome recusar.
  for (const lugar of [janela, padrao, { width: 440, height: 700 }]) {
    if (!lugar) continue;
    try {
      const j = await chrome.windows.create({ url: PAINEL, type: 'popup', focused: true, ...lugar });
      await chrome.storage.session.set({ janelaPainel: j.id });
      return;
    } catch (e) {
      console.warn('[Grab Free Games] janela', e.message);
    }
  }
}

// As configurações abrem numa aba do navegador, com espaço para ler tudo.
const CONFIGURACOES = chrome.runtime.getURL('config.html');
async function abrirConfiguracoes() {
  const [aberta] = await chrome.runtime.getContexts({ contextTypes: ['TAB'], documentUrls: [CONFIGURACOES] });
  const aba = aberta ? await chrome.tabs.update(aberta.tabId, { active: true }) : await chrome.tabs.create({ url: CONFIGURACOES, active: true });
  await chrome.windows.update(aba.windowId, { focused: true }).catch(() => {});
}

chrome.windows.onBoundsChanged.addListener(async (j) => {
  const { janelaPainel } = await chrome.storage.session.get('janelaPainel');
  if (j.id === janelaPainel && j.state === 'normal') await chrome.storage.local.set({ janela: { left: j.left, top: j.top, width: j.width, height: j.height } });
});
chrome.action.onClicked.addListener(() => void abrirPainel());

/* ---------- Eventos ---------- */

// Se o Chrome fechou no meio de um resgate, nada fica preso em "resgatando".
async function destravar() {
  await mudar((s) => {
    // Antes da 1.4 existia o itch.io, e a GOG vinha desligada sem a pessoa ter escolhido.
    const { itch, ...lojas } = s.config.lojas;
    if (itch !== undefined) Object.assign(lojas, { gog: true });
    const ofertas = Object.fromEntries(Object.entries(s.ofertas).filter(([, o]) => o.loja in lojas));
    const { itch: _, ...contas } = s.contas;
    const { itch: __, ...pulados } = s.pulados;
    for (const [id, o] of Object.entries(ofertas)) {
      if (o.estado === 'resgatando') ofertas[id] = { ...o, estado: 'atencao', motivo: 'tempo', etapa: null };
      if (o.motivo === 'sem-login') ofertas[id] = { ...o, estado: 'nova', motivo: null };
    }
    return { config: atualizarConfig({ ...s.config, lojas }), contas, pulados, ofertas, atual: null, buscando: false, rodada: null };
  });
}
const acordou = destravar();
void acordou.then(() => ajustarBotao());

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  const { reabrir = 0 } = await chrome.storage.local.get('reabrir');
  if (reason === 'install' || Date.now() - reabrir < 15e3) await abrirPainel();
});
chrome.runtime.onInstalled.addListener(() => acordou.then(() => chrome.storage.local.remove('precisaVer')).then(() => ajustarBotao()).then(() => rotina()));
chrome.runtime.onStartup.addListener(async () => {
  await acordou;
  await ajustarBotao();
  await agendarLembretes();
  const s = await ler();
  if (!s.proximaBusca || s.proximaBusca <= Date.now()) rotina();
  else await chrome.alarms.create('busca', { when: s.proximaBusca });
});
chrome.alarms.onAlarm.addListener(async (a) => {
  await acordou;
  if (a.name === 'busca') rotina();
  if (a.name === 'prazo') void emFila(avisarPrazo);
  if (a.name.startsWith('lembrete|')) void tocarLembrete(a.name.slice(9));
});

chrome.notifications.onClicked.addListener(async (id) => {
  chrome.notifications.clear(id);
  if (['novidades', 'resgatados', 'expirando'].includes(id) || id.startsWith('lembrete|')) await abrirPainel();
  if (id === 'atualizacao') await abrirVersao('baixar');
  if (id.startsWith('abrir|')) await abrir(id.slice(6));
  if (id.startsWith('ativar|')) await ativar(id.slice(7));
  if (id.startsWith('entrar|')) for (const loja of id.slice(7).split(',')) await entrar(loja);
});
chrome.notifications.onButtonClicked.addListener(async (id, botao) => {
  if (id !== 'atualizacao') return;
  chrome.notifications.clear(id);
  await abrirVersao(botao === 0 ? 'baixar' : 'pagina');
});
chrome.tabs.onUpdated.addListener((aba, { status }) => { if (status === 'complete') acordou.then(() => conferirEntrada(aba)); });

const ACOES = {
  buscar: () => void rotina(true),
  'abriu-painel': async () => { if (!(await atualizar())) await verificarContas(); },
  entrar: ({ loja }) => entrar(loja),
  resgatar: ({ id }) => void emFila(() => resgatarLista([id], true)),
  // Resgata só o que está selecionado agora. Quem libera os próximos é a autorização, à parte.
  async 'resgatar-selecionadas'() {
    const fila = paraResgatar(await ler());
    await mudar(() => ({ resumo: null, rodada: { ativa: true, manual: true, total: fila.length, feitos: 0, fila } }));
    void emFila(async () => resgatarLista(paraResgatar(await ler()), true));
  },
  async 'tentar-falhas'() {
    const { resumo, ofertas } = await ler();
    const ids = (resumo?.falhas ?? []).filter((id) => ofertas[id] && valeTentar(ofertas[id]));
    if (ids.length) void emFila(() => resgatarLista(ids, true));
  },
  'dispensar-resumo': () => mudar(() => ({ resumo: null })),
  'checar-atualizacao': () => checarAtualizacao(true),
  'dispensar-versao': ({ versao }) => mudar((s) => ({ atualizacao: { ...s.atualizacao, dispensada: String(versao) } })),
  // O resgate automático só liga por aqui, com a pessoa respondendo à pergunta.
  async autorizar({ valor }) {
    await mudar((s) => ({ config: { ...s.config, auto: Boolean(valor), autorizado: valor ? Date.now() : null } }));
    await registrar({ tipo: valor ? 'autorizado' : 'desautorizado', manual: true });
    if (valor) void emFila(resgatarAutomatico);
  },
  async comecar({ auto }) {
    await mudar((s) => ({ config: { ...s.config, iniciado: true } }));
    if (auto) await ACOES.autorizar({ valor: true });
  },
  lembrar,
  verificar: ({ loja }) => (loja === 'amazon' ? emFila(() => verificar(loja)) : loja ? verificar(loja) : verificarContas()),
  abrir: ({ id }) => abrir(id),
  async 'abrir-base'({ id }) {
    const app = Number((await ler()).ofertas[id]?.jogoBase?.app);
    if (app) await mostrarPagina(`https://store.steampowered.com/app/${app}/`);
  },
  configuracoes: () => abrirConfiguracoes(),
  visitar: ({ loja }) => VITRINE[loja] && mostrarPagina(VITRINE[loja]),
  painel: () => abrirPainel(),
  marcar: ({ ids, valor }) => mudar((s) => {
    const ofertas = { ...s.ofertas };
    for (const id of ids) if (ofertas[id]) ofertas[id] = { ...ofertas[id], marcada: Boolean(valor) };
    return { ofertas };
  }),
  descartar: ({ id, valor }) => marcar(id, { descartada: Boolean(valor) }),
  ativar: ({ id }) => ativar(id),
  'ja-ativei': ({ id }) => marcar(id, { codigo: null }),
  async 'ja-resgatei'({ id }) {
    const c = ativos.get(id);
    if (c) c.cancelado = true;
    await marcar(id, { estado: 'resgatada', motivo: null, quando: Date.now(), aba: null, etapa: null, por: 'manual', confirmacao: 'voce' });
    const o = (await ler()).ofertas[id];
    if (o) await registrar({ tipo: 'marcado', manual: true, loja: o.loja, titulo: o.titulo });
  },
  // Mudar uma opção só muda a opção: nada é resgatado sem o clique ou a próxima busca automática.
  async config({ mudanca: { auto: _, autorizado: __, ...mudanca } }) {
    await mudar((s) => ({ config: { ...s.config, ...mudanca, lojas: { ...s.config.lojas, ...mudanca.lojas }, autoLojas: { ...s.config.autoLojas, ...mudanca.autoLojas } } }));
    await agendar();
    if (mudanca.lojas?.amazon) void emFila(() => buscar(true));
  },
};

chrome.runtime.onMessage.addListener((m, remetente, responder) => {
  if (remetente.id !== chrome.runtime.id || !Object.hasOwn(ACOES, m?.acao)) return;
  acordou.then(() => ACOES[m.acao](m)).then(() => responder({ ok: true }), (e) => responder({ erro: e.message }));
  return true;
});
