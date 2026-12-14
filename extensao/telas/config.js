import { local, t } from '../idioma.js';
import { NOME_LOJA, PLATAFORMAS } from '../regras.js';
import { $, dataInteira, el, pedir, recado } from './base.js';

const SIMPLES = ['avisos', 'avisarNovas', 'avisarExpirando', 'avisarResgates', 'compacto', 'dlc', 'aceitarTermos'];

// Desligado só passa a ligado depois da resposta nesta caixa.
function pedirAutorizacao() {
  const d = $('#autorizar');
  return new Promise((responder) => {
    d.returnValue = '';
    d.onclose = () => responder(d.returnValue === 'sim');
    d.showModal();
  });
}

// O necessário para entender um problema. Ficam de fora os códigos da Amazon e os jogos que já são da pessoa.
function diagnostico(s) {
  const hora = (x) => (x ? new Date(x).toISOString() : null);
  const { janela: _, ...config } = s.config ?? {};
  return JSON.stringify({
    versao: chrome.runtime.getManifest().version,
    navegador: navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0],
    idioma: chrome.i18n.getUILanguage(),
    pais: s.pais?.codigo,
    agora: hora(Date.now()),
    config,
    contas: s.contas, contasErro: s.contasErro, erros: s.erros, pulados: s.pulados,
    ultimaBusca: hora(s.ultimaBusca), proximaBusca: hora(s.proximaBusca), renovouSteam: hora(s.renovouSteam),
    ofertas: Object.values(s.ofertas ?? {}).filter((o) => o.ativa && !['resgatada', 'ja-tinha'].includes(o.estado)).map((o) => ({ id: o.id, titulo: o.titulo, estado: o.estado, motivo: o.motivo, etapa: o.etapa, marcada: o.marcada, fim: hora(o.fim) })),
    atividades: (s.atividades ?? []).slice(0, 30).map((a) => ({ ...a, quando: hora(a.quando) })),
    paginas: s.diagnostico,
  }, null, 1);
}

export function prepararConfig() {
  const extras = { epic: '#extra-epic', steam: '#extra-steam' };
  $('#por-plataforma').replaceChildren(...PLATAFORMAS.map((loja) => {
    const extra = extras[loja] && $(extras[loja]);
    return el('div', { className: 'plataforma' },
      el('label', { className: 'chave' }, el('span', { textContent: NOME_LOJA[loja] }, el('small', { textContent: t('cfg.no-auto') })), el('input', { type: 'checkbox', name: `auto-${loja}`, role: 'switch', ariaLabel: t('cfg.no-auto-qual', NOME_LOJA[loja]) })),
      ...(extra ? [...extra.children] : []));
  }));
  for (const id of Object.values(extras)) $(id).remove();
  const f = $('#ajustes');
  f.onsubmit = (e) => e.preventDefault();
  f.onchange = async ({ target: campo }) => {
    const { name: nome } = campo;
    if (nome === 'auto') {
      if (!campo.checked) return pedir('autorizar', { valor: false });
      campo.checked = false;
      if (await pedirAutorizacao()) await pedir('autorizar', { valor: true });
      return;
    }
    const valor = campo.type === 'checkbox' ? campo.checked : ['tema', 'idioma'].includes(nome) ? campo.value : Number(campo.value);
    pedir('config', { mudanca: nome === 'outras' ? { lojas: { outras: valor } } : nome.startsWith('auto-') ? { autoLojas: { [nome.slice(5)]: valor } } : { [nome]: valor } });
  };
  $('#rever').onclick = async () => { if (await pedir('config', { mudanca: { iniciado: false } })) await pedir('painel'); };
  $('#diagnostico').onclick = async () => {
    const texto = diagnostico(await chrome.storage.local.get(null));
    await navigator.clipboard.writeText(texto).then(() => recado(t('cfg.copiado')), () => recado(t('cfg.sem-copia'), { erro: true }));
  };
  $('#versao').textContent = t('cfg.versao', chrome.runtime.getManifest().version);
}

export function desenharConfig(s, c) {
  const f = $('#ajustes').elements;
  for (const n of SIMPLES) f[n].checked = c[n];
  f.auto.checked = c.auto;
  f.outras.checked = c.lojas.outras;
  f.intervaloHoras.value = c.intervaloHoras;
  f.notaMinima.value = c.notaMinima;
  f.tema.value = c.tema;
  f.idioma.value = c.idioma;
  $('#pais').textContent = s.pais ? new Intl.DisplayNames(local, { type: 'region' }).of(s.pais.codigo) : t('cfg.pais-nenhum');
  for (const n of ['avisarNovas', 'avisarExpirando', 'avisarResgates']) f[n].disabled = !c.avisos;
  for (const l of PLATAFORMAS) {
    f[`auto-${l}`].checked = c.auto && c.lojas[l] && c.autoLojas[l] !== false;
    f[`auto-${l}`].disabled = !c.auto || !c.lojas[l];
  }
  $('#quando-autorizou').textContent = c.auto && c.autorizado ? t('cfg.autorizado', dataInteira(c.autorizado)) : t('cfg.desligado');
}
