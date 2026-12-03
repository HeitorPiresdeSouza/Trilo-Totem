package br.eti.hpds.fastFurious.seguranca;

import br.eti.hpds.fastFurious.controller.TerminalAuth;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Autentica o app da maquininha: quem manda o X-Terminal-Token certo em /terminal/** recebe o papel
 * TERMINAL. Não é um @Component de propósito (seria registrado duas vezes); é criado na SegurancaConfig.
 */
public class TokenTerminalFilter extends OncePerRequestFilter {

    private final ObjectProvider<TerminalAuth> terminalAuth;

    public TokenTerminalFilter(ObjectProvider<TerminalAuth> terminalAuth) {
        this.terminalAuth = terminalAuth;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {

        if (request.getRequestURI().startsWith("/terminal/")) {
            TerminalAuth auth = terminalAuth.getIfAvailable();
            if (auth != null && auth.valido(request.getHeader("X-Terminal-Token"))) {
                SecurityContext contexto = SecurityContextHolder.createEmptyContext();
                contexto.setAuthentication(new UsernamePasswordAuthenticationToken(
                        "terminal", null, List.of(new SimpleGrantedAuthority("ROLE_TERMINAL"))));
                SecurityContextHolder.setContext(contexto);
            }
        }
        chain.doFilter(request, response);
    }
}
