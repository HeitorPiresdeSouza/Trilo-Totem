package br.eti.hpds.fastFurious.domain.dto;

import br.eti.hpds.fastFurious.domain.model.Usuario;
import java.time.LocalDateTime;

/** Nunca devolve a senha nem o hash. */
public record UsuarioDTO(Long id, String usuario, String papel, boolean ativo, LocalDateTime criadoEm) {

    public static UsuarioDTO de(Usuario u) {
        return new UsuarioDTO(u.getId(), u.getUsuario(), u.getPapel().name(), u.isAtivo(), u.getCriadoEm());
    }
}
