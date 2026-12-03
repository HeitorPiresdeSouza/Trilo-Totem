/* =====================================================
   Trilo - Tela principal
   -----------------------------------------------------
   O cardápio vem do backend (GET /produto, via totem-api.js).
   Categorias são montadas a partir do campo "categoria" de cada
   produto (texto ou objeto { id, nome }).

   O pedido em andamento fica em localStorage "trilo_pedido":
     { itens: [{ uid, id, nome, preco, ... }], total }
   onde "id" é o id do produto no backend.
   ===================================================== */

import { listarProdutos } from "../totem-api.js";

// ----- Configurações (ajuste os nomes das suas outras telas) -----
const PAGINA_VOLTAR = "../telaTipoConsumo/telaTipoConsumo.html";   // vazio = volta no histórico do navegador
const PAGINA_APOS_CONCLUIR = "../telaItemPedido/telaItemPedido.html";

// ----- Ícones (SVG) -----
const ICONES = {
  refeicoes:
    '<svg viewBox="0 0 80 80"><path d="M14 52a26 26 0 0 1 52 0z"/><path d="M8 60h64"/><path d="M40 20v-6"/><path d="M34 14h12"/></svg>',
  salgados:
    '<svg viewBox="0 0 80 80"><path d="M12 34a28 22 0 0 1 56 0z"/><path d="M10 46c6 6 10-6 15 0s10-6 15 0 10-6 15 0 10-6 15 0"/><path d="M12 58h56v2a8 8 0 0 1-8 8H20a8 8 0 0 1-8-8z"/></svg>',
  bebidas:
    '<svg viewBox="0 0 80 80"><path d="M14 30h40v18a14 14 0 0 1-14 14H28a14 14 0 0 1-14-14z"/><path d="M54 36h6a8 8 0 0 1 0 16h-8"/><path d="M8 72h56"/></svg>',
  padrao:
    '<svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="26"/><path d="M28 40h24M40 28v24"/></svg>'
};

// ----- Estado -----
let categorias = [];
let produtos = [];
let categoriaAtiva = null;
let pedido = []; // [{ id, nome, preco, qtd }]

// ----- Elementos -----
const elCategorias = document.getElementById("categorias");
const elProdutos = document.getElementById("produtos");
const elTela = document.querySelector(".tela");
const elResumo = document.getElementById("resumo");
const elResumoConteudo = document.getElementById("resumoConteudo");
const elResumoTexto = document.getElementById("resumoTexto");
const elResumoItens = document.getElementById("resumoItens");
const btnSeta = document.getElementById("btnSeta");
const btnVoltar = document.getElementById("btnVoltar");
const btnCancelar = document.getElementById("btnCancelar");
const btnConcluir = document.getElementById("btnConcluir");

// ----- Utilidades -----
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function escapar(texto) {
  const div = document.createElement("div");
  div.textContent = texto;
  return div.innerHTML;
}

