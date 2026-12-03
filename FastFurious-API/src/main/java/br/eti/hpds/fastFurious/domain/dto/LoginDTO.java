package br.eti.hpds.fastFurious.domain.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginDTO(
        @NotBlank(message = "Usuário é obrigatório") @Size(max = 40) String usuario,
        @NotBlank(message = "Senha é obrigatória") @Size(max = 72) String senha) {
}
