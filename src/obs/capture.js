import {
  createObsClient,
  connectObs,
  disconnectObs,
  getObsIdentity,
  getStreamStatus,
  applyTelegramStreamSettings,
  startStream,
  stopStream,
  listScenes,
} from "./websocket.js";

const MONITOR_KIND = "monitor_capture";
const WINDOW_KIND = "window_capture";

/**
 * Ensure a scene exists and contains a capture source.
 * Windows OBS input kinds: monitor_capture / window_capture.
 */
export async function ensureCaptureScene(obs, cfg) {
  const sceneName = cfg.obs.sceneName || "SelenaLive";
  const sourceName = cfg.obs.captureSourceName || "SelenaCapture";
  const mode = cfg.broadcast.captureMode || "monitor";

  const scenes = await listScenes(obs);
  if (!scenes.scenes.includes(sceneName)) {
    await obs.call("CreateScene", { sceneName });
  }

  // Remove old source with same name if present in scene (recreate settings)
  try {
    await obs.call("RemoveInput", { inputName: sourceName });
  } catch {
    /* may not exist */
  }

  const inputKind = mode === "window" ? WINDOW_KIND : MONITOR_KIND;
  const inputSettings =
    mode === "window"
      ? {
          window: cfg.broadcast.windowTitle || "",
          capture_cursor: true,
        }
      : {
          monitor: Number(cfg.broadcast.monitorIndex || 0),
          capture_cursor: true,
        };

  await obs.call("CreateInput", {
    sceneName,
    inputName: sourceName,
    inputKind,
    inputSettings,
    sceneItemEnabled: true,
  });

  await obs.call("SetCurrentProgramScene", { sceneName });
  return { sceneName, sourceName, inputKind, inputSettings };
}

export async function listMonitorHint() {
  // OBS does not always expose monitors via a simple call; return guidance object
  return {
    note: "monitor_capture monitor index 0 = birincil ekran",
  };
}

export async function withObs(cfg, fn) {
  const obs = createObsClient();
  const conn = await connectObs(obs, cfg);
  if (!conn.ok) {
    return { ok: false, error: conn.error, obs: null };
  }
  try {
    const result = await fn(obs);
    return { ok: true, ...result };
  } finally {
    await disconnectObs(obs);
  }
}

export async function obsStartBroadcast(cfg, rtmp) {
  return withObs(cfg, async (obs) => {
    const identity = await getObsIdentity(obs);
    const capture = await ensureCaptureScene(obs, cfg);
    await applyTelegramStreamSettings(obs, rtmp.url, rtmp.key);
    const started = await startStream(obs);
    const status = await getStreamStatus(obs);
    return { identity, capture, started, status, engine: "obs" };
  });
}

export async function obsStopBroadcast(cfg) {
  return withObs(cfg, async (obs) => {
    const stopped = await stopStream(obs);
    const status = await getStreamStatus(obs);
    return { stopped, status, engine: "obs" };
  });
}

export {
  createObsClient,
  connectObs,
  disconnectObs,
  getObsIdentity,
  getStreamStatus,
  applyTelegramStreamSettings,
  startStream,
  stopStream,
  listScenes,
};
