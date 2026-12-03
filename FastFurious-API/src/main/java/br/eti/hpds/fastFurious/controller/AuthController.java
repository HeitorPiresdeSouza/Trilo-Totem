package br.eti.hpds.fastFurious.controller;

import br.eti.hpds.fastFurious.domain.dto.LoginDTO;
import br.eti.hpds.fastFurious.domain.dto.LoginRespostaDTO;
import br.eti.hpds.fastFurious.domain.model.Usuario;
import br.eti.hpds.fastFurious.exceptionhandler.RegraNegocioException;
import br.eti.hpds.fastFurious.service.UsuarioService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Login de funcionários (caixa, cozinha, gerente). Devolve um token JWT para o header Authorization. */
@RestController
@RequestMapping("/auth")
public class AuthController {

    private final UsuarioService usuarios;
    private final JwtEncoder jwtEncoder;
    private final long horas;

    public AuthController(UsuarioService usuarios,
                          JwtEncoder jwtEncoder,
                          @Value("${seguranca.jwt.horas:8}") long horas) {
        this.usuarios = usuarios;
        this.jwtEncoder = jwtEncoder;
        this.horas = horas;
    }

    @PostMapping("/login")
    @Operation(summary = "Login", description = "Devolve um token Bearer válido por algumas horas")
    public LoginRespostaDTO login(@Valid @RequestBody LoginDTO dto) {
        Usuario u = usuarios.autenticar(dto.usuario(), dto.senha()).orElseThrow(() ->
                new RegraNegocioException(HttpStatus.UNAUTHORIZED, "Usuário ou senha inválidos"));

        Instant agora = Instant.now();
        Instant expira = agora.plus(horas, ChronoUnit.HOURS);
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .subject(u.getUsuario())
                .issuedAt(agora)
                .expiresAt(expira)
                .claim("papel", u.getPapel().name())
                .build();
        String token = jwtEncoder
                .encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();

        return new LoginRespostaDTO(token, "Bearer", expira, u.getPapel().name(), u.getUsuario());
    }
}
