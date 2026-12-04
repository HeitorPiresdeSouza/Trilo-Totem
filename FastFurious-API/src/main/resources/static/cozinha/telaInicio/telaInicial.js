// =====================================================
//  Tela inicial - Trilo (Em Atendimento)
//  Ligada ao backend: pede login, mostra os pedidos PAGOS (ABERTO e PRONTO) e,
//  ao tocar em "Entregue", marca o pedido como entregue no servidor.
// =====================================================
import { entrar, estaLogado, sair, acompanharPedidos, entregarPedido, confirmarPagamentoDinheiro } from "../cozinha-api.js";

// Toca um bip quando chega um pedido novo (depois da primeira carga)
const SOM_NOVO_PEDIDO = true;

const listaPedidos = document.getElementById("listaPedidos");
const logo = document.getElementById("logo");

const telaLogin = document.getElementById("telaLogin");
const formLogin = document.getElementById("formLogin");
const loginUsuario = document.getElementById("loginUsuario");
const loginSenha = document.getElementById("loginSenha");
const loginErro = document.getElementById("loginErro");
const loginBotao = document.getElementById("loginBotao");
const avisoErro = document.getElementById("avisoErro");
const botaoSair = document.getElementById("botaoSair");

const secaoAtendimento = document.getElementById("secaoAtendimento");
const blocoDinheiro = document.getElementById("blocoDinheiro");
const listaDinheiro = document.getElementById("listaDinheiro");

let pararAcompanhamento = null;
let primeiraCarga = true;

// Pedidos em dinheiro que acabei de confirmar: ficam fora da lista de espera até o servidor refletir
const emConfirmacao = new Set();

// Pedidos que acabei de entregar: ficam fora da lista até o servidor confirmar, para não "voltarem" por um instante
const emEntrega = new Set();

// (O botão dos 3 pontinhos é controlado pelo modal.js)

// ---------- Logo: se a imagem não carregar, mostra o texto "Trilo" ----------
logo.addEventListener("error", () => {
  const texto = document.createElement("span");
  texto.className = "logo-texto";
  texto.textContent = "Trilo";
  logo.replaceWith(texto);
});

// ---------- Aviso (erros de conexão ou de entrega) ----------
let temporizadorAviso;

function mostrarAviso(texto, fixo = false) {
  avisoErro.textContent = texto;
  avisoErro.hidden = false;
  clearTimeout(temporizadorAviso);
  if (!fixo) temporizadorAviso = setTimeout(esconderAviso, 5000);
}

function esconderAviso() {
  avisoErro.hidden = true;
}

// ---------- Bip de pedido novo ----------
let contextoAudio = null;

function tocarAviso() {
  if (!SOM_NOVO_PEDIDO) return;
  try {
    contextoAudio = contextoAudio || new (window.AudioContext || window.webkitAudioContext)();
    const oscilador = contextoAudio.createOscillator();
    const ganho = contextoAudio.createGain();
    oscilador.type = "sine";
    oscilador.frequency.value = 880;
    ganho.gain.setValueAtTime(0.2, contextoAudio.currentTime);
    ganho.gain.exponentialRampToValueAtTime(0.001, contextoAudio.currentTime + 0.4);
    oscilador.connect(ganho);
    ganho.connect(contextoAudio.destination);
    oscilador.start();
    oscilador.stop(contextoAudio.currentTime + 0.4);
  } catch (erro) {
    // sem áudio disponível: segue sem o bip
  }
}

// ---------- Criação de um pedido ----------
function textoDosItens(pedido) {
  return pedido.itens.map((i) => i.quantidade + "x " + i.nome).join(", ");
}

function criarPedido(pedido) {
  const descricao = textoDosItens(pedido);

  const item = document.createElement("li");
  item.className = "pedido novo";
  item.dataset.numero = pedido.numero;
  item.dataset.id = pedido.id;
  item.dataset.status = pedido.status;
  item.dataset.descricao = descricao;

  const cabecalho = document.createElement("button");
  cabecalho.type = "button";
  cabecalho.className = "pedido-cabecalho";
  cabecalho.setAttribute("aria-expanded", "false");

  const info = document.createElement("div");
  info.className = "pedido-info";

  const numero = document.createElement("span");
  numero.className = "pedido-numero";
  numero.textContent = "Pedido #" + pedido.numero;

  const consumo = document.createElement("span");
  consumo.className = "pedido-consumo";
  consumo.textContent = pedido.consumo || "";
  if (pedido.retirada) consumo.classList.add("com-horario");

  const texto = document.createElement("span");
  texto.className = "pedido-descricao";
  texto.textContent = descricao;

  info.append(numero, consumo, texto);
  cabecalho.append(info);

  const detalhes = document.createElement("div");
  detalhes.className = "pedido-detalhes";

  const botaoEntregue = document.createElement("button");
  botaoEntregue.type = "button";
  botaoEntregue.className = "botao-entregue";
  botaoEntregue.textContent = "Entregue";

  detalhes.appendChild(botaoEntregue);
  item.append(cabecalho, detalhes);

  // Expande / recolhe a caixa (só uma aberta por vez)
  cabecalho.addEventListener("click", () => alternarPedido(item));

  // Marca como entregue no servidor e remove da lista
  botaoEntregue.addEventListener("click", () => entregarItem(item));

  item.addEventListener("animationend", () => item.classList.remove("novo"));

  return item;
}

