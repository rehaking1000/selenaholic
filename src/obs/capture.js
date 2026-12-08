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
import { CANVAS } from "../ffmpeg/streamer.js";

const MONITOR_KIND = "monitor_capture";
const WINDOW_KIND = "window_capture";

/**
 * List selectable capture sources from OBS (monitors + window-capable hints).
 */
export async function listCaptureSources(obs) {
  const sources = [];
  try {
    // OBS 28+ may expose monitor list via GetMonitorList (undocumented on some builds)
    const monitors = await obs.call("GetMonitorList").catch(() => null);
    if (monitors?.monitors) {
      for (const [i, m] of monitors.monitors.entries()) {
        sources.push({
          id: `monitor:${i}`,
          kind: "monitor",
          monitorIndex: i,
          label: m.monitorName || m.name || `Monitör ${i}`,
        });
      }
    }
  } catch {
    /* ignore */
  }
  if (!sources.length) {
    for (let i = 0; i < 4; i++) {
      sources.push({
        id: `monitor:${i}`,
        kind: "monitor",
        monitorIndex: i,
        label: `Monitör ${i}`,
      });
    }
  }
  sources.push({
    id: "window:custom",
    kind: "window",
    label: "Pencere (başlık ile)",
  });
  return sources;
}

export async function ensureVideoCanvas(obs, { width = CANVAS.width, height = CANVAS.height, fps = 30 } = {}) {
  // SetVideoSettings is available on OBS WebSocket 5
  try {
    await obs.call("SetVideoSettings", {
      baseWidth: width,
      baseHeight: height,
      outputWidth: width,
      outputHeight: height,
      fpsNumerator: fps,
      fpsDenominator: 1,
    });
  } catch (err) {
    // Non-fatal on older builds — still try scene item fit
    return { ok: false, error: err.message || String(err) };
  }
  return { ok: true, width, height, fps };
}

async function fitSceneItemToCanvas(obs, sceneName, sourceName) {
  const item = await obs.call("GetSceneItemId", {
    sceneName,
    sourceName,
  });
  const sceneItemId = item.sceneItemId;
  const transform = await obs.call("GetSceneItemTransform", {
    sceneName,
    sceneItemId,
  });
  const srcW =
    transform.sceneItemTransform?.sourceWidth ||
    transform.sceneItemTransform?.width ||
    CANVAS.width;
  const srcH =
    transform.sceneItemTransform?.sourceHeight ||
    transform.sceneItemTransform?.height ||
    CANVAS.height;
  const scale = Math.min(CANVAS.width / srcW, CANVAS.height / srcH);
  const boundW = srcW * scale;
  const boundH = srcH * scale;
  const posX = (CANVAS.width - boundW) / 2;
  const posY = (CANVAS.height - boundH) / 2;
  await obs.call("SetSceneItemTransform", {
    sceneName,
    sceneItemId,
    sceneItemTransform: {
      positionX: posX,
      positionY: posY,
      scaleX: scale,
      scaleY: scale,
      boundsType: "OBS_BOUNDS_NONE",
    },
  });
  return { sceneItemId, scale, posX, posY };
}

/**
 * Ensure dedicated Selena scene/source — does not touch other scenes' inputs.
 */
export async function ensureCaptureScene(obs, cfg) {
  const sceneName = cfg.obs.sceneName || "SelenaLive";
  const sourceName = cfg.obs.captureSourceName || "SelenaCapture";
  const mode = cfg.broadcast.captureMode || "monitor";

  if (mode === "window" && !String(cfg.broadcast.windowTitle || "").trim()) {
    throw new Error("Pencere kaynağı için windowTitle seçilmeli.");
  }

  const scenes = await listScenes(obs);
  if (!scenes.scenes.includes(sceneName)) {
    await obs.call("CreateScene", { sceneName });
  }

  try {
    await obs.call("RemoveInput", { inputName: sourceName });
  } catch {
    /* may not exist */
  }

  const inputKind = mode === "window" ? WINDOW_KIND : MONITOR_KIND;
  const inputSettings =
    mode === "window"
      ? {
          window: cfg.broadcast.windowTitle,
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

  await ensureVideoCanvas(obs, {
    width: CANVAS.width,
    height: CANVAS.height,
    fps: cfg.ffmpeg?.fps || 30,
  });

  let fit = null;
  try {
    fit = await fitSceneItemToCanvas(obs, sceneName, sourceName);
  } catch (err) {
    fit = { ok: false, error: err.message || String(err) };
  }

  // Remember previous program scene to avoid surprising the user permanently
  const previousScene = scenes.currentProgramSceneName;
  await obs.call("SetCurrentProgramScene", { sceneName });

  return {
    sceneName,
    sourceName,
    inputKind,
    inputSettings,
    fit,
    previousScene,
    canvas: `${CANVAS.width}x${CANVAS.height}`,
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

/**
 * Start OBS broadcast only if OBS is not already streaming something else.
 * Tracks ownership so stop will not kill unrelated broadcasts.
 */
export async function obsStartBroadcast(cfg, rtmp) {
  return withObs(cfg, async (obs) => {
    const identity = await getObsIdentity(obs);
    const before = await getStreamStatus(obs);
    if (before.active) {
      return {
        ok: false,
        error:
          "OBS zaten yayın yapıyor. İlgisiz yayını bozmamak için start reddedildi. Önce mevcut yayını durdurun veya Selena dışı yayını elle yönetin.",
        ownedStream: false,
        status: before,
      };
    }

    const capture = await ensureCaptureScene(obs, cfg);
    await applyTelegramStreamSettings(obs, rtmp.url, rtmp.key);
    const started = await startStream(obs);
    // Verify stream actually became active
    let status = await getStreamStatus(obs);
    const deadline = Date.now() + 8000;
    while (!status.active && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 400));
      status = await getStreamStatus(obs);
    }
    if (!status.active) {
      return {
        ok: false,
        error: "OBS StartStream sonrası yayın aktif olmadı.",
        ownedStream: false,
        capture,
        status,
      };
    }
    return {
      ok: true,
      identity,
      capture,
      started,
      status,
      engine: "obs",
      ownedStream: true,
      previousScene: capture.previousScene,
    };
  });
}

/**
 * Stop only if this app owns the stream (or force=true).
 */
export async function obsStopBroadcast(cfg, { ownedStream = false, force = false, previousScene } = {}) {
  return withObs(cfg, async (obs) => {
    const status = await getStreamStatus(obs);
    if (!status.active) {
      return { ok: true, alreadyStopped: true, ownedStream: false, status };
    }
    if (!ownedStream && !force) {
      return {
        ok: true,
        skipped: true,
        reason:
          "OBS yayını bu uygulama tarafından başlatılmadı; ilgisiz yayına dokunulmadı.",
        status,
      };
    }
    const stopped = await stopStream(obs);
    if (previousScene) {
      try {
        await obs.call("SetCurrentProgramScene", { sceneName: previousScene });
      } catch {
        /* ignore */
      }
    }
    const after = await getStreamStatus(obs);
    return { ok: true, stopped, status: after, ownedStream: false };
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
