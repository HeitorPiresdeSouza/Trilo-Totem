// Funções para a página do totem falar com o backend FastFurious.
// Use como módulo:  <script type="module"> import { ... } from "./totem-api.js"; </script>
//
// REGRAS DE SEGURANÇA
//  - O totem NÃO tem login e NUNCA deve conter senha, token de funcionário ou token do terminal.
//  - Cada pedido nasce com um "codigoAcesso". Guarde-o junto com o id: ele é a única forma de
//    consultar o pagamento e o cupom daquele pedido.

// Se o HTML for servido pelo próprio Spring (pasta static/totem), deixe "" (mesmo endereço, sem CORS).
// Se for servido por outro lugar (ex.: Live Server), coloque o endereço do backend e libere esse
// site em seguranca.cors.origens.
export const API_URL = "http://localhost:8080";

async function chamar(caminho, opcoes = {}) {
  const resposta = await fetch(API_URL + caminho, opcoes);
  if (!resposta.ok) {
    let detalhe = {};
    try { detalhe = await resposta.json(); } catch (e) { /* sem corpo */ }
    const erro = new Error(detalhe.titulo || ("Erro " + resposta.status));
    erro.status = resposta.status;      // 404, 409, 422, 429, 502...
    erro.detalhe = detalhe;
    throw erro;
  }
  return resposta;
}

function cabecalhoCodigo(codigo) {
  return { "X-Codigo-Pedido": codigo };
}

/** Produtos do cardápio. */
export async function listarProdutos() {
  return (await chamar("/produto")).json();
}

/**
 * Cria o pedido.
 *   consumo:   "LOCAL" | "LEVAR" | "ENTREGA"
 *   pagamento: "PIX" | "CARTAO_DEBITO" | "CARTAO_CREDITO" | "DINHEIRO"
 *   itens:     [{ produtoId: 1, quantidade: 2 }]
 *   horarioRetirada: "HH:mm" (só pedido agendado; omita nos demais)
 * Devolve o pedido: guarde pedido.id e pedido.codigoAcesso. No PIX vêm também
 * pixQrCodeImagem (PNG em Base64), pixCopiaECola e pixExpiraEm.
 */
export async function criarPedido({ consumo, pagamento, itens, horarioRetirada }) {
  const corpo = {
    consumo,
    pagamento,
    listaItens: itens.map(i => ({ produto: { id: i.produtoId }, quantidade: i.quantidade })),
  };
  if (horarioRetirada) corpo.horarioRetirada = horarioRetirada;
  const resposta = await chamar("/pedido", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
  return resposta.json();
}

/** { pago, status, etapa, valorTotal, pixCopiaECola, pixExpiraEm, pagoEm } */
export async function consultarPagamento(id, codigo) {
  return (await chamar(`/pedido/${id}/pagamento`, { headers: cabecalhoCodigo(codigo) })).json();
}

/** O cliente desistiu. Só funciona enquanto o pedido aguarda pagamento (senão lança erro 409). */
export async function cancelarPedido(id, codigo) {
  const resposta = await chamar(`/pedido/${id}/cancelar`, { method: "POST", headers: cabecalhoCodigo(codigo) });
  return resposta.json();
}

/** Dados do cupom (JSON), para montar o layout e imprimir pelo navegador. */
export async function buscarCupom(id, codigo) {
  return (await chamar(`/pedido/${id}/cupom`, { headers: cabecalhoCodigo(codigo) })).json();
}

/** Cupom em bytes ESC/POS, para enviar direto a uma impressora térmica (QZ Tray, WebUSB...). */
export async function buscarCupomEscPos(id, codigo) {
  return (await chamar(`/pedido/${id}/cupom/escpos`, { headers: cabecalhoCodigo(codigo) })).arrayBuffer();
}

/**
 * Consulta o pagamento a cada 3 s até ele ser pago ou cancelado.
 * Devolve uma função que interrompe a consulta (chame ao sair da tela).
 *   aoMudar(estado)   a cada consulta (use estado.etapa para trocar a mensagem da tela)
 *   aoPagar(estado)   pago: busque o cupom e imprima
 *   aoCancelar(estado) cancelado (QR Code vencido, maquininha sem resposta...)
 *   aoErro(erro)      falha de rede repetida, pedido não encontrado ou tempo esgotado
 */
export function acompanharPagamento(id, codigo, opcoes) {
  const { aoMudar, aoPagar, aoCancelar, aoErro, intervaloMs = 3000, limiteMs = 6 * 60 * 1000 } = opcoes;
  const inicio = Date.now();
  let parado = false;
  let falhasSeguidas = 0;

  async function ciclo() {
    if (parado) return;
    try {
      const estado = await consultarPagamento(id, codigo);
      falhasSeguidas = 0;
      if (aoMudar) aoMudar(estado);
      if (estado.pago) { parado = true; if (aoPagar) aoPagar(estado); return; }
      if (estado.status === "CANCELADO") { parado = true; if (aoCancelar) aoCancelar(estado); return; }
    } catch (erro) {
      falhasSeguidas++;
      if (erro.status === 404 || falhasSeguidas >= 5) {
        parado = true;
        if (aoErro) aoErro(erro);
        return;
      }
    }
    if (Date.now() - inicio > limiteMs) {
      parado = true;
      if (aoErro) aoErro(new Error("Tempo esgotado aguardando o pagamento"));
      return;
    }
    setTimeout(ciclo, intervaloMs);
  }
  ciclo();
  return () => { parado = true; };
}

// ---------------------------------------------------------------- impressão pelo navegador

function esc(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function moeda(valor) {
  return Number(valor).toFixed(2).replace(".", ",");
}

/**
 * Imprime o cupom pela impressora do Windows. Para sair sem janela de confirmação, abra o Chrome
 * assim:  chrome.exe --kiosk --kiosk-printing http://seu-totem
 * Veja o CSS de impressão no INTEGRACAO-TOTEM.md.
 */
export function imprimirCupom(cupom) {
  const linhas = cupom.itens
    .map(i => `<tr><td>${esc(i.descricao)}</td><td class="dir">R$ ${moeda(i.valor)}</td></tr>`)
    .join("");
  const data = cupom.dataHora ? new Date(cupom.dataHora).toLocaleString("pt-BR") : "";

  let area = document.getElementById("area-impressao");
  if (!area) {
    area = document.createElement("div");
    area.id = "area-impressao";
    document.body.appendChild(area);
  }
  area.innerHTML = `
    <h2>TRILO</h2>
    <p>Pedido: <strong>${esc(cupom.numero)}</strong></p>
    <p>${esc(data)}</p>
    <p>${esc(cupom.consumo)}</p>
    ${cupom.horarioRetirada ? `<p><strong>RETIRAR AS ${esc(cupom.horarioRetirada)}</strong></p>` : ""}
    <hr>
    <table>${linhas}</table>
    <hr>
    <p class="total">TOTAL R$ ${moeda(cupom.total)}</p>
    <p>Pagamento: ${esc(cupom.formaPagamento)}</p>
    ${cupom.aviso ? `<p class="aviso">${esc(cupom.aviso)}</p>` : ""}
  `;
  window.print();
}
