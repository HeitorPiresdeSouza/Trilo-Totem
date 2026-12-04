/* =====================================================
   Trilo - Fluxo de pagamento do totem (compartilhado)
   -----------------------------------------------------
   Usado pelas telas telaPix, telaCartaoCredito e telaDinheiro.
   Faz a ponte entre o que o cliente escolheu (guardado em
   localStorage) e o backend, usando as funções do totem-api.js:

     criarPedido  ->  acompanharPagamento  ->  buscarCupom + imprimirCupom

   Uso em cada tela (precisa de <script type="module">):

     import { iniciarPagamento, trocarFormaDePagamento } from "../totem-fluxo.js";
     iniciarPagamento({ forma: "pix", aoCriar: (pedido) => { ... } });
   ===================================================== */

import {
  criarPedido,
  cancelarPedido,
  buscarCupom,
  imprimirCupom,
  acompanharPagamento,
} from "./totem-api.js";

// ----- Configurações -----
const PAGINA_DESCANSO = "../telaDescanso/telaDescanso.html";
const PAGINA_PAGAMENTO = "../telaPagamento/telaPagamento.html";

const SEGUNDOS_ATE_DESCANSO = 10;        // depois de pago, volta sozinho para a tela de descanso
const SEGUNDOS_ATE_DESCANSO_ERRO = 60;   // depois de cancelado/vencido, idem

// Quanto tempo esperar o pagamento antes de desistir (o padrão do totem-api.js é 6 min).
// Dinheiro precisa de mais: o cliente vai ao caixa pagar.
const LIMITE_MS = { pix: 6 * 60 * 1000, cartao: 6 * 60 * 1000, dinheiro: 30 * 60 * 1000 };

// true  = quem imprime é o SERVIDOR, direto na impressora (impressora.modo=serial ou windows no
//         application.properties). O totem não abre o navegador para imprimir.
// false = o totem busca o cupom e imprime pelo navegador (impressora.modo=totem no servidor).
// Os dois lados precisam combinar, senão o cupom sai duas vezes ou não sai.
const IMPRESSAO_PELO_SERVIDOR = true;

// Dinheiro: imprime a "notinha" assim que o pedido é criado (a tela diz "Retire a notinha e pague no caixa").
const IMPRIMIR_NOTINHA_ANTES_NO_DINHEIRO = true;

// "agora" -> LOCAL | "agendar" (retirada em horário marcado) -> LEVAR.
// Ajuste aqui se o significado no backend for outro.
const CONSUMO_POR_TIPO = { agora: "LOCAL", agendar: "LEVAR" };

// Mensagens por etapa do pagamento (estado.etapa devolvido pelo backend).
// Preencha conforme os valores reais; o que não estiver aqui usa a mensagem padrão.
const MENSAGENS_ETAPA = {
  AGUARDANDO_PIX: "Escaneie o QR Code para pagar",
  AGUARDANDO_MAQUININHA: "Dirija-se à maquininha",
  PAGANDO_NA_MAQUININHA: "Aproxime ou insira o cartão",
  PAGAR_NO_CAIXA: "Leve a notinha ao caixa",
  PAGO: "Pagamento aprovado!",
};

// ----- Chaves do localStorage -----
const CHAVE_PEDIDO = "trilo_pedido";           // itens escolhidos (telaPrincipal / telaItemPedido)
const CHAVE_API = "trilo_pedido_api";          // pedido já criado no backend { id, codigoAcesso, ... }

// ----- Utilidades -----
const numero = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function lerJson(chave) {
  try {
    return JSON.parse(localStorage.getItem(chave));
  } catch (e) {
    return null;
  }
}

function lerItensLocais() {
  const dados = lerJson(CHAVE_PEDIDO);
  return dados && Array.isArray(dados.itens) ? dados.itens : [];
}

// A tela guarda uma "miniatura" por unidade; o backend quer { produtoId, quantidade }.
function itensParaApi(itens) {
  const porProduto = new Map();
  itens.forEach((i) => porProduto.set(i.id, (porProduto.get(i.id) || 0) + 1));
  return Array.from(porProduto, ([produtoId, quantidade]) => ({ produtoId, quantidade }));
}