function alternarPedido(item) {
  const vaiAbrir = !item.classList.contains("aberto");

  listaPedidos.querySelectorAll(".pedido.aberto").forEach((outro) => {
    outro.classList.remove("aberto");
    outro.querySelector(".pedido-cabecalho").setAttribute("aria-expanded", "false");
  });

  if (vaiAbrir) {
    item.classList.add("aberto");
    item.querySelector(".pedido-cabecalho").setAttribute("aria-expanded", "true");
  }
}

function removerComAnimacao(item) {
  item.classList.add("saindo");
  setTimeout(() => {
    item.remove();
    verificarListaVazia();
  }, 400);
}

async function entregarItem(item) {
  const botao = item.querySelector(".botao-entregue");
  const numero = item.dataset.numero;

  botao.disabled = true;
  botao.textContent = "Enviando...";
  emEntrega.add(numero);

  try {
    // O servidor exige ABERTO -> PRONTO -> ENTREGUE; a função cuida da ordem.
    await entregarPedido({ id: Number(item.dataset.id), status: item.dataset.status });
  } catch (erro) {
    emEntrega.delete(numero);
    botao.disabled = false;
    botao.textContent = "Entregue";
    if (erro.status === 401 || erro.status === 403) {
      mostrarLogin();
      return;
    }
    mostrarAviso("Não foi possível marcar como entregue: " + (erro.message || "falha de conexão"));
    return;
  }

  setTimeout(() => emEntrega.delete(numero), 20000);

  // Atualiza o modal "Pedidos Entregues" (função do modal.js)
  if (window.trilo && window.trilo.atualizarEntregues) window.trilo.atualizarEntregues();

  removerComAnimacao(item);
}

// ---------- Lista ----------
function verificarListaVazia() {
  if (!listaPedidos.querySelector(".pedido") && !listaPedidos.querySelector(".lista-vazia")) {
    const vazia = document.createElement("li");
    vazia.className = "lista-vazia";
    vazia.textContent = "Nenhum pedido em atendimento";
    listaPedidos.appendChild(vazia);
  }
}

/** Deixa a tela igual à lista do servidor: tira o que sumiu e acrescenta o que chegou. */
function sincronizarLista(pedidos) {
  const visiveis = pedidos.filter((p) => !emEntrega.has(String(p.numero)));
  const numerosDoServidor = new Set(visiveis.map((p) => String(p.numero)));

  // Cancelado, estornado ou entregue em outra tela: sai da lista
  listaPedidos.querySelectorAll(".pedido").forEach((item) => {
    if (!numerosDoServidor.has(item.dataset.numero) && !item.classList.contains("saindo")) {
      removerComAnimacao(item);
    }
  });

  let chegouNovo = false;
  visiveis.forEach((pedido) => {
    const existente = listaPedidos.querySelector('.pedido[data-numero="' + pedido.numero + '"]');
    if (existente) {
      existente.dataset.status = pedido.status; // pode ter virado PRONTO em outra tela
      return;
    }
    const vazia = listaPedidos.querySelector(".lista-vazia");
    if (vazia) vazia.remove();
    listaPedidos.appendChild(criarPedido(pedido));
    chegouNovo = true;
  });

  verificarListaVazia();
  if (chegouNovo && !primeiraCarga) tocarAviso();
  primeiraCarga = false;
}

// ---------- Pagamento em dinheiro (confirmar com um toque) ----------
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function criarPedidoDinheiro(pedido) {
  const item = document.createElement("li");
  item.className = "dinheiro-linha";
  item.dataset.numero = pedido.numero;
  item.dataset.id = pedido.id;

  const info = document.createElement("div");
  info.className = "dinheiro-info";

  const titulo = document.createElement("span");
  titulo.className = "dinheiro-numero";
  titulo.textContent = "Pedido #" + pedido.numero;

  const valor = document.createElement("span");
  valor.className = "dinheiro-valor";
  valor.textContent = pedido.total != null ? moeda.format(Number(pedido.total)) : "";

  const itens = document.createElement("span");
  itens.className = "dinheiro-itens";
  itens.textContent = textoDosItens(pedido);

  info.append(titulo, valor, itens);

  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = "botao-confirmar-dinheiro";
  botao.textContent = "Recebi";
  botao.setAttribute("aria-label", "Confirmar pagamento em dinheiro do pedido " + pedido.numero);
  botao.addEventListener("click", () => confirmarDinheiro(item));

  item.append(info, botao);
  return item;
}

