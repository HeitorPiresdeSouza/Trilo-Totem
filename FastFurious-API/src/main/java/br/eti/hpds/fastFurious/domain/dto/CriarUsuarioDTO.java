package br.eti.hpds.fastFurious.domain.dto;

import br.eti.hpds.fastFurious.domain.model.PapelUsuario;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CriarUsuarioDTO(
        @NotBlank @Size(min = 3, max = 40)
        @Pattern(regexp = "[A-Za-z0-9._-]+", message = "Use só letras, números, ponto, hífen e sublinhado")
        String usuario,
        @NotBlank @Size(min = 10, max = 72, message = "A senha precisa ter de 10 a 72 caracteres")
        String senha,
        @NotNull(message = "Papel é obrigatório") PapelUsuario papel) {
}
