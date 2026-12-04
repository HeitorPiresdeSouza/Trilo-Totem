package br.eti.hpds.fastFurious.impressora;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

/**
 * Monta o cupom em comandos ESC/POS (os bytes que uma impressora térmica entende).
 * Usa só comandos que a Bematech MP-2500 TH aceita: iniciar (ESC @), alinhar (ESC a),
 * negrito (ESC E) e cortar. O comando de tamanho de letra (GS !) NÃO é usado: essa impressora
 * não o entende e imprime o parâmetro como texto (aparecia um " no cupom).
 * O texto sai sem acentos para não depender da tabela de caracteres da impressora.
 */
public final class CupomEscPos {

    /** Colunas da impressora (letra normal): 80 mm = 48. (Impressora de 58 mm: 32.) */
    private static final int COLUNAS = 48;

    /** Linhas em branco antes do cupom e depois dele (antes do corte). Aumente se o corte pegar a escrita. */
    private static final int LINHAS_NO_INICIO = 1;
    private static final int LINHAS_NO_FINAL = 8;

    private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private CupomEscPos() { }

    public static byte[] gerar(Cupom cupom) {
        Escritor e = new Escritor();
        e.iniciar();
        e.alinhar(1);                       // tudo centralizado
        e.avancar(LINHAS_NO_INICIO);

        e.negrito(true);
        e.linha("T R I L O");
        e.negrito(false);
        e.linhas(texto("Pedido: " + cupom.numero()));
        if (cupom.dataHora() != null) {
            e.linha(cupom.dataHora().format(DATA));
        }
        if (cupom.consumo() != null) {
            e.linhas(texto(cupom.consumo()));
        }
        if (cupom.horarioRetirada() != null) {
            e.negrito(true);
            e.linhas("RETIRAR AS " + cupom.horarioRetirada());
            e.negrito(false);
        }
        e.separador();

        // "2x Coxinha  R$ 12,00": descrição e valor juntos, centralizados (quebra se for comprida)
        for (Cupom.Item i : cupom.itens()) {
            String valor = "R$ " + dinheiro(i.valor());
            List<String> partes = quebrar(texto(i.descricao()), COLUNAS - valor.length() - 2);
            for (int p = 0; p < partes.size() - 1; p++) {
                e.linha(partes.get(p));
            }
            e.linha(partes.get(partes.size() - 1) + "  " + valor);
        }

        e.separador();
        e.negrito(true);
        e.linhas("TOTAL  R$ " + dinheiro(cupom.total()));
        e.negrito(false);
        if (cupom.formaPagamento() != null) {
            e.linhas(texto("Pagamento: " + cupom.formaPagamento()));
        }
        if (cupom.aviso() != null) {
            e.avancar(1);
            e.negrito(true);
            e.linhas(texto(cupom.aviso()));
            e.negrito(false);
        }

        e.avancar(LINHAS_NO_FINAL);
        e.alinhar(0);
        e.cortar();
        return e.bytes();
    }

    // ------------------------------------------------------------------ comandos

    private static final class Escritor {
        private final ByteArrayOutputStream saida = new ByteArrayOutputStream();

        void iniciar() { bytes(0x1B, 0x40); }                               // ESC @  (zera a impressora)
        void alinhar(int n) { bytes(0x1B, 0x61, n); }                       // ESC a n  (0 esquerda, 1 centro)
        void negrito(boolean ligado) { bytes(0x1B, 0x45, ligado ? 1 : 0); } // ESC E n
        void cortar() { bytes(0x1D, 0x56, 0x00); }                          // GS V 0  (corte)

        void avancar(int linhas) {
            for (int i = 0; i < linhas; i++) {
                saida.write(0x0A);
            }
        }

        void linha(String texto) {
            byte[] b = texto.getBytes(StandardCharsets.ISO_8859_1);
            saida.write(b, 0, b.length);
            saida.write(0x0A);
        }

        /** Várias linhas (quebra o texto na largura da impressora). */
        void linhas(String texto) {
            for (String parte : quebrar(texto, COLUNAS)) {
                linha(parte);
            }
        }

        void separador() { linha("-".repeat(COLUNAS)); }

        void bytes(int... valores) {
            for (int v : valores) {
                saida.write(v);
            }
        }

        byte[] bytes() { return saida.toByteArray(); }
    }

    // ------------------------------------------------------------------ texto

    /** Quebra em linhas de no máximo "largura" caracteres, tentando cortar nos espaços. */
    private static List<String> quebrar(String s, int largura) {
        List<String> linhas = new ArrayList<>();
        String resto = s.trim();
        while (resto.length() > largura) {
            int corte = resto.lastIndexOf(' ', largura);
            if (corte <= 0) {
                corte = largura;
            }
            linhas.add(resto.substring(0, corte).trim());
            resto = resto.substring(corte).trim();
        }
        linhas.add(resto);
        return linhas;
    }

    private static String dinheiro(BigDecimal v) {
        return v == null ? "0,00" : v.setScale(2, RoundingMode.HALF_UP).toPlainString().replace('.', ',');
    }

    /** Remove acentos (á -> a, ç -> c) e o que a impressora não imprime. */
    private static String texto(String s) {
        if (s == null) {
            return "";
        }
        return Normalizer.normalize(s, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .replaceAll("[^\\x20-\\x7E]", "?");
    }
}