async function confirmarDinheiro(item) {
  const botao = item.querySelector(".botao-confirmar-dinheiro");
  const numero = item.dataset.numero;

  botao.disabled = true;
  botao.textContent = "...";
  emConfirmacao.add(numero);

  try {
    await confirmarPagamentoDinheiro(Number(item.dataset.id));
  } catch (erro) {
    emConfirmacao.delete(numero);
    botao.disabled = false;
    botao.textContent = "Recebi";
    if (erro.status === 401 || erro.status === 403) {
      mostrarLogin();
      return;
    }
    // 409/422: o pedido já não espera mais pagamento (venceu, foi cancelado ou outro atendente confirmou)
    mostrarAviso("Não foi possível confirmar o pedido #" + numero + ": " + (erro.message || "falha de conexão"));
    return;
  }

  setTimeout(() => emConfirmacao.delete(numero), 20000);
  item.remove();
  atualizarBlocoDinheiro();
}

function atualizarBlocoDinheiro() {
  const temPedidos = listaDinheiro.children.length > 0;
  blocoDinheiro.hidden = !temPedidos;
  secaoAtendimento.classList.toggle("com-dinheiro", temPedidos);
}

let primeiraCargaDinheiro = true;

function sincronizarDinheiro(pedidos) {
  const visiveis = pedidos.filter((p) => !emConfirmacao.has(String(p.numero)));
  const numerosDoServidor = new Set(visiveis.map((p) => String(p.numero)));

  listaDinheiro.querySelectorAll(".dinheiro-linha").forEach((linha) => {
    if (!numerosDoServidor.has(linha.dataset.numero)) linha.remove();
  });

  let chegouNovo = false;
  visiveis.forEach((pedido) => {
    if (listaDinheiro.querySelector('.dinheiro-linha[data-numero="' + pedido.numero + '"]')) return;
    listaDinheiro.appendChild(criarPedidoDinheiro(pedido));
    chegouNovo = true;
  });

  atualizarBlocoDinheiro();
  if (chegouNovo && !primeiraCargaDinheiro) tocarAviso();
  primeiraCargaDinheiro = false;
}

// ---------- Login ----------
function mostrarLogin() {
  if (pararAcompanhamento) pararAcompanhamento();
  pararAcompanhamento = null;
  listaPedidos.innerHTML = "";
  listaDinheiro.innerHTML = "";
  atualizarBlocoDinheiro();
  primeiraCargaDinheiro = true;
  esconderAviso();
  loginErro.textContent = "";
  telaLogin.hidden = false;
  loginUsuario.focus();
}

formLogin.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  loginErro.textContent = "";
  loginBotao.disabled = true;
  try {
    await entrar(loginUsuario.value.trim(), loginSenha.value);
    loginSenha.value = "";
    telaLogin.hidden = true;
    iniciar();
  } catch (erro) {
    if (erro.status === 401) loginErro.textContent = "Usuário ou senha incorretos.";
    else if (erro.status === 429) loginErro.textContent = "Muitas tentativas. Aguarde um minuto.";
    else if (erro.status) loginErro.textContent = erro.message;
    else loginErro.textContent = "Sem conexão com o servidor.";
  } finally {
    loginBotao.disabled = false;
  }
});

botaoSair.addEventListener("click", () => {
  sair();
  if (window.trilo && window.trilo.fecharModal) window.trilo.fecharModal();
  mostrarLogin();
});

// ---------- Inicialização ----------
function iniciar() {
  primeiraCarga = true;
  verificarListaVazia();
  pararAcompanhamento = acompanharPedidos({
    aoAtualizar: ({ abertos, prontos, aguardandoDinheiro }) => {
      esconderAviso();
      sincronizarDinheiro(aguardandoDinheiro || []);
      const todos = [...abertos, ...prontos].sort((a, b) => new Date(a.horario) - new Date(b.horario));
      sincronizarLista(todos);
    },
    aoSessaoExpirar: mostrarLogin,
    aoErro: () => mostrarAviso("Sem conexão com o servidor. Tentando de novo...", true),
  });
}

if (estaLogado()) iniciar();
else mostrarLogin();
