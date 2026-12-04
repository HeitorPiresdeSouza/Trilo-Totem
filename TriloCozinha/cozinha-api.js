// Funções para a tela da COZINHA falar com o backend FastFurious.
// Use como módulo:  <script type="module"> import { ... } from "./cozinha-api.js"; </script>
//
// A cozinha PRECISA de login (usuário com papel COZINHA, criado pelo gerente em POST /usuarios).
// O token fica em sessionStorage: some ao fechar a aba e vale 8 horas no máximo.

export const API_URL = "http://localhost:8080";

const CHAVE = "trilo_cozinha_sessao";

function lerSessao() {
  try { return JSON.parse(sessionStorage.getItem(CHAVE)); } catch (e) { return null; }
}

export function estaLogado() {
  const s = lerSessao();
  return !!(s && s.token && new Date(s.expiraEm).getTime() > Date.now());
}

export function usuarioLogado() {
  const s = lerSessao();
  return s ? s.usuario : null;
}

/** "COZINHA", "CAIXA" ou "GERENTE" (null se não houver login). */
export function papelLogado() {
  const s = lerSessao();
  return s ? s.papel : null;
}

export function sair() {
  sessionStorage.removeItem(CHAVE);
}

async function chamar(caminho, opcoes = {}, comToken = true) {
  const headers = { ...(opcoes.headers || {}) };
  if (comToken) {
    const s = lerSessao();
    if (s && s.token) headers["Authorization"] = "Bearer " + s.token;
  }
  const resposta = await fetch(API_URL + caminho, { ...opcoes, headers });
  if (resposta.status === 401 && comToken) {
    sair(); // token vencido ou inválido: obriga um novo login
  }
  if (!resposta.ok) {
    let detalhe = {};
    try { detalhe = await resposta.json(); } catch (e) { /* sem corpo */ }
    const erro = new Error(detalhe.titulo || ("Erro " + resposta.status));
    erro.status = resposta.status;   // 401 = faça login de novo; 403 = sem permissão
    erro.detalhe = detalhe;
    throw erro;
  }
  return resposta;
}

/** Faz o login. Lança erro 401 se usuário/senha estiverem errados e 429 se errou muitas vezes. */
export async function entrar(usuario, senha) {
  const resposta = await chamar("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usuario, senha }),
  }, false);
  const dados = await resposta.json();
  if (dados.papel !== "COZINHA" && dados.papel !== "GERENTE" && dados.papel !== "CAIXA") {
    throw new Error("Este usuário não pode usar a cozinha");
  }
  sessionStorage.setItem(CHAVE, JSON.stringify({
    token: dados.token, expiraEm: dados.expiraEm, usuario: dados.usuario, papel: dados.papel,
  }));
  return { usuario: dados.usuario, papel: dados.papel };
}

/**
 * Pedidos de um status. ATENÇÃO: o backend responde 204 (sem corpo) quando não há nenhum;
 * aqui isso vira uma lista vazia.
 */
async function listarPorStatus(status) {
  const resposta = await chamar("/pedido/status/" + status);
  if (resposta.status === 204) return [];
  return resposta.json();
}

/** Pagos e aguardando preparo (é o que a cozinha precisa ver). Dinheiro só aparece depois que o caixa confirma. */
export function pedidosAbertos() { return listarPorStatus("ABERTO"); }

/**
 * Pedidos em DINHEIRO que o cliente já fez no totem e ainda não pagou no caixa.
 * (AGUARDANDO_PAGAMENTO também tem pedidos de PIX/cartão; esses se resolvem sozinhos e ficam de fora.)
 */
export async function pedidosAguardandoDinheiro() {
  const todos = await listarPorStatus("AGUARDANDO_PAGAMENTO");
  return todos.filter(p => p.pagamento === "DINHEIRO");
}

/**
 * Confirma que o dinheiro foi recebido. O pedido passa para ABERTO e entra na fila da cozinha.
 * Lança erro 409/422 se o pedido já não está mais esperando (cancelado por tempo, já pago...).
 */
export async function confirmarPagamentoDinheiro(id) {
  return (await chamar("/pedido/confirmarPagamentoDinheiro/" + id, { method: "PUT" })).json();
}

