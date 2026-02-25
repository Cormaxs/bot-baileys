import { makeWASocket, useMultiFileAuthState } from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';

async function testMinimal() {
    console.log('🔵 Test mínimo de Baileys');
    
    const { state } = await useMultiFileAuthState('auth_test');
    const sock = makeWASocket({
        auth: state,
        printQRInTerminal: true
    });

    sock.ev.on('connection.update', (update) => {
        console.log('Estado:', update.connection);
        if (update.qr) {
            console.log('QR generado');
        }
        if (update.connection === 'open') {
            console.log('✅ Conectado!');
        }
    });
}

testMinimal();