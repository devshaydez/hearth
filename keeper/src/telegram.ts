// Thin Telegram Bot API helpers. The bot token only ever comes from env.

const TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? "";

export async function sendMessage(chatId: string, text: string): Promise<boolean> {
  if (!TOKEN) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    });
    return res.ok;
  } catch (err) {
    console.error("telegram send failed:", err);
    return false;
  }
}

export type Update = {
  message?: { text?: string; chat?: { id: number; type: string } };
};

// Pulls a command out of a Telegram update. Only private chats are accepted,
// so the bot cannot be driven from a group.
export function parseCommand(u: Update): { chatId: string; cmd: string; arg: string } | null {
  const m = u.message;
  if (!m?.text || !m.chat || m.chat.type !== "private") return null;
  const [first, ...rest] = m.text.trim().split(/\s+/);
  const cmd = first.split("@")[0].toLowerCase();
  return { chatId: String(m.chat.id), cmd, arg: rest[0] ?? "" };
}