/** Prontos, esperando o cliente retirar. */
export function pedidosProntos() { return listarPorStatus("PRONTO"); }

/** Já entregues (histórico completo; o campo dataEntregue traz o horário). */
export function pedidosEntregues() { return listarPorStatus("ENTREGUE"); }

export async function marcarPronto(id) {
  return (await chamar("/pedido/atualizaStatus/" + id, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "PRONTO" }),
  })).json();
}

export async function marcarEntregue(id) {
  return (await chamar("/pedido/atualizaStatus/" + id, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "ENTREGUE" }),
  })).json();
}

/**
 * Marca como ENTREGUE. O backend exige a ordem ABERTO -> PRONTO -> ENTREGUE; se o pedido ainda está
 * ABERTO, passa por PRONTO antes. Se outra pessoa já tinha marcado PRONTO (409), segue em frente.
 * Recebe { id, status }.
 */
export async function entregarPedido(pedido) {
  if (pedido.status === "ABERTO") {
    try {
      await marcarPronto(pedido.id);
    } catch (erro) {
      if (erro.status !== 409) throw erro;
    }
  }
  return marcarEntregue(pedido.id);
}

/**
 * Cadastra um item no cardápio. SÓ O GERENTE pode (o backend responde 403 para os outros papéis).
 * O backend exige descrição; como a tela só pede o nome, a descrição repete o nome.
 */
export async function criarProduto({ nome, categoria, preco }) {
  return (await chamar("/produto", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: nome, descricao: nome, categoria, valor: preco }),
  })).json();
}

const NOME_CONSUMO = { LOCAL: "Comer aqui", LEVAR: "Para levar", ENTREGA: "Entrega" };

/** Converte o pedido do backend no formato simples que a tela da cozinha costuma usar. */
export function paraCozinha(pedido) {
  return {
    id: pedido.id,
    numero: pedido.id,                       // o mesmo número impresso no cupom
    status: pedido.status,
    consumo: (NOME_CONSUMO[pedido.consumo] || pedido.consumo)
      + (pedido.horarioRetirada ? " · retirar às " + pedido.horarioRetirada : ""),
    retirada: pedido.horarioRetirada || null,   // "HH:mm" (pedido agendado)
    total: pedido.valorTotal,
    horario: pedido.dataPagamento || pedido.dataAbertura,
    entregueEm: pedido.dataEntregue || null,
    itens: (pedido.listaItens || []).map(i => ({
      quantidade: i.quantidade,
      nome: (i.produto && (i.produto.name || i.produto.descricao)) || "Item",
    })),
  };
}

/**
 * Atualiza a tela a cada 5 s. Devolve uma função que para a consulta.
 *   aoAtualizar({ abertos, prontos, aguardandoDinheiro })   listas já convertidas por paraCozinha
 *   aoSessaoExpirar()                   o token venceu: mostre a tela de login
 *   aoErro(erro)                        falha de rede (a consulta continua tentando)
 */
export function acompanharPedidos({ aoAtualizar, aoSessaoExpirar, aoErro, intervaloMs = 5000 }) {
  let parado = false;
  async function ciclo() {
    if (parado) return;
    try {
      const [abertos, prontos, aguardando] = await Promise.all([
        pedidosAbertos(),
        pedidosProntos(),
        // se só esta consulta falhar, a fila da cozinha continua funcionando
        pedidosAguardandoDinheiro().catch(e => { if (e.status === 401) throw e; return []; }),
      ]);
      if (aoAtualizar) {
        aoAtualizar({
          abertos: abertos.map(paraCozinha),
          prontos: prontos.map(paraCozinha),
          aguardandoDinheiro: aguardando.map(paraCozinha),
        });
      }
    } catch (erro) {
      if (erro.status === 401 || erro.status === 403) {
        parado = true;
        if (aoSessaoExpirar) aoSessaoExpirar(erro);
        return;
      }
      if (aoErro) aoErro(erro);
    }
    if (!parado) setTimeout(ciclo, intervaloMs);
  }
  ciclo();
  return () => { parado = true; };
}
