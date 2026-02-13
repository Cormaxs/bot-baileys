import { makeWASocket, useMultiFileAuthState, DisconnectReason } from '@whiskeysockets/baileys';
import pino from 'pino';
import { Boom } from '@hapi/boom';
import qrcode from 'qrcode-terminal';
import dotenv from 'dotenv';

dotenv.config();

let sock;
let isClientReady = false;
let isRequestingCode = false; 

export async function IniciarWsp(onReadyCallback) {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');

    sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' }),
        // El nombre del navegador es importante para que WhatsApp sepa qué dispositivo vinculas
        browser: ["Ubuntu", "Chrome", "20.0.04"],
    });

    // --- FUNCIÓN PARA EL CÓDIGO DE 8 DÍGITOS ---
    const solicitarCodigoVinculacion = async () => {
        if (isRequestingCode || sock.authState.creds.registered || !process.env.NUMERO_VINCULAR) return;

        isRequestingCode = true;
        try {
            // Pequeña espera para asegurar que la conexión esté estable antes de pedir el código
            await new Promise(resolve => setTimeout(resolve, 2000));
            const code = await sock.requestPairingCode(process.env.NUMERO_VINCULAR);
            
            console.log(`\n--------------------------------------------`);
            console.log(`OPCIÓN 1: CÓDIGO DE VINCULACIÓN: ${code}`);
            console.log(`--------------------------------------------\n`);
            
            // Bloqueo de 1 minuto para el siguiente código
            setTimeout(() => { isRequestingCode = false; }, 60000);
        } catch (err) {
            isRequestingCode = false;
        }
    };

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        // --- MOSTRAR QR (OPCIÓN 2) ---
        if (qr && !sock.authState.creds.registered) {
            console.log('\n--------------------------------------------');
            console.log('OPCIÓN 2: ESCANEA EL QR');
            qrcode.generate(qr, { small: true });
            console.log('--------------------------------------------');
            
            // Intentamos generar el código de texto también
            solicitarCodigoVinculacion();
        }

        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect.error instanceof Boom)?.output?.statusCode !== DisconnectReason.loggedOut;
            isClientReady = false;
            isRequestingCode = false;

            if (shouldReconnect) {
                setTimeout(() => IniciarWsp(onReadyCallback), 5000);
            }
        } else if (connection === 'open') {
            console.log('\n✅ ¡BOT CONECTADO EXITOSAMENTE!');
            isClientReady = true;
            isRequestingCode = false;
            if (onReadyCallback) onReadyCallback();
        }
    });

    sock.ev.on('creds.update', saveCreds);
}

export const getClient = () => sock;
export const isClientAuthenticated = () => isClientReady;