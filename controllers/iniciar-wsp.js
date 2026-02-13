import { makeWASocket, useMultiFileAuthState, DisconnectReason } from '@whiskeysockets/baileys';
import pino from 'pino';
import { Boom } from '@hapi/boom';
import qrcode from 'qrcode-terminal'; // Importamos esto de nuevo

let sock;
let isClientReady = false;

export async function IniciarWsp(onReadyCallback) {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');

    sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' }),
        // Quitamos la opción obsoleta printQRInTerminal
    });

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;

        // SI HAY UN QR, LO IMPRIMIMOS MANUALMENTE
        if (qr) {
            console.log('3. Escanea este código QR para autenticar:');
            qrcode.generate(qr, { small: true });
        }

        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect.error instanceof Boom)?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('Conexión cerrada. ¿Reconectando?:', shouldReconnect);
            isClientReady = false;
            if (shouldReconnect) {
                IniciarWsp(onReadyCallback);
            }
        } else if (connection === 'open') {
            console.log('4. ¡Conexión exitosa con Baileys!');
            isClientReady = true;
            if (onReadyCallback) onReadyCallback();
        }
    });

    sock.ev.on('creds.update', saveCreds);
}

export const getClient = () => sock;
export const isClientAuthenticated = () => isClientReady;