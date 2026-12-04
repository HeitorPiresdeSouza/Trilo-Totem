package br.eti.hpds.fastFurious.impressora;

import java.io.ByteArrayInputStream;
import javax.print.Doc;
import javax.print.DocFlavor;
import javax.print.DocPrintJob;
import javax.print.PrintException;
import javax.print.PrintService;
import javax.print.PrintServiceLookup;
import javax.print.SimpleDoc;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

/**
 * Imprime direto numa impressora instalada no Windows (USB, rede ou serial), pelo NOME dela,
 * sem navegador e sem janela de impressão. Os bytes ESC/POS vão "crus" para a fila da impressora.
 * O Spring precisa rodar no PC onde a impressora está instalada.
 *
 *   impressora.modo=windows
 *   impressora.nome=Bematech MP-4200 TH     (o nome exato em Configurações > Impressoras)
 */
@Service
@ConditionalOnProperty(name = "impressora.modo", havingValue = "windows")
public class ImpressoraWindows implements ImpressoraCupom {

    @Value("${impressora.nome}") private String nome;

    @Override
    public void imprimir(Cupom cupom) {
        byte[] dados = CupomEscPos.gerar(cupom);

        PrintService[] todas = PrintServiceLookup.lookupPrintServices(null, null);
        String procurado = normalizar(nome);

        // 1º nome igual (ignorando maiúsculas, espaços e hífens); 2º nome que contém o procurado
        PrintService impressora = null;
        for (PrintService s : todas) {
            if (normalizar(s.getName()).equals(procurado)) {
                impressora = s;
                break;
            }
        }
        if (impressora == null && !procurado.isEmpty()) {
            for (PrintService s : todas) {
                if (normalizar(s.getName()).contains(procurado)) {
                    impressora = s;
                    break;
                }
            }
        }
        if (impressora == null) {
            StringBuilder disponiveis = new StringBuilder();
            for (PrintService s : todas) {
                disponiveis.append("\"").append(s.getName()).append("\" ");
            }
            throw new IllegalStateException("Impressora \"" + nome + "\" não encontrada. Impressoras que o Java enxerga: "
                    + (todas.length == 0 ? "NENHUMA (driver não instalado?)" : disponiveis.toString().trim()));
        }

        try {
            DocPrintJob trabalho = impressora.createPrintJob();
            Doc doc = new SimpleDoc(new ByteArrayInputStream(dados), DocFlavor.INPUT_STREAM.AUTOSENSE, null);
            trabalho.print(doc, null);
        } catch (PrintException e) {
            throw new IllegalStateException("Falha ao enviar o cupom para a impressora \"" + nome + "\"", e);
        }
    }

    private static String normalizar(String texto) {
        return texto == null ? "" : texto.toLowerCase().replaceAll("[^a-z0-9]", "");
    }
}
