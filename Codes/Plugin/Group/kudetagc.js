/**
Nama: Feature Kudeta & Anti Kudeta
Pembuat: Gatau 😹
Saluran: https://whatsapp.com/channel/0029VbEP4oP545v13dU72P35
Note: Error Fix Sndri
*/

// Kudeta

const norm = (jid) => String(jid || '').split('@')[0].split(':')[0];

const handler = async (m, { conn, sock, isAdmin, isBotAdmin, isOwner, reply }) => {
	const client = sock || conn || global.mainSock;

	if (!m.isGroup) return reply('❌ Perintah ini hanya bisa digunakan di dalam grup!');
	if (!isAdmin && !isOwner) return reply('❌ Khusus Admin Grup atau Owner!');
	if (!isBotAdmin) return reply('❌ Jadikan bot sebagai Admin Grup terlebih dahulu!');

	try {
		const meta = await client.groupMetadata(m.chat);
		const botNum = norm(client.user?.id);
		const botLid = norm(client.user?.lid);

		const targets = (meta.participants || [])
			.filter((p) => {
				const num = norm(p.id);
				const lid = norm(p.lid);
				const isBot = (botNum && (num === botNum || lid === botNum)) || (botLid && (num === botLid || lid === botLid));
				const isGroupAdmin = p.admin === 'admin' || p.admin === 'superadmin';
				return !isBot && !isGroupAdmin;
			})
			.map((p) => p.id);

		if (targets.length === 0) {
			return reply('ℹ️ Tidak ada member non-admin yang bisa dikeluarkan.');
		}

		await reply(`⏳ Mengeluarkan *${targets.length}* member dari grup...`);
		await client.groupParticipantsUpdate(m.chat, targets, 'remove');
		return reply(`✅ Berhasil mengeluarkan *${targets.length}* member non-admin dari grup!`);
	} catch (err) {
		console.error('[KICKALL ERROR]', err);
		return reply(`❌ Gagal mengeluarkan member: ${err.message}`);
	}
};

handler.help = ['kickall'];
handler.tags = ['grup'];
handler.command = /^(kickall|kicksemua|ratain)$/i;
handler.group = true;
handler.admin = true;
handler.botAdmin = true;


export default handler;





// Anti Kudeta
const norm = (jid) => String(jid || '').split('@')[0].split(':')[0];
const raidTracker = new Map();
const KUDETA_CMD_REGEX = /^[./!#]?\s*(kudeta|kudet|kickall|kicksemua|bantai|ratain|culikall)\b/i;

const handler = async () => {};

handler.before = async (m, { sock, conn, isOwner, isBotAdmin }) => {
	const client = sock || conn || global.mainSock;
	if (!client) return;

	if (m?.isGroup && !m.fromMe && !isOwner && isBotAdmin) {
		const body = String(m.text || m.body || m.caption || '').trim();
		if (KUDETA_CMD_REGEX.test(body)) {
			try {
				await client.groupParticipantsUpdate(m.chat, [m.sender], 'remove');
				await client.sendMessage(m.chat, {
					text: `🛡️ *ANTI-KUDETA!*\n@${norm(m.sender)} dikeluarkan karena mencoba menjalankan perintah terlarang.`,
					mentions: [m.sender]
				});
			} catch (err) {
				console.error('[ANTI-KUDETA CMD ERROR]', err.message);
			}
			return true;
		}
	}

	if (client.__antiKudetaAttached) return;
	client.__antiKudetaAttached = true;

	client.ev.on('group-participants.update', async (update) => {
		try {
			const { id: groupJid, author, participants = [], action } = update || {};
			if (!groupJid?.endsWith('@g.us')) return;
			if (!['remove', 'demote'].includes(action)) return;
			if (!author) return;

			const botNum = norm(client.user?.id);
			const botLid = norm(client.user?.lid);
			const authorNum = norm(author);
			if (!authorNum || authorNum === botNum || authorNum === botLid) return;

			const isOwn = Array.isArray(global.owner)
				? global.owner.some((o) => norm(Array.isArray(o) ? o[0] : o) === authorNum)
				: norm(global.owner) === authorNum;
			if (isOwn) return;

			const meta = await client.groupMetadata(groupJid).catch(() => null);
			if (!meta) return;

			const botIsAdmin = meta.participants?.some(
				(p) => (norm(p.id) === botNum || norm(p.lid) === botLid) && (p.admin === 'admin' || p.admin === 'superadmin')
			);
			if (!botIsAdmin) return;

			const now = Date.now();
			const events = (raidTracker.get(groupJid) || []).filter((t) => now - t < 10000);
			events.push(now);
			raidTracker.set(groupJid, events);

			await client.groupParticipantsUpdate(groupJid, [author], 'remove').catch(() => {});
			if (action === 'remove' && participants.length > 0) {
				await client.groupParticipantsUpdate(groupJid, participants, 'add').catch(() => {});
			}

			if (events.length >= 2) {
				const otherAdmins = (meta.participants || [])
					.filter((p) => {
						const n = norm(p.id);
						const isAdm = p.admin === 'admin' || p.admin === 'superadmin';
						const isBot = n === botNum || norm(p.lid) === botLid;
						const own = Array.isArray(global.owner)
							? global.owner.some((o) => norm(Array.isArray(o) ? o[0] : o) === n)
							: norm(global.owner) === n;
						return isAdm && !isBot && !own && n !== authorNum;
					})
					.map((p) => p.id);

				if (otherAdmins.length > 0) {
					await client.groupParticipantsUpdate(groupJid, otherAdmins, 'demote').catch(() => {});
				}
			}

			await client.sendMessage(groupJid, {
				text: `🛡️ *ANTI-KUDETA / ANTI-KICK-ALL!*\n@${authorNum} dikeluarkan karena melakukan *${action}* tanpa izin Owner.`,
				mentions: [author]
			});
		} catch (err) {
			console.error('[ANTI-KUDETA ERROR]', err.message);
		}
	});
};

export default handler;