function consumoParaApi() {
  const tipo = localStorage.getItem("trilo_tipo_consumo") || "agora";
  return CONSUMO_POR_TIPO[tipo] || "LOCAL";
}

// Horário escolhido na telaHorario ("HH:mm"); null se o pedido não é agendado.
function horarioParaApi() {
  if (localStorage.getItem("trilo_tipo_consumo") !== "agendar") return null;
  const h = localStorage.getItem("trilo_horario") || "";
  return /^\d{2}:\d{2}$/.test(h) ? h : null;
}

function pagamentoParaApi(forma) {
  if (forma === "pix") return "PIX";
  if (forma === "dinheiro") return "DINHEIRO";
  return localStorage.getItem("trilo_tipo_cartao") === "debito" ? "CARTAO_DEBITO" : "CARTAO_CREDITO";
}

function lerPedidoApi() {
  const p = lerJson(CHAVE_API);
  return p && p.id && p.codigoAcesso ? p : null;
}

function salvarPedidoApi(p) {
  localStorage.setItem(CHAVE_API, JSON.stringify(p));
}

// Apaga tudo que foi coletado no atendimento (mesma regra do modalCancelar)
function esquecerAtendimento() {
  Object.keys(localStorage)
    .filter((chave) => chave.startsWith("trilo_"))
    .forEach((chave) => localStorage.removeItem(chave));
  sessionStorage.clear();
}

// ----- Estilos (injetados aqui para não mexer nos CSS das telas) -----
function injetarEstilos() {
  if (document.getElementById("totem-fluxo-css")) return;
  const estilo = document.createElement("style");
  estilo.id = "totem-fluxo-css";
  estilo.textContent = `
    .status-pagamento {
      position: absolute; left: 0; right: 0; top: 800px;
      text-align: center; font-size: 24px; font-weight: 600; color: #3a3a3a;
    }
    .instrucao.com-qr { flex-direction: column; gap: 20px; height: auto; }
    .instrucao.com-qr > img:not(.pix-qr) { display: none; }
    .instrucao.com-qr .instrucao-texto { position: static; transform: none; width: 500px; font-size: 26px; }
    .pix-qr { width: 400px; height: 400px; background: #fff; padding: 16px; border-radius: 16px; image-rendering: pixelated; }

    .fluxo-fundo {
      position: absolute; inset: 0; z-index: 50; background: rgba(31, 29, 30, 0.72);
      display: flex; align-items: center; justify-content: center;
    }
    .fluxo-caixa {
      width: 600px; padding: 40px 36px; border-radius: 28px; background: #D9D9D9;
      border: 3px solid #E5A7A7; text-align: center; color: #1F1D1E;
    }
    .fluxo-titulo { font-size: 34px; font-weight: 700; margin-bottom: 16px; }
    .fluxo-texto { font-size: 24px; line-height: 1.3; margin-bottom: 10px; }
    .fluxo-numero { font-size: 64px; font-weight: 700; margin: 12px 0 18px; }
    .fluxo-botoes { display: flex; flex-direction: column; gap: 14px; margin-top: 22px; }
    .fluxo-botao {
      height: 60px; border-radius: 30px; border: 3px solid #E5A7A7; background: transparent;
      color: #1F1D1E; font-size: 22px; font-family: inherit; cursor: pointer;
    }
    .fluxo-botao.principal { background: #E5A7A7; font-weight: 700; }
    .fluxo-botao:active { background: #DFBBB1; }

    /* Impressão do cupom (80 mm, impressora térmica). Só o cupom sai no papel. */
    #area-impressao { display: none; }
    @media print {
      @page { size: 80mm auto; margin: 3mm; }
      html, body { background: #fff !important; height: auto !important; }
      body > *:not(#area-impressao) { display: none !important; }
      #area-impressao {
        display: block; width: 74mm; color: #000;
        font-family: "Courier New", monospace; font-size: 12px; line-height: 1.35;
      }
      #area-impressao h2 { text-align: center; font-size: 18px; margin-bottom: 4px; }
      #area-impressao table { width: 100%; border-collapse: collapse; }
      #area-impressao .dir { text-align: right; white-space: nowrap; }
      #area-impressao hr { border: 0; border-top: 1px dashed #000; margin: 6px 0; }
      #area-impressao .total { font-size: 15px; font-weight: bold; }
      #area-impressao .aviso { margin-top: 6px; font-weight: bold; text-align: center; }
    }
  `;
  document.head.appendChild(estilo);
}

