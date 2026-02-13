import { getClient, isClientAuthenticated } from "./iniciar-wsp.js";

const sendErrorResponse = (res, statusCode, message, details = null) => {
    console.error(`[API Error] ${statusCode}: ${message}`, details);
    return res.status(statusCode).json({ error: message, details: details?.toString() });
};

export async function sendMessages(req, res) {
    if (!isClientAuthenticated()) return sendErrorResponse(res, 503, 'Bot no listo.');

    const sock = getClient();
    const { number, message } = req.body;

    try {
        // Formatear número (Baileys requiere el formato exacto 123456789@s.whatsapp.net)
        const jid = number.includes('@') ? number : `${number}@s.whatsapp.net`;
        
        await sock.sendMessage(jid, { text: message });
        res.status(201).json({ message: `Enviado a ${number}` });
    } catch (error) {
        sendErrorResponse(res, 500, `Error al enviar: ${error.message}`);
    }
}

export async function sendMessageGroup(req, res) {
    if (!isClientAuthenticated()) return sendErrorResponse(res, 503, 'Bot no listo.');

    const sock = getClient();
    const { groupName, message } = req.body;

    try {
        // En Baileys, obtener grupos es un poco diferente
        const groups = await sock.groupFetchAllParticipating();
        const targetGroup = Object.values(groups).find(g => g.subject === groupName);

        if (!targetGroup) return sendErrorResponse(res, 404, `Grupo "${groupName}" no encontrado.`);

        await sock.sendMessage(targetGroup.id, { text: message });
        res.status(201).json({ status: 'success', chatId: targetGroup.id });
    } catch (error) {
        sendErrorResponse(res, 500, `Error grupal: ${error.message}`);
    }
}

export async function getChatsInfo(req, res) {
    if (!isClientAuthenticated()) return sendErrorResponse(res, 503, 'Bot no listo.');

    const sock = getClient();

    try {
        // Baileys no tiene una función simple "getChats". 
        // Se suelen obtener de los metadatos de los grupos que participas.
        const groupsData = await sock.groupFetchAllParticipating();
        const groups = Object.values(groupsData).map(g => ({
            name: g.subject,
            chatId: g.id
        }));

        res.status(200).json({ status: 'success', groups, note: "Baileys obtiene principalmente grupos activos." });
    } catch (error) {
        sendErrorResponse(res, 500, `Error: ${error.message}`);
    }
}