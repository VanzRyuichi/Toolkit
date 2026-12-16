/*
 * ==================================
 * READ VIEW ONCE
 * Base : @rexxhayanasidev/elaina-baileys
 * Sumber code ori  : https://whatsapp.com/channel/0029Vb8OjOMKgsNvQphabP45
 * recode   : Hamm
 * Type     : ESM
 * tutorialnya : https://whatsapp.com/channel/0029Vb8RvQKEFeXmGnJr621s/1355
* Reshare: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
 * example main JS/index JS : https://gist.github.com/hamm-r/b0751a4f93e49a06038b16bad8f635cf
 * ==================================
 */

import { readViewOnce } from '@rexxhayanasidev/elaina-baileys'

let handler = async (m, { conn, usedPrefix, command }) => {
    if (!m.quoted) {
        throw `Reply pesan *View-Once* dengan perintah *${usedPrefix + command}*`
    }

    const cmd = command.toLowerCase()
    const sendToOwner = /^(ganteng|cantik|👀)$/.test(cmd)

    let destination = m.chat
    let sendOptions = { quoted: m }

    if (sendToOwner) {
        const rawOwner = Array.isArray(global.owner)
            ? (Array.isArray(global.owner[0]) ? global.owner[0][0] : global.owner[0])
            : global.owner
        const ownerNum = String(rawOwner || '').replace(/[^0-9]/g, '')
        if (!ownerNum) throw 'Nomor owner belum diatur di *config.js*.'
        destination = `${ownerNum}@s.whatsapp.net`
        sendOptions = {}
    }

    const quotedMsg = {
        key: m.quoted.fakeObj?.key || m.quoted.key || {
            remoteJid: m.chat,
            fromMe: Boolean(m.quoted.fromMe),
            id: m.quoted.id,
            participant: m.quoted.sender
        },
        message: m.quoted.fakeObj?.message || m.quoted.message || (
            m.quoted.mtype && m.quoted.msg
                ? { [m.quoted.mtype]: m.quoted.msg }
                : null
        )
    }

    await m.react?.('⏳')

    try {
        const store = global.store || conn.store
        const result = await readViewOnce(conn, quotedMsg, store ? { store } : {})

        if (!result?.buffer && !result?.text) {
            throw 'Media View-Once kosong atau sudah kedaluwarsa.'
        }

        const rawType = String(result.type || result.mediaType || result.mtype || m.quoted.mtype || '').toLowerCase()
        const mime = result.mimetype || m.quoted.mimetype || ''
        const caption = result.caption ?? m.quoted.caption ?? m.quoted.text ?? ''

        let payload
        if (result.text && !result.buffer) {
            payload = { text: result.text }
        } else if (rawType.includes('ptv') || result.ptv || m.quoted.msg?.ptv) {
            payload = {
                video: result.buffer,
                ptv: true,
                mimetype: mime || 'video/mp4'
            }
        } else if (rawType.includes('image') || (mime.startsWith('image/') && mime !== 'image/webp')) {
            payload = {
                image: result.buffer,
                caption
            }
        } else if (rawType.includes('video') || mime.startsWith('video/')) {
            payload = {
                video: result.buffer,
                caption,
                mimetype: mime || 'video/mp4'
            }
        } else if (rawType.includes('audio') || mime.startsWith('audio/')) {
            payload = {
                audio: result.buffer,
                mimetype: mime || 'audio/ogg; codecs=opus',
                ptt: Boolean(result.ptt ?? m.quoted.ptt ?? m.quoted.msg?.ptt)
            }
        } else if (rawType.includes('sticker') || mime === 'image/webp') {
            payload = {
                sticker: result.buffer
            }
        } else {
            payload = {
                document: result.buffer,
                mimetype: mime || 'application/octet-stream',
                fileName: result.fileName || m.quoted.msg?.fileName || `viewonce-${Date.now()}`,
                caption
            }
        }

        await conn.sendMessage(destination, payload, sendOptions)
        await m.react?.('✅')
    } catch (err) {
        await m.react?.('❌')
        throw `Gagal membaca View-Once: ${err?.message || err}`
    }
}

handler.help = ['rvo', 'readviewonce']
handler.tags = ['tools']
handler.command = /^(rvo|readvo|vo|readviewonce|cantik|ganteng|👀)$/i

export default handler