// ----- Mensagem sob o total (estado normal de espera) -----
function definirStatus(texto) {
  let el = document.getElementById("statusPagamento");
  if (!el) {
    el = document.createElement("p");
    el.id = "statusPagamento";
    el.className = "status-pagamento";
    el.setAttribute("aria-live", "polite");
    const total = document.getElementById("total");
    (total || document.querySelector(".tela")).insertAdjacentElement("beforebegin", el);
  }
  el.textContent = texto;
}

// ----- Tela de mensagem (erro, cancelado, sucesso) -----
let temporizadorVolta = null;

function mostrarMensagem({ titulo, texto, numeroPedido, botoes = [], voltarEmSegundos = 0 }) {
  const antigo = document.getElementById("fluxoMensagem");
  if (antigo) antigo.remove();
  clearInterval(temporizadorVolta);

  const fundo = document.createElement("div");
  fundo.className = "fluxo-fundo";
  fundo.id = "fluxoMensagem";

  const caixa = document.createElement("div");
  caixa.className = "fluxo-caixa";
  caixa.setAttribute("role", "alertdialog");

  const h = document.createElement("p");
  h.className = "fluxo-titulo";
  h.textContent = titulo;
  caixa.appendChild(h);

  if (numeroPedido) {
    const n = document.createElement("p");
    n.className = "fluxo-numero";
    n.textContent = "#" + numeroPedido;
    caixa.appendChild(n);
  }

  if (texto) {
    const t = document.createElement("p");
    t.className = "fluxo-texto";
    t.textContent = texto;
    caixa.appendChild(t);
  }

  let contagem = null;
  if (voltarEmSegundos > 0) {
    contagem = document.createElement("p");
    contagem.className = "fluxo-texto";
    caixa.appendChild(contagem);
    let restante = voltarEmSegundos;
    const atualizar = () => { contagem.textContent = "Voltando ao início em " + restante + "s"; };
    atualizar();
    temporizadorVolta = setInterval(() => {
      restante--;
      if (restante <= 0) {
        clearInterval(temporizadorVolta);
        irParaDescanso();
      } else {
        atualizar();
      }
    }, 1000);
  }

  if (botoes.length) {
    const grupo = document.createElement("div");
    grupo.className = "fluxo-botoes";
    botoes.forEach((b) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "fluxo-botao" + (b.principal ? " principal" : "");
      el.textContent = b.rotulo;
      el.addEventListener("click", b.aoClicar);
      grupo.appendChild(el);
    });
    caixa.appendChild(grupo);
  }

  fundo.appendChild(caixa);
  (document.querySelector(".tela") || document.body).appendChild(fundo);
}

function irParaDescanso() {
  esquecerAtendimento();
  window.location.href = PAGINA_DESCANSO;
}

// ----- Cancelar o pedido pendente no backend -----
// Devolve true se pode seguir (cancelou, ou nem havia pedido); false se o backend recusou (409 = já em andamento/pago).
export async function descartarPedidoPendente() {
  const pedido = lerPedidoApi();
  if (!pedido) return true;
  try {
    await cancelarPedido(pedido.id, pedido.codigoAcesso);
  } catch (erro) {
    if (erro.status === 409) return false;
    // 404, rede fora etc.: o pedido vence sozinho no backend; segue em frente
  }
  localStorage.removeItem(CHAVE_API);
  return true;
}

let pararAcompanhamento = null;

