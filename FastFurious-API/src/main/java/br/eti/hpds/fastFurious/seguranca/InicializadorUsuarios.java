package br.eti.hpds.fastFurious.seguranca;

import br.eti.hpds.fastFurious.domain.model.PapelUsuario;
import br.eti.hpds.fastFurious.service.UsuarioService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * Cria o primeiro gerente na inicialização, se ainda não houver nenhum usuário. Com o banco H2
 * em memória isso acontece a cada reinício; com banco de verdade, só na primeira vez.
 */
@Component
public class InicializadorUsuarios implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(InicializadorUsuarios.class);

    private final UsuarioService usuarios;
    private final String usuario;
    private final String senha;

    public InicializadorUsuarios(UsuarioService usuarios,
                                 @Value("${seguranca.gerente-inicial.usuario:gerente}") String usuario,
                                 @Value("${seguranca.gerente-inicial.senha:}") String senha) {
        this.usuarios = usuarios;
        this.usuario = usuario;
        this.senha = senha;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (usuarios.contar() > 0) {
            return;
        }
        if (senha == null || senha.length() < 10) {
            log.warn("Nenhum usuário cadastrado e seguranca.gerente-inicial.senha não definida (mínimo 10 "
                    + "caracteres): ninguém conseguirá fazer login.");
            return;
        }
        usuarios.criar(usuario, senha, PapelUsuario.GERENTE);
        log.info("Gerente inicial criado: {}", usuario);
    }
}
