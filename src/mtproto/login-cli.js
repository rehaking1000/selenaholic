#!/usr/bin/env node
/**
 * Interactive MTProto login — saves encrypted session to data/credentials.enc
 * Windows: npm run auth   veya   node src/mtproto/login-cli.js
 */
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { loadConfig } from "../config.js";
import { createMtprotoClient, connectMtproto, exportSession } from "./client.js";
import { mergeCredentials } from "../secure-store.js";

async function ask(rl, q) {
  return (await rl.question(q)).trim();
}

async function main() {
  const cfg = loadConfig();
  if (!cfg.panel.secret || cfg.panel.secret.length < 16) {
    console.error("Önce .env içinde PANEL_SECRET ayarlayın (min 16 karakter).");
    process.exit(1);
  }

  const rl = readline.createInterface({ input, output });
  try {
    const apiId =
      cfg.telegram.apiId ||
      Number(await ask(rl, "TELEGRAM_API_ID (my.telegram.org): "));
    const apiHash =
      cfg.telegram.apiHash ||
      (await ask(rl, "TELEGRAM_API_HASH: "));
    const phone =
      (await ask(rl, "Telefon (+90...): ")) || "";
    if (!phone) throw new Error("Telefon gerekli.");

    const client = createMtprotoClient({ apiId, apiHash, session: "" });
    await connectMtproto(client);

    await client.start({
      phoneNumber: async () => phone,
      phoneCode: async () => ask(rl, "Telegram kodu: "),
      password: async () => ask(rl, "2FA şifresi (yoksa Enter): "),
      onError: (err) => console.error(err),
    });

    const session = exportSession(client);
    const peer =
      cfg.telegram.peer ||
      (await ask(rl, "Yayın peer (@kanal veya -100id): "));
    const botToken =
      cfg.telegram.botToken ||
      (await ask(rl, "Bot token (opsiyonel, Enter=atla): "));

    mergeCredentials(cfg.panel.secret, {
      apiId,
      apiHash,
      session,
      phone,
      peer,
      botToken: botToken || cfg.telegram.botToken || "",
      allowedUserIds: cfg.telegram.allowedUserIds,
    });

    console.log("Oturum şifreli olarak data/credentials.enc içine kaydedildi.");
    await client.disconnect();
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
