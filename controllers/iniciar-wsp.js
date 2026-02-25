import { makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } from '@whiskeysockets/baileys';
import pino from 'pino';
import { Boom } from '@hapi/boom';
import qrcode from 'qrcode-terminal';

let sock;
let isClientReady = false;
let isRequestingCode = false;
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 10;

export async function IniciarWsp(onReadyCallback) {
    try {
        console.log('🟡 Iniciando WhatsApp Bot con configuración mejorada...');
        
        // Obtener la última versión de WhatsApp
        console.log('📱 Obteniendo última versión de WhatsApp...');
        const { version, isLatest } = await fetchLatestBaileysVersion();
        console.log(`📱 Versión: ${version.join('.')} ${isLatest ? '(última)' : ''}`);

        const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
        console.log('✅ Estado de autenticación cargado');

        // Configurar logger más detallado para debug (opcional)
        const logger = pino({ 
            level: process.env.DEBUG === 'true' ? 'debug' : 'silent',
            transport: process.env.DEBUG === 'true' ? {
                target: 'pino-pretty',
                options: { colorize: true }
            } : undefined
        });

        // Crear socket con configuración optimizada
        sock = makeWASocket({
            auth: state,
            version: version, // Usar la última versión
            logger: logger,
            browser: ['Windows', 'Chrome', '20.0.04'], // Cambiado a Windows para mejor compatibilidad
            syncFullHistory: false,
            fireInitQueries: false,
            shouldSyncHistory: false,
            // Opciones de timeout mejoradas
            connectTimeoutMs: 60000, // 60 segundos
            keepAliveIntervalMs: 30000,
            defaultQueryTimeoutMs: 60000,
            // Emitir eventos propios
            emitOwnEvents: true,
            // Generar QR en terminal automáticamente
            printQRInTerminal: false, // Lo manejamos manualmente
        });

        console.log('✅ Socket creado, esperando conexión...');

        // --- FUNCIÓN PARA CÓDIGO DE VINCULACIÓN ---
        const solicitarCodigoVinculacion = async () => {
            if (isRequestingCode) return;
            if (!process.env.NUMERO_VINCULAR) {
                console.log('ℹ️ NUMERO_VINCULAR no configurado, solo QR disponible');
                return;
            }
            if (sock?.authState?.creds?.registered) return;

            isRequestingCode = true;
            try {
                console.log('🔄 Solicitando código de vinculación...');
                await new Promise(resolve => setTimeout(resolve, 3000));
                
                const code = await sock.requestPairingCode(process.env.NUMERO_VINCULAR);
                
                console.log(`\n╔══════════════════════════════════════╗`);
                console.log(`║   🔑 CÓDIGO DE VINCULACIÓN           ║`);
                console.log(`║                                      ║`);
                console.log(`║       ${code}           ║`);
                console.log(`║                                      ║`);
                console.log(`║   Ingresa en WhatsApp:               ║`);
                console.log(`║   Ajustes > Dispositivos vinculados  ║`);
                console.log(`╚══════════════════════════════════════╝\n`);
                
            } catch (err) {
                console.error('❌ Error al solicitar código:', err.message);
            } finally {
                setTimeout(() => { isRequestingCode = false; }, 60000);
            }
        };

        // --- MANEJADOR DE EVENTOS DE CONEXIÓN ---
        sock.ev.on('connection.update', async (update) => {
            const { connection, lastDisconnect, qr } = update;
            
            console.log('📡 Estado conexión:', connection || 'actualizando...');

            // Manejar QR
            if (qr && !sock?.authState?.creds?.registered) {
                console.log('\n🟢 ESCANEA ESTE QR CON WHATSAPP:');
                qrcode.generate(qr, { small: true });
                console.log('\n📱 O espera el código de vinculación (si configuraste NUMERO_VINCULAR)');
                
                // Intentar obtener código también
                solicitarCodigoVinculacion();
            }

            // Manejar conexión abierta (exitosa)
            if (connection === 'open') {
                console.log('\n╔══════════════════════════════════════╗');
                console.log('║   ✅ ¡BOT CONECTADO EXITOSAMENTE!    ║');
                console.log('╚══════════════════════════════════════╝\n');
                
                isClientReady = true;
                isRequestingCode = false;
                reconnectAttempts = 0; // Resetear intentos
                
                // Mostrar información del usuario
                if (sock.user) {
                    console.log('📱 Información del dispositivo:');
                    console.log(`   • ID: ${sock.user.id || 'N/A'}`);
                    console.log(`   • Nombre: ${sock.user.name || 'N/A'}`);
                }
                
                // Iniciar servidor Express
                if (onReadyCallback) {
                    console.log('🚀 Iniciando servidor Express...');
                    onReadyCallback();
                }
            }

            // Manejar conexión cerrada
            if (connection === 'close') {
                const statusCode = lastDisconnect?.error instanceof Boom 
                    ? lastDisconnect.error.output?.statusCode 
                    : 500;
                
                const isLoggedOut = statusCode === DisconnectReason.loggedOut;
                
                console.log('❌ Conexión cerrada. Código:', statusCode);
                if (lastDisconnect?.error?.message) {
                    console.log('   Motivo:', lastDisconnect.error.message);
                }
                
                isClientReady = false;
                isRequestingCode = false;

                if (isLoggedOut) {
                    console.log('⚠️ Sesión cerrada. Necesitas escanear el QR nuevamente.');
                    console.log('🗑️ Borra la carpeta auth_info_baileys y reinicia');
                } else {
                    // Reintentar con backoff exponencial
                    reconnectAttempts++;
                    if (reconnectAttempts <= MAX_RECONNECT_ATTEMPTS) {
                        const delay = Math.min(5000 * Math.pow(1.5, reconnectAttempts - 1), 30000);
                        console.log(`🔄 Reintentando en ${Math.round(delay/1000)} segundos (intento ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})...`);
                        
                        setTimeout(() => {
                            console.log(`🔄 Intento ${reconnectAttempts} de reconexión...`);
                            IniciarWsp(onReadyCallback);
                        }, delay);
                    } else {
                        console.log('❌ Máximos intentos de reconexión alcanzados. Reinicia manualmente.');
                    }
                }
            }
        });

        // Manejar actualización de credenciales
        sock.ev.on('creds.update', saveCreds);

        // Manejar errores del socket
        sock.ev.on('error', (err) => {
            console.error('💥 Error en socket:', err);
        });

        console.log('🟡 Esperando conexión de WhatsApp...');
        console.log('📱 Revisa la terminal para el QR o código de vinculación');

    } catch (error) {
        console.error('❌ Error fatal en IniciarWsp:', error);
        console.log('🔄 Reintentando en 10 segundos...');
        setTimeout(() => IniciarWsp(onReadyCallback), 10000);
    }
}

export const getClient = () => sock;
export const isClientAuthenticated = () => isClientReady;