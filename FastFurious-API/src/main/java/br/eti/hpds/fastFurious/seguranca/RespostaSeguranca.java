package br.eti.hpds.fastFurious.seguranca;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.LocalDateTime;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;

/** Respostas 401/403/429 no mesmo formato JSON dos demais erros da API. */
public final class RespostaSeguranca {

    private RespostaSeguranca() { }

    /** 401: sem token, ou token inválido/expirado. */
    public static AuthenticationEntryPoint naoAutenticado() {
        return (request, response, ex) -> {
            response.setHeader("WWW-Authenticate", "Bearer");
            escreverJson(response, 401, "Autenticação necessária ou token inválido/expirado");
        };
    }

    /** 403: autenticado, mas sem o papel exigido. */
    public static AccessDeniedHandler semPermissao() {
        return (request, response, ex) -> escreverJson(response, 403, "Sem permissão para esta operação");
    }

    public static void escreverJson(HttpServletResponse response, int status, String titulo) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json;charset=UTF-8");
        String json = "{\"status\":" + status
                + ",\"dataHora\":\"" + LocalDateTime.now() + "\""
                + ",\"titulo\":\"" + titulo.replace("\"", "'") + "\""
                + ",\"campos\":null}";
        response.getWriter().write(json);
    }
}
