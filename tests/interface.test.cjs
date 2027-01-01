'use strict';
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
function trecho(inicio, fim) {
  const a = script.indexOf(inicio), b = script.indexOf(fim, a);
  assert.ok(a >= 0 && b > a, 'trecho da interface não encontrado');
  return script.slice(a, b);
}
function node(tag) {
  return {
    tag, childNodes: [], textContent: '', listeners: {},
    append(...nodes) { this.childNodes.push(...nodes); },
    replaceChildren(...nodes) { this.childNodes = nodes; },
    setAttribute() {},
    addEventListener(event, listener) { this.listeners[event] = listener; },
    focus() {}
  };
}
const document = {
  createElement: node,
  createTextNode: text => ({ tag: '#text', textContent: text }),
  createDocumentFragment: () => node('#fragment')
};
function textos(e) {
  return String(e.textContent ?? '') + ' ' + e.childNodes?.map(textos).join(' ');
}
const avisoRender = trecho('    function mostrarAviso(', '    /* ================================================================\n       PRESIDENTE POR ESTADO');
for (const status of [403, 404]) {
  test('HTTP ' + status + ' não decide resultado e consulta volta quando o TSE publica', async () => {
    let calls = 0;
    const c = {
      document, Date, REFRESH_MS: 5000, cargoAtual: '', requestSeq: 0,
      turnoAtual: 2, estadoAtual: 'rj', municipioAtual: null,
      CARGOS: { governador: { label: 'Governador', tipoEleicao: 'estadual' } },
      ESTADO_MAP: { rj: 'Rio de Janeiro' }, turnButtons: [],
      listaTools: {}, summaryEl: node('summary'), metaEl: node('meta'),
      resultsEl: node('results'), errorBanner: node('error'), ultimoSelecionado: {},
      falhasPublicacao: 0, proximaConsultaAutomatica: 0,
      status: '', stopped: false, rendered: false,
      atualizarUrl() {}, sincronizarPresidenteUF() {}, temSegundoTurno() { return true; },
      getEleicao() { return '000001'; },
      definirStatus(s) { c.status = s; },
      pararAutoRefresh() { c.stopped = true; },
      renderCards() { c.rendered = true; },
      carregarDados: async () => calls++ === 0
        ? { status, candidatos: [], isFallback: true, erro: 'HTTP ' + status }
        : { candidatos: [{ nome: 'Pessoa fictícia' }], secoesPct: 50, isFallback: false },
    };
    vm.createContext(c);
    vm.runInContext(avisoRender, c);
    await c.render('governador');
    assert.match(c.summaryEl.textContent, /indisponível/);
    assert.match(textos(c.resultsEl), /Não foi possível confirmar se houve 2º turno/);
    assert.equal(c.stopped, false);
    assert.equal(c.rendered, false);
    assert.equal(c.ultimoSelecionado, null);
    assert.ok(c.proximaConsultaAutomatica > Date.now());
    await c.render('governador');
    assert.equal(c.rendered, true);
    assert.equal(c.stopped, false);
    assert.equal(c.proximaConsultaAutomatica, 0);
  });
}
test('nome de município externo permanece texto e não vira HTML', () => {
  const c = {
    document, estadoAtual: 'rj', municipioAtual: { nm: '<b>Município fictício</b>' },
    CARGOS: { prefeito: { label: 'Prefeito', tipoEleicao: 'municipal' } },
    ESTADO_MAP: {}, turnButtons: [], listaTools: {}, summaryEl: node('summary'),
    metaEl: node('meta'), resultsEl: node('results'), ultimoSelecionado: null,
    definirStatus() {}
  };
  Object.defineProperty(c.resultsEl, 'innerHTML', { set() { throw Error('HTML externo não permitido'); } });
  vm.createContext(c);
  vm.runInContext(avisoRender, c);
  c.mostrarSegundoTurnoIndisponivel('prefeito', 404);
  assert.match(textos(c.resultsEl), /<b>Município fictício<\/b>/);
  const aviso = c.resultsEl.childNodes[0];
  assert.equal(aviso.childNodes[0].tag, 'strong');
  assert.equal(aviso.childNodes[0].childNodes.length, 0);
});
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
for (const oldError of [false, true]) {
  test('resposta ' + (oldError ? 'com erro' : 'com sucesso') + ' de UF antiga não substitui UF reaberta', async () => {
    const antigo = deferred(), novo = deferred(); let n = 0;
    const c = {
      document, CARGOS: { prefeito: { label: 'Prefeito' } }, geracaoModal: 0,
      stateModal: { hidden: false }, stateModalTitle: {}, stateModalSubtitle: {},
      stateGrid: node('grid'), munSearch: { focus() {} },
      municipioAtual: null, estadoAtual: '', normalizar: x => x,
      mensagemModal: text => document.createTextNode(text),
      carregarMunicipios: () => n++ === 0 ? antigo.promise : novo.promise
    };
    vm.createContext(c);
    vm.runInContext(trecho('    async function abrirMunicipios(', "    closeStateModal.addEventListener"), c);
    const a = c.abrirMunicipios('prefeito', 'rj');
    c.fecharEstados(); c.stateModal.hidden = false;
    const b = c.abrirMunicipios('prefeito', 'sp');
    novo.resolve(new Map([['sp', [{ cd: '1', nm: 'Cidade Nova' }]]]));
    await b;
    if (oldError) antigo.reject(new Error('Erro antigo'));
    else antigo.resolve(new Map([['rj', [{ cd: '2', nm: 'Cidade Antiga' }]]]));
    await a;
    assert.match(c.stateModalTitle.textContent, /SP/);
    assert.match(textos(c.stateGrid), /Cidade Nova/);
    assert.doesNotMatch(textos(c.stateGrid), /Cidade Antiga|Erro antigo/);
  });
}
test('ausência de código na configuração não prova ausência de segundo turno', async () => {
  const c = {
    document, Date, cargoAtual: '', requestSeq: 0, turnoAtual: 2,
    CARGOS: { governador: { label: 'Governador', tipoEleicao: 'estadual' } },
    listaTools: {}, summaryEl: node('summary'), metaEl: node('meta'),
    resultsEl: node('results'), errorBanner: node('error'), ultimoSelecionado: {},
    status: '', atualizarUrl() {}, sincronizarPresidenteUF() {},
    temSegundoTurno() { return true; }, getEleicao() { return null; },
    definirStatus(s) { c.status = s; },
    carregarDados() { throw Error('não pode consultar sem código'); }
  };
  vm.createContext(c);
  vm.runInContext(avisoRender, c);
  await c.render('governador');
  assert.match(c.status, /ainda não configurado/);
  assert.match(c.summaryEl.textContent, /configuração do 2º turno indisponível/);
  assert.match(textos(c.resultsEl), /Isso não comprova que não houve segundo turno/);
});
test('script inline compila', () => { new vm.Script(script); });
