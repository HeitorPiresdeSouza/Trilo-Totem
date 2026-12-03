package br.eti.hpds.fastFurious.domain.model;

public enum PapelUsuario {
    CAIXA,    // confirma pagamento em dinheiro, reimprime cupom
    COZINHA,  // vê os pedidos e marca PRONTO / ENTREGUE
    GERENTE   // tudo: estorno, produtos, usuários, exclusões
}
