# Cozinha (TriloCozinha) ligada ao backend

## O que mudou

| Arquivo | Mudança |
|---|---|
| `cozinha-api.js` (novo, na raiz) | Login, lista de pedidos, entrega, histórico e cadastro de item. É a única parte que fala com o servidor |
| `telaInicio/teIanicial.html` | Formulário de login, aviso de erro, botão **Sair** (no modal) e scripts como módulos |
| `telaInicio/telaInicial.js` | Pedidos reais (ABERTO e PRONTO), atualização a cada 5 s, bip de pedido novo, botão **Entregue** ligado ao servidor |
| `telaInicio/modal.js` | "Pedidos Entregues" lido do servidor |
| `telaPedidos/telaPedidos.js` | Histórico completo lido do servidor |
| `telaCadastro/telaCadastro.js` | **Confirmar** cadastra o item no servidor (só o gerente) |
| `telaInicial.css`, `modal.css` | Estilos do login, do aviso, do tipo de consumo e do botão Sair |

`telaLateral/` não foi alterada: ela carrega um `pedidos.js` que não existe no projeto e não é usada por nenhuma tela.

## Como funciona

1. Ao abrir, a tela pede **usuário e senha** (um usuário com papel COZINHA, criado pelo gerente em `POST /usuarios`).
2. A lista mostra os pedidos **já pagos**, do mais antigo para o mais novo. Dinheiro só aparece depois que o caixa confirma.
3. **Entregue** envia ao servidor: se o pedido ainda está ABERTO, passa por PRONTO e depois ENTREGUE (o servidor exige essa ordem).
4. Pedido cancelado ou estornado some da lista sozinho. Pedido novo aparece sozinho, com um bip.
5. A sessão vale 8 horas; quando vence, a tela pede o login de novo. **Sair** fica no menu dos 3 pontinhos.

## Como abrir (importante)

Os scripts agora são **módulos**: não funcionam abrindo o HTML direto do disco (`file://`). Use um servidor:

- **Live Server** (VS Code) com a **pasta `TriloCozinha` como raiz**, porque as imagens usam o caminho `/public/images/...`.
  Abra `http://127.0.0.1:5500/telaInicio/teIanicial.html`.
- No backend, libere esse endereço no `application.properties`, **idêntico, inclusive a porta**:
  `seguranca.cors.origens=http://127.0.0.1:5500,http://localhost:5500`
- O endereço do backend está em `cozinha-api.js` (`API_URL`, hoje `http://localhost:8080`).

## Quem pode cadastrar item

O backend só deixa o **GERENTE** criar produtos. Na tela de cadastro, quem entrou como cozinha vê um aviso e o botão
fica desligado. Para cadastrar: **Sair** e entrar com o usuário de gerente. A tela só pede categoria, nome e preço;
o servidor exige descrição, então o nome é usado também como descrição.
Se você quiser que a cozinha também cadastre, é uma mudança no backend (regra em `SegurancaConfig`).

## Pontos para você conferir

- **Categorias do cadastro** (`refeicoes`, `salgados`, `bebidas`, `doces`, `Snacks`): o texto vai como está para o cardápio
  do totem. `Snacks` está com letra maiúscula e as outras não; se o totem agrupa por texto, padronize.
- O histórico ("Ver todos pedidos") mostra **todos** os entregues; com muito uso vai ficar longo (o backend ainda não pagina).
- O botão "Limpar lista" do modal só esconde os itens neste aparelho; o histórico completo continua no servidor.

## Confirmar pagamento em dinheiro (novo)

Quando o cliente pede em dinheiro no totem, o pedido aparece no topo da tela da cozinha, no quadro
**"Aguardando pagamento em dinheiro"**, com o número, o valor e os itens. Ao receber o dinheiro, toque em **Recebi**:
o pedido entra na fila "Em Atendimento" e o quadro some quando não há mais ninguém esperando. Pedido novo em dinheiro toca um bip.

O backend agora deixa o papel COZINHA chamar `PUT /pedido/confirmarPagamentoDinheiro/{id}` (antes só CAIXA e GERENTE).
