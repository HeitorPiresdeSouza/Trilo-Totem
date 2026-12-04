/* =====================================================
   Trilo - Pagamento com PIX (telaPix)
   ===================================================== */

import { iniciarPagamento, trocarFormaDePagamento } from "../totem-fluxo.js";

// ----- Configurações (ajuste os nomes das suas outras telas) -----

const USAR_DADOS_DE_EXEMPLO = false;              // só para testar sem passar pelas telas anteriores
const TOTAL_EXEMPLO = 40.9;                      // mesmo total dos itens de exemplo da telaItemPedido

// ----- Total do pedido (o mesmo valor mostrado na telaItemPedido) -----
const numero = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function totalDoPedido() {
  const bruto = localStorage.getItem("trilo_pedido");

  if (bruto === null) {
    return USAR_DADOS_DE_EXEMPLO ? TOTAL_EXEMPLO : 0;
  }

  try {
    const dados = JSON.parse(bruto);
    const itens = Array.isArray(dados.itens) ? dados.itens : [];
    return itens.reduce((soma, i) => soma + Number(i.preco || 0), 0);
  } catch (e) {
    return 0;
  }
}

document.getElementById("total").textContent = "Total " + numero.format(totalDoPedido());

// ----- Trocar forma de pagamento -----
// Cancela o pedido pendente no backend e volta para a escolha. Os itens e o horário continuam guardados.
document.getElementById("btnTrocar").addEventListener("click", () => {
  trocarFormaDePagamento();
});

// ----- Cria o pedido no backend e acompanha o pagamento -----
iniciarPagamento({
  forma: "pix",
  aoCriar(pedido) {
    // PIX: mostra o QR Code gerado pelo backend no lugar da ilustração
    if (pedido.pixQrCodeImagem) {
      const caixa = document.querySelector(".instrucao");
      const img = document.createElement("img");
      img.className = "pix-qr";
      img.alt = "QR Code PIX";
      img.src = pedido.pixQrCodeImagem.startsWith("data:")
        ? pedido.pixQrCodeImagem
        : "data:image/png;base64," + pedido.pixQrCodeImagem;
      caixa.prepend(img);
      caixa.classList.add("com-qr");
      document.querySelector(".instrucao-texto").textContent = "Escaneie o QR code com o app do seu banco";
    }
  }
});
