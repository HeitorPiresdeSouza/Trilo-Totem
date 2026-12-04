// =====================================================
//  Pedidos entregues - Trilo
//  Histórico completo vindo do servidor (o mesmo em todos os aparelhos).
// =====================================================
import { estaLogado, pedidosEntregues, paraCozinha } from "../cozinha-api.js";

const TELA_LOGIN = "../telaInicio/teIanicial.html";

// Sem login, volta para a tela inicial (onde fica o formulário de entrada)
if (!estaLogado()) {
  window.location.replace(TELA_LOGIN);
}

// ===== Elementos =====
const listaPedidos = document.getElementById("listaPedidos");
const botaoVoltar = document.getElementById("botaoVoltar");

/*
  Formato de cada pedido entregue (já convertido):
  {
    numero: 123,
    itens: ["2x Coxinha", "1x Suco"],
    entregueEm: "2026-10-16T12:41:00"   // data e hora da entrega
  }
*/

// ===== Montar a tela =====
function formatarHora(dataTexto) {
  const data = new Date(dataTexto);
  if (isNaN(data)) return "";
  return data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function criarCaixaPedido(pedido) {
  const caixa = document.createElement("article");
  caixa.className = "pedido";

  const info = document.createElement("div");
  info.className = "pedido-info";

  const numero = document.createElement("span");
  numero.className = "pedido-numero";
  numero.textContent = "Pedido #" + pedido.numero;

  const itens = document.createElement("span");
  itens.className = "pedido-itens";
  itens.textContent = (pedido.itens || []).join(", ");

  info.append(numero, itens);

  const hora = document.createElement("span");
  hora.className = "pedido-hora";
  hora.textContent = formatarHora(pedido.entregueEm);

  caixa.append(info, hora);
  return caixa;
}

function mostrarMensagem(texto) {
  listaPedidos.innerHTML = "";
  const vazio = document.createElement("p");
  vazio.className = "vazio";
  vazio.textContent = texto;
  listaPedidos.appendChild(vazio);
}

async function mostrarPedidos() {
  mostrarMensagem("Carregando...");

  let lista;
  try {
    lista = await pedidosEntregues();
  } catch (erro) {
    if (erro.status === 401 || erro.status === 403) {
      window.location.replace(TELA_LOGIN);
      return;
    }
    mostrarMensagem("Não foi possível carregar os pedidos. Verifique a conexão.");
    return;
  }

  // Mais recentes primeiro
  const pedidos = lista
    .map(paraCozinha)
    .map((p) => ({
      numero: p.numero,
      itens: p.itens.map((i) => i.quantidade + "x " + i.nome),
      entregueEm: p.entregueEm,
    }))
    .sort((a, b) => new Date(b.entregueEm) - new Date(a.entregueEm));

  if (pedidos.length === 0) {
    mostrarMensagem("Nenhum pedido entregue ainda.");
    return;
  }

  listaPedidos.innerHTML = "";
  pedidos.forEach((pedido) => listaPedidos.appendChild(criarCaixaPedido(pedido)));
}

// ===== Voltar =====
botaoVoltar.addEventListener("click", () => {
  window.history.back();
});

// ===== Iniciar =====
if (estaLogado()) mostrarPedidos();
