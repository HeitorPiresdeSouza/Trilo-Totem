package br.eti.hpds.fastFurious.impressora;

import com.fazecast.jSerialComm.SerialPort;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

/**
 * Imprime direto numa impressora térmica ligada a uma porta serial (COM1, COM2...), sem navegador.
 * O Spring precisa rodar no PC onde a impressora está ligada.
 *
 *   impressora.modo=serial
 *   impressora.serial.porta=COM1
 *   impressora.serial.baud=9600
 *
 * Só um programa por vez pode abrir a porta: feche qualquer outro que use a COM.
 */
@Service
@ConditionalOnProperty(name = "impressora.modo", havingValue = "serial")
public class ImpressoraSerial implements ImpressoraCupom {

    @Value("${impressora.serial.porta:COM1}") private String porta;
    @Value("${impressora.serial.baud:9600}") private int baud;

    /** Dois cupons ao mesmo tempo disputariam a porta. */
    private final Object trava = new Object();

    @Override
    public void imprimir(Cupom cupom) {
        byte[] dados = CupomEscPos.gerar(cupom);

        synchronized (trava) {
            SerialPort com = SerialPort.getCommPort(porta);
            com.setBaudRate(baud);
            com.setNumDataBits(8);
            com.setNumStopBits(SerialPort.ONE_STOP_BIT);
            com.setParity(SerialPort.NO_PARITY);
            com.setFlowControl(SerialPort.FLOW_CONTROL_DISABLED);
            com.setComPortTimeouts(SerialPort.TIMEOUT_WRITE_BLOCKING, 0, 5000);

            if (!com.openPort()) {
                throw new IllegalStateException(
                        "Não foi possível abrir a porta " + porta + " (não existe ou está em uso por outro programa)");
            }
            try {
                int escritos = com.writeBytes(dados, dados.length);
                if (escritos != dados.length) {
                    throw new IllegalStateException(
                            "Cupom enviado pela metade na porta " + porta + " (" + escritos + " de " + dados.length + " bytes)");
                }
                // dá tempo da impressora receber o final antes de fechar a porta
                Thread.sleep(500);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } finally {
                com.closePort();
            }
        }
    }
}
