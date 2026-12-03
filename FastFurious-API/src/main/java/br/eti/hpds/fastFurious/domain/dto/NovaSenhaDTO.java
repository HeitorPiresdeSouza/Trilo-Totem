package br.eti.hpds.fastFurious.domain.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record NovaSenhaDTO(
        @NotBlank @Size(min = 10, max = 72, message = "A senha precisa ter de 10 a 72 caracteres") String senha) {
}