// ----- Carregar dados (do backend) -----
function semAcento(texto) {
  return String(texto).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

// Converte a resposta do backend para o formato que a tela usa.
function adaptarCardapio(lista) {
  const mapa = new Map();
  const itens = [];

  lista.forEach((p) => {
    if (p.ativo === false || p.disponivel === false) return;

    const bruta = p.categoria ?? "Outros";
    const nomeCategoria =
      typeof bruta === "object" ? (bruta.nome ?? bruta.descricao ?? "Outros") : String(bruta);
    const chave = semAcento(nomeCategoria);

    if (!mapa.has(chave)) {
      mapa.set(chave, { id: mapa.size + 1, nome: nomeCategoria, icone: ICONES[chave] ? chave : "padrao" });
    }

    itens.push({
      id: p.id,
      categoriaId: mapa.get(chave).id,
      // Campos reais do backend (entidade Produto): name, descricao, valor, categoria, imagem, qtd
      nome: p.name ?? p.nome ?? p.descricao ?? "",
      preco: Number(p.valor ?? p.preco ?? 0),
      imagem: p.imagem ?? p.imagemUrl ?? "",
      detalhes: p.descricao ?? p.detalhes ?? ""
    });
  });

  return { categorias: Array.from(mapa.values()), produtos: itens };
}

async function carregarDados() {
  const resposta = await listarProdutos();
  const lista = Array.isArray(resposta) ? resposta : (resposta.content ?? []);
  const cardapio = adaptarCardapio(lista);

  categorias = cardapio.categorias;
  produtos = cardapio.produtos;
  categoriaAtiva = categorias.length ? categorias[0].id : null;
}

// ----- Categorias -----
function renderizarCategorias() {
  elCategorias.innerHTML = "";

  categorias.forEach((cat) => {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "categoria" + (cat.id === categoriaAtiva ? " ativa" : "");
    botao.dataset.id = cat.id;
    botao.innerHTML = (ICONES[cat.icone] || ICONES.padrao) + "<span>" + escapar(cat.nome) + "</span>";
    elCategorias.appendChild(botao);
  });
}

elCategorias.addEventListener("click", (e) => {
  const botao = e.target.closest(".categoria");
  if (!botao) return;
  categoriaAtiva = Number(botao.dataset.id);
  renderizarCategorias();
  renderizarProdutos();
  elProdutos.scrollTop = 0;
});

// ----- Produtos -----
function renderizarProdutos() {
  elProdutos.innerHTML = "";

  const lista = produtos.filter((p) => p.categoriaId === categoriaAtiva);

  lista.forEach((p) => {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "produto";
    botao.dataset.id = p.id;
    botao.innerHTML =
      (p.imagem ? '<img src="' + escapar(p.imagem) + '" alt="">' : "") +
      '<span class="produto-nome">' + escapar(p.nome) + "</span>" +
      '<span class="produto-preco">' + moeda.format(p.preco) + "</span>";
    elProdutos.appendChild(botao);
  });

  // Quadrados vazios enquanto não houver produtos cadastrados
  const faltam = Math.max(4 - lista.length, 0);
  for (let i = 0; i < faltam; i++) {
    const vazio = document.createElement("div");
    vazio.className = "produto-vazio";
    elProdutos.appendChild(vazio);
  }
}

elProdutos.addEventListener("click", (e) => {
  const botao = e.target.closest(".produto");
  if (!botao) return;
  adicionarAoPedido(Number(botao.dataset.id));
});

// ----- Pedido -----
// Cada toque em um produto cria uma miniatura (uma unidade) no painel.
let proximoUid = 1;

const ICONE_REMOVER =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/></svg>';

function adicionarAoPedido(idProduto) {
  const produto = produtos.find((p) => p.id === idProduto);
  if (!produto) return;

  pedido.push({
    uid: proximoUid++,
    id: produto.id,
    nome: produto.nome,
    preco: produto.preco,
    imagem: produto.imagem || "",
    detalhes: produto.detalhes || ""
  });

  renderizarPedido();
  definirPainelAberto(true);
  elResumoItens.scrollLeft = elResumoItens.scrollWidth; // mostra a miniatura nova
}

function removerDoPedido(uid) {
  pedido = pedido.filter((i) => i.uid !== uid);
  renderizarPedido();
}

elResumoItens.addEventListener("click", (e) => {
  const botao = e.target.closest("[data-remover]");
  if (!botao) return;
  removerDoPedido(Number(botao.dataset.remover));
});

// Roda do mouse rola as miniaturas na horizontal (útil para testar no computador)
elResumoItens.addEventListener(
  "wheel",
  (e) => {
    if (e.deltaY !== 0) {
      elResumoItens.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  },
  { passive: false }
);

// ----- Painel (seta para baixo/cima) -----
function definirPainelAberto(aberto) {
  elResumo.classList.toggle("recolhido", !aberto);
  elTela.classList.toggle("aberto", aberto);
  elResumoConteudo.inert = !aberto;
  btnSeta.setAttribute("aria-expanded", String(aberto));
  btnSeta.setAttribute("aria-label", aberto ? "Recolher pedido" : "Mostrar pedido");
}

btnSeta.addEventListener("click", () => {
  definirPainelAberto(elResumo.classList.contains("recolhido"));
});

function renderizarPedido() {
  elResumoItens.innerHTML = "";

  const vazio = pedido.length === 0;
  elResumo.classList.toggle("vazio", vazio);
  btnConcluir.disabled = vazio;

  if (vazio) {
    elResumoTexto.textContent = "Seu pedido está vazio";
    return;
  }

  pedido.forEach((item) => {
    const li = document.createElement("li");
    li.className = "miniatura";
    li.innerHTML =
      '<button type="button" class="miniatura-remover" data-remover="' + item.uid +
      '" aria-label="Remover ' + escapar(item.nome) + '">' + ICONE_REMOVER + "</button>" +
      (item.imagem
        ? '<img src="' + escapar(item.imagem) + '" alt="' + escapar(item.nome) + '">'
        : '<span class="miniatura-nome">' + escapar(item.nome) + "</span>") +
      '<span class="miniatura-preco">' + moeda.format(item.preco) + "</span>";
    elResumoItens.appendChild(li);
  });

  const total = pedido.reduce((soma, i) => soma + i.preco, 0);
  const qtd = pedido.length;
  elResumoTexto.textContent =
    "Total do pedido: " + moeda.format(total) + " (" + qtd + (qtd === 1 ? " item)" : " itens)");
}

// ----- Botões -----
btnVoltar.addEventListener("click", () => {
  if (PAGINA_VOLTAR) {
    window.location.href = PAGINA_VOLTAR;
  } else {
    window.history.back();
  }
});

// Abre o modal. "Sim" esquece tudo e vai para a telaDescanso; "Não" não muda nada aqui.
btnCancelar.addEventListener("click", () => {
  abrirModalCancelar();
});

btnConcluir.addEventListener("click", () => {
  if (pedido.length === 0) return;

  const total = pedido.reduce((soma, i) => soma + i.preco, 0);
  localStorage.setItem("trilo_pedido", JSON.stringify({ itens: pedido, total: total }));

  if (PAGINA_APOS_CONCLUIR) {
    window.location.href = PAGINA_APOS_CONCLUIR;
  } else {
    window.alert("Pedido concluído! Defina PAGINA_APOS_CONCLUIR no arquivo telaPrincipal.js para ir à próxima tela.");
  }
});

// ----- Logo: se a imagem não existir, mostra o texto "Trilo" -----
const logo = document.getElementById("logo");
const logoTexto = document.getElementById("logoTexto");
logo.addEventListener("error", () => {
  logo.hidden = true;
  logoTexto.hidden = false;
});

// ----- Início -----
renderizarPedido();
definirPainelAberto(true);
iniciar();

async function iniciar() {
  elProdutos.innerHTML = '<p style="grid-column:1/-1;padding:40px;text-align:center;font-size:24px">Carregando cardápio...</p>';
  try {
    await carregarDados();
    renderizarCategorias();
    renderizarProdutos();
  } catch (erro) {
    console.error("Falha ao carregar o cardápio:", erro);
    elProdutos.innerHTML =
      '<div style="grid-column:1/-1;padding:40px;text-align:center;font-size:24px">' +
      "<p>Não foi possível carregar o cardápio.</p>" +
      '<button type="button" id="btnRecarregar" style="margin-top:20px;padding:14px 32px;font-size:22px;border-radius:28px;border:3px solid #E5A7A7;background:transparent;cursor:pointer">Tentar novamente</button>' +
      "</div>";
    document.getElementById("btnRecarregar").addEventListener("click", iniciar);
  }
}
