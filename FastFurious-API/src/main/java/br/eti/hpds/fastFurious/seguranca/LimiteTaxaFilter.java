package br.eti.hpds.fastFurious.seguranca;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Limita, por endereço IP, quantas vezes por minuto se pode chamar:
 *  - POST /auth/login  (barra tentativa de adivinhar senha);
 *  - POST /pedido      (cada pedido pode gerar uma cobrança/QR Code; barra abuso).
 * Contagem em memória: vale para uma única instância do servidor. Atrás de um proxy reverso,
 * configure server.forward-headers-strategy=framework para enxergar o IP real do cliente.
 */
public class LimiteTaxaFilter extends OncePerRequestFilter {

    private static final long JANELA_MS = 60_000L;

    private final int maximoLogin;
    private final int maximoPedido;
    private final Map<String, long[]> contadores = new ConcurrentHashMap<>();

    public LimiteTaxaFilter(int maximoLogin, int maximoPedido) {
        this.maximoLogin = maximoLogin;
        this.maximoPedido = maximoPedido;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {

        int limite = limiteDaRequisicao(request);
        if (limite > 0) {
            long agora = System.currentTimeMillis();
            String chave = request.getRequestURI() + " " + request.getRemoteAddr();

            long[] janela = contadores.compute(chave, (k, atual) -> {
                if (atual == null || agora - atual[0] >= JANELA_MS) {
                    return new long[] {agora, 1};
                }
                atual[1]++;
                return atual;
            });

            if (contadores.size() > 5000) {
                contadores.values().removeIf(j -> agora - j[0] >= JANELA_MS);
            }

            if (janela[1] > limite) {
                response.setHeader("Retry-After", "60");
                RespostaSeguranca.escreverJson(response, 429, "Muitas requisições. Aguarde um minuto e tente de novo.");
                return;
            }
        }
        chain.doFilter(request, response);
    }

    private int limiteDaRequisicao(HttpServletRequest request) {
        if (!"POST".equals(request.getMethod())) {
            return 0;
        }
        String caminho = request.getRequestURI();
        if ("/auth/login".equals(caminho)) {
            return maximoLogin;
        }
        if ("/pedido".equals(caminho)) {
            return maximoPedido;
        }
        return 0;
    }
}
