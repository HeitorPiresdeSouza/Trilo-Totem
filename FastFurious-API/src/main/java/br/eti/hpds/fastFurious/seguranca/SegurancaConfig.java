package br.eti.hpds.fastFurious.seguranca;

import br.eti.hpds.fastFurious.controller.TerminalAuth;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.nio.charset.StandardCharsets;
import java.util.List;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * Quem pode fazer o quê.
 *
 * Público (totem, sem login): ver produtos, criar pedido, consultar o pagamento
 * e o cupom do PRÓPRIO pedido (código de acesso), cancelar pedido não pago.
 * TERMINAL (app da maquininha): /terminal/**, com o header X-Terminal-Token.
 * COZINHA: ver pedidos, atualizar o status (PRONTO, ENTREGUE) e confirmar
 * pagamento em dinheiro. CAIXA: o da cozinha + reimprimir cupom + ver o
 * pagamento de qualquer pedido. GERENTE: tudo: estorno, produtos, usuários,
 * exclusão e alteração de pedidos. Qualquer endereço que não esteja listado
 * aqui é NEGADO.
 */
@Configuration
@EnableWebSecurity
public class SegurancaConfig {

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    private static SecretKey chave(String segredo) {
        byte[] bytes = segredo.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) {
            throw new IllegalStateException("seguranca.jwt.segredo precisa ter ao menos 32 caracteres");
        }
        return new SecretKeySpec(bytes, "HmacSHA256");
    }

    @Bean
    public JwtEncoder jwtEncoder(@Value("${seguranca.jwt.segredo}") String segredo) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(chave(segredo)));
    }

    @Bean
    public JwtDecoder jwtDecoder(@Value("${seguranca.jwt.segredo}") String segredo) {
        return NimbusJwtDecoder.withSecretKey(chave(segredo)).macAlgorithm(MacAlgorithm.HS256).build();
    }

    /**
     * O papel vem na claim "papel" do token e vira ROLE_CAIXA, ROLE_COZINHA ou
     * ROLE_GERENTE.
     */
    @Bean
    public JwtAuthenticationConverter jwtAuthenticationConverter() {
        JwtGrantedAuthoritiesConverter autoridades = new JwtGrantedAuthoritiesConverter();
        autoridades.setAuthoritiesClaimName("papel");
        autoridades.setAuthorityPrefix("ROLE_");
        JwtAuthenticationConverter conversor = new JwtAuthenticationConverter();
        conversor.setJwtGrantedAuthoritiesConverter(autoridades);
        return conversor;
    }

    /**
     * Origens (sites) autorizadas a chamar a API pelo navegador. Vazio = só o
     * mesmo endereço.
     */
    @Bean
    public CorsConfigurationSource corsConfigurationSource(
            @Value("${seguranca.cors.origens:}") List<String> origens) {
        CorsConfiguration cors = new CorsConfiguration();
        cors.setAllowedOrigins(origens);
        cors.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        cors.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Codigo-Pedido"));
        cors.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource fonte = new UrlBasedCorsConfigurationSource();
        fonte.registerCorsConfiguration("/**", cors);
        return fonte;
    }

    @Bean
    public SecurityFilterChain filtros(
            HttpSecurity http,
            JwtAuthenticationConverter conversor,
            @Qualifier("corsConfigurationSource") CorsConfigurationSource cors,
            ObjectProvider<TerminalAuth> terminalAuth,
            @Value("${seguranca.ferramentas-dev:false}") boolean ferramentasDev,
            @Value("${seguranca.limite.login-por-minuto:10}") int limiteLogin,
            @Value("${seguranca.limite.pedido-por-minuto:30}") int limitePedido) throws Exception {

        http
                .cors(c -> c.configurationSource(cors))
                .csrf(csrf -> csrf.disable()) // API sem cookie de sessão: o token vai no header Authorization
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .headers(h -> {
                    if (ferramentasDev) {
                        h.frameOptions(f -> f.sameOrigin()); // o console do H2 usa frames
                    }
                })
                .exceptionHandling(e -> e
                .authenticationEntryPoint(RespostaSeguranca.naoAutenticado())
                .accessDeniedHandler(RespostaSeguranca.semPermissao()))
                .oauth2ResourceServer(o -> o
                .jwt(j -> j.jwtAuthenticationConverter(conversor))
                .authenticationEntryPoint(RespostaSeguranca.naoAutenticado())
                .accessDeniedHandler(RespostaSeguranca.semPermissao()))
                .addFilterBefore(new LimiteTaxaFilter(limiteLogin, limitePedido), BearerTokenAuthenticationFilter.class)
                .addFilterBefore(new TokenTerminalFilter(terminalAuth), BearerTokenAuthenticationFilter.class)
                .authorizeHttpRequests(a -> {
                    a.requestMatchers(HttpMethod.OPTIONS, "/**").permitAll();
                    a.requestMatchers("/error").permitAll();
                    a.requestMatchers(HttpMethod.POST, "/auth/login").permitAll();

                    // Cielo (a notificação só dispara uma CONSULTA à Cielo; o token é opcional)
                    a.requestMatchers("/webhooks/cielo/**").permitAll();

                    // App da maquininha
                    a.requestMatchers("/terminal/**").hasRole("TERMINAL");

                    if (ferramentasDev) {
                        a.requestMatchers("/swagger-ui/**", "/swagger-ui.html", "/v3/api-docs/**", "/h2-console/**").permitAll();
                    }

                    // Totem (cliente, sem login). O código de acesso do pedido é conferido no controller
                    a.requestMatchers(HttpMethod.GET, "/totem/**", "/favicon.ico").permitAll();
                    a.requestMatchers(HttpMethod.GET, "/produto", "/produto/**").permitAll();
                    a.requestMatchers(HttpMethod.POST, "/pedido").permitAll();
                    a.requestMatchers(HttpMethod.POST, "/pedido/*/cancelar").permitAll();
                    a.requestMatchers(HttpMethod.GET, "/pedido/*/pagamento", "/pedido/*/cupom", "/pedido/*/cupom/escpos").permitAll();

                    // Gerente
                    a.requestMatchers("/pedido/*/estorno", "/pedido/*/estornos", "/estornos/**", "/usuarios/**").hasRole("GERENTE");
                    a.requestMatchers("/produto", "/produto/**").hasRole("GERENTE"); // POST, PUT, DELETE (o GET já foi liberado)
                    a.requestMatchers(HttpMethod.PUT, "/pedido/*").hasRole("GERENTE");
                    a.requestMatchers(HttpMethod.DELETE, "/pedido/*").hasRole("GERENTE");

                    // Confirmar o recebimento em dinheiro: a cozinha fica junto do caixa e também confirma, com um toque
                    a.requestMatchers(HttpMethod.PUT, "/pedido/confirmarPagamentoDinheiro/*").hasAnyRole("COZINHA", "CAIXA", "GERENTE");

                    // Caixa
                    a.requestMatchers(HttpMethod.POST, "/pedido/*/cupom/imprimir").hasAnyRole("CAIXA", "GERENTE");

                    // Cozinha (e caixa, e gerente)
                    a.requestMatchers(HttpMethod.PUT, "/pedido/atualizaStatus/*").hasAnyRole("COZINHA", "CAIXA", "GERENTE");
                    a.requestMatchers(HttpMethod.GET, "/pedido", "/pedido/*", "/pedido/status/*").hasAnyRole("COZINHA", "CAIXA", "GERENTE");

                    a.anyRequest().denyAll();
                });

        return http.build();
    }
}
