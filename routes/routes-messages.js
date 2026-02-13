import { Router } from "express";
import { 
    sendMessages, 
    sendMessageGroup, 
    getChatsInfo 
} from "../controllers/messages-wsp.js";

export const router = Router();

// Endpoint para enviar a un número individual
// Body: { "number": "54911...", "message": "Hola" }
router.post("/api/whatsapp/send-message", sendMessages);

// Endpoint para enviar a un grupo por su nombre
// Body: { "groupName": "Familia", "message": "Hola a todos" }
router.post("/api/whatsapp/send-message-group", sendMessageGroup);

// Endpoint para listar todos los grupos y chats conocidos
router.get("/api/whatsapp/get-chats-info", getChatsInfo);