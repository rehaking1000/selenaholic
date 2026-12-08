import { TelegramClient, Api } from "teleproto";
import { StringSession } from "teleproto/sessions/index.js";

/**
 * Create a GramJS client. Does not connect until connectMtproto() is called.
 */
export function createMtprotoClient({ apiId, apiHash, session = "" }) {
  if (!apiId || !apiHash) {
    throw new Error("MTProto için apiId ve apiHash gerekli (my.telegram.org).");
  }
  const stringSession = new StringSession(session || "");
  return new TelegramClient(stringSession, Number(apiId), String(apiHash), {
    connectionRetries: 5,
    useWSS: true,
  });
}

export async function connectMtproto(client) {
  if (!client.connected) await client.connect();
  return client;
}

export function exportSession(client) {
  return client.session.save();
}

export async function resolvePeer(client, peer) {
  const raw = String(peer || "").trim();
  if (!raw) throw new Error("TELEGRAM_PEER boş.");
  if (/^-?\d+$/.test(raw)) {
    return await client.getInputEntity(Number(raw));
  }
  const username = raw.replace(/^@/, "");
  return await client.getInputEntity(username);
}

/**
 * Obtain RTMP server URL + stream key via MTProto.
 * Bots cannot call this — requires user session.
 */
export async function getRtmpCredentials(client, peer, { revoke = false } = {}) {
  const inputPeer = await resolvePeer(client, peer);
  const result = await client.invoke(
    new Api.phone.GetGroupCallStreamRtmpUrl({
      peer: inputPeer,
      revoke: Boolean(revoke),
    })
  );
  return {
    url: result.url,
    key: result.key,
    publishUrl: buildPublishUrl(result.url, result.key),
  };
}

export function buildPublishUrl(serverUrl, key) {
  const base = String(serverUrl || "").replace(/\/?$/, "/");
  const k = String(key || "").replace(/^\//, "");
  // Telegram expects rtmps://host/s/<key>
  if (base.includes(k)) return base;
  return `${base}${k}`;
}

/**
 * Create an RTMP-mode group call / channel livestream.
 */
export async function createRtmpLivestream(
  client,
  peer,
  { title = "Canlı Yayın", randomId } = {}
) {
  const inputPeer = await resolvePeer(client, peer);
  const rid =
    randomId ?? (Math.floor(Math.random() * 0x7fffffff) || 1);
  const updates = await client.invoke(
    new Api.phone.CreateGroupCall({
      peer: inputPeer,
      randomId: rid,
      rtmpStream: true,
      title,
    })
  );
  const call = extractGroupCall(updates);
  return { updates, call, randomId: rid };
}

export function extractGroupCall(updates) {
  const list = [];
  if (updates?.updates) list.push(...updates.updates);
  if (updates?.update) list.push(updates.update);
  // Also scan nested
  for (const u of list) {
    if (u?.className === "UpdateGroupCall" && u.call) return u.call;
    if (u?.call?.className?.includes("GroupCall")) return u.call;
  }
  // Fallback: walk object
  const found = deepFind(updates, (o) =>
    o &&
    typeof o === "object" &&
    (o.className === "GroupCall" ||
      (o.id != null && o.accessHash != null && o.participantsCount != null))
  );
  return found || null;
}

function deepFind(obj, pred, seen = new Set()) {
  if (!obj || typeof obj !== "object") return null;
  if (seen.has(obj)) return null;
  seen.add(obj);
  if (pred(obj)) return obj;
  for (const v of Object.values(obj)) {
    const hit = deepFind(v, pred, seen);
    if (hit) return hit;
  }
  return null;
}

export async function exportViewingLink(client, call) {
  if (!call?.id || call.accessHash == null) {
    return { link: null, error: "GroupCall bilgisi eksik." };
  }
  try {
    const exported = await client.invoke(
      new Api.phone.ExportGroupCallInvite({
        call: new Api.InputGroupCall({
          id: call.id,
          accessHash: call.accessHash,
        }),
        canSelfUnmute: false,
      })
    );
    return { link: exported.link || null, raw: exported };
  } catch (err) {
    // Private channels: share channel link instead
    return {
      link: null,
      error: err.message || String(err),
      fallbackNeeded: true,
    };
  }
}

/** Canonical public viewing fallback requested by the operator. */
export const PUBLIC_FALLBACK_VIEWING_LINK =
  "https://t.me/SelenaCanliTV?livestream";

export async function buildChannelFallbackLink(_client, _peer) {
  return PUBLIC_FALLBACK_VIEWING_LINK;
}

export async function discardLivestream(client, call) {
  if (!call?.id || call.accessHash == null) {
    throw new Error("Durdurulacak yayın (GroupCall) yok.");
  }
  return client.invoke(
    new Api.phone.DiscardGroupCall({
      call: new Api.InputGroupCall({
        id: call.id,
        accessHash: call.accessHash,
      }),
    })
  );
}

/**
 * Full create pipeline used by broadcast manager.
 * Injectable client factory for tests.
 */
export async function prepareTelegramLivestream(client, peer, options = {}) {
  const title = options.title || "Canlı Yayın";
  const rtmp = await getRtmpCredentials(client, peer, {
    revoke: Boolean(options.revoke),
  });
  const created = await createRtmpLivestream(client, peer, { title });
  let viewingLink = null;
  const exported = await exportViewingLink(client, created.call);
  if (exported.link) viewingLink = exported.link;
  else {
    viewingLink = await buildChannelFallbackLink(client, peer);
  }
  return {
    rtmp,
    call: created.call,
    viewingLink,
    title,
  };
}
