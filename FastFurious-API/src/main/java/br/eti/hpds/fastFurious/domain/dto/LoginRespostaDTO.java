package br.eti.hpds.fastFurious.domain.dto;

import java.time.Instant;

public record LoginRespostaDTO(String token, String tipo, Instant expiraEm, String papel, String usuario) {
}
