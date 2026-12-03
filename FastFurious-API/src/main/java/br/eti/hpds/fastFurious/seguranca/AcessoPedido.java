package br.eti.hpds.fastFurious.seguranca;

import br.eti.hpds.fastFurious.domain.model.Pedido;
import br.eti.hpds.fastFurious.domain.repository.PedidoRepository;
import br.eti.hpds.fastFurious.exceptionhandler.RegraNegocioException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/**
 * O totem não tem login. Cada pedido nasce com um código de acesso aleatório (devolvido só na
 * criação); para consultar o pagamento ou o cupom o totem envia esse código no header
 * X-Codigo-Pedido. Sem isso, qualquer pessoa poderia varrer os números de pedido 1, 2, 3...
 * Caixa e gerente consultam sem o código. Erro sempre 404, para não revelar se o pedido existe.
 */
@Component
public class AcessoPedido {

    private final PedidoRepository pedidos;

    public AcessoPedido(PedidoRepository pedidos) {
        this.pedidos = pedidos;
    }

    public void exigir(Long pedidoId, String codigo) {
        if (ehFuncionarioDoCaixa()) {
            return;
        }
        boolean ok = codigo != null && !codigo.isBlank()
                && pedidos.findById(pedidoId)
                        .map(Pedido::getCodigoAcesso)
                        .filter(esperado -> MessageDigest.isEqual(
                                esperado.getBytes(StandardCharsets.UTF_8),
                                codigo.getBytes(StandardCharsets.UTF_8)))
                        .isPresent();
        if (!ok) {
            throw new RegraNegocioException(HttpStatus.NOT_FOUND, "Pedido não encontrado");
        }
    }

    private boolean ehFuncionarioDoCaixa() {
        Authentication autenticacao = SecurityContextHolder.getContext().getAuthentication();
        if (autenticacao == null) {
            return false;
        }
        return autenticacao.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .anyMatch(papel -> papel.equals("ROLE_CAIXA") || papel.equals("ROLE_GERENTE"));
    }
}
