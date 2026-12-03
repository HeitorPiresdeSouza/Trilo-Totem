package br.eti.hpds.fastFurious.controller;

import br.eti.hpds.fastFurious.domain.dto.CriarUsuarioDTO;
import br.eti.hpds.fastFurious.domain.dto.NovaSenhaDTO;
import br.eti.hpds.fastFurious.domain.dto.UsuarioDTO;
import br.eti.hpds.fastFurious.service.UsuarioService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Gestão de usuários: somente GERENTE (regra em SegurancaConfig). */
@RestController
@RequestMapping("/usuarios")
public class UsuarioController {

    private final UsuarioService usuarios;

    public UsuarioController(UsuarioService usuarios) {
        this.usuarios = usuarios;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Cria um usuário (caixa, cozinha ou gerente)")
    public UsuarioDTO criar(@Valid @RequestBody CriarUsuarioDTO dto) {
        return UsuarioDTO.de(usuarios.criar(dto.usuario(), dto.senha(), dto.papel()));
    }

    @GetMapping
    @Operation(summary = "Lista os usuários")
    public List<UsuarioDTO> listar() {
        return usuarios.listar().stream().map(UsuarioDTO::de).toList();
    }

    @PutMapping("/{id}/desativar")
    @Operation(summary = "Desativa um usuário (o token já emitido vale até expirar)")
    public UsuarioDTO desativar(@PathVariable Long id, Principal quemPediu) {
        return UsuarioDTO.de(usuarios.desativar(id, quemPediu.getName()));
    }

    @PutMapping("/{id}/senha")
    @Operation(summary = "Define uma nova senha para o usuário")
    public UsuarioDTO trocarSenha(@PathVariable Long id, @Valid @RequestBody NovaSenhaDTO dto) {
        return UsuarioDTO.de(usuarios.trocarSenha(id, dto.senha()));
    }
}
