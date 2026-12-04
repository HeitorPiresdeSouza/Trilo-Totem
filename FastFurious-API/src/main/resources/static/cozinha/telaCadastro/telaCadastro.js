import { estaLogado, papelLogado, criarProduto } from "../cozinha-api.js";

const TELA_LOGIN = "../telaInicio/teIanicial.html";

// Sem login, volta para a tela inicial (onde fica o formulário de entrada)
if (!estaLogado()) {
  window.location.replace(TELA_LOGIN);
}

// ===== Elementos =====
const form = document.getElementById("formCadastro");
const categoria = document.getElementById("categoria");
const nomeItem = document.getElementById("nomeItem");
const preco = document.getElementById("preco");

const erroCategoria = document.getElementById("erroCategoria");
const erroNome = document.getElementById("erroNome");
const erroPreco = document.getElementById("erroPreco");

const botaoVoltar = document.getElementById("botaoVoltar");
const botaoCancelar = document.getElementById("botaoCancelar");
const botaoConfirmar = document.getElementById("botaoConfirmar");
const aviso = document.getElementById("aviso");

// ===== Preço: aceita só números e uma vírgula, com 2 casas decimais =====
preco.addEventListener("input", () => {
  let valor = preco.value.replace(/[^\d,]/g, "");

  const partes = valor.split(",");
  if (partes.length > 2) {
    valor = partes[0] + "," + partes.slice(1).join("");
  }

  const [inteiro, decimal] = valor.split(",");
  preco.value = decimal !== undefined ? inteiro + "," + decimal.slice(0, 2) : inteiro;
});

// Ao sair do campo, formata como 0,00
preco.addEventListener("blur", () => {
  if (preco.value === "") return;
  const numero = parseFloat(preco.value.replace(",", "."));
  if (!isNaN(numero)) {
    preco.value = numero.toFixed(2).replace(".", ",");
  }
});

// ===== Validação =====
function marcarErro(input, spanErro, mensagem) {
  input.parentElement.classList.add("invalido");
  spanErro.textContent = mensagem;
}

function limparErro(input, spanErro) {
  input.parentElement.classList.remove("invalido");
  spanErro.textContent = "";
}

function validar() {
  let valido = true;

  limparErro(categoria, erroCategoria);
  limparErro(nomeItem, erroNome);
  limparErro(preco, erroPreco);

  if (categoria.value === "") {
    marcarErro(categoria, erroCategoria, "Selecione uma categoria.");
    valido = false;
  }

  if (nomeItem.value.trim() === "") {
    marcarErro(nomeItem, erroNome, "Digite o nome do item.");
    valido = false;
  }

  const numero = parseFloat(preco.value.replace(",", "."));
  if (preco.value === "" || isNaN(numero) || numero <= 0) {
    marcarErro(preco, erroPreco, "Digite um preço válido.");
    valido = false;
  }

  return valido;
}

// ===== Aviso =====
let temporizadorAviso;

function mostrarAviso(texto, duracaoMs = 2500) {
  aviso.textContent = texto;
  aviso.classList.add("visivel");
  clearTimeout(temporizadorAviso);
  if (duracaoMs > 0) {
    temporizadorAviso = setTimeout(() => aviso.classList.remove("visivel"), duracaoMs);
  }
}

// Só o GERENTE cadastra itens (o servidor recusa os outros papéis com 403)
if (estaLogado() && papelLogado() !== "GERENTE") {
  botaoConfirmar.disabled = true;
  mostrarAviso("Somente o gerente pode cadastrar itens. Volte, toque nos 3 pontinhos, escolha Sair e entre como gerente.", 0);
}

// Traduz o erro do servidor para uma frase simples
function mensagemDeErro(erro) {
  if (erro.status === 403) return "Somente o gerente pode cadastrar itens.";
  if (erro.status === 400 && erro.detalhe && Array.isArray(erro.detalhe.campos) && erro.detalhe.campos.length) {
    return "Dados inválidos: " + erro.detalhe.campos.map((c) => c.mensagemCampo).join(" ");
  }
  if (erro.status === 429) return "Muitas tentativas. Aguarde um minuto.";
  if (erro.status) return erro.message;
  return "Sem conexão com o servidor.";
}

// ===== Limpar formulário =====
function limparFormulario() {
  form.reset();
  limparErro(categoria, erroCategoria);
  limparErro(nomeItem, erroNome);
  limparErro(preco, erroPreco);
}

// ===== Confirmar =====
form.addEventListener("submit", async (evento) => {
  evento.preventDefault();

  if (!validar()) return;

  const item = {
    categoria: categoria.value,
    nome: nomeItem.value.trim(),
    preco: parseFloat(preco.value.replace(",", ".")),
  };

  botaoConfirmar.disabled = true;
  try {
    await criarProduto(item);
    mostrarAviso("Item cadastrado com sucesso!");
    limparFormulario();
  } catch (erro) {
    if (erro.status === 401) {
      window.location.replace(TELA_LOGIN); // o login venceu
      return;
    }
    mostrarAviso(mensagemDeErro(erro), 6000);
  } finally {
    // o gerente pode cadastrar de novo; os demais continuam bloqueados
    botaoConfirmar.disabled = papelLogado() !== "GERENTE";
  }
});

// Remove o erro assim que a pessoa corrige o campo
categoria.addEventListener("change", () => limparErro(categoria, erroCategoria));
nomeItem.addEventListener("input", () => limparErro(nomeItem, erroNome));
preco.addEventListener("input", () => limparErro(preco, erroPreco));

// ===== Cancelar =====
botaoCancelar.addEventListener("click", limparFormulario);

// ===== Voltar =====
botaoVoltar.addEventListener("click", () => {
  window.history.back();
});