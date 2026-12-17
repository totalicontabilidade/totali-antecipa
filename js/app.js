/* =====================================================================
   Totali Antecipa — interface (estado, telas, eventos)
   ===================================================================== */

const STORE_KEY = 'totaliAntecipa.v1';
const fmt = v => (v ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtR = v => 'R$ ' + fmt(v);
const fmtP = v => (v ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
const fmtCnpj = c => { c = String(c || '').replace(/\D/g, ''); return c.length === 14 ? c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : c; };
const fmtDate = d => d ? d.split('-').reverse().join('/') : '';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const $ = id => document.getElementById(id);

// ------------------------------------------------------------------ estado
let DB = carregar();
let RES = [];            // resultados calculados (uma entrada por nota com XML)
let CONF = [];           // linhas de conferência espelho x cálculo
let CONS = null;         // consolidado
let ST = { empresaId: DB.ui?.empresaId || '', comp: DB.ui?.comp || new Date().toISOString().slice(0, 7), view: 'apuracao' };

function carregar() {
  try { const d = JSON.parse(localStorage.getItem(STORE_KEY)); if (d && d.empresas) { d.params = d.params || {}; if (!d.params.v2) { d.params.fecoepBase = "auto"; d.params.tabelaSt = "alertar"; d.params.v2 = true; } return d; } } catch (e) { }
  return { empresas: [], regras: [], params: { ...MOTOR.PARAMS_PADRAO, backendUrl: '' }, apuracoes: {}, ui: {} };
}
function salvar() {
  DB.ui = { empresaId: ST.empresaId, comp: ST.comp };
  try { localStorage.setItem(STORE_KEY, JSON.stringify(DB)); }
  catch (e) { showToast('Espaço do navegador cheio — exporte e limpe apurações antigas.', 'error'); }
}
const empresaAtual = () => DB.empresas.find(e => e.id === ST.empresaId) || null;
const apurKey = () => (ST.empresaId || 'sem-empresa') + '|' + ST.comp;
function apur() { const k = apurKey(); if (!DB.apuracoes[k]) DB.apuracoes[k] = { espelho: null, xmls: {}, overrides: {} }; return DB.apuracoes[k]; }

// ------------------------------------------------------------------ UI básicos
function showToast(msg, tipo) { const t = $('toast'); t.textContent = msg; t.className = tipo || ''; t.style.display = 'block'; clearTimeout(t._t); t._t = setTimeout(() => t.style.display = 'none', 3800); }
function openModal(id) { $(id).classList.add('open'); }
function closeModal(id) { $(id).classList.remove('open'); }
function showView(v) {
  ST.view = v;
  document.querySelectorAll('.view').forEach(x => x.classList.toggle('on', x.id === 'view-' + v));
  document.querySelectorAll('.side button[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  if (v === 'mapa') renderMapa(); if (v === 'itens') renderItens(); if (v === 'conferir') renderConfronto(); if (v === 'empresas') renderEmpresas(); if (v === 'regras') renderRegras(); if (v === 'params') renderParams(); if (v === 'materiais') renderMateriais();
}
document.querySelectorAll('.side button[data-view]').forEach(b => b.onclick = () => showView(b.dataset.view));

// ------------------------------------------------------------------ cálculo geral
function recalcular() {
  const E = empresaAtual() || { ...MOTOR.EMPRESA_PADRAO, nome: '(sem empresa)' };
  const A = apur();
  const cad = { regras: DB.regras };
  RES = []; CONF = [];
  const espelhoMap = {}; (A.espelho?.linhas || []).forEach(l => espelhoMap[l.chave] = l);
  const chaves = new Set([...Object.keys(A.xmls), ...Object.keys(espelhoMap)]);
  const porChave = {};
  for (const ch of chaves) {
    const esp = espelhoMap[ch];
    let res = null, erro = null;
    if (A.xmls[ch]) {
      try { const nota = NFE.parse(A.xmls[ch], ch + '.xml'); res = MOTOR.calcularNota(nota, E, DB.params, cad, A.overrides); RES.push(res); }
      catch (e) { erro = e.message; }
    }
    const ic = ESPELHO.infoChave(ch) || {};
    const vCalc = res ? (res.ignorada ? 0 : res.totais.devido) : null;
    const vSefaz = esp && esp.vlIcmsCalc != null ? esp.vlIcmsCalc : null;
    const receitaId = res ? (res.naoAntecipada ? 'nao_antecipa' : Object.keys(res.totais.porReceita).join('+')) : '';
    const receitaNome = res ? (res.naoAntecipada ? 'não antecipada' : Object.values(res.totais.porReceita).map(x => x.nome).join(' + ')) : '';
    let status = res ? 'ok' : erro ? 'erro' : 'pendente';
    if (res && res.ignorada) status = ["difal_recolhido","gnre_recolhido","adiada","cancelada"].includes(res.situacao) ? res.situacao : "ignorada";
    const dif = (vCalc != null && vSefaz != null) ? MOTOR.r2(vCalc - vSefaz) : null;
    const linha = {
      chave: ch, nNF: res ? res.nota.nNF : (esp?.nNF || ic.nNF || ''), emitente: res ? res.nota.emit.nome : (esp ? (esp.emitenteNome || fmtCnpj(esp.emitente)) : fmtCnpj(ic.cnpj)),
      uf: res ? res.nota.emit.uf : ((esp && esp.ufEmit) || ic.uf || ''), dtEmi: res ? res.nota.dataEmissao : (esp?.dtEmissao || ''), vNF: res ? res.nota.tot.vNF : (esp?.vlTotal || 0),
      forma: esp?.forma || '', vSefaz, receita: receitaNome, receitaId, vCalc, fecoep: res && !res.ignorada ? res.totais.fecoep : 0, dif,
      status, erro, res, esp, noEspelho: !!esp, semXml: !A.xmls[ch] && !(A.overrides[ch] && A.overrides[ch].situacao === 'cancelada'),
    };
    CONF.push(linha); porChave[ch] = linha;
  }
  CONF.sort((a, b) => (a.dtEmi || '').localeCompare(b.dtEmi || '') || String(a.nNF).localeCompare(String(b.nNF), undefined, { numeric: true }));
  CONS = MOTOR.consolidar(RES);
  renderKpis(); renderNotas(); renderResumo(); if (ST.view === 'mapa') renderMapa(); if (ST.view === 'itens') renderItens();
  $('infoEspelho').textContent = A.espelho ? `${A.espelho.linhas.length} nota(s) no espelho` + (A.espelho.nDia ? ` · DIA ${A.espelho.nDia}` : '') + ((A.espelho.ignoradas || []).length ? ` · ${A.espelho.ignoradas.length} de Entrada ignorada(s)` : '') : 'nenhum espelho carregado';
  const pend = CONF.filter(l => l.semXml).length;
  $('infoXml').innerHTML = `${Object.keys(A.xmls).length} XML(s) carregado(s)` +
    (pend ? ` · <b class="clickable" id="lnkPendentes" title="ver só as notas que ainda estão sem XML">${pend} pendente(s)</b>` : '');
  if (pend) $('lnkPendentes').onclick = () => { showView('apuracao'); $('filtroNotasRec').value = '__semxml'; renderNotas(); $('tblNotas').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  $('btnBuscarOnline').disabled = !pend;
}

// ------------------------------------------------------------------ render: apuração
// Ajustes manuais feitos nesta apuração — usados no aviso "versão modificada" (tela, mapa e Excel)
function ajustesManuais() {
  const A = apur(), o = A.overrides || {};
  const r = { itensExcluidos: [], itensAjustados: [], notas: [], total: 0 };
  for (const k of Object.keys(o)) {
    const v = o[k] || {}; if (!Object.keys(v).filter(c => c !== 'obs').length) continue;   // só observação não é modificação
    const item = k.includes('#');
    const nNF = (CONF.find(l => l.chave === (item ? k.split('#')[0] : k)) || {}).nNF || '?';
    if (item) { const rot = nNF + '/item ' + k.split('#')[1]; if (v.ignorar) r.itensExcluidos.push(rot); else r.itensAjustados.push(rot); }
    else if (v.ignorar) r.notas.push('NF ' + nNF + ' removida');
    else if (v.situacao) r.notas.push('NF ' + nNF + ' (' + (v.situacao === 'difal_recolhido' ? 'DIFAL' : v.situacao === 'gnre_recolhido' ? 'GNRE' : v.situacao === 'cancelada' ? 'NF-e cancelada' : v.situacao) + ')');
    else if (v.receita) r.notas.push('NF ' + nNF + ' (receita trocada)');
  }
  r.total = r.itensExcluidos.length + r.itensAjustados.length + r.notas.length;
  return r;
}
function textoVersaoModificada() {
  const a = ajustesManuais(); if (!a.total) return '';
  const p = [];
  if (a.itensExcluidos.length) p.push(a.itensExcluidos.length + ' item(ns) EXCLUÍDO(S) (' + a.itensExcluidos.slice(0, 6).join(', ') + (a.itensExcluidos.length > 6 ? '…' : '') + ')');
  if (a.itensAjustados.length) p.push(a.itensAjustados.length + ' item(ns) ajustado(s)');
  if (a.notas.length) p.push(a.notas.length + ' nota(s): ' + a.notas.slice(0, 5).join(', ') + (a.notas.length > 5 ? '…' : ''));
  return p.join(' · ');
}
function renderAvisoModificada() {
  const el = $('avisoModificada'); if (!el) return;
  const txt = textoVersaoModificada();
  el.style.display = txt ? '' : 'none';
  if (txt) el.innerHTML = '<b>⚠ VERSÃO MODIFICADA</b> — esta apuração não é mais a calculada automaticamente: ' + esc(txt) + '. Veja e desfaça em <b>Itens</b> ou na coluna Receita das notas.';
}
// Régua de competências do ano: verde = apuração feita, âmbar = falta XML, cinza = sem apuração
const MESES_ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
let ANO_REGUA = null;
function estadoDaCompetencia(empresaId, comp) {
  const key = empresaId + '|' + comp;
  const A = (DB.apuracoes || {})[key];
  if (!A) return { estado: 'vazio' };
  const linhas = ((A.espelho || {}).linhas || []).length, xmls = Object.keys(A.xmls || {}).length;
  const mod = Object.values(A.overrides || {}).some(o => Object.keys(o || {}).filter(c => c !== 'obs').length);
  const obs = !!(A.obs || '').trim();
  // XMLs vêm da nuvem só quando o mês é aberto: até lá não dá para dizer se está completo
  const baixado = typeof FB === 'undefined' || !FB.ATIVO || !FB.xmlsBaixados ? true : FB.xmlsBaixados(key);
  if (!baixado && (linhas || mod || obs)) return { estado: 'aconferir', linhas, xmls, mod, obs };
  if (!linhas && !xmls) return { estado: 'vazio' };
  const semXml = ((A.espelho || {}).linhas || []).filter(l => !A.xmls[l.chave]).length;
  return { estado: semXml ? 'parcial' : 'ok', linhas, xmls, semXml, mod, obs };
}
function renderReguaMeses() {
  const el = $('rguaMeses'); if (!el) return;
  const E = empresaAtual();
  if (!E) { el.innerHTML = ''; return; }
  ANO_REGUA = parseInt((ST.comp || '').slice(0, 4), 10) || new Date().getFullYear();   // segue o ano da competência aberta
  el.innerHTML = MESES_ABREV.map((m, i) => {
    const comp = ANO_REGUA + '-' + String(i + 1).padStart(2, '0');
    const s = estadoDaCompetencia(E.id, comp);
    const sel = comp === ST.comp ? ' sel' : '';
    const tit = s.estado === 'vazio' ? 'sem apuração'
      : s.estado === 'aconferir' ? ('apuração salva na nuvem' + (s.linhas ? ', ' + s.linhas + ' nota(s) no espelho' : '') + ' — clique para abrir')
        : (s.xmls + ' XML(s)' + (s.semXml ? ', ' + s.semXml + ' nota(s) sem XML' : ', completa'));
    const extra = (s.mod ? ' · versão modificada' : '') + (s.obs ? ' · com observações' : '');
    return `<div class="mchip ${s.estado}${sel}${s.mod ? ' mod' : ''}" data-comp="${comp}" title="${esc(MESES_ABREV[i] + '/' + ANO_REGUA + ' — ' + tit + extra)}">${m}</div>`;
  }).join('');
  el.querySelectorAll('[data-comp]').forEach(c => c.onclick = () => { ST.comp = c.dataset.comp; $('inpComp').value = ST.comp; salvar(); recalcular(); });
}

// Observações da competência (texto livre do usuário) — vão para o Excel e para o Mapa impresso
function renderObs() {
  const A = apur(), el = $('obsApur'); if (!el) return;
  if (document.activeElement !== el) el.value = A.obs || '';
  $('obsStatus').textContent = (A.obs || '').trim() ? 'salva nesta apuração' : '';
}
if ($('obsApur')) {
  let tObs;
  $('obsApur').oninput = () => { clearTimeout(tObs); tObs = setTimeout(() => { const A = apur(); A.obs = $('obsApur').value; salvar(); $('obsStatus').textContent = (A.obs || '').trim() ? 'salva nesta apuração' : ''; }, 500); };
}
const DIFAL = () => (CONS && CONS.difal) || { valor: 0, base: 0, fecoep: 0, notas: 0, linhas: [] };
// O DIFAL só é oferecido no regime normal: no Simples a entrada para uso/consumo ou ativo
// também tem diferencial (LC 123/2006, art. 13, § 1º, XIII, "h"), mas o recolhimento segue
// outro caminho e o escritório apura à parte. Nunca é aplicado sozinho pelo sistema.
const E_NORMAL = () => { const E = empresaAtual(); return !!E && E.regime !== 'simples'; };
// BAHIA (módulo em validação — a Totali é especialista em Sergipe): a empresa tem UF; as receitas, o DIFAL e o mapa seguem a UF dela.
const ehBA = () => { const E = empresaAtual(); return !!E && E.uf === 'BA'; };
const E_DIFAL = () => ehBA() || E_NORMAL();   // na Bahia o DIFAL vale também para o Simples; em Sergipe só no regime normal
const receitasUF = () => { const ba = ehBA(); return TABELAS_SE.receitas.filter(r => r.soUf ? (ba && r.soUf === 'BA') : (!ba || r.id === 'nao_antecipa')); };
function renderAvisoBA() {
  const el = $('avisoBA'); if (!el) return;
  const ba = ehBA(); el.style.display = ba ? '' : 'none';
  if (ba) el.innerHTML = '<b>Empresa da Bahia — módulo em validação.</b> A Totali é <b>especialista em ICMS de Sergipe</b>. Na Bahia o sistema aplica a antecipação parcial (Lei 7.014/96, art. 12-A) sobre o valor da operação, sem MVA, com alíquota interna de ' + fmtP((DB.params && DB.params.aliqModalBA) || TABELAS_BA.aliquotaInternaModal) + ' e o ICMS destacado como crédito, como o escritório faz hoje na planilha. Não há mapa oficial da SEFAZ-BA: a exportação sai no padrão do mapa de Sergipe. O RICMS/BA foi conferido no texto oficial (Decreto 13.780/2012, até o Decreto 24.829/2026); a Lei 7.014/96 foi conferida no texto consolidado do Econet (art. 12-A, art. 15, I com 20,5%, art. 16-A e art. 23, III); o Anexo 1 (lista de ST), o FECEP por produto e os códigos do DAE ainda não, então <b>valide antes de recolher</b>.';
}
function renderKpis() {
  renderAvisoModificada(); renderObs(); renderReguaMeses(); renderAvisoBA();
  const E = empresaAtual();
  const difTot = CONF.filter(l => l.dif != null).reduce((s, l) => s + l.dif, 0);
  const sefazTot = CONF.filter(l => l.vSefaz != null).reduce((s, l) => s + l.vSefaz, 0);
  $('kpis').innerHTML = `
    <div class="kpi"><div class="k">ICMS antecipado</div><div class="v">${fmtR(CONS.devido)}</div><div class="s">${RES.filter(r => !r.ignorada && !r.naoAntecipada).length} nota(s) com imposto</div></div>
    <div class="kpi light"><div class="k">${E && E.uf === 'BA' ? 'FECEP' : 'FECOEP'}</div><div class="v">${fmtR(CONS.fecoep)}</div><div class="s">DAE à parte</div></div>
    <div class="kpi gold"><div class="k">Total DAE</div><div class="v">${fmtR(CONS.totalDae)}</div><div class="s">${E && E.uf === 'BA' ? 'Bahia · ' + (E.regime === 'simples' ? 'Simples Nacional' : 'Regime normal') + ' · módulo em validação' : E ? (E.regime === "simples" ? "Simples Nacional" : "Regime normal · " + E.perfil) + (E.regimeConfirmado ? "" : " (a confirmar)") + (E.regime !== "simples" ? (E.cestaOptante ? " · cesta básica: OPTANTE 3,6%/2,1%" : " · cesta básica: não optante (MVA 30%)") : "") : "selecione a empresa"}</div></div>
    <div class="kpi light"><div class="k">vs. SEFAZ (espelho)</div><div class="v ${Math.abs(difTot) > 0.05 ? (difTot > 0 ? 'neg' : 'pos') : ''}">${sefazTot ? (difTot >= 0 ? '+' : '') + fmtR(difTot) : '—'}</div><div class="s">${sefazTot ? 'SEFAZ calculou ' + fmtR(sefazTot) : 'sem espelho'}</div></div>
    ${DIFAL().valor > 0 ? `<div class="kpi light"><div class="k">${E && E.uf === 'BA' ? 'DIFAL (Bahia)' : 'DIFAL (Port. 367/2016)'}</div><div class="v">${fmtR(DIFAL().valor)}</div><div class="s">${DIFAL().notas} nota(s) · DAE próprio, fora do DIA${E && E.uf === 'BA' ? ' · código do DAE a confirmar' : DIFAL().ativo > 0 && DIFAL().usoConsumo > 0 ? ' · uso/consumo ' + fmtR(DIFAL().usoConsumo) + ' (DAE 0111) · ativo ' + fmtR(DIFAL().ativo) + ' (DAE 0110)' : DIFAL().ativo > 0 ? ' · ativo imobilizado (DAE 0110)' : ' · uso e consumo (DAE 0111)'}</div></div>
    <div class="kpi light"><div class="k">${E && E.uf === 'BA' ? 'FECEP do DIFAL' : 'Fundo do DIFAL (FECOEP)'}</div><div class="v">${fmtR(DIFAL().fecoep)}</div><div class="s">${DIFAL().fecoep > 0 ? (E && E.uf === 'BA' ? 'FECEP informado no item ou na regra' : 'sobre a base do DIFAL de uso e consumo · DAE 0150') : (E && E.uf === 'BA' ? 'Bahia: sem FECEP presumido (informe os pontos no item, se for o caso)' : 'só ativo imobilizado: sem adicional do Fundo (art. 616-C-B, II)')}</div></div>` : ''}`;
}

function badgeStatus(l) {
  if (l.status === 'pendente') return '<span class="badge b-warn">XML pendente</span>';
  if (l.status === 'erro') return '<span class="badge b-bad" title="' + esc(l.erro) + '">erro no XML</span>';
  if (l.status === "ignorada") return "<span class=\"badge b-muted\">ignorada</span>";
  if (l.status === "difal_recolhido") return "<span class=\"badge b-info\" title=\"fora da apuração: ICMS já recolhido como DIFAL\">já recolhida no DIFAL</span>";
  if (l.status === "gnre_recolhido") return "<span class=\"badge b-info\" title=\"fora da apuração: ICMS já recolhido anteriormente por GNRE\">já recolhida por GNRE</span>";
  if (l.status === "adiada") return "<span class=\"badge b-gold\" title=\"fora desta apuração: nota adiada para o mês seguinte (espelho do DIA)\">adiada p/ mês seguinte</span>";
  if (l.status === "cancelada") return "<span class=\"badge b-bad\" title=\"fora da apuração: NF-e cancelada pelo emitente — sem operação, não há o que antecipar\">nota cancelada</span>";
  const n = l.res.alertas.filter(a => a.nivel === 'alto').length, m = l.res.alertas.filter(a => a.nivel === 'medio').length;
  let b = l.res.naoAntecipada ? '<span class="badge b-muted">não antecipada</span>' : '<span class="badge b-ok">calculada</span>';
  if (n) b += ` <span class="badge b-bad" title="alertas altos">${n} ⚠</span>`; else if (m) b += ` <span class="badge b-warn" title="alertas">${m} ⚠</span>`;
  if (!l.noEspelho) b += ' <span class="badge b-info" title="XML carregado mas não consta no espelho">fora do espelho</span>';
  const dv = (apur().overrides[l.chave] || {}).devolucao;
  if (dv) b += ' <span class="badge b-gold" title="quantidades devolvidas abatidas da nota original">devolução' + (dv.nNF ? ' NF ' + esc(dv.nNF) : '') + '</span>';
  return b;
}

// Receitas que a nota gerou: uma nota pode ter mais de uma (o motor junta com "+")
const receitasDaNota = l => String(l.receitaId || '').split('+').filter(Boolean);
function renderNotas() {
  const f = ($('filtroNotas').value || '').toLowerCase(), soDif = $('chkSoDif').checked;
  const recF = $('filtroNotasRec').value;
  const tb = $('tblNotas').querySelector('tbody'); tb.innerHTML = '';
  // opções do filtro: só as receitas que aparecem nesta competência, com a contagem de notas
  const conta = {};
  for (const l of CONF) { if (!l.res) { conta.__semxml = (conta.__semxml || 0) + 1; continue; } for (const id of receitasDaNota(l)) conta[id] = (conta[id] || 0) + 1; }
  const nomeFiltro = id => id === '__semxml' ? '⏳ ainda sem XML' : MOTOR.receita(id).nome;
  // "ainda sem XML" vem sempre em primeiro, porque é o filtro de quem está fechando a competência
  const ids = Object.keys(conta).sort((a, b) => (b === '__semxml') - (a === '__semxml') || conta[b] - conta[a]);
  $('filtroNotasRec').innerHTML = '<option value="">todas as receitas</option>' +
    ids.map(id => `<option value="${id}" ${id === recF ? 'selected' : ''}>${esc(nomeFiltro(id))} (${conta[id]})</option>`).join('');
  let n = 0, somaCalc = 0;
  for (const l of CONF) {
    if (f && !(String(l.nNF).includes(f) || l.emitente.toLowerCase().includes(f) || l.chave.includes(f))) continue;
    if (soDif && !(l.dif != null && Math.abs(l.dif) > 0.05)) continue;
    if (recF && !(recF === '__semxml' ? !l.res : receitasDaNota(l).includes(recF))) continue;
    n++;
    // Com filtro de receita, soma só a parte daquela receita: a nota pode ter mais de uma,
    // e assim o valor bate com o Resumo por receita.
    const parte = recF && recF !== '__semxml' && l.res && !l.res.ignorada ? (l.res.totais.porReceita[recF] || {}).devido : l.vCalc;
    somaCalc += (parte || 0);
    const ovN = apur().overrides[l.chave] || {};
    const recSel = l.res ? `<select class="fi" style="padding:2px 4px;font-size:11px;max-width:150px" data-ov-nota="${l.chave}"><option value="">${esc(l.receita || "—")} (auto)</option><option value="__difal" ${ovN.situacao === "difal_recolhido" ? "selected" : ""}>Já recolhida no DIFAL (tirar da apuração)</option><option value="__gnre" ${ovN.situacao === "gnre_recolhido" ? "selected" : ""}>Já recolhida anteriormente por GNRE (tirar da apuração)</option><option value="__adiada" ${ovN.situacao === "adiada" ? "selected" : ""}>Adiada para o mês seguinte (tirar da apuração)</option><option value="__cancelada" ${ovN.situacao === "cancelada" ? "selected" : ""}>NF-e CANCELADA (tirar da apuração)</option>${E_DIFAL() ? `<option value="difal_uso" ${MOTOR.receita(ovN.receita || '').difal && ovN.finalidade === "usoConsumo" ? "selected" : ""}>Calcular como DIFAL — uso e consumo${ehBA() ? '' : ' (com Fundo)'}</option><option value="difal_ativo" ${MOTOR.receita(ovN.receita || '').difal && ovN.finalidade === "ativo" ? "selected" : ""}>Calcular como DIFAL — ativo imobilizado${ehBA() ? '' : ' (sem Fundo)'}</option>${MOTOR.receita(ovN.receita || '').difal && !ovN.finalidade ? '<option value="difal" selected>Calcular como DIFAL (finalidade pelo CFOP/item)</option>' : ""}` : ""}${receitasUF().filter(r => !r.manual).map(r => `<option value="${r.id}" ${apur().overrides[l.chave]?.receita === r.id ? 'selected' : ''}>${esc(r.nome)}</option>`).join('')}</select>` : '<span class="muted small">' + esc(l.forma || '') + '</span>';
    tb.insertAdjacentHTML('beforeend', `<tr>
      <td title="chave ${l.chave}"><b class="clickable" data-open="${l.chave}">${esc(l.nNF)}</b><div class="small muted">${fmtDate(l.dtEmi)}</div></td>
      <td><span title="${esc(l.emitente)}">${esc(l.emitente.length > 34 ? l.emitente.slice(0, 32) + "…" : l.emitente)}</span> <span class="badge b-muted">${esc(l.uf)}</span>${l.forma ? "<div class=\"small muted\" title=\"forma de recolhimento no espelho da SEFAZ\">SEFAZ: " + esc(l.forma.replace("COMPLEMENTACAO DE ALIQUOTA INTERESTADUAL", "complementação de alíquota").replace("ANTECIPAÇÃO TRIBUTÁRIA COM ENCERRAMENTO DE FASE", "antecip. com encerramento").replace("OPERAÇÃO NÃO ANTECIPADA", "não antecipada")) + "</div>" : ""}</td><td class="num">${fmt(l.vNF)}</td>
      <td>${recSel}</td>
      <td class="num"><b>${l.vCalc != null ? fmt(l.vCalc) : '—'}</b></td><td class="num">${l.res ? fmt(l.fecoep) : '—'}</td>
      <td class="num">${l.vSefaz != null ? fmt(l.vSefaz) : '—'}</td>
      <td class="num ${l.dif != null && Math.abs(l.dif) > 0.05 ? (l.dif > 0 ? 'neg' : 'pos') : ''}">${l.dif != null ? (l.dif > 0 ? '+' : '') + fmt(l.dif) : '—'}</td>
      <td>${badgeStatus(l)}</td>
      <td style="white-space:nowrap">${l.res ? `<button class="btn sm soft" data-open="${l.chave}">Detalhes</button> <button class="btn sm ghost" data-ign="${l.chave}" title="${l.res.ignorada ? 'voltar a considerar' : 'ignorar esta nota'}">${l.res.ignorada ? '↩' : '✕'}</button>` : `<button class="btn sm ghost" data-del="${l.chave}" title="remover do espelho">✕</button>`}</td>
    </tr>`);
  }
  const filtrando = !!(f || soDif || recF);
  if (!n) tb.innerHTML = `<tr><td colspan="10" class="empty">${filtrando ? 'Nenhuma nota nesta seleção.' : 'Nenhuma nota. Carregue o espelho do DIA e os XMLs.'}</td></tr>`;
  $('cntNotas').textContent = filtrando ? `${n} de ${CONF.length}` : CONF.length;
  $('cntNotas').title = filtrando ? `${n} nota(s) nesta seleção somando ${fmtR(somaCalc)} de ICMS calculado` : '';
  $('somaNotas').innerHTML = filtrando && n ? `soma da seleção: <b>${fmtR(somaCalc)}</b>` : '';
  tb.querySelectorAll('[data-open]').forEach(el => el.onclick = () => abrirNota(el.dataset.open));
  tb.querySelectorAll('[data-ov-nota]').forEach(el => el.onchange = () => { const o = apur().overrides; const k = el.dataset.ovNota; o[k] = { ...(o[k] || {}) }; delete o[k].receita; delete o[k].situacao; delete o[k].finalidade; if (el.value === "__difal") o[k].situacao = "difal_recolhido"; else if (el.value === "__gnre") o[k].situacao = "gnre_recolhido"; else if (el.value === "__adiada") o[k].situacao = "adiada"; else if (el.value === "__cancelada") o[k].situacao = "cancelada"; else if (el.value === "difal_uso") { o[k].receita = ehBA() ? "ba_difal" : "difal"; o[k].finalidade = "usoConsumo"; } else if (el.value === "difal_ativo") { o[k].receita = ehBA() ? "ba_difal" : "difal"; o[k].finalidade = "ativo"; } else if (el.value) o[k].receita = el.value; if (!Object.keys(o[k]).length) delete o[k]; salvar(); recalcular(); });
  tb.querySelectorAll('[data-ign]').forEach(el => el.onclick = () => { const o = apur().overrides; const k = el.dataset.ign; o[k] = { ...(o[k] || {}), ignorar: !(o[k] && o[k].ignorar) }; salvar(); recalcular(); });
  tb.querySelectorAll('[data-del]').forEach(el => el.onclick = () => { const A = apur(); if (A.espelho) A.espelho.linhas = A.espelho.linhas.filter(x => x.chave !== el.dataset.del); delete A.xmls[el.dataset.del]; salvar(); recalcular(); });
}

// ------------------------------------------------------------------ conferir mapa (confronto com o .xls do escritório)
let CONFRONTO = null;
// Quando a conferência conclui que quem errou foi o cálculo do sistema, o caminho é a Totali
// corrigir a regra e publicar uma versão nova — não o usuário ajustar a nota na mão.
const AVISO_TOTALI = '<div class="totali"><b>Isto é um erro do sistema.</b> Avise a Totali com o nome da empresa, a competência e o número da nota. Nós corrigimos a regra e publicamos a versão atualizada, e aí basta recarregar a página e conferir de novo.</div>';
// Dá ao navegador a chance de desenhar antes de um trabalho pesado. Em aba de fundo o
// requestAnimationFrame não dispara, então o timeout garante que a conferência siga assim mesmo.
const pintar = () => new Promise(r => {
  let feito = false; const ok = () => { if (!feito) { feito = true; r(); } };
  try { requestAnimationFrame(() => ok()); } catch (e) { }
  // O rAF não dispara em aba de fundo e o setTimeout chega a ser suspenso lá; a mensagem
  // do MessageChannel sempre volta, então a conferência anda mesmo fora da tela.
  try { const ch = new MessageChannel(); ch.port1.onmessage = ok; ch.port2.postMessage(0); } catch (e) { setTimeout(ok, 80); }
});
function carregandoConfronto(txt, feitas, total) {
  const pct = total ? Math.round(feitas / total * 100) : 0;
  $('confCab').innerHTML = `<div class="load"><div class="sp"></div><div class="txt">${esc(txt)}
      <span>${total ? feitas + ' de ' + total + ' nota(s) conferida(s)' : 'só um instante'}</span>
      ${total ? '<div class="barra"><i style="width:' + pct + '%"></i></div>' : ''}</div></div>`;
}
function ctxAuditoria() {
  const E = empresaAtual();
  return { CONF, RES, empresa: E, params: { ...MOTOR.PARAMS_PADRAO, ...DB.params }, cad: { regras: DB.regras || [] } };
}
function renderConfronto() {
  const card = $('confResultado'), tb = $('tblConf').querySelector('tbody');
  if (!CONFRONTO) { card.style.display = 'none'; return; }
  card.style.display = '';
  const soDif = $('chkConfSoDif').checked;
  const linhas = CONFRONTO.linhas.filter(l => !soDif || Math.abs(l.dif) > 0.05);
  tb.innerHTML = linhas.length ? linhas.map(l => {
    const cor = Math.abs(l.dif) <= 0.05 ? 'b-ok' : l.dif > 0 ? 'b-warn' : 'b-bad';
    const diag = l.achados.length ? l.achados.map(a => {
      const quem = a.quem === 'mapa' ? '<span class="badge b-warn">mapa</span>' : a.quem === 'sistema' ? '<span class="badge b-info">sistema</span>'
        : a.quem === 'parametro' ? '<span class="badge b-info">parâmetro</span>' : a.quem === 'ok' ? '<span class="badge b-ok">fecha</span>' : '<span class="badge b-muted">verificar</span>';
      const btn = a.acao ? ` <button class="btn sm soft" data-aplicar="${l.chave}|${a.acao.item}|${a.acao.campo}|${a.acao.valor}">aplicar</button>` : '';
      return `<div style="margin-bottom:6px">${quem} ${esc(a.texto)}${btn}<div class="small muted">${esc(a.base)}</div>${a.quem === 'sistema' ? AVISO_TOTALI : ''}</div>`;
    }).join('') : (Math.abs(l.dif) <= 0.05 ? '<span class="small muted">confere</span>' : '');
    return `<tr><td><b class="clickable" data-abrirconf="${l.chave}">${esc(l.nNF)}</b>${l.soNoMapa ? ' <span class="badge b-muted">só no mapa</span>' : ''}</td>
      <td class="small">${esc((l.emitente || '').slice(0, 24))}${l.uf ? ' <span class="badge b-muted">' + esc(l.uf) + '</span>' : ''}</td>
      <td class="num">${fmt(l.doMapa)}</td><td class="num">${fmt(l.doSistema)}</td>
      <td class="num"><span class="badge ${cor}">${l.dif > 0 ? '+' : ''}${fmt(l.dif)}</span></td>
      <td style="max-width:520px">${diag}</td></tr>`;
  }).join('') : '<tr><td colspan="6" class="empty">Nenhuma nota nesta seleção — tudo confere.</td></tr>';
  tb.querySelectorAll('[data-abrirconf]').forEach(el => el.onclick = () => el.dataset.abrirconf && abrirNota(el.dataset.abrirconf));
  tb.querySelectorAll('[data-aplicar]').forEach(el => el.onclick = async () => {
    const [chave, item, campo, valor] = el.dataset.aplicar.split('|');
    const o = apur().overrides, k = chave + '#' + item;
    o[k] = { ...(o[k] || {}), [campo]: parseFloat(valor) };
    salvar(); recalcular();
    const mapa = CONFRONTO.mapa;
    $('confResultado').style.display = 'none';
    carregandoConfronto('Refazendo a conferência…', 0, CONF.length); await pintar();
    CONFRONTO = await AUDITORIA.confrontar(mapa, ctxAuditoria(), (i, total, nNF) => carregandoConfronto('Conferindo a NF ' + nNF + '…', i, total));
    CONFRONTO.mapa = mapa;
    showToast('Ajuste aplicado no item ' + item + '.', 'success'); renderCabConfronto(mapa); renderConfronto();
  });
}
function renderCabConfronto(mapa) {
  const E = empresaAtual();
  const ieOk = !mapa.ie || !E || !E.ie || mapa.ie === String(E.ie).replace(/\D/g, '');
  const cnpjOk = !mapa.cnpj || !E || !E.cnpj || mapa.cnpj === String(E.cnpj).replace(/\D/g, '');
  const c = CONFRONTO;
  const doSistema = c.linhas.filter(l => l.achados.some(a => a.quem === 'sistema'));
  $('confCab').innerHTML = `<div class="grid g4">
      <div class="kpi light"><div class="k">Mapa (escritório)</div><div class="v">${fmtR(c.totalMapa)}</div><div class="s">${mapa.linhas.length} linha(s) · ${esc(mapa.comp || '')}</div></div>
      <div class="kpi light"><div class="k">Sistema</div><div class="v">${fmtR(c.totalSistema)}</div><div class="s">${CONF.length} nota(s)</div></div>
      <div class="kpi ${Math.abs(c.difTotal) <= 0.05 ? '' : 'gold'}"><div class="k">Diferença</div><div class="v">${c.difTotal > 0 ? '+' : ''}${fmtR(c.difTotal)}</div><div class="s">${c.conferem} conferem · ${c.divergem} divergem</div></div>
      <div class="kpi light"><div class="k">Total do mapa (declarado)</div><div class="v" style="font-size:16px">${fmtR(mapa.totais.recolher || mapa.totais.devido || 0)}</div><div class="s">soma das linhas: ${fmt(c.totalMapa)}</div></div>
    </div>
    ${!ieOk ? '<div class="alert alto" style="margin-top:10px"><b>Atenção:</b> a inscrição estadual do mapa (' + esc(mapa.ie) + ') é diferente da empresa aberta (' + esc(E.ie) + '). Confira se é o mapa certo.</div>' : ''}
    ${doSistema.length ? '<div class="alert baixo" style="margin-top:10px"><b>' + doSistema.length + ' nota(s) com erro do SISTEMA:</b> ' + esc(doSistema.map(l => 'NF ' + l.nNF).join(', ')) + '. Nessas o mapa está certo e o cálculo daqui está errado. Avise a Totali para corrigirmos a regra e publicarmos a versão atualizada.</div>' : ''}
    <div class="small muted" style="margin-top:8px">Contribuinte no mapa: <b>${esc(mapa.contribuinte || '—')}</b> · competência <b>${esc(mapa.comp || '—')}</b> · IE ${esc(mapa.ie || '—')} · CNPJ ${esc(fmtCnpj(mapa.cnpj) || '—')}
      ${cnpjOk ? '' : ' <span class="badge b-warn">CNPJ diferente do cadastro (' + esc(fmtCnpj(E.cnpj)) + ')</span>'}</div>`;
}
bindDrop('dropMapa', 'fileMapa', async files => {
  const f = files[0]; if (!f) return;
  const E = empresaAtual(); if (!E) return showToast('Selecione a empresa antes de conferir o mapa.', 'error');
  if (!RES.length) return showToast('Carregue os XMLs desta competência antes de conferir o mapa.', 'error');
  try {
    $('confResultado').style.display = 'none';
    carregandoConfronto('Lendo o arquivo do mapa…', 0, 0);
    await pintar();
    const mapa = AUDITORIA.lerMapa(await f.arrayBuffer());
    if (mapa.erro) { $('confCab').innerHTML = ''; return showToast(mapa.erro, 'error'); }
    carregandoConfronto('Conferindo nota a nota…', 0, CONF.length);
    await pintar();
    const t0 = Date.now();
    CONFRONTO = await AUDITORIA.confrontar(mapa, ctxAuditoria(), (i, total, nNF) => carregandoConfronto('Conferindo a NF ' + nNF + '…', i, total));
    CONFRONTO.mapa = mapa;
    renderCabConfronto(mapa); renderConfronto();
    showToast(`Mapa lido em ${((Date.now() - t0) / 1000).toFixed(1)}s: ${mapa.linhas.length} linha(s). ${CONFRONTO.divergem} nota(s) divergem.`, CONFRONTO.divergem ? '' : 'success');
  } catch (e) { console.error(e); $('confCab').innerHTML = ''; showToast('Não consegui ler o mapa: ' + e.message, 'error'); }
});
$('chkConfSoDif').onchange = renderConfronto;
$('btnConfLimpar').onclick = () => { CONFRONTO = null; $('confCab').innerHTML = ''; renderConfronto(); };
$('btnConfExport').onclick = () => {
  if (!CONFRONTO) return showToast('Traga o mapa primeiro.', 'error');
  const E = empresaAtual();
  const linhas = CONFRONTO.linhas.map(l => ({ NF: l.nNF, EMITENTE: l.emitente, UF: l.uf, MAPA: l.doMapa, SISTEMA: l.doSistema, DIFERENCA: l.dif,
    DIAGNOSTICO: l.achados.map(a => '[' + a.quem + '] ' + a.texto).join(' | '), BASE_LEGAL: l.achados.map(a => a.base).join(' | '),
    O_QUE_FAZER: l.achados.some(a => a.quem === 'sistema') ? 'ERRO DO SISTEMA — avisar a Totali para corrigir a regra e publicar a versão atualizada'
      : l.achados.some(a => a.quem === 'mapa') ? 'Diferença de critério do mapa — conferir com o responsável pelo mapa'
      : l.achados.some(a => a.quem === 'verificar') ? 'Verificar a nota' : '' }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(linhas);
  ws['!cols'] = [{ wch: 12 }, { wch: 28 }, { wch: 5 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 70 }, { wch: 90 }, { wch: 46 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Conferência');
  const nome = `Antecipa_CONFERENCIA_${(E.ie || E.cnpj || '').replace(/\D/g, '')}_${(ST.comp || '').replace('-', '')}.xlsx`;
  XLSX.writeFile(wb, nome); showToast('Conferência exportada: ' + nome, 'success');
};

// ------------------------------------------------------------------ itens da competência (ver, ajustar e exportar)
// Ordem em que as notas aparecem no espelho do DIA. É a ordem que o escritório segue no mapa,
// então as planilhas exportadas saem na mesma sequência; nota fora do espelho vai para o fim.
function ordemDoEspelho() {
  const pos = {}; ((apur().espelho || {}).linhas || []).forEach((l, i) => pos[l.chave] = i);
  return pos;
}
function resultadosNaOrdemDoEspelho() {
  const pos = ordemDoEspelho(), n = Object.keys(pos).length;
  return [...RES].map((r, i) => ({ r, i })).sort((a, b) => {
    const pa = pos[a.r.nota.chave] ?? (n + a.i), pb = pos[b.r.nota.chave] ?? (n + b.i);
    return pa - pb;
  }).map(x => x.r);
}
function itensDaCompetencia() {
  const out = [];
  for (const r of resultadosNaOrdemDoEspelho()) {
    if (!r || !r.nota) continue;
    for (const it of (r.itens || [])) out.push({ res: r, it, chave: r.nota.chave, nNF: r.nota.nNF, emitente: r.nota.emit.nome, uf: r.nota.emit.uf, k: r.nota.chave + '#' + it.item.nItem, ignorada: !!r.ignorada });
  }
  return out;
}
function renderItens() {
  const A = apur(), todos = itensDaCompetencia();
  const f = ($('filtroItens').value || '').toLowerCase().trim();
  const recF = $('filtroItensRec').value, soAlerta = $('chkItensAlerta').checked, soAjust = $('chkItensAjust').checked;
  const tb = $('tblItens').querySelector('tbody');
  // opções de receita do filtro (mantendo a escolha)
  const recs = [...new Set(todos.map(x => x.it.receita))];
  $('filtroItensRec').innerHTML = '<option value="">todas as receitas</option>' + recs.map(id => `<option value="${id}" ${id === recF ? 'selected' : ''}>${esc(MOTOR.receita(id).nome)}</option>`).join('');
  const recOpts = id => receitasUF().filter(x => !x.difal || E_DIFAL()).map(x => `<option value="${x.id}" ${x.id === id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('');
  const linhas = todos.filter(x => {
    const i = x.it.item, ov = A.overrides[x.k] || {};
    if (recF && x.it.receita !== recF) return false;
    if (soAlerta && !(x.it.alertas || []).length) return false;
    if (soAjust && !Object.keys(ov).length) return false;
    if (f && !((i.xProd || '').toLowerCase().includes(f) || String(i.ncm).includes(f) || String(i.cfop).includes(f) || String(i.icms.cst || i.icms.csosn).includes(f) || String(x.nNF).includes(f) || (x.emitente || '').toLowerCase().includes(f))) return false;
    return true;
  });
  tb.innerHTML = linhas.length ? linhas.map(x => {
    const it = x.it, i = it.item, ov = A.overrides[x.k] || {}, ajust = Object.keys(ov).filter(c => c !== 'obs').length;
    const nv = (a) => a.some(y => y.nivel === 'alto') ? 'b-bad' : a.some(y => y.nivel === 'medio') ? 'b-warn' : 'b-info';
    const alt = (it.alertas || []).length ? ` <span class="badge ${nv(it.alertas)}" title="${esc(it.alertas.map(a => a.msg).join('\n'))}">!${it.alertas.length}</span>` : '';
    const num = (campo, val, auto, step) => `<td class="num"><input class="fi" type="number" step="${step || '0.01'}" style="padding:2px 4px;font-size:11px;width:74px;text-align:right" data-ovi="${x.k}" data-f="${campo}" value="${val ?? ''}" placeholder="${auto}"></td>`;
    return `<tr${x.ignorada ? ' style="opacity:.5"' : ''}${ajust ? ' class="tot"' : ''}>
      <td><b class="clickable" data-abrir="${x.chave}">${esc(x.nNF)}</b><div class="small muted">${esc((x.emitente || '').slice(0, 18))}</div></td>
      <td>${i.nItem}</td>
      <td><span title="${esc(i.xProd)}">${esc((i.xProd || '').slice(0, 34))}</span>${alt}${x.ignorada ? ' <span class="badge b-muted">fora</span>' : ''}<div class="small muted">${it.regra ? esc(String(it.regra.descricao).slice(0, 40)) : 'sem regra específica'}</div></td>
      <td class="mono">${esc(i.ncm)}</td><td>${esc(i.cfop)}</td><td>${esc(i.icms.cst || i.icms.csosn)}</td>
      <td class="num"><input class="fi" type="number" step="0.0001" min="0" style="padding:2px 4px;font-size:11px;width:70px;text-align:right${it.fatorQtd !== 1 ? ';border-color:var(--warn);background:#FDF3E0' : ''}" data-ovi="${x.k}" data-f="qtd" value="${ov.qtd ?? ''}" placeholder="${it.qtdNota}" title="Quantidade considerada. Em branco usa a da nota (${it.qtdNota} ${esc(i.uCom || 'un')}). Menor = devolução parcial, quebra ou recusa: todos os valores entram na proporção."></td>
      <td class="num">${fmt(it.F)}</td><td class="num">${fmt(it.P)}</td><td class="num">${fmtP(it.L)}</td><td class="num">${fmtP(it.M)}</td><td class="num">${fmtP(it.O)}</td>
      <td class="num">${fmt(it.Q)}</td><td class="num">${fmt(it.R)}</td><td class="num"><b>${fmt(it.S)}</b></td><td class="num">${fmt(it.fecoep)}</td>
      <td><select class="fi" style="padding:2px 4px;font-size:11px;max-width:130px" data-ovi="${x.k}" data-f="receita"><option value="">auto</option>${recOpts(ov.receita)}</select></td>
      <td><select class="fi" style="padding:2px 4px;font-size:11px" data-ovi="${x.k}" data-f="finalidade"><option value="">auto</option><option value="revenda" ${ov.finalidade === 'revenda' ? 'selected' : ''}>revenda</option><option value="usoConsumo" ${ov.finalidade === 'usoConsumo' ? 'selected' : ''}>uso/consumo</option><option value="ativo" ${ov.finalidade === 'ativo' ? 'selected' : ''}>ativo</option></select></td>
      ${num('mva', ov.mva, it.O)}${num('aliq', ov.aliq, it.M)}${num('aliqOrigem', ov.aliqOrigem, it.L)}${num('fecoep', ov.fecoep, it.fecoepPts, '0.5')}${num('pauta', ov.pauta, '—')}
      <td><input class="fi" style="padding:2px 4px;font-size:11px;min-width:150px" data-ovi="${x.k}" data-f="obs" value="${esc(ov.obs || '')}" placeholder="ex.: nota de devolução" title="${esc(ov.obs || '')}"></td>
      <td style="white-space:nowrap"><button class="btn sm ${ov.ignorar ? 'soft' : 'ghost'}" data-igni="${x.k}" title="${ov.ignorar ? 'voltar a considerar este item' : 'excluir este item da apuração'}">${ov.ignorar ? '↩' : '✕'}</button>${ajust ? ` <button class="btn sm ghost" data-limpai="${x.k}" title="voltar este item ao cálculo automático">⟲</button>` : ''}</td></tr>`;
  }).join('') : '<tr><td colspan="25" class="empty">Nenhum item. Carregue os XMLs na Apuração do mês.</td></tr>';
  const ajustados = todos.filter(x => Object.keys(A.overrides[x.k] || {}).filter(c => c !== 'obs').length).length;
  const excluidos = todos.filter(x => (A.overrides[x.k] || {}).ignorar).length;
  const comObs = todos.filter(x => (A.overrides[x.k] || {}).obs).length;
  $('cntItens').textContent = `${linhas.length} de ${todos.length} item(ns)` + (ajustados ? ` · ${ajustados} ajustado(s)` : '') + (excluidos ? ` · ${excluidos} excluído(s)` : '') + (comObs ? ` · ${comObs} com observação` : '');
  tb.querySelectorAll('[data-abrir]').forEach(el => el.onclick = () => abrirNota(el.dataset.abrir));
  tb.querySelectorAll('[data-limpai]').forEach(el => el.onclick = () => { delete apur().overrides[el.dataset.limpai]; salvar(); recalcular(); });
  tb.querySelectorAll('[data-igni]').forEach(el => el.onclick = () => {
    const o = apur().overrides, k = el.dataset.igni; o[k] = { ...(o[k] || {}) };
    if (o[k].ignorar) delete o[k].ignorar; else o[k].ignorar = true;
    const excluido = !!o[k].ignorar;
    if (!Object.keys(o[k]).length) delete o[k];
    salvar(); recalcular();
    showToast(excluido ? 'Item excluído da apuração — a versão passa a ser MODIFICADA (veja o aviso no topo).' : 'Item recolocado na apuração.', excluido ? '' : 'success');
  });
  tb.querySelectorAll('[data-ovi]').forEach(el => el.onchange = () => {
    const o = apur().overrides, k = el.dataset.ovi, f = el.dataset.f, v = el.value;
    o[k] = { ...(o[k] || {}) };
    if (v === '' || v == null) delete o[k][f];
    else o[k][f] = ['mva', 'aliq', 'aliqOrigem', 'fecoep', 'pauta', 'qtd'].includes(f) ? parseFloat(String(v).replace(',', '.')) : v;
    if (!Object.keys(o[k]).length) delete o[k];
    salvar(); recalcular();   // recalcula sempre: mesmo a obs precisa entrar no resultado que vai para o Excel
    if (f === 'obs') showToast('Observação salva neste item.', '');
  });
}
$('filtroItens').oninput = renderItens; $('filtroItensRec').onchange = renderItens;
$('chkItensAlerta').onchange = renderItens; $('chkItensAjust').onchange = renderItens;
$('btnVerItens').onclick = () => showView('itens');
$('btnItensLimpar').onclick = () => {
  const A = apur(), n = Object.keys(A.overrides || {}).filter(k => k.includes('#')).length;
  if (!n) return showToast('Nenhum ajuste de item nesta apuração.', '');
  if (!confirm(`Limpar os ajustes de ${n} item(ns) desta apuração? As marcações por nota (DIFAL, GNRE, adiada) não são afetadas.`)) return;
  for (const k of Object.keys(A.overrides)) if (k.includes('#')) delete A.overrides[k];
  salvar(); recalcular(); showToast(`${n} ajuste(s) de item removido(s).`, 'success');
};
$('btnExportItens').onclick = () => {
  const E = empresaAtual(); if (!E) return showToast('Selecione a empresa.', 'error');
  if (!RES.length) return showToast('Nada para exportar — carregue os XMLs.', 'error');
  const nome = EXPORTAR.gerarItens({ empresa: E, competencia: ST.comp, resultados: resultadosNaOrdemDoEspelho(), consolidado: CONS, params: { ...MOTOR.PARAMS_PADRAO, ...DB.params }, obs: (apur().obs || ""), versaoModificada: textoVersaoModificada() });
  showToast('Planilha de itens gerada: ' + nome, 'success');
};

function renderResumo() {
  const rows = Object.entries(CONS.porReceita);
  if (!rows.length) { $('resumoReceitas').innerHTML = '<div class="empty">Sem valores ainda.</div>'; return; }
  $('resumoReceitas').innerHTML = `<table class="tbl compact"><thead><tr><th>Receita</th><th>Código</th><th class="num">Notas</th><th class="num">Base de cálculo</th><th class="num">Débito</th><th class="num">Crédito</th><th class="num">Devido</th><th class="num">A recolher</th></tr></thead><tbody>
    ${rows.map(([id, v]) => `<tr><td>${esc(MOTOR.receita(id).titulo)}</td><td><span class="badge b-navy">${v.cod || '—'}</span></td><td class="num">${v.notas}</td><td class="num">${fmt(v.base)}</td><td class="num">${fmt(v.debito)}</td><td class="num">${fmt(v.credito)}</td><td class="num ${v.devido < 0 ? 'neg' : ''}">${fmt(v.devido)}</td><td class="num"><b>${fmt(v.recolher)}</b></td></tr>`).join('')}
    <tr><td>FECOEP / FUNPOBREZA</td><td><span class="badge b-gold">FECOEP</span></td><td class="num"></td><td class="num" colspan="4"></td><td class="num"><b>${fmt(CONS.fecoep)}</b></td></tr>
    <tr class="tot"><td colspan="7">TOTAL A RECOLHER (ICMS + FECOEP)</td><td class="num">${fmtR(CONS.totalDae)}</td></tr></tbody></table>`;
}

// ------------------------------------------------------------------ detalhe da nota
function abrirNota(chave) {
  const l = CONF.find(x => x.chave === chave); if (!l) return;
  // Nota do espelho sem XML: pergunta se quer importar manualmente pelo Portal Nacional
  if (!l.res) { if (l.semXml && typeof perguntarImportarManual === 'function') perguntarImportarManual(l); return; }
  const r = l.res, n = r.nota, A = apur();
  $('mnTitulo').textContent = `NF-e ${n.nNF} · ${n.emit.nome}`;
  $('mnSub').textContent = `${n.emit.uf} → ${n.dest.uf} · ${fmtCnpj(n.emit.cnpj)} · emitida ${fmtDate(n.dataEmissao)} · chave ${n.chave}` + (n.emit.crt === '1' ? ' · emitente do SIMPLES' : '');
  const alertasNota = r.alertas.filter(a => a.nivel !== 'baixo');
  const recOpts = id => receitasUF().filter(x => !x.difal || E_DIFAL()).map(x => `<option value="${x.id}" ${x.id === id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('');
  let html = `<div class="row" style="justify-content:space-between;margin-bottom:12px">
    <div class="stat"><span>Valor NF <b>${fmtR(n.tot.vNF)}</b></span><span>Produtos <b>${fmtR(n.tot.vProd)}</b></span><span>Desconto <b>${fmtR(n.tot.vDesc)}</b></span><span>IPI <b>${fmtR(n.tot.vIPI)}</b></span><span>Frete <b>${fmtR(n.tot.vFrete)}</b></span><span>ICMS destacado <b>${fmtR(n.tot.vICMS)}</b></span><span>ST <b>${fmtR(n.tot.vST)}</b></span>${l.esp && l.esp.forma ? `<span>SEFAZ: <b>${esc(l.esp.forma)}</b> = <b>${fmtR(l.esp.vlIcmsCalc)}</b></span>` : ''}</div>
    <div class="kpi" style="padding:10px 16px"><div class="k">Antecipado + FECOEP</div><div class="v" style="font-size:20px">${fmtR(r.totais.devido)} <span style="font-size:13px;opacity:.7">+ ${fmtR(r.totais.fecoep)}</span></div></div></div>`;
  // ---- Devolução ("Tem devolução?"): NF de devolução abatida da nota original, item a item ----
  const dv = (A.overrides[n.chave] || {}).devolucao || null;
  const qDevTot = dv ? r.itens.reduce((s, it) => s + (it.qtdDevolvida || 0), 0) : 0;
  html += `<div class="card" style="margin-bottom:12px;padding:10px 14px${dv ? ';border-color:var(--gold)' : ''}">
    <div class="row" style="justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
      <div class="row" style="gap:8px;align-items:center"><b>Tem devolução?</b> <select class="fi" id="devSel" style="width:auto;padding:4px 8px"><option value="nao" ${dv ? '' : 'selected'}>Não</option><option value="sim" ${dv ? 'selected' : ''}>Sim</option></select>
        <span class="small muted">Se sim, a quantidade devolvida de cada item é abatida da nota original e todos os valores do item entram na proporção.</span></div>
      ${dv ? `<div class="row" style="gap:6px"><button class="btn sm soft" id="devXml" title="Lê a NF-e de devolução e casa os itens com a nota original pelo código, pela descrição ou pelo NCM">⬆ XML da NF de devolução</button><button class="btn sm ghost" id="devTotal" title="Todos os itens devolvidos por inteiro">Devolução total</button><button class="btn sm ghost" id="devRemover">Remover devolução</button></div>` : ''}
    </div>
    ${dv ? `<div class="grid g3" style="gap:8px;margin-top:8px">
      <div class="field"><label class="fi-label">NF de devolução nº</label><input class="fi" id="devNNF" autocomplete="off" value="${esc(dv.nNF || '')}" placeholder="nº da NF-e de devolução"></div>
      <div class="field"><label class="fi-label">Chave de acesso (opcional)</label><input class="fi mono" id="devChave" autocomplete="off" value="${esc(dv.chave || '')}" placeholder="44 dígitos"></div>
      <div class="field"><label class="fi-label">Data (opcional)</label><input class="fi" type="date" id="devData" value="${esc(dv.data || '')}"></div></div>
      <div class="tblwrap" style="max-height:260px;margin-top:6px"><table class="tbl compact"><thead><tr><th>#</th><th>Produto</th><th class="num">Qtd na nota</th><th class="num">Qtd devolvida</th><th class="num">Fica</th><th class="num">Valor que fica</th></tr></thead><tbody>
      ${r.itens.map(it => `<tr><td>${it.item.nItem}</td><td>${esc(it.item.xProd)}</td><td class="num">${it.qtdNota} ${esc(it.item.uCom || '')}</td><td class="num"><input class="fi" type="number" min="0" max="${it.qtdNota}" step="0.0001" style="width:110px;padding:3px 6px;text-align:right" data-dev="${it.item.nItem}" value="${dv.itens && dv.itens[it.item.nItem] != null ? dv.itens[it.item.nItem] : ''}" placeholder="0"></td><td class="num">${it.qtdUsada}</td><td class="num">${fmt(it.F)}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="small muted" style="margin-top:6px">${dv.aviso ? '<span class="badge b-warn">' + esc(dv.aviso) + '</span> ' : ''}Abatido nesta nota: <b>${qDevTot}</b> unidade(s) devolvida(s). A NF de devolução sai na coluna B (Devolução/desfazimento) do mapa da SEFAZ.</div>` : ''}
  </div>`;
  if (alertasNota.length) html += `<div style="margin-bottom:12px">${alertasNota.map(a => `<div class="alert ${a.nivel}">Item ${a.nItem}: ${esc(a.msg)}</div>`).join('')}</div>`;
  html += `<div class="tblwrap" style="max-height:none"><table class="tbl compact"><thead><tr><th>#</th><th>Produto</th><th>NCM</th><th>CFOP</th><th>CST</th><th class="num">Valor</th><th class="num">IPI</th><th class="num">L orig.</th><th class="num">K</th><th class="num">MVA</th><th class="num">M int.</th><th class="num">P base</th><th class="num">Q déb.</th><th class="num">R créd.</th><th class="num">S antecip.</th><th class="num">FECOEP</th><th>Receita</th></tr></thead><tbody>`;
  for (const it of r.itens) {
    const i = it.item; const k = n.chave + '#' + i.nItem; const ov = A.overrides[k] || {};
    const alt = it.alertas.length ? `<span class="badge ${it.alertas.some(a => a.nivel === 'alto') ? 'b-bad' : it.alertas.some(a => a.nivel === 'medio') ? 'b-warn' : 'b-info'}" title="${esc(it.alertas.map(a => a.msg).join('\n'))}">${it.alertas.length} ⚠</span>` : '';
    html += `<tr class="clickable-row" data-item="${i.nItem}">
      <td>${i.nItem}</td><td><b class="clickable" data-memo="${i.nItem}">${esc(i.xProd)}</b> ${alt}<div class="small muted">${it.regra ? esc(it.regra.descricao) : 'sem regra específica'}</div></td>
      <td class="mono">${i.ncm}</td><td>${i.cfop}</td><td>${i.icms.cst || i.icms.csosn}</td><td class="num">${fmt(it.F)}</td><td class="num">${fmt(it.G)}</td><td class="num">${fmtP(it.L)}</td><td class="num">${fmt(it.K)}</td>
      <td class="num">${fmtP(it.O)}</td><td class="num">${fmtP(it.M)}</td><td class="num">${fmt(it.P)}</td><td class="num">${fmt(it.Q)}</td><td class="num">${fmt(it.R)}</td><td class="num"><b>${fmt(it.S)}</b></td><td class="num">${fmt(it.fecoep)}</td>
      <td><select class="fi" style="padding:2px 4px;font-size:11px" data-ov="${k}" data-f="receita"><option value="">auto</option>${recOpts(ov.receita)}</select></td></tr>
      <tr id="memo-${i.nItem}" style="display:none"><td colspan="17"><div class="grid g2" style="gap:12px">
        <div class="memo">${it.memoria.map((m, idx) => `<div class="p ${idx === it.memoria.length - 2 ? 'res' : ''}"><b>${esc(m.passo)}</b><span>${esc(m.txt)}</span></div>`).join('')}</div>
        <div><h3>Ajustes deste item</h3>
          <div class="grid g3" style="gap:8px">
            <div class="field"><label class="fi-label">Finalidade</label><select class="fi" data-ov="${k}" data-f="finalidade"><option value="">auto (CFOP)</option><option value="revenda" ${ov.finalidade === 'revenda' ? 'selected' : ''}>Revenda</option><option value="usoConsumo" ${ov.finalidade === 'usoConsumo' ? 'selected' : ''}>Uso/consumo</option><option value="ativo" ${ov.finalidade === 'ativo' ? 'selected' : ''}>Ativo imobilizado</option></select></div>
            <div class="field"><label class="fi-label">Quantidade</label><input class="fi" type="number" step="0.0001" min="0" data-ov="${k}" data-f="qtd" value="${ov.qtd ?? ''}" placeholder="nota ${it.qtdNota}" title="Devolução parcial, quebra ou recusa: informe a quantidade que ficou. Todos os valores entram na proporção."></div>
            <div class="field"><label class="fi-label">MVA (%)</label><input class="fi" type="number" step="0.01" data-ov="${k}" data-f="mva" value="${ov.mva ?? ''}" placeholder="auto ${it.O}"></div>
            <div class="field"><label class="fi-label">Alíq. interna (%)</label><input class="fi" type="number" step="0.01" data-ov="${k}" data-f="aliq" value="${ov.aliq ?? ''}" placeholder="auto ${it.M}"></div>
            <div class="field"><label class="fi-label">Alíq. origem (%)</label><input class="fi" type="number" step="0.01" data-ov="${k}" data-f="aliqOrigem" value="${ov.aliqOrigem ?? ''}" placeholder="auto ${it.L}"></div>
            <div class="field"><label class="fi-label">FECOEP (pts)</label><input class="fi" type="number" step="0.5" data-ov="${k}" data-f="fecoep" value="${ov.fecoep ?? ''}" placeholder="auto ${it.fecoepPts}"></div>
            <div class="field"><label class="fi-label">Pauta fiscal (R$ total)</label><input class="fi" type="number" step="0.01" data-ov="${k}" data-f="pauta" value="${ov.pauta ?? ''}" placeholder="—"></div>
          </div>
          ${it.sugestaoFinalidade && it.sugestaoFinalidade.finalidade !== "revenda" && !it.sugestaoFinalidade.aplicada ? `<div class="alert medio">Sugestão pelo CNAE: <b>${it.sugestaoFinalidade.finalidade === "ativo" ? "ATIVO IMOBILIZADO" : "USO/CONSUMO"}</b> (${esc(it.sugestaoFinalidade.motivo)}) <button class="btn sm" data-aplicafin="${k}" data-fin="${it.sugestaoFinalidade.finalidade}">Aplicar</button></div>` : ""}
          ${it.alertas.length ? it.alertas.map(a => `<div class="alert ${a.nivel}">${esc(a.msg)}</div>`).join('') : '<div class="small muted">Sem alertas neste item.</div>'}
          ${it.ncmInfo && it.ncmInfo.descricao ? `<div class="small" style="margin-top:8px"><b>NCM ${i.ncm}</b> — ${esc(it.ncmInfo.descricao)} ${it.ncmInfo.existe ? '<span class="badge b-ok">vigente</span>' : '<span class="badge b-warn">não consta na tabela NCM</span>'}</div>` : ''}
          ${it.stTab ? `<div class="small" style="margin-top:4px"><b>Planilha ST/SE:</b> ${esc(it.stTab.segmento)} · CEST ${esc(it.stTab.cest || '—')} · MVA ${it.stTab.mva}% · alíq. ${it.stTab.aliq_interna}% — ${esc(it.stTab.norma || '')} ${esc(it.stTab.dispositivo || '')}<div class="muted">${esc(it.stTab.trecho || '')}</div></div>` : ''}
          ${(it.beneficios || []).map(b => `<div class="small" style="margin-top:4px"><b>RICMS/SE Anexo ${esc(b.anexo)} (${esc(b.tipo)}):</b> ${esc(b.dispositivo || '')} — <span class="muted">${esc((b.trecho || '').slice(0, 220))}</span></div>`).join('')}
          <div class="small muted" style="margin-top:8px">Fundamento: ${esc(MOTOR.receita(it.receita).base || '—')}</div>
        </div></div></td></tr>`;
  }
  html += `</tbody></table></div>
    <h3 style="margin-top:16px">Linhas do mapa da SEFAZ geradas por esta nota</h3>
    <table class="tbl compact"><thead><tr><th>C Receita</th><th>D Fornecedor</th><th class="num">F Valor</th><th class="num">G IPI</th><th class="num">H Frete</th><th class="num">K Composto</th><th class="num">L</th><th class="num">M</th><th class="num">O MVA</th><th class="num">P Base</th><th class="num">Q Débito</th><th class="num">R Crédito</th><th class="num">S Recolher</th><th class="num">FECOEP</th><th>Itens</th></tr></thead><tbody>
    ${r.linhasMapa.map(g => `<tr><td><span class="badge b-navy">${g.cod || '—'}</span> ${esc(g.receitaNome)}</td><td>${esc(g.fornecedor)}</td><td class="num">${fmt(g.F)}</td><td class="num">${fmt(g.G)}</td><td class="num">${fmt(g.H)}</td><td class="num">${fmt(g.K)}</td><td class="num">${fmtP(g.L)}</td><td class="num">${fmtP(g.M)}</td><td class="num">${fmtP(g.O)}</td><td class="num">${fmt(g.P)}</td><td class="num">${fmt(g.Q)}</td><td class="num">${fmt(g.R)}</td><td class="num"><b>${fmt(g.S)}</b></td><td class="num">${fmt(g.fecoep)}</td><td class="small">${g.itens.join(', ')}</td></tr>`).join('') || '<tr><td colspan="15" class="empty">Nenhuma linha (operação não antecipada).</td></tr>'}
    </tbody></table>
    <div class="small muted" style="margin-top:10px">Clique no nome do produto para ver a memória de cálculo passo a passo e ajustar o item. Ajustes ficam salvos nesta apuração.</div>`;
  $('mnBody').innerHTML = html;
  // devolução: tudo fica em overrides[chave].devolucao = { nNF, chave, data, itens: { nItem: qtdDevolvida } }
  const salvaDev = fn => { const o = A.overrides; o[n.chave] = { ...(o[n.chave] || {}) }; fn(o[n.chave]); if (!Object.keys(o[n.chave]).length) delete o[n.chave]; salvar(); recalcular(); abrirNota(chave); };
  $('devSel').onchange = () => salvaDev(o => { if ($('devSel').value === 'sim') { if (!o.devolucao) o.devolucao = { nNF: '', chave: '', data: '', itens: {} }; } else delete o.devolucao; });
  if (dv) {
    $('devRemover').onclick = () => salvaDev(o => { delete o.devolucao; });
    $('devTotal').onclick = () => salvaDev(o => { o.devolucao.itens = {}; r.itens.forEach(it => o.devolucao.itens[it.item.nItem] = it.qtdNota); });
    ['devNNF', 'devChave', 'devData'].forEach(id => $(id).onchange = () => salvaDev(o => { o.devolucao.nNF = $('devNNF').value.trim(); o.devolucao.chave = $('devChave').value.replace(/\D/g, ''); o.devolucao.data = $('devData').value; }));
    $('mnBody').querySelectorAll('[data-dev]').forEach(el => el.onchange = () => salvaDev(o => { const v = parseFloat(String(el.value).replace(',', '.')); o.devolucao.itens = o.devolucao.itens || {}; if (!(v > 0)) delete o.devolucao.itens[el.dataset.dev]; else o.devolucao.itens[el.dataset.dev] = v; }));
    $('devXml').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.xml'; i.onchange = async () => { const f = i.files[0]; if (!f) return; try { const d = NFE.parse(await f.text(), f.name); aplicarXmlDevolucao(n, d); } catch (e) { showToast('Não consegui ler o XML: ' + e.message, 'error'); } }; i.click(); };
  }
  $("mnBody").querySelectorAll("[data-aplicafin]").forEach(b => b.onclick = () => { const o = A.overrides; const k = b.dataset.aplicafin; o[k] = { ...(o[k] || {}), finalidade: b.dataset.fin }; salvar(); recalcular(); abrirNota(chave); });
  $("mnBody").querySelectorAll("[data-memo]").forEach(el => el.onclick = () => { const tr = $('memo-' + el.dataset.memo); tr.style.display = tr.style.display === 'none' ? '' : 'none'; });
  $('mnBody').querySelectorAll('[data-ov]').forEach(el => el.onchange = () => {
    const o = A.overrides; const k = el.dataset.ov; o[k] = { ...(o[k] || {}) };
    const v = el.value; const f = el.dataset.f;
    if (v === '' || v == null) delete o[k][f]; else o[k][f] = el.type === 'number' ? parseFloat(v) : v;
    if (!Object.keys(o[k]).length) delete o[k];
    salvar(); recalcular(); abrirNota(chave);
  });
  openModal('modal-nota');
}

// Lê a NF-e de devolução e casa cada item dela com um item da nota original: pelo código do produto, pela
// descrição igual, pelo NCM (quando só há um item com aquele NCM) ou por palavras em comum na descrição.
// A quantidade devolvida vai para overrides[chave].devolucao.itens; o que não casar fica para digitar.
function aplicarXmlDevolucao(n, d) {
  const A = apur(); const o = A.overrides; o[n.chave] = { ...(o[n.chave] || {}) };
  const dev = o[n.chave].devolucao = { ...(o[n.chave].devolucao || {}), nNF: d.nNF, chave: d.chave, data: d.dataEmissao || '', itens: {} };
  const norm = s => String(s || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim();
  const avisos = [], semPar = [];
  if (d.refNFe && d.refNFe.length && !d.refNFe.includes(n.chave)) avisos.push('o XML referencia outra NF-e (nº ' + String(parseInt(d.refNFe[0].slice(25, 34), 10)) + '), não esta');
  else if (!d.refNFe || !d.refNFe.length) avisos.push('o XML não traz referência (refNFe) à nota original');
  if (d.emit && d.emit.cnpj && n.dest && n.dest.cnpj && d.emit.cnpj !== n.dest.cnpj) avisos.push('o emitente da devolução não é o destinatário da nota original');
  for (const di of d.itens) {
    const mesmoNcm = n.itens.filter(it => it.ncm === di.ncm);
    const alvo = n.itens.find(it => it.cProd && it.cProd === di.cProd)
      || mesmoNcm.find(it => norm(it.xProd) === norm(di.xProd))
      || (mesmoNcm.length === 1 ? mesmoNcm[0] : null)
      || mesmoNcm.find(it => { const a = norm(it.xProd).split(' '), b = norm(di.xProd).split(' '); return a.filter(w => w.length > 2 && b.includes(w)).length >= 2; });
    if (!alvo) { semPar.push(di.xProd); continue; }
    dev.itens[alvo.nItem] = Math.round(((dev.itens[alvo.nItem] || 0) + (di.qCom || 0)) * 10000) / 10000;
  }
  if (semPar.length) avisos.push(semPar.length + ' item(ns) do XML sem par na nota original — informe a quantidade à mão: ' + semPar.slice(0, 3).join('; '));
  if (avisos.length) dev.aviso = avisos.join(' · '); else delete dev.aviso;
  salvar(); recalcular(); abrirNota(n.chave);
  showToast('NF de devolução ' + d.nNF + ' lida: ' + Object.keys(dev.itens).length + ' item(ns) casado(s) com a nota original.', semPar.length ? '' : 'success');
}

// ------------------------------------------------------------------ mapa SEFAZ na tela
function renderMapa() {
  const E = empresaAtual() || { nome: '—', ie: '—', cnpj: '—' };
  const BA = ehBA();
  const ordem = BA ? ['ba_parcial', 'ba_total'] : ['cesta_opt36', 'cesta_opt21', 'difal', 'antecip_encer', 'importacoes', 'antecip_interest', 'simfaz', 'cesta_nao_opt', 'st_interna', 'antecip_interna', 'simples'];
  const comp = ST.comp ? ST.comp.split('-').reverse().join('/') : '';
  let h = `<div class="cab"><div>
      <div class="titulo">GOVERNO DE SERGIPE<br>SECRETARIA DE ESTADO DA FAZENDA</div>
      <div style="margin:6px 0">PORTARIA N.º 103/2006-SEFAZ · DE 26 DE JANEIRO DE 2006 · VERSÃO 5</div>
      ${BA ? '<div style="margin:6px 0;color:#900"><b>EMPRESA DA BAHIA.</b> A Bahia não tem mapa oficial: esta é a grade do mapa de Sergipe, usada pelo escritório para calcular a antecipação parcial (Lei 7.014/96, art. 12-A). A Totali é especialista em Sergipe: valide antes de recolher.</div>' : ''}
      <div class="titulo" style="margin:10px 0">ANEXO I — MAPA DE APURAÇÃO DO ICMS</div>
      <table class="resumo"><tr><td>MÊS DE REFERÊNCIA</td><td class="n"><b>${comp}</b></td></tr><tr><td>CONTRIBUINTE:</td><td class="n"><b>${esc(E.nome)}</b></td></tr><tr><td>INSCRIÇÃO ESTADUAL N.º:</td><td class="n">${esc(E.ie)}</td></tr><tr><td>CNPJ:</td><td class="n">${esc(fmtCnpj(E.cnpj))}</td></tr></table>
      <table class="resumo" style="margin-top:12px">
        <tr><td>Somatório das Bases de Cálculo</td><td class="n">${fmt(CONS.base)}</td></tr>
        <tr><td>Débito do Imposto</td><td class="n">${fmt(CONS.debito)}</td></tr>
        <tr><td>Crédito do Imposto referente as entradas</td><td class="n">${fmt(CONS.credito)}</td></tr>
        <tr><td>Imposto devido</td><td class="n">${fmt(MOTOR.r2(CONS.debito - CONS.credito))}</td></tr>
        <tr><td>Devolução de mercadoria / desfazimento</td><td class="n">0,00</td></tr>
        <tr><td><b>valor a recolher</b></td><td class="n"><b>${fmt(CONS.devido)}</b></td></tr>
        <tr><td>${BA ? 'FECEP' : 'FECOEP'} (DAE à parte)</td><td class="n">${fmt(CONS.fecoep)}</td></tr></table>
    </div><div>
      <table class="resumo"><tr><td></td><td><b>Valor devido por Receita</b></td><td class="n"><b>Valor devido</b></td><td class="n"><b>Devolução</b></td><td class="n"><b>A recolher</b></td></tr>
      ${ordem.map(id => { const R = MOTOR.receita(id), v = CONS.porReceita[id]; return `<tr><td>${R.cod}</td><td>${esc(R.nome)}</td><td class="n">${fmt(v ? v.devido : 0)}</td><td class="n">0,00</td><td class="n" style="${v && v.recolher > 0 ? 'background:#FFF2CC;font-weight:700' : ''}">${fmt(v ? v.recolher : 0)}</td></tr>`; }).join('')}
      </table>${CONS.devido === 0 && CONS.debito > 0 ? '<div style="margin-top:8px;color:#900"><b>NÃO TEM VALOR A RECOLHER, POIS O SALDO CREDOR FOI MAIOR QUE O DEVEDOR</b></div>' : ''}
    </div></div>
    <div style="overflow:auto;margin-top:16px"><table class="grade">
      <tr class="letra">${'ABCDEFGHIJKLMNOPQRST'.split('').map(l => `<th>${l}</th>`).join('')}</tr>
      <tr><th>NOTA FISCAL DE ENTRADA</th><th>Devolução/ desfazimento</th><th>Receita a ser antecipada</th><th>IDENTIFICAÇÃO DO FORNECEDOR</th><th>Quant.</th><th>Valor da Nota Fiscal/ Base de cálculo</th><th>IPI</th><th>Frete</th><th>Seguro</th><th>OUTRAS DESPESAS</th><th>Preço Composto</th><th>Alíquota de origem</th><th>Carga tributária de destino</th><th>Valor da pauta</th><th>Margem de Agreg. MVA</th><th>Base de Cálculo</th><th>Débito do Imposto</th><th>Crédito da NF de origem</th><th>ICMS a ser recolhido</th><th>ICMS a ser devolvido</th></tr>
      <tr class="tot"><td colspan="15" style="text-align:right">TOTAIS</td><td class="n">${fmt(CONS.base)}</td><td class="n">${fmt(CONS.debito)}</td><td class="n">${fmt(CONS.credito)}</td><td class="n">${fmt(MOTOR.r2(CONS.debito - CONS.credito))}</td><td class="n">0,00</td></tr>`;
  let linhas = 0;
  for (const r of RES) { if (r.ignorada) continue; for (const g of r.linhasMapa) { linhas++; const acr = MOTOR.receita(g.receita).acrescimos; h += `<tr><td>${esc(g.nNF)}</td><td>${g.devNF ? 'NF ' + esc(g.devNF) : ''}</td><td>${esc(g.receitaNome)}</td><td>${esc(g.fornecedor)}</td><td class="n">1</td><td class="n">${fmt(g.F)}</td><td class="n">${acr ? fmt(g.G) : ''}</td><td class="n">${acr ? fmt(g.H) : ''}</td><td class="n">${acr ? fmt(g.I) : ''}</td><td class="n">${acr ? fmt(g.J) : ''}</td><td class="n">${fmt(g.K)}</td><td class="n">${fmtP(g.L)}</td><td class="n">${fmtP(g.M)}</td><td class="n">${g.N ? fmt(g.N) : ''}</td><td class="n">${g.O ? fmtP(g.O) : ''}</td><td class="n">${fmt(g.P)}</td><td class="n">${fmt(g.Q)}</td><td class="n">${fmt(g.R)}</td><td class="n"><b>${fmt(g.S)}</b></td><td class="n">0,00</td></tr>`; } }
  if (!linhas) h += '<tr><td colspan="20" style="text-align:center;color:#888;padding:20px">Sem linhas — carregue XMLs na apuração.</td></tr>';
  h += '</table></div>';
  $('mapaSefaz').innerHTML = h;
}

// ------------------------------------------------------------------ empresas
function renderEmpresasSelect() {
  const s = $('selEmpresa');
  s.innerHTML = '<option value="">— selecione a empresa —</option>' + DB.empresas.map(e => `<option value="${e.id}" ${e.id === ST.empresaId ? 'selected' : ''}>${esc(e.nome)} (${e.uf === 'BA' ? 'BA · ' : ''}${e.regime === 'simples' ? 'SN' : e.perfil})</option>`).join('');
}
function renderEmpresas() {
  const tb = $('tblEmpresas').querySelector('tbody');
  tb.innerHTML = DB.empresas.map(e => `<tr><td><b>${esc(e.nome)}</b>${e.uf === 'BA' ? ' <span class="badge b-info" title="empresa da Bahia — módulo em validação">BA</span>' : ''}${e.obs ? '<div class="small muted">' + esc(e.obs) + '</div>' : ''}</td><td class="mono">${fmtCnpj(e.cnpj)}</td><td class="mono">${esc(e.ie)}</td><td>${e.regime === "simples" ? "<span class=\"badge b-gold\">Simples Nacional</span>" : "<span class=\"badge b-navy\">Regime normal</span>"}<div class="small muted">${e.regimeConfirmado ? "confirmado" : "sugerido"}${esc(regimeFonteTxt(e))}</div></td><td>${esc(e.perfil)}</td><td>${e.cestaOptante ? "optante 3,6%/2,1%" : "—"}${e.varejoMva40 ? ' <span class="badge b-gold" title="RICMS/SE art. 784, § 3º — antecipação com encerramento e MVA 40% em qualquer mercadoria">MVA 40% (art. 784, § 3º)</span>' : ''}<div class="small muted">${(e.cnaes || []).length ? esc(String(e.cnaes[0].codigo || e.cnaes[0])) + " (+" + (e.cnaes.length - 1) + " CNAE)" : "sem CNAE"}</div></td><td style="white-space:nowrap"><button class="btn sm soft" data-ed="${e.id}">Editar</button> <button class="btn sm danger" data-rm="${e.id}">Excluir</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Nenhuma empresa. Cadastre ou carregue um espelho do DIA (a IE e o nome vêm de lá).</td></tr>';
  tb.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => editarEmpresa(b.dataset.ed));
  tb.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { if (confirm('Excluir a empresa? As apurações dela ficam guardadas até você limpar.')) { DB.empresas = DB.empresas.filter(x => x.id !== b.dataset.rm); if (ST.empresaId === b.dataset.rm) ST.empresaId = ''; salvar(); renderEmpresasSelect(); renderEmpresas(); recalcular(); } });
}
var editarEmpresa = function (id) {
  const e = DB.empresas.find(x => x.id === id) || { id: '', nome: '', cnpj: '', ie: '', regime: 'normal', perfil: 'apto', cestaOptante: false, varejoMva40: false, obs: '' };
  $("eRegimeInfo").style.display = "none"; delete $("eObs").dataset.regimeFonte; $("eId").value = e.id; $("eNome").value = e.nome; $('eCnpj').value = fmtCnpj(e.cnpj); $('eIe').value = e.ie; $('eRegime').value = e.regime; $('ePerfil').value = e.perfil; $('eCesta').checked = !!e.cestaOptante; $('eVarejo40').checked = !!e.varejoMva40; $('eObs').value = e.obs || ''; $('eUf').value = e.uf || 'SE'; $('eReducao').checked = !!e.reducaoMeEpp; ajustaCamposUF();
  openModal('modal-empresa');
}
// Perfil na SEFAZ, cesta básica optante e MVA de 40% são regras de Sergipe: somem quando a UF é BA
function ajustaCamposUF() {
  const ba = $('eUf').value === 'BA';
  ['fPerfil', 'fCesta', 'fVarejo40'].forEach(id => { const el = $(id); if (el) el.style.display = ba ? 'none' : ''; });
  const fr = $('fReducao'); if (fr) fr.style.display = ba ? '' : 'none';
  const av = $('eUfAviso'); if (av) av.style.display = ba ? '' : 'none';
}
$('eUf').onchange = ajustaCamposUF;
$('btnNovaEmpresa').onclick = () => editarEmpresa('');
$('btnSalvarEmpresa').onclick = () => {
  const e = { id: $('eId').value || uid(), nome: $('eNome').value.trim(), cnpj: $('eCnpj').value.replace(/\D/g, ''), ie: $('eIe').value.replace(/\D/g, ''), regime: $('eRegime').value, perfil: $('ePerfil').value, cestaOptante: $('eCesta').checked, varejoMva40: $('eVarejo40').checked, uf: $('eUf').value || 'SE', reducaoMeEpp: $('eUf').value === 'BA' && $('eReducao').checked, obs: $('eObs').value.trim(), regimeConfirmado: true, regimeFonte: $("eObs").dataset.regimeFonte || "informado manualmente", cestaConfirmada: true, cnaes: (DB.empresas.find(x => x.id === $("eId").value) || {}).cnaes || window._cnaesConsulta || [] };
  if (!e.nome) return showToast('Informe a razão social.', 'error');
  const i = DB.empresas.findIndex(x => x.id === e.id); if (i >= 0) DB.empresas[i] = e; else DB.empresas.push(e);
  ST.empresaId = e.id; salvar(); closeModal("modal-empresa"); renderEmpresasSelect(); renderEmpresas(); recalcular(); if (typeof checarSefaz === "function") checarSefaz(); showToast('Empresa salva.', 'success');
};
$('selEmpresa').onchange = () => { ST.empresaId = $('selEmpresa').value; salvar(); recalcular(); renderReguaMeses(); };
$('inpComp').onchange = () => { ST.comp = $('inpComp').value; salvar(); recalcular(); };
// Empresa criada a partir do espelho: abre o cadastro já preenchido com o que o espelho trouxe (nome, IE, regime sugerido)
function abrirEmpresaNova(id) {
  editarEmpresa(id);
  const info = $('eRegimeInfo'); if (!info) return;
  const E = DB.empresas.find(x => x.id === id) || {};
  info.style.display = '';
  info.innerHTML = '<b>Empresa nova, criada a partir do espelho do DIA.</b> Complete o <b>CNPJ</b> (ou arraste um XML no Passo 2, que ele vem da nota), confira o <b>regime</b>' + (E.regimeFonte ? ' (sugerido: ' + esc(E.regime === 'simples' ? 'Simples Nacional' : 'normal') + ' — ' + esc(E.regimeFonte) + ')' : '') + ', o perfil e a cesta básica, e clique em Salvar.';
}
// Entradas sem ICMS destacado (CST 40/41/50/51): pergunta o critério — alíquota cheia (art. 788) ou só a diferença (crédito presumido, prática do mapa)
function perguntarIsentoOrigem() {
  const A = apur(); if (A.isentoPerguntado) return;
  const cand = [];
  for (const r of RES) {
    if (!r || !r.nota || r.ignorada || r.naoAntecipada) continue;
    const itens = (r.itens || []).filter(g => (g.alertas || []).some(a => a.isento));
    if (!itens.length) continue;
    const a0 = itens[0].alertas.find(x => x.isento);
    const cheia = itens.reduce((s, g) => s + (g.S || 0), 0);
    const cred = itens.reduce((s, g) => s + ((g.alertas.find(x => x.isento) || {}).credPresumido || 0), 0);
    cand.push({ nNF: r.nota.nNF, emitente: r.nota.emit.nome, uf: r.nota.emit.uf, cst: a0.cst, aliq: a0.aliqInter, n: itens.length, cheia, dif: Math.max(0, cheia - cred), ex: itens.slice(0, 2).map(g => (g.item.xProd || '').slice(0, 26)) });
  }
  if (!cand.length) return;
  const tCheia = cand.reduce((s, c) => s + c.cheia, 0), tDif = cand.reduce((s, c) => s + c.dif, 0);
  $('isSub').textContent = `${cand.length} nota(s) com item sem ICMS destacado — alíquota cheia ${fmtR(tCheia)} × só a diferença ${fmtR(tDif)}`;
  $('isLista').innerHTML = cand.map(c => `<tr><td><b>${esc(c.nNF)}</b></td><td>${esc((c.emitente || '').slice(0, 26))} <span class="badge b-muted">${esc(c.uf || '')}</span></td><td><span class="badge b-warn">CST ${esc(c.cst)}</span></td><td class="small">${c.n} item(ns)<div class="muted">${esc(c.ex.join(' · '))}</div></td><td class="num">${fmt(c.cheia)}</td><td class="num">${fmt(c.dif)}</td></tr>`).join('');
  const escolher = (ligar) => { A.isentoPerguntado = true; DB.params = { ...DB.params, creditoIsentoOrigem: ligar }; salvar(); closeModal('modal-isento'); recalcular(); if (ST.view === 'params') renderParams(); showToast(ligar ? 'Calculando só a diferença (crédito presumido) — prática do mapa. Muda em Parâmetros.' : 'Calculando pela alíquota interna cheia (art. 788 do RICMS/SE). Muda em Parâmetros.', 'success'); };
  $('btnIsCheia').onclick = () => escolher(false);
  $('btnIsDif').onclick = () => escolher(true);
  openModal('modal-isento');
}
// Empresa do regime normal: notas com indício forte de uso/consumo ou imobilizado (pelo CNAE) — pergunta se não é DIFAL
function perguntarDifal() {
  const E = empresaAtual(); if (!E || (E.regime === 'simples' && E.uf !== 'BA')) return;
  const A = apur(); A.difalPerguntado = A.difalPerguntado || [];
  const cand = [];
  for (const r of RES) {
    if (!r || !r.nota || r.ignorada || r.naoAntecipada) continue;
    const ch = r.nota.chave; if (A.difalPerguntado.includes(ch)) continue;
    const ov = A.overrides[ch] || {}; if (ov.situacao || ov.ignorar) continue;
    const itens = (r.itens || []).filter(g => g.sugestaoFinalidade && !g.sugestaoFinalidade.aplicada && g.sugestaoFinalidade.confianca === 'alta' && ['ativo', 'usoConsumo'].includes(g.sugestaoFinalidade.finalidade) && !(g.override && g.override.finalidade) && g.receita !== 'nao_antecipa');
    if (!itens.length) continue;
    cand.push({ chave: ch, nNF: r.nota.nNF, emitente: r.nota.emit.nome, uf: r.nota.emit.uf, valor: r.totais.devido, tipo: itens.some(g => g.sugestaoFinalidade.finalidade === 'ativo') ? 'ativo imobilizado' : 'uso/consumo', itens: itens.map(g => (g.item.xProd || '').slice(0, 40)), motivo: itens[0].sugestaoFinalidade.motivo, nItens: itens.length, total: (r.itens || []).length });
  }
  if (!cand.length) return;
  $('dfSub').textContent = `${cand.length} nota(s) com indício de uso/consumo ou imobilizado — se for isso, o caso é DIFAL, não antecipação`;
  $('dfLista').innerHTML = cand.map((c, i) => `<tr><td><input type="checkbox" data-i="${i}" checked></td><td><b>${esc(c.nNF)}</b></td><td>${esc((c.emitente || '').slice(0, 30))} <span class="badge b-muted">${esc(c.uf || '')}</span></td><td class="small"><b>${esc(c.tipo)}</b> · ${c.nItens} de ${c.total} item(ns)<div class="muted">${esc(c.itens.slice(0, 3).join(' · '))}${c.itens.length > 3 ? ' …' : ''}</div><div class="muted">${esc(c.motivo)}</div></td><td class="num">${fmt(c.valor)}</td></tr>`).join('');
  const caixas = () => [...$('dfLista').querySelectorAll('input[type=checkbox]')];
  $('btnDfNao').onclick = () => { cand.forEach(c => A.difalPerguntado.push(c.chave)); salvar(); closeModal('modal-difal'); setTimeout(perguntarIsentoOrigem, 400); };
  $('btnDfSim').onclick = () => {
    let n = 0;
    caixas().forEach(c => { const x = cand[+c.dataset.i]; A.difalPerguntado.push(x.chave); if (c.checked) { A.overrides[x.chave] = { ...(A.overrides[x.chave] || {}), situacao: 'difal_recolhido' }; n++; } });
    salvar(); closeModal('modal-difal'); recalcular();
    showToast(n ? `${n} nota(s) marcada(s) como DIFAL — fora desta apuração (volte pela coluna Receita, se precisar).` : 'Nenhuma nota alterada.', n ? 'success' : '');
    setTimeout(perguntarIsentoOrigem, 600);
  };
  openModal('modal-difal');
}

// ------------------------------------------------------------------ regras NCM
function mvaTxt(m) { if (m == null) return '—'; if (typeof m === 'number') return fmtP(m); return [4, 7, 12, 'interna'].map(k => m[k] != null ? fmtP(m[k]) : '·').join(' / '); }
function renderRegras() {
  const f = ($('filtroRegras').value || '').toLowerCase(), emb = $('chkEmbutidas').checked;
  const lista = [...DB.regras.map(r => ({ ...r, _user: true })), ...(emb ? TABELAS_SE.regrasNcm.map(r => ({ ...r, _user: false })) : [])];
  lista.sort((a, b) => (a.prioridade ?? 100) - (b.prioridade ?? 100) || String(a.ncm).localeCompare(String(b.ncm)));
  const tb = $('tblRegras').querySelector('tbody');
  tb.innerHTML = lista.filter(r => !f || [r.ncm, r.descricao, r.regime, r.fundamento, r.descPadrao].join(' ').toLowerCase().includes(f)).map(r => `<tr>
    <td>${r.prioridade ?? 100}</td><td class="mono"><b>${esc(r.ncm)}</b>${r.cest ? '<div class="small muted">CEST ' + esc(r.cest) + '</div>' : ''}</td><td class="small">${r.match === 'igual' ? 'igual' : 'inicia'}</td>
    <td>${r._user && r.uf === 'BA' ? '<span class="badge b-info">BA</span> ' : r._user && r.uf === '*' ? '<span class="badge b-info">SE + BA</span> ' : ''}${esc(r.descricao)}${r.descPadrao ? `<div class="small muted">produto ${r.descMatch === 'inicia' ? 'inicia com' : 'contém'} "${esc(r.descPadrao)}"</div>` : ''}${r.fundamento ? `<div class="small muted">${esc(r.fundamento)}</div>` : ''}</td>
    <td>${r.regime ? `<span class="badge ${r.regime === 'nao_antecipa' ? 'b-muted' : r.regime === 'cesta' ? 'b-gold' : 'b-info'}">${esc(r.regime)}</span>` : '<span class="small muted">geral</span>'}</td>
    <td class="small mono">${mvaTxt(r.mva)}</td><td>${r.aliq != null ? fmtP(r.aliq) : '<span class="muted">modal</span>'}</td><td>${r.fecoep != null ? r.fecoep + ' pt' : '<span class="muted">padrão</span>'}</td>
    <td>${r._user ? '<span class="badge b-ok">sua</span>' : '<span class="badge b-muted">RICMS/SE</span>'}${r.confirmar ? ' <span class="badge b-warn" title="confirmar no RICMS/SE">⚠</span>' : ''}</td>
    <td style="white-space:nowrap">${r._user ? `<button class="btn sm soft" data-ed="${r.id}">Editar</button> <button class="btn sm danger" data-rm="${r.id}">✕</button>` : `<button class="btn sm ghost" data-cp="${r.id}" title="copiar para editar com prioridade maior">Copiar</button>`}</td></tr>`).join('');
  tb.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => editarRegra(DB.regras.find(x => x.id === b.dataset.ed)));
  tb.querySelectorAll('[data-cp]').forEach(b => b.onclick = () => { const r = TABELAS_SE.regrasNcm.find(x => x.id === b.dataset.cp); editarRegra({ ...r, id: '', prioridade: Math.max(1, (r.prioridade ?? 100) - 5), confirmar: false }); });
  tb.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { DB.regras = DB.regras.filter(x => x.id !== b.dataset.rm); salvar(); renderRegras(); recalcular(); });
}
function editarRegra(r) {
  r = r || {};
  $('rId').value = r.id || ''; $('rUf').value = r.uf || 'SE'; $('rPrior').value = r.prioridade ?? 50; $('rNcm').value = r.ncm || ''; $('rMatch').value = r.match || 'inicia'; $('rDesc').value = r.descricao || '';
  $('rDescPadrao').value = r.descPadrao || ''; $('rDescMatch').value = r.descMatch || 'contem'; $('rRegime').value = r.regime || ''; $('rAliq').value = r.aliq ?? ''; $('rFecoep').value = r.fecoep ?? ''; $('rCest').value = r.cest || ''; $('rFund').value = r.fundamento || '';
  const m = r.mva; $('rMva4').value = m && typeof m === 'object' ? (m[4] ?? '') : ''; $('rMva7').value = m && typeof m === 'object' ? (m[7] ?? '') : (typeof m === 'number' ? m : ''); $('rMva12').value = m && typeof m === 'object' ? (m[12] ?? '') : ''; $('rMvaInt').value = m && typeof m === 'object' ? (m.interna ?? '') : ''; $('rMvaOrig').value = r.mvaOriginal ?? '';
  openModal('modal-regra');
}
$('btnNovaRegra').onclick = () => editarRegra(null);
$('btnSalvarRegra').onclick = () => {
  const n = v => v === '' ? null : parseFloat(v);
  const m4 = n($('rMva4').value), m7 = n($('rMva7').value), m12 = n($('rMva12').value), mi = n($('rMvaInt').value);
  let mva = null; const vals = [m4, m7, m12, mi].filter(x => x != null);
  if (vals.length === 1) mva = vals[0]; else if (vals.length > 1) { mva = {}; if (m4 != null) mva[4] = m4; if (m7 != null) mva[7] = m7; if (m12 != null) mva[12] = m12; if (mi != null) mva.interna = mi; }
  const r = { id: $('rId').value || uid(), uf: $('rUf').value || 'SE', prioridade: parseInt($('rPrior').value || '50', 10), ncm: $('rNcm').value.replace(/\D/g, ''), match: $('rMatch').value, descricao: $('rDesc').value.trim(), descPadrao: $('rDescPadrao').value.trim() || null, descMatch: $('rDescMatch').value, regime: $('rRegime').value || null, aliq: n($('rAliq').value), mva, mvaOriginal: n($('rMvaOrig').value), fecoep: n($('rFecoep').value), cest: $('rCest').value.replace(/\D/g, '') || null, fundamento: $('rFund').value.trim(), encerra: $('rRegime').value === 'antecip_encer' || $('rRegime').value === 'st_interna' };
  if (!r.ncm) return showToast('Informe o NCM.', 'error');
  if (!r.descricao) r.descricao = 'NCM ' + r.ncm;
  const i = DB.regras.findIndex(x => x.id === r.id); if (i >= 0) DB.regras[i] = r; else DB.regras.push(r);
  salvar(); closeModal('modal-regra'); renderRegras(); recalcular(); showToast('Regra salva.', 'success');
};
$('filtroRegras').oninput = renderRegras; $('chkEmbutidas').onchange = renderRegras;
$('testeNcm').oninput = () => { const v = $('testeNcm').value.replace(/\D/g, ''); const r = v.length >= 4 ? MOTOR.buscarRegra(v, '', DB.regras, (empresaAtual() || {}).uf) : null; $('testeNcmRes').innerHTML = v.length < 4 ? '' : r ? `→ <b>${esc(r.descricao)}</b> (MVA ${mvaTxt(r.mva)}, alíq. ${r.aliq ?? 'modal'}%)` : '→ sem regra específica (regra geral)'; };
$('btnExportRegras').onclick = () => {
  const rows = DB.regras.map(r => ({ PRIORIDADE: r.prioridade, NCM: r.ncm, MATCH: r.match, DESCRICAO: r.descricao, PADRAO_DESCRICAO: r.descPadrao || '', TIPO_MATCH_DESCRICAO: r.descMatch || '', REGIME: r.regime || '', MVA_4: typeof r.mva === 'object' && r.mva ? r.mva[4] ?? '' : '', MVA_7: typeof r.mva === 'object' && r.mva ? r.mva[7] ?? '' : (typeof r.mva === 'number' ? r.mva : ''), MVA_12: typeof r.mva === 'object' && r.mva ? r.mva[12] ?? '' : '', MVA_INTERNA: typeof r.mva === 'object' && r.mva ? r.mva.interna ?? '' : '', ALIQUOTA: r.aliq ?? '', FECOEP: r.fecoep ?? '', CEST: r.cest || '', FUNDAMENTO: r.fundamento || '' }));
  if (!rows.length) rows.push({ PRIORIDADE: 50, NCM: '02071400', MATCH: 'inicia', DESCRICAO: 'exemplo — frango', PADRAO_DESCRICAO: '', TIPO_MATCH_DESCRICAO: '', REGIME: 'antecip_encer', MVA_4: 43.57, MVA_7: 39.09, MVA_12: 31.61, MVA_INTERNA: 21.14, ALIQUOTA: 12, FECOEP: 0, CEST: '', FUNDAMENTO: 'RICMS/SE Anexo X item 10' });
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Regras'); XLSX.writeFile(wb, 'regras_ncm_SE.xlsx');
};
$('btnImportRegras').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.xlsx,.xls,.json'; i.onchange = async () => { const f = i.files[0]; if (!f) return; if (/\.json$/i.test(f.name)) { const d = JSON.parse(await f.text()); if (Array.isArray(d)) { d.forEach(r => { r.id = r.id || uid(); DB.regras.push(r); }); } } else { const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }); const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' }); let n = 0; for (const x of rows) { const g = k => { const key = Object.keys(x).find(kk => kk.trim().toUpperCase() === k); return key != null ? x[key] : ''; }; const ncm = String(g('NCM')).replace(/\D/g, ''); if (!ncm) continue; const num = v => v === '' || v == null ? null : parseFloat(String(v).replace(',', '.')); let mva = null; const m4 = num(g('MVA_4')), m7 = num(g('MVA_7')), m12 = num(g('MVA_12')), mi = num(g('MVA_INTERNA')), mf = num(g('MVA')); if (mf != null) mva = mf; else { const vs = [m4, m7, m12, mi].filter(v => v != null); if (vs.length === 1) mva = vs[0]; else if (vs.length) { mva = {}; if (m4 != null) mva[4] = m4; if (m7 != null) mva[7] = m7; if (m12 != null) mva[12] = m12; if (mi != null) mva.interna = mi; } } DB.regras.push({ id: uid(), prioridade: parseInt(g('PRIORIDADE') || '50', 10), ncm, match: String(g('MATCH') || (ncm.length === 8 ? 'igual' : 'inicia')).toLowerCase().includes('igual') ? 'igual' : 'inicia', descricao: String(g('DESCRICAO') || g('DESCRICAO_REGRA') || ('NCM ' + ncm)), descPadrao: String(g('PADRAO_DESCRICAO') || '') || null, descMatch: String(g('TIPO_MATCH_DESCRICAO') || '').toLowerCase().includes('inicia') ? 'inicia' : 'contem', regime: String(g('REGIME') || (mva != null ? 'antecip_encer' : '')) || null, mva, aliq: num(g('ALIQUOTA')), fecoep: num(g('FECOEP')), cest: String(g('CEST') || '').replace(/\D/g, '') || null, fundamento: String(g('FUNDAMENTO') || g('PROTOCOLO_ST') || ''), encerra: mva != null }); n++; } showToast(n + ' regra(s) importada(s).', 'success'); } salvar(); renderRegras(); recalcular(); }; i.click(); };

// ------------------------------------------------------------------ parâmetros
function renderParams() {
  const p = { ...MOTOR.PARAMS_PADRAO, ...DB.params };
  $('pAliq').value = p.aliqModal; $('pAliqBA').value = p.aliqModalBA ?? TABELAS_BA.aliquotaInternaModal; $('pMvaApto').value = p.mvaApto; $('pMvaInapto').value = p.mvaInapto; $('pCredSimples').checked = !!p.creditoEmitenteSimples; $('pReducaoAnexo2').checked = p.reducaoAnexo2 !== false; $('pCredIsento').checked = !!p.creditoIsentoOrigem; $("pCredModo").value = p.creditoModo || "mapa"; $("pAjustarMva").checked = p.ajustarMva !== false; $("pTabelaSt").value = p.tabelaSt || "alertar"; $("pFinalidadeCnae").value = p.finalidadeCnae || "sugerir";
  $('pFecoepAtivo').checked = !!p.fecoepAtivo; $('pFecoepPts').value = p.fecoepPadrao; $('pFecoepBase').value = p.fecoepBase || 'K'; $('pBackend').value = p.backendUrl || '';
}
$('btnSalvarParams').onclick = () => {
  DB.params = { ...DB.params, aliqModal: parseFloat($('pAliq').value) || 19, aliqModalBA: parseFloat($('pAliqBA').value) || 20.5, mvaApto: parseFloat($('pMvaApto').value) || 10, mvaInapto: parseFloat($('pMvaInapto').value) || 20, creditoEmitenteSimples: $('pCredSimples').checked, reducaoAnexo2: $('pReducaoAnexo2').checked, creditoIsentoOrigem: $('pCredIsento').checked, creditoModo: $("pCredModo").value, ajustarMva: $("pAjustarMva").checked, tabelaSt: $("pTabelaSt").value, finalidadeCnae: $("pFinalidadeCnae").value, fecoepAtivo: $('pFecoepAtivo').checked, fecoepPadrao: parseFloat($('pFecoepPts').value) || 0, fecoepBase: $('pFecoepBase').value, backendUrl: $('pBackend').value.trim().replace(/\/$/, '') };
  salvar(); recalcular(); showToast('Parâmetros salvos.', 'success');
};
$('btnBackup').onclick = () => { const b = new Blob([JSON.stringify(DB, null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'totali-antecipa-backup.json'; a.click(); };
$('btnRestore').onclick = () => $('fileRestore').click();
$('fileRestore').onchange = async () => { const f = $('fileRestore').files[0]; if (!f) return; try { const d = JSON.parse(await f.text()); if (!d.empresas) throw 0; DB = d; salvar(); location.reload(); } catch (e) { showToast('Arquivo inválido.', 'error'); } };

// ------------------------------------------------------------------ entrada: espelho e XML
function bindDrop(dropId, inputId, handler) {
  const d = $(dropId), i = $(inputId);
  d.onclick = () => i.click();
  d.ondragover = e => { e.preventDefault(); d.classList.add('over'); }; d.ondragleave = () => d.classList.remove('over');
  d.ondrop = e => { e.preventDefault(); d.classList.remove('over'); handler([...e.dataTransfer.files]); };
  i.onchange = () => { handler([...i.files]); i.value = ''; };
}
bindDrop('dropEspelho', 'fileEspelho', async files => {
  const f = files[0]; if (!f) return;
  try {
    // BAHIA: não há espelho do DIA. O relatório de NF-e destinadas (rpt_cons_dest.csv) faz o papel dele e traz as chaves para baixar os XMLs.
    if (/\.(csv|txt)$/i.test(f.name)) { const txt = await f.text(); if (ESPELHO.ehCsvDestinatario(txt)) return importarRelatorioDestinatario(ESPELHO.lerCsvDestinatario(txt)); }
    const esp = ESPELHO.lerPlanilha(await f.arrayBuffer());
    if (!esp.linhas.length) return showToast(esp.avisos.join(' '), 'error');
    // Empresa: casa pela IE do espelho ou cria
    let novaEmpresa = null;
    if (esp.ie) {
      let e = DB.empresas.find(x => x.ie === esp.ie);
      if (!e) { e = { id: uid(), nome: esp.contribuinte || 'Contribuinte ' + esp.ie, cnpj: '', ie: esp.ie, regime: 'normal', perfil: 'apto', cestaOptante: false, obs: 'criada a partir do espelho do DIA — confira regime e CNPJ' }; DB.empresas.push(e); novaEmpresa = e; }
      ST.empresaId = e.id;
    }
    const m = (esp.linhas[0].mesRef || '').match(/^(\d{1,2})\/(\d{4})$/); if (m) ST.comp = m[2] + '-' + m[1].padStart(2, '0');
    renderEmpresasSelect(); $('inpComp').value = ST.comp;
    const A = apur(); A.espelho = esp;
    const adiadas = esp.linhas.filter(l => l.adiadaFlag); for (const l of adiadas) { A.overrides[l.chave] = { ...(A.overrides[l.chave] || {}), situacao: "adiada" }; }
    if (adiadas.length) setTimeout(() => showToast("Espelho marca " + adiadas.length + " nota(s) como ADIADA (" + adiadas.map(l => l.nNF).join(", ") + ") — tiradas desta apuração; volte pela coluna Receita se quiser.", ""), 1200);
    salvar(); recalcular();
    if (typeof sugerirRegimePeloEspelho === "function") sugerirRegimePeloEspelho(esp);
    showToast(`Espelho carregado: ${esp.linhas.length} nota(s).`, 'success');
    // Empresa nova: abre o cadastro para completar CNPJ e conferir regime/perfil/cesta
    if (novaEmpresa) setTimeout(() => abrirEmpresaNova(novaEmpresa.id), 700);
    // A busca no Portal Nacional só roda quando o usuário clica em "Buscar pendentes" (não dispara sozinha)
    const faltam = CONF.filter(l => l.semXml).length;
    if (faltam) setTimeout(() => showToast(`${faltam} nota(s) do espelho sem XML — arraste os XMLs no Passo 2 ou clique em "Buscar pendentes no Portal Nacional".`, ''), 1800);
  } catch (e) { console.error(e); showToast('Não consegui ler o espelho: ' + e.message, 'error'); }
});
function importarRelatorioDestinatario(esp) {
  if (!esp.linhas.length) return showToast(esp.avisos.join(' ') || 'Nenhuma NF-e no relatório.', 'error');
  const nIgn = (esp.ignoradas || []).length, nInv = (esp.invalidas || []).length;
  const E = empresaAtual();
  if (!E) return showToast('Cadastre e selecione a empresa da Bahia antes de importar o relatório (Cadastros › Empresas, UF = BA).', 'error');
  if (E.uf !== 'BA') {
    if (!confirm('Este arquivo é o relatório de NF-e destinadas (formato usado na Bahia).\n\nMarcar "' + E.nome + '" como empresa da BAHIA (UF = BA)?\n\nA Totali é especialista em Sergipe: o módulo da Bahia está em validação.')) return;
    E.uf = 'BA';
  }
  const m = (esp.ref || '').match(/^(\d{1,2})\/(\d{4})$/); if (m) ST.comp = m[2] + '-' + m[1].padStart(2, '0');
  renderEmpresasSelect(); $('inpComp').value = ST.comp;
  const A = apur(); A.espelho = esp;
  let canc = 0;
  for (const l of esp.linhas) if (l.cancelada) { const o = A.overrides[l.chave] = { ...(A.overrides[l.chave] || {}) }; if (!o.situacao) { o.situacao = 'cancelada'; canc++; } }
  salvar(); recalcular();
  showToast('Relatório carregado: ' + esp.linhas.length + ' NF-e' + (canc ? ', ' + canc + ' cancelada(s) fora da apuração' : '') + ' · competência ' + (esp.ref || ST.comp) + (nIgn ? ' · ' + nIgn + ' de "Entrada" ignorada(s) (em geral devolução)' : '') + '.', 'success');
  if (nInv) setTimeout(() => showToast(nInv + ' linha(s) do relatório sem chave válida (NF ' + esp.invalidas.map(x => x.nNF).join(', ') + '): o Excel estraga a chave ao salvar o CSV. Arraste o XML dessa nota ou cole a chave certa no Passo 1.', 'error'), 1200);
  const faltam = CONF.filter(l => l.semXml).length;
  if (faltam) setTimeout(() => showToast(faltam + ' nota(s) sem XML — arraste os XMLs no Passo 2 ou use "Buscar pendentes no Portal Nacional" (a consulta sai como empresa da Bahia).', ''), 1800);
}
$('btnAddChaves').onclick = () => {
  const esp = ESPELHO.lerTexto($('txtChaves').value); if (!esp.linhas.length) return showToast('Nenhuma chave de 44 dígitos encontrada.', 'error');
  const A = apur(); if (!A.espelho) A.espelho = { contribuinte: '', ie: '', nDia: '', linhas: [], avisos: [] };
  let n = 0; for (const l of esp.linhas) if (!A.espelho.linhas.some(x => x.chave === l.chave)) { A.espelho.linhas.push(l); n++; }
  $('txtChaves').value = ''; salvar(); recalcular(); showToast(n + ' chave(s) adicionada(s).', 'success');
};
async function carregarXmls(files) {
  const A = apur(); let ok = 0, ign = 0, err = [], errDet = [], fora = [];
  const E = empresaAtual();
  // Com espelho carregado, só entram direto os XMLs cuja chave está no espelho; os demais passam pela confirmação
  const chavesEspelho = new Set(((A.espelho || {}).linhas || []).map(l => l.chave));
  const temEspelho = chavesEspelho.size > 0;
  const addXml = (txt, nome) => { try { const n = NFE.parse(txt, nome); if (n.mod !== "55") { ign++; errDet.push({ nNF: n.nNF, emitente: n.emit.nome, uf: n.emit.uf, chave: n.chave, motivo: "Não é NF-e modelo 55 (modelo " + n.mod + ") — ignorado" }); return; } if (E && !E.cnpj && n.dest.ie && n.dest.ie === E.ie) { E.cnpj = n.dest.cnpj; if (!E.nome || /^Contribuinte /.test(E.nome)) E.nome = n.dest.nome; renderEmpresasSelect(); } if (temEspelho && !chavesEspelho.has(n.chave) && !A.xmls[n.chave]) { fora.push({ chave: n.chave, nNF: n.nNF, emitente: n.emit.nome, uf: n.emit.uf, data: n.dataEmissao, valor: n.tot.vNF, txt }); return; } A.xmls[n.chave] = txt; ok++; } catch (e) { err.push(nome); errDet.push({ nNF: nome, emitente: "", chave: (String(nome).match(/d{44}/) || [""])[0], motivo: e.message }); } };
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      if (typeof JSZip === 'undefined') { showToast('ZIP não suportado sem internet (JSZip). Extraia os XML.', 'error'); continue; }
      const z = await JSZip.loadAsync(await f.arrayBuffer());
      for (const [nome, ent] of Object.entries(z.files)) if (/\.xml$/i.test(nome) && !ent.dir) addXml(await ent.async('string'), nome);
    } else addXml(await f.text(), f.name);
  }
  salvar(); recalcular(); if (typeof checarSefaz === "function") checarSefaz(); if (typeof identificarRegime === "function") identificarRegime(); if (typeof sugerirCestaPelosXmls === "function") sugerirCestaPelosXmls();
  if (ok && !fora.length) setTimeout(() => { perguntarDifal(); setTimeout(perguntarIsentoOrigem, 600); }, 900);
  showToast(`${ok} XML(s) carregado(s)` + (fora.length ? `, ${fora.length} fora do espelho (confirme se quer adicionar)` : "") + (ign ? `, ${ign} ignorado(s) (não é NF-e mod. 55)` : "") + (err.length ? `, ${err.length} com erro` : ""), err.length ? "error" : "success");
  if (errDet.length) mostrarErros(errDet, `${errDet.length} arquivo(s) não importado(s)`);
  if (fora.length) perguntarForaEspelho(fora);
}
bindDrop('dropXml', 'fileXml', carregarXmls);
// Exporta os XMLs da competência (os baixados do Portal Nacional e os arrastados) num .zip, nomeados pela chave de acesso
$('btnBaixarXmls').onclick = async () => {
  const E = empresaAtual(); if (!E) return showToast('Selecione a empresa.', 'error');
  const A = apur(), chaves = Object.keys(A.xmls || {});
  if (!chaves.length) return showToast('Nenhum XML nesta competência.', 'error');
  if (typeof JSZip === 'undefined') return showToast('Não consegui montar o .zip (biblioteca JSZip não carregou). Tente recarregar a página.', 'error');
  const btn = $('btnBaixarXmls'); btn.disabled = true; btn.textContent = '⬇ montando…';
  try {
    const zip = new JSZip();
    let noEspelho = 0;
    for (const ch of chaves) {
      const l = CONF.find(x => x.chave === ch);
      const nome = (l && l.nNF ? String(l.nNF).replace(/\D/g, '').padStart(6, '0') + '-' : '') + ch + '.xml';
      zip.file((l && !l.noEspelho ? 'fora-do-espelho/' : '') + nome, A.xmls[ch]);
      if (l && !l.noEspelho) noEspelho++;
    }
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    const nomeZip = `Antecipa_XMLs_${(E.ie || E.cnpj || 'empresa').replace(/\D/g, '')}_${(ST.comp || '').replace('-', '')}.zip`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nomeZip; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    showToast(`${chaves.length} XML(s) no arquivo ${nomeZip}` + (noEspelho ? ` — ${noEspelho} em "fora-do-espelho/"` : '') + '.', 'success');
  } catch (e) { showToast('Não consegui gerar o .zip: ' + e.message, 'error'); }
  btn.disabled = false; btn.textContent = '⬇ Baixar os XMLs (.zip)';
};
// XMLs cuja chave não está no espelho do DIA: pergunta antes de incluir na apuração
function perguntarForaEspelho(fora) {
  fora.sort((a, b) => (a.data || '').localeCompare(b.data || '') || String(a.nNF).localeCompare(String(b.nNF)));
  $('feSub').textContent = `${fora.length} nota(s) não constam no espelho do DIA desta competência — marque as que quiser incluir`;
  $('feLista').innerHTML = fora.map((n, i) => `<tr><td><input type="checkbox" data-i="${i}"></td><td><b>${esc(n.nNF || '—')}</b></td><td>${esc(n.emitente || '—')}${n.uf ? ' <span class="badge b-muted">' + esc(n.uf) + '</span>' : ''}</td><td>${fmtDate(n.data)}</td><td style="text-align:right">${fmt(n.valor)}</td><td class="mono" style="font-size:11px">${esc(n.chave)}</td></tr>`).join('');
  const caixas = () => [...$('feLista').querySelectorAll('input[type=checkbox]')];
  $('btnFeTodas').onclick = () => caixas().forEach(c => c.checked = true);
  $('btnFeNenhuma').onclick = () => caixas().forEach(c => c.checked = false);
  $('btnFeNao').onclick = () => { closeModal('modal-fora'); showToast(`${fora.length} nota(s) fora do espelho não entraram na apuração.`, ''); };
  $('btnFeAdd').onclick = () => {
    const A = apur(); let n = 0;
    caixas().filter(c => c.checked).forEach(c => { const x = fora[+c.dataset.i]; A.xmls[x.chave] = x.txt; n++; });
    closeModal('modal-fora');
    if (n) { salvar(); recalcular(); if (typeof identificarRegime === "function") identificarRegime(); if (typeof sugerirCestaPelosXmls === "function") sugerirCestaPelosXmls(); }
    showToast(n ? `${n} nota(s) fora do espelho adicionada(s) à apuração.` : 'Nenhuma nota adicionada.', n ? 'success' : '');
    setTimeout(() => { perguntarDifal(); setTimeout(perguntarIsentoOrigem, 600); }, 900);
  };
  openModal('modal-fora');
}

// ------------------------------------------------------------------ SEFAZ: certificado A1 + Distribuição DF-e (servir.ps1)
let SEFAZ = { online: false, certificados: [] };
function backendUrl() { const p = (DB.params.backendUrl || '').replace(/\/$/, ''); if (p) return p; return /^https?:/.test(location.protocol) ? location.origin : ''; }
async function api(path, opts) { const r = await fetch(backendUrl() + path, opts); return r.json(); }
function certDaEmpresa() { const E = empresaAtual(); if (!E || !E.cnpj) return null; return SEFAZ.certificados.find(c => c.cnpj === E.cnpj) || null; }
async function checarSefaz() {
  const E = empresaAtual();
  try { const j = await api('/api/status'); SEFAZ = { online: !!j.ok, certificados: j.certificados || [] }; }
  catch (e) { SEFAZ = { online: false, certificados: [] }; }
  const el = $('infoCert');
  if (!SEFAZ.online) {
    const noSite = !/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    el.innerHTML = noSite
      ? '<span class="badge b-info">busca automática só na versão local</span> Aqui no site você arrasta os XMLs no Passo 2 (ou um ZIP). Para baixar direto do Portal Nacional com o certificado A1, abra o sistema no computador do escritório pelo <b>INICIAR.bat</b> (http://localhost:8788): é o mesmo login e os mesmos dados da nuvem, então o que for feito lá aparece aqui.'
      : '<span class="badge b-warn">serviço local desligado</span> feche esta aba e abra o sistema pelo <b>INICIAR.bat</b> (pasta do sistema) — ele abre http://localhost:8788 com a busca no Portal Nacional ativa';
  }
  else {
    const c = certDaEmpresa();
    if (!E) el.innerHTML = '<span class="badge b-info">serviço ativo</span> selecione a empresa';
    else if (!E.cnpj) el.innerHTML = '<span class="badge b-warn">empresa sem CNPJ</span> informe o CNPJ em Cadastros › Empresas';
    else if (!c) el.innerHTML = `<span class="badge b-warn">sem certificado</span> envie o e-CNPJ A1 de ${fmtCnpj(E.cnpj)}`;
    else if (c.vencido) el.innerHTML = `<span class="badge b-bad">certificado vencido em ${c.validade}</span>`;
    else if (!c.senhaSalva && !c.senhaEmMemoria) el.innerHTML = `<span class="badge b-warn">senha necessária</span> certificado válido até ${c.validade}`;
    else el.innerHTML = `<span class="badge b-ok">certificado ok</span> válido até ${c.validade}`;
  }
  return SEFAZ.online;
}
function abrirCert(msg) {
  const E = empresaAtual();
  $('cCnpj').value = E && E.cnpj ? fmtCnpj(E.cnpj) : ''; $('cSenha').value = ''; $('cPfx').value = '';
  $('certStatus').textContent = msg || (SEFAZ.online ? 'Envie o certificado A1 (.pfx) da empresa e a senha. Depois, use "Buscar pendentes no Portal Nacional" quando quiser baixar os XMLs.' : 'O serviço local não está ativo. Abra o sistema pelo INICIAR.bat.');
  $('certLista').innerHTML = SEFAZ.certificados.length ? '<table class="tbl compact"><thead><tr><th>CNPJ</th><th>Titular</th><th>Validade</th><th>Senha</th><th></th></tr></thead><tbody>' + SEFAZ.certificados.map(c => `<tr><td class="mono">${fmtCnpj(c.cnpj)}</td><td class="small">${esc((c.titular || c.erro || '').slice(0, 60))}</td><td>${c.vencido ? '<span class="badge b-bad">vencido</span> ' : ''}${esc(c.validade || '')}</td><td>${c.senhaSalva ? 'salva' : c.senhaEmMemoria ? 'nesta sessão' : '<span class="badge b-warn">falta</span>'}</td><td><button class="btn sm danger" data-rmcert="${c.cnpj}">✕</button></td></tr>`).join('') + '</tbody></table>' : '<div class="small muted">Nenhum certificado cadastrado neste computador.</div>';
  $('certLista').querySelectorAll('[data-rmcert]').forEach(b => b.onclick = async () => { if (confirm('Remover o certificado ' + fmtCnpj(b.dataset.rmcert) + ' deste computador?')) { await api('/api/certificado/' + b.dataset.rmcert, { method: 'DELETE' }); await checarSefaz(); abrirCert(); } });
  openModal('modal-cert');
}
$('btnCert').onclick = () => abrirCert();
$('btnSalvarCert').onclick = async () => {
  const f = $('cPfx').files[0]; const senha = $('cSenha').value; const cnpj = $('cCnpj').value.replace(/\D/g, '');
  if (!f) return showToast('Selecione o arquivo .pfx.', 'error'); if (!senha) return showToast('Informe a senha do certificado.', 'error');
  const b64 = btoa(String.fromCharCode(...new Uint8Array(await f.arrayBuffer())));
  $('btnSalvarCert').disabled = true;
  try {
    const j = await api('/api/certificado', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cnpj, pfxBase64: b64, senha, lembrar: $('cLembrar').checked }) });
    if (!j.ok) throw new Error(j.erro || 'falha');
    const E = empresaAtual(); if (E && !E.cnpj && j.certificado.cnpj) { E.cnpj = j.certificado.cnpj; salvar(); }
    if (E && E.cnpj && j.certificado.cnpjCertificado && j.certificado.cnpjCertificado !== E.cnpj) showToast('Atenção: o CNPJ do certificado (' + fmtCnpj(j.certificado.cnpjCertificado) + ') é diferente do CNPJ da empresa.', 'error');
    else showToast('Certificado salvo — válido até ' + j.certificado.validade, 'success');
    await checarSefaz(); closeModal('modal-cert');
    continuarBuscaSeSolicitada();
  } catch (e) { showToast('Não foi possível usar o certificado: ' + e.message, 'error'); }
  $('btnSalvarCert').disabled = false;
};
$('btnSoSenha').onclick = async () => {
  const senha = $('cSenha').value; const cnpj = $('cCnpj').value.replace(/\D/g, '');
  if (!senha || !cnpj) return showToast('Informe CNPJ e senha.', 'error');
  const j = await api('/api/senha', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cnpj, senha }) });
  if (!j.ok) return showToast('Senha recusada: ' + (j.erro || ''), 'error');
  showToast('Senha aceita para esta sessão.', 'success'); await checarSefaz(); closeModal('modal-cert'); continuarBuscaSeSolicitada();
};
async function garantirCertificado() {
  if (!(await checarSefaz())) { showToast('Serviço local desligado — abra pelo INICIAR.bat para buscar no Portal Nacional da NF-e.', 'error'); return false; }
  const E = empresaAtual();
  if (!E) { showToast('Selecione a empresa.', 'error'); return false; }
  if (!E.cnpj) { editarEmpresa(E.id); showToast('Informe o CNPJ da empresa (é o interessado na Distribuição DF-e).', 'error'); return false; }
  const c = certDaEmpresa();
  if (!c) { abrirCert('Para buscar os XMLs automaticamente, envie o certificado A1 (e-CNPJ) de ' + E.nome + '.'); return false; }
  if (c.vencido) { abrirCert('O certificado cadastrado venceu em ' + c.validade + '. Envie o certificado novo.'); return false; }
  if (!c.senhaSalva && !c.senhaEmMemoria) { abrirCert('Informe a senha do certificado de ' + fmtCnpj(E.cnpj) + ' para esta sessão.'); return false; }
  return true;
}
async function buscarPendentes() {
  if (!(await garantirCertificado())) return;
  const E = empresaAtual(); const pend = CONF.filter(l => l.semXml).map(l => l.chave);
  if (!pend.length) return showToast('Nenhuma nota pendente de XML.', '');
  let ok = 0, fail = 0, pendentes = 0; const falhas = []; const detalhes = [];
  const infoDe = ch => { const l = CONF.find(x => x.chave === ch) || {}; const ic = ESPELHO.infoChave(ch) || {}; return { chave: ch, nNF: l.nNF || ic.nNF, emitente: l.emitente || fmtCnpj(ic.cnpj), uf: l.uf || ic.uf }; };
  const btn = $('btnBuscarOnline'); btn.disabled = true;
  for (let i = 0; i < pend.length; i++) {
    const ch = pend[i]; btn.textContent = `☁ buscando ${i + 1}/${pend.length}…`;
    try {
      const j = await api(`/api/nfe/${ch}?cnpj=${E.cnpj}&uf=${E.uf || 'SE'}`);
      if (j.ok && j.xml) { apur().xmls[ch] = j.xml; ok++; salvar(); recalcular(); }
      else if (j.codigo === 'SENHA_NECESSARIA' || j.codigo === 'SEM_CERTIFICADO') { btn.disabled = false; btn.textContent = '☁ Buscar pendentes no Portal Nacional'; await checarSefaz(); return garantirCertificado(); }
      else { if (j.pendente) pendentes++; else fail++; falhas.push(ch); detalhes.push({ ...infoDe(ch), motivo: (j.pendente ? "Aguardando liberação após a ciência — tente de novo em alguns minutos. " : "") + (j.motivo || j.erro || "sem resposta") }); console.warn(ch, j); }
    } catch (e) { fail++; detalhes.push({ ...infoDe(ch), motivo: "Falha de comunicação: " + e.message }); }
  }
  btn.disabled = false; btn.textContent = '☁ Buscar pendentes no Portal Nacional'; salvar(); recalcular(); BUSCA_PEDIDA = false;
  if (ok) setTimeout(() => { perguntarDifal(); setTimeout(perguntarIsentoOrigem, 600); }, 900);
  let msg = `${ok} XML(s) obtido(s) do Portal Nacional da NF-e`; if (pendentes) msg += `, ${pendentes} aguardando liberação após a ciência (tente de novo em alguns minutos)`; if (fail) msg += `, ${fail} com erro — consulte manualmente no Portal Nacional (link no aviso)`;
  showToast(msg, fail ? 'error' : 'success');
  if (detalhes.length) mostrarErros(detalhes, `${detalhes.length} de ${pend.length} nota(s) não vieram do Portal Nacional`, 'sefaz');
}
// A busca no Portal Nacional só roda por este botão. Se ela parar para pedir certificado/senha,
// o fluxo do certificado retoma a busca (continuarBuscaSeSolicitada); fora isso, nada dispara sozinho.
let BUSCA_PEDIDA = false;
function continuarBuscaSeSolicitada() { if (BUSCA_PEDIDA && CONF.some(l => l.semXml)) buscarPendentes(); }
$('btnBuscarOnline').onclick = () => { BUSCA_PEDIDA = true; buscarPendentes(); };
$('btnDistribuicao').onclick = async () => {
  if (!(await garantirCertificado())) return;
  const E = empresaAtual(); const btn = $('btnDistribuicao'); btn.disabled = true; btn.textContent = '⬇ baixando…';
  try {
    const j = await api(`/api/distribuicao?cnpj=${E.cnpj}&uf=${E.uf || 'SE'}`);
    if (!j.ok) throw new Error(j.erro || j.motivo || 'falha');
    let novas = 0, resumos = 0, outros = 0; const A = apur();
    for (const d of j.docs || []) {
      if (/^procNFe/.test(d.schema) && d.chave) { if (!A.xmls[d.chave]) { A.xmls[d.chave] = d.xml; novas++; } }
      else if (/^resNFe/.test(d.schema)) { resumos++; if (!A.espelho) A.espelho = { contribuinte: '', ie: '', nDia: '', linhas: [], avisos: [] }; if (d.chave && !A.espelho.linhas.some(x => x.chave === d.chave)) A.espelho.linhas.push({ chave: d.chave, nNF: d.chave.substring(25, 34).replace(/^0+/, ''), emitente: d.chave.substring(6, 20), forma: '', vlTotal: 0, vlIcmsCalc: 0, vlRecolher: 0, origem: 'distribuicao' }); }
      else outros++;
    }
    salvar(); recalcular();
    showToast(`Distribuição DF-e: ${novas} NF-e completa(s) nova(s), ${resumos} resumo(s) (use "Buscar pendentes" para manifestar e baixar), ${outros} evento(s). Último NSU ${j.ultNSU}.`, 'success');
    console.info(j.log);
  } catch (e) { showToast('Distribuição DF-e: ' + e.message, 'error'); }
  btn.disabled = false; btn.textContent = '⬇ Baixar todas as NF-e do CNPJ';
};
// Ao trocar de empresa/competência, reavalia o certificado
$('selEmpresa').addEventListener('change', checarSefaz);
setTimeout(checarSefaz, 300);
$('btnLimparApur').onclick = () => { if (confirm('Limpar espelho, XMLs e ajustes desta empresa/competência?')) { delete DB.apuracoes[apurKey()]; salvar(); recalcular(); } };
$('filtroNotas').oninput = renderNotas; $('chkSoDif').onchange = renderNotas; $('filtroNotasRec').onchange = renderNotas;
// O navegador (Chrome/Edge) às vezes preenche o filtro de notas com o E-MAIL do login, por autofill: o campo
// agora é type="search" com autocomplete="off", e por garantia tudo que parecer e-mail é apagado na abertura
// e depois do login (FB.entrar chama esta função).
function limparAutofill() {
  let mexeu = false;
  ['filtroNotas', 'filtroItens', 'filtroRegras', 'matNcm', 'matProd', 'testeNcm'].forEach(id => { const el = $(id); if (el && /@/.test(el.value)) { el.value = ''; mexeu = true; } });
  if (mexeu && CONF.length) renderNotas();
}
limparAutofill(); setTimeout(limparAutofill, 600); setTimeout(limparAutofill, 2500);
// Os filtros são textarea de uma linha (o gerenciador de senhas do Chrome não atua em textarea): Enter não quebra linha
// e texto colado perde as quebras.
document.querySelectorAll('textarea.filtro1').forEach(el => {
  el.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
  el.addEventListener('input', () => { if (/[\r\n]/.test(el.value)) el.value = el.value.replace(/[\r\n]+/g, ' '); });
});

// ------------------------------------------------------------------ exportação
function exportar() {
  const E = empresaAtual(); if (!E) return showToast('Selecione a empresa.', 'error');
  if (!RES.length) return showToast('Nada para exportar — carregue os XMLs.', 'error');
  const ctx = { empresa: E, competencia: ST.comp, resultados: resultadosNaOrdemDoEspelho(), obs: (apur().obs || ""), versaoModificada: textoVersaoModificada(), consolidado: CONS, params: { ...MOTOR.PARAMS_PADRAO, ...DB.params }, linhasConferencia: CONF.map(l => ({ nNF: l.nNF, emitente: l.emitente, uf: l.uf, chave: l.chave, forma: l.forma, vSefaz: l.vSefaz ?? '', receita: l.receita, vCalc: l.vCalc ?? '', fecoep: l.fecoep, dif: l.dif ?? '', status: l.status === "ok" ? (Math.abs(l.dif || 0) > 0.05 ? "diverge da SEFAZ" : "confere") : l.status === "difal_recolhido" ? "já recolhida no DIFAL (fora da apuração)" : l.status === "gnre_recolhido" ? "já recolhida anteriormente por GNRE (fora da apuração)" : l.status === "adiada" ? "adiada para o mês seguinte" : l.status === "cancelada" ? "NF-e cancelada (fora da apuração)" : l.status })) };
  const nome = EXPORTAR.gerar(ctx); showToast('Planilha gerada: ' + nome, 'success');
}
$('btnExport').onclick = exportar; $('btnExport2').onclick = exportar; $('btnExportTop').onclick = exportar;

// ------------------------------------------------------------------ ajuda
$('tblReceitas').innerHTML = TABELAS_SE.receitas.filter(r => r.cod).map(r => `<tr><td><span class="badge b-navy">${r.cod}</span></td><td><b>${esc(r.nome)}</b><div class="small muted">${esc(r.titulo)}</div></td><td class="small">${esc(r.formula)}<div class="muted">${esc(r.base)}</div></td></tr>`).join('');
$("verTab").textContent = TABELAS_SE.versao; $("verApp").textContent = APP_VERSAO.nome + " v" + APP_VERSAO.numero + " (" + APP_VERSAO.data + ")"; $("brandTitulo").title = "versão " + APP_VERSAO.numero + " de " + APP_VERSAO.data; document.title += " · v" + APP_VERSAO.numero;

