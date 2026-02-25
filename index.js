import express from 'express';
import dotenv from 'dotenv';
import { router } from './routes/routes-messages.js';
import { IniciarWsp } from './controllers/iniciar-wsp.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares
app.use(express.json());

// Inicia el bot de WhatsApp (Socket de Baileys)
// El servidor Express solo se iniciará cuando la conexión sea exitosa ('open')
IniciarWsp(() => {
    // Rutas
    app.use("/", router);
    console.log("antes de app.listen")
    app.listen(PORT, () => {
        console.log(`---`);
        console.log(`🚀 Servidor Express ejecutándose en el puerto ${PORT}`);
        console.log(`✅ API lista para enviar mensajes`);
        console.log(`---`);
    });
});