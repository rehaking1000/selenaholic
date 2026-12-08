import OBSWebSocket from "obs-websocket-js";

/**
 * Thin OBS WebSocket v5 wrapper.
 * Cloud agents cannot reach the user's Windows OBS; callers must treat
 * connection failures as expected outside a real Windows host.
 */
export function createObsClient() {
  return new OBSWebSocket();
}

export async function connectObs(obs, cfg, { timeoutMs } = {}) {
  const host = cfg.obs.host;
  const port = cfg.obs.port;
  const password = cfg.obs.password || undefined;
  const ms = timeoutMs ?? cfg.obs.connectTimeoutMs ?? 5000;
  const url = `ws://${host}:${port}`;

  let timer;
  try {
    await Promise.race([
      obs.connect(url, password),
      new Promise((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                `OBS WebSocket zaman aşımı (${ms}ms): ${url}. OBS açık mı ve WebSocket sunucusu etkin mi?`
              )
            ),
          ms
        );
      }),
    ]);
    return { ok: true, url };
  } catch (err) {
    return {
      ok: false,
      url,
      error: err?.message || String(err),
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function getObsIdentity(obs) {
  const version = await obs.call("GetVersion");
  return {
    obsVersion: version.obsVersion,
    websocketVersion: version.obsWebSocketVersion,
    platform: version.platform,
    platformDescription: version.platformDescription,
  };
}

export async function getStreamStatus(obs) {
  const status = await obs.call("GetStreamStatus");
  return {
    active: Boolean(status.outputActive),
    reconnecting: Boolean(status.outputReconnecting),
    timecode: status.outputTimecode,
    bytes: status.outputBytes,
    skippedFrames: status.outputSkippedFrames,
    totalFrames: status.outputTotalFrames,
  };
}

export async function getRecordStatus(obs) {
  const status = await obs.call("GetRecordStatus");
  return {
    active: Boolean(status.outputActive),
    paused: Boolean(status.outputPaused),
    timecode: status.outputTimecode,
  };
}

export async function listScenes(obs) {
  const res = await obs.call("GetSceneList");
  return {
    currentProgramSceneName: res.currentProgramSceneName,
    scenes: (res.scenes || []).map((s) => s.sceneName),
  };
}

/**
 * Apply Telegram RTMP as OBS Custom stream service.
 * Requires OBS WebSocket; must only be run on the Windows machine with OBS.
 */
export async function applyTelegramStreamSettings(obs, server, key) {
  await obs.call("SetStreamServiceSettings", {
    streamServiceType: "rtmp_custom",
    streamServiceSettings: {
      server,
      key,
    },
  });
  return { ok: true };
}

export async function startStream(obs) {
  const status = await getStreamStatus(obs);
  if (status.active) return { ok: true, alreadyActive: true };
  await obs.call("StartStream");
  return { ok: true, alreadyActive: false };
}

export async function stopStream(obs) {
  const status = await getStreamStatus(obs);
  if (!status.active) return { ok: true, alreadyStopped: true };
  await obs.call("StopStream");
  return { ok: true, alreadyStopped: false };
}

export async function disconnectObs(obs) {
  try {
    await obs.disconnect();
  } catch {
    /* ignore */
  }
}

/**
 * Pure helper for tests: interpret stream health numbers.
 */
export function interpretStreamHealth({
  skippedFrames = 0,
  totalFrames = 0,
  congestion = 0,
} = {}) {
  const skipRate =
    totalFrames > 0 ? skippedFrames / totalFrames : 0;
  const notes = [];
  let level = "ok";

  if (skipRate > 0.05) {
    level = "warn";
    notes.push(
      "Yüksek atlanan kare oranı: kodlayıcı veya GPU yükünü kontrol edin."
    );
  }
  if (congestion > 0.3) {
    level = "warn";
    notes.push(
      "Ağ tıkanıklığı yüksek: bitrate veya yükleme hızını düşürmeyi deneyin."
    );
  }
  if (skipRate > 0.15 || congestion > 0.6) {
    level = "critical";
  }
  if (!notes.length) notes.push("Akış sağlığı normal aralıkta görünüyor.");
  return { level, skipRate, notes };
}
