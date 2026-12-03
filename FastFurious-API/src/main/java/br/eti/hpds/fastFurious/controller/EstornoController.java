package br.eti.hpds.fastFurious.controller;

import br.eti.hpds.fastFurious.domain.dto.EstornoDTO;
import br.eti.hpds.fastFurious.domain.dto.SolicitarEstornoDTO;
import br.eti.hpds.fastFurious.service.EstornoService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Estorno: somente GERENTE (regra em SegurancaConfig). O operador registrado no estorno é o
 * usuário do token, e não um texto informado pelo cliente da API.
 */
@RestController
public class EstornoController {

    private final EstornoService estornos;

    public EstornoController(EstornoService estornos) {
        this.estornos = estornos;
    }

    @PostMapping("/pedido/{pedidoID}/estorno")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Operation(summary = "Solicita o estorno de um pedido pago",
            description = "Devolve o valor total. Cartão: a maquininha executa; PIX pela Cielo: por API; dinheiro: manual")
    public EstornoDTO solicitar(@PathVariable Long pedidoID,
                                Principal operador,
                                @Valid @RequestBody SolicitarEstornoDTO dto) {
        return EstornoDTO.de(estornos.solicitar(pedidoID, dto.motivo(), operador.getName()));
    }

    @GetMapping("/pedido/{pedidoID}/estornos")
    @Operation(summary = "Estornos de um pedido")
    public List<EstornoDTO> listar(@PathVariable Long pedidoID) {
        return estornos.listarPorPedido(pedidoID).stream().map(EstornoDTO::de).toList();
    }

    @GetMapping("/estornos/{id}")
    @Operation(summary = "Situação de um estorno")
    public ResponseEntity<EstornoDTO> buscar(@PathVariable String id) {
        return estornos.buscar(id)
                .map(e -> ResponseEntity.ok(EstornoDTO.de(e)))
                .orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/estornos/{id}/concluir")
    @Operation(summary = "Confirma um estorno manual",
            description = "Use depois de devolver o dinheiro (ou de cancelar no terminal). Vale para PENDENTE_MANUAL e EM_ANDAMENTO")
    public EstornoDTO concluir(@PathVariable String id) {
        return EstornoDTO.de(estornos.concluirManual(id));
    }
}
