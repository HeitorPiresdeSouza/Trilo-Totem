package br.eti.hpds.fastFurious.service;

import br.eti.hpds.fastFurious.domain.model.PapelUsuario;
import br.eti.hpds.fastFurious.domain.model.Usuario;
import br.eti.hpds.fastFurious.domain.repository.UsuarioRepository;
import br.eti.hpds.fastFurious.exceptionhandler.RegraNegocioException;
import java.util.List;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class UsuarioService {

    private final UsuarioRepository repo;
    private final PasswordEncoder encoder;
    /** Hash usado quando o usuário não existe, para o tempo de resposta não revelar se ele existe. */
    private final String hashFalso;

    public UsuarioService(UsuarioRepository repo, PasswordEncoder encoder) {
        this.repo = repo;
        this.encoder = encoder;
        this.hashFalso = encoder.encode("senha-falsa-para-tempo-constante");
    }

    public Usuario criar(String usuario, String senha, PapelUsuario papel) {
        if (repo.existsByUsuarioIgnoreCase(usuario)) {
            throw new RegraNegocioException(HttpStatus.CONFLICT, "Já existe um usuário com esse nome");
        }
        return repo.save(new Usuario(usuario, encoder.encode(senha), papel));
    }

    public List<Usuario> listar() {
        return repo.findAll();
    }

    public long contar() {
        return repo.count();
    }

    /** Devolve o usuário se usuário e senha conferem e a conta está ativa. */
    public Optional<Usuario> autenticar(String usuario, String senha) {
        Usuario u = repo.findByUsuarioIgnoreCase(usuario).orElse(null);
        boolean senhaOk = encoder.matches(senha, u != null ? u.getSenhaHash() : hashFalso);
        if (u != null && senhaOk && u.isAtivo()) {
            return Optional.of(u);
        }
        return Optional.empty();
    }

    public Usuario desativar(Long id, String quemPediu) {
        Usuario u = repo.findById(id).orElseThrow(() ->
                new RegraNegocioException(HttpStatus.NOT_FOUND, "Usuário não encontrado"));
        if (u.getUsuario().equalsIgnoreCase(quemPediu)) {
            throw new RegraNegocioException(HttpStatus.CONFLICT, "Você não pode desativar o seu próprio usuário");
        }
        if (u.isAtivo() && u.getPapel() == PapelUsuario.GERENTE
                && repo.countByPapelAndAtivoTrue(PapelUsuario.GERENTE) <= 1) {
            throw new RegraNegocioException(HttpStatus.CONFLICT, "Não é possível desativar o último gerente ativo");
        }
        u.setAtivo(false);
        return repo.save(u);
    }

    public Usuario trocarSenha(Long id, String novaSenha) {
        Usuario u = repo.findById(id).orElseThrow(() ->
                new RegraNegocioException(HttpStatus.NOT_FOUND, "Usuário não encontrado"));
        u.setSenhaHash(encoder.encode(novaSenha));
        return repo.save(u);
    }
}