// Botão "Trocar forma de pagamento": cancela o pedido pendente e volta para a escolha.
export async function trocarFormaDePagamento() {
  if (pararAcompanhamento) pararAcompanhamento();
  const podeTrocar = await descartarPedidoPendente();
  if (!podeTrocar) {
    // 409 no PIX = o QR Code ainda vale; no cartão = o pagamento está sendo feito na maquininha
    const eraPix = (lerPedidoApi() || {}).pagamento === "PIX";
    mostrarMensagem({
      titulo: eraPix ? "QR Code ainda válido" : "Pagamento em andamento",
      texto: eraPix
        ? "O QR Code expira em cerca de 1 minuto. Aguarde para trocar a forma de pagamento."
        : "Seu pagamento já está sendo processado. Aguarde alguns segundos.",
      botoes: [{ rotulo: "Ok", principal: true, aoClicar: () => window.location.reload() }],
    });
    return;
  }
  localStorage.removeItem("trilo_forma_pagamento");
  localStorage.removeItem("trilo_tipo_cartao");
  window.location.href = PAGINA_PAGAMENTO;
}

function textoDoErro(erro) {
  switch (erro.status) {
    case 422: return "Algum item do seu pedido não está mais disponível. Volte e monte o pedido de novo.";
    case 429: return "Muitos pedidos ao mesmo tempo. Tente novamente em instantes.";
    case 502: return "Não conseguimos falar com o sistema de pagamento agora.";
    case undefined: return "Sem conexão com o sistema. Chame um atendente.";
    default: return erro.message || "Não foi possível concluir.";
  }
}

// ----- Fluxo principal -----
/**
 * forma:    "pix" | "cartao" | "dinheiro"
 * aoCriar:  chamada quando o pedido existe (novo ou retomado); recebe o pedido do backend
 *           (no PIX traz pixQrCodeImagem / pixCopiaECola / pixExpiraEm)
 */
