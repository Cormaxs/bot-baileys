import { makeWASocket, useMultiFileAuthState, DisconnectReason } from '@whiskeysockets/baileys';
import pino from 'pino';
import { Boom } from '@hapi/boom';
import qrcode from 'qrcode-terminal';
import fs from 'fs';

async function connectToWhatsApp() {
    console.log('🟡 Iniciando conexión...');

    // Configuración de logging más detallada
    const logger = pino({ 
        level: 'debug',
        transport: {
            target: 'pino-pretty',
            options: {
                colorize: true
            }
        }
    });

    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');

    // Configuración con opciones específicas para Windows
    const sock = makeWASocket({
        auth: state,
        logger: logger, // Cambiamos a debug para ver más detalles
        browser: ['Windows', 'Chrome', '20.0.04'], // Cambiamos a Windows
        version: [2, 3000, 1015901307], // Versión específica de WhatsApp
        syncFullHistory: false,
        fireInitQueries: false,
        shouldSyncHistory: false,
        // Añadir opciones de conexión
        connectTimeoutMs: 60000, // Aumentar timeout
        keepAliveIntervalMs: 30000,
        defaultQueryTimeoutMs: 60000,
        // Deshabilitar funcionalidades problemáticas
        emitOwnEvents: false,
    });

    // Manejar eventos
    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;
        
        console.log('📡 Estado conexión:', connection);

        if (qr) {
            console.log('\n🟢 ESCANEA ESTE QR CON WHATSAPP:');
            qrcode.generate(qr, { small: true });
            
            // También mostrar como texto por si el QR no funciona
            console.log('\n🔑 O usa este código manualmente:');
            console.log(qr);
        }

        if (connection === 'open') {
            console.log('✅ CONECTADO EXITOSAMENTE!');
            console.log('👤 Usuario:', sock.user?.id);
            process.exit(0);
        }

        if (connection === 'close') {
            const statusCode = lastDisconnect?.error instanceof Boom 
                ? lastDisconnect.error.output?.statusCode 
                : 500;
            
            console.log('❌ Conexión cerrada. Código:', statusCode);
            console.log('Error:', lastDisconnect?.error?.message);
            
            if (statusCode !== DisconnectReason.loggedOut) {
                console.log('🔄 Reintentando en 5 segundos...');
                setTimeout(connectToWhatsApp, 5000);
            }
        }
    });

    sock.ev.on('creds.update', saveCreds);
    
    // Manejar errores del socket
    sock.ev.on('error', (err) => {
        console.error('💥 Error del socket:', err);
    });
}

// Ejecutar
connectToWhatsApp().catch(console.error);