export async function iniciarPagamento({ forma, aoCriar }) {
  injetarEstilos();

  const pagamento = pagamentoParaApi(forma);

  // Pedido que já foi criado antes (recarregou a página ou voltou): reaproveita se for da mesma forma.
  let pedido = lerPedidoApi();
  if (pedido && pedido.pagamento !== pagamento) {
    await descartarPedidoPendente();
    pedido = null;
  }

  const botoesErro = (extra = []) => [
    ...extra,
    { rotulo: "Trocar forma de pagamento", aoClicar: trocarFormaDePagamento },
    { rotulo: "Voltar ao início", aoClicar: async () => { await descartarPedidoPendente(); irParaDescanso(); } },
  ];

  if (!pedido) {
    const itens = itensParaApi(lerItensLocais());
    if (itens.length === 0) {
      mostrarMensagem({
        titulo: "Seu pedido está vazio",
        texto: "Volte ao início para montar o pedido.",
        botoes: [{ rotulo: "Voltar ao início", principal: true, aoClicar: irParaDescanso }],
      });
      return;
    }

    definirStatus("Enviando seu pedido...");
    try {
      const criado = await criarPedido({ consumo: consumoParaApi(), pagamento, itens, horarioRetirada: horarioParaApi() });
      pedido = { ...criado, pagamento };
      salvarPedidoApi(pedido);
    } catch (erro) {
      definirStatus("");
      mostrarMensagem({
        titulo: "Não foi possível enviar o pedido",
        texto: textoDoErro(erro),
        botoes: botoesErro([{ rotulo: "Tentar novamente", principal: true, aoClicar: () => window.location.reload() }]),
      });
      return;
    }
  }

  if (pedido.valorTotal != null) {
    const elTotal = document.getElementById("total");
    if (elTotal) elTotal.textContent = "Total " + numero.format(Number(pedido.valorTotal));
  }
  if (aoCriar) aoCriar(pedido);
  definirStatus("Aguardando o pagamento...");

  // Dinheiro: imprime a notinha para levar ao caixa (só uma vez por pedido)
  // (com IMPRESSAO_PELO_SERVIDOR a notinha já saiu na criação do pedido, no próprio servidor)
  if (forma === "dinheiro" && IMPRIMIR_NOTINHA_ANTES_NO_DINHEIRO && !IMPRESSAO_PELO_SERVIDOR && !pedido.notinhaImpressa) {
    try {
      imprimirCupom(await buscarCupom(pedido.id, pedido.codigoAcesso));
      pedido.notinhaImpressa = true;
      salvarPedidoApi(pedido);
    } catch (erro) {
      console.warn("Não foi possível imprimir a notinha antes do pagamento:", erro);
    }
  }

  // Dinheiro: o cliente vai ao caixa pagar. O totem NÃO fica esperando (senão a tela ficaria presa
  // até 30 min): mostra o número do pedido e volta ao descanso. O caixa confirma o recebimento e o
  // pedido segue para a cozinha.
  if (forma === "dinheiro") {
    const numeroPedido = pedido.id;
    const imprimiu = IMPRESSAO_PELO_SERVIDOR || pedido.notinhaImpressa === true;
    esquecerAtendimento();
    mostrarMensagem({
      titulo: "Pedido enviado!",
      numeroPedido,
      texto: imprimiu
        ? "Leve a notinha ao caixa para pagar. Seu pedido vai para a cozinha depois do pagamento."
        : "Informe o número do seu pedido no caixa para pagar. Ele vai para a cozinha depois do pagamento.",
      voltarEmSegundos: SEGUNDOS_ATE_DESCANSO,
    });
    return;
  }

  pararAcompanhamento = acompanharPagamento(pedido.id, pedido.codigoAcesso, {
    limiteMs: LIMITE_MS[forma] || LIMITE_MS.cartao,

    aoMudar(estado) {
      console.debug("etapa do pagamento:", estado.etapa);
      definirStatus(MENSAGENS_ETAPA[estado.etapa] || "Aguardando o pagamento...");
      if (estado.valorTotal != null) {
        const elTotal = document.getElementById("total");
        if (elTotal) elTotal.textContent = "Total " + numero.format(Number(estado.valorTotal));
      }
    },

    async aoPagar() {
      definirStatus("Pagamento confirmado! Imprimindo seu cupom...");
      let numeroPedido = null;
      let imprimiu = true;
      try {
        if (IMPRESSAO_PELO_SERVIDOR) {
          // o servidor já mandou o cupom para a impressora ao confirmar o pagamento
          numeroPedido = pedido.id;
        } else {
          const cupom = await buscarCupom(pedido.id, pedido.codigoAcesso);
          numeroPedido = cupom.numero;
          imprimirCupom(cupom);
        }
      } catch (erro) {
        imprimiu = false;
        console.error("Falha ao imprimir o cupom:", erro);
      }
      esquecerAtendimento();
      mostrarMensagem({
        titulo: "Pedido confirmado!",
        numeroPedido,
        texto: imprimiu
          ? "Retire seu cupom e aguarde ser chamado."
          : "Não conseguimos imprimir o cupom. Procure um atendente.",
        voltarEmSegundos: SEGUNDOS_ATE_DESCANSO,
      });
    },

    aoCancelar() {
      localStorage.removeItem(CHAVE_API);
      mostrarMensagem({
        titulo: "Pagamento não concluído",
        texto: "O tempo acabou ou o pagamento não foi realizado. Nada foi cobrado.",
        botoes: botoesErro([{ rotulo: "Tentar novamente", principal: true, aoClicar: () => window.location.reload() }]),
        voltarEmSegundos: SEGUNDOS_ATE_DESCANSO_ERRO,
      });
    },

    aoErro(erro) {
      // Não apaga o pedido: se o cliente já pagou, o atendente precisa do número.
      mostrarMensagem({
        titulo: "Não conseguimos confirmar o pagamento",
        numeroPedido: pedido.numero ?? pedido.id,
        texto: "Se você já pagou, chame um atendente. Se não, tente novamente.",
        botoes: botoesErro([{ rotulo: "Continuar aguardando", principal: true, aoClicar: () => window.location.reload() }]),
      });
      console.error(erro);
    },
  });
}
