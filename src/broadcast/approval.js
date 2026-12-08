import crypto from "node:crypto";

/**
 * Mandatory local capture approval before screen/window capture goes live.
 * Preview must be generated and approved in the local panel.
 */
export class CaptureApprovalGate {
  constructor({ ttlMs = 5 * 60 * 1000 } = {}) {
    this.ttlMs = ttlMs;
    this.pending = null; // { token, preview, createdAt, approved, source }
  }

  createPreview({ engine, captureMode, monitorIndex, windowTitle, sourceLabel }) {
    const token = crypto.randomBytes(24).toString("hex");
    this.pending = {
      token,
      createdAt: Date.now(),
      approved: false,
      engine,
      captureMode,
      monitorIndex,
      windowTitle: windowTitle || "",
      sourceLabel: sourceLabel || describeSource({ captureMode, monitorIndex, windowTitle }),
      preview: {
        canvas: "1920x1080",
        note:
          "Önizleme: seçilen kaynak 1920x1080 tuvale sığdırılacak. Onaylamadan canlı yayın başlamaz.",
        capturedAt: new Date().toISOString(),
      },
    };
    return { ...this.pending };
  }

  approve(token) {
    if (!this.pending) throw new Error("Onaylanacak önizleme yok. Önce önizleme oluşturun.");
    if (this.pending.token !== token) throw new Error("Önizleme jetonu geçersiz.");
    if (Date.now() - this.pending.createdAt > this.ttlMs) {
      this.pending = null;
      throw new Error("Önizleme süresi doldu. Yeniden önizleyin.");
    }
    this.pending.approved = true;
    this.pending.approvedAt = Date.now();
    return { ok: true, token: this.pending.token, sourceLabel: this.pending.sourceLabel };
  }

  /**
   * Consume a valid approval for a matching start request.
   */
  consume(token, { engine, captureMode } = {}) {
    if (!this.pending) {
      throw new Error(
        "Ekran yakalama için yerel panelden önizleme ve zorunlu onay gerekli."
      );
    }
    if (!this.pending.approved) {
      throw new Error("Yakalama onaylanmadı. Panelde «Yakalamayı Onayla»ya basın.");
    }
    if (this.pending.token !== token) {
      throw new Error("Onay jetonu eşleşmiyor.");
    }
    if (Date.now() - this.pending.createdAt > this.ttlMs) {
      this.pending = null;
      throw new Error("Onay süresi doldu. Yeniden önizleyip onaylayın.");
    }
    if (engine && this.pending.engine && engine !== this.pending.engine) {
      throw new Error("Onaylanan motor ile başlatma motoru farklı.");
    }
    if (
      captureMode &&
      this.pending.captureMode &&
      captureMode !== this.pending.captureMode
    ) {
      throw new Error("Onaylanan yakalama kaynağı ile başlatma kaynağı farklı.");
    }
    const used = { ...this.pending };
    this.pending = null;
    return used;
  }

  getStatus() {
    if (!this.pending) return { hasPreview: false, approved: false };
    const expired = Date.now() - this.pending.createdAt > this.ttlMs;
    if (expired) {
      this.pending = null;
      return { hasPreview: false, approved: false, expired: true };
    }
    return {
      hasPreview: true,
      approved: this.pending.approved,
      token: this.pending.token,
      sourceLabel: this.pending.sourceLabel,
      preview: this.pending.preview,
      engine: this.pending.engine,
      captureMode: this.pending.captureMode,
    };
  }
}

export function describeSource({ captureMode, monitorIndex, windowTitle }) {
  if (captureMode === "window") {
    return `Pencere: ${windowTitle || "(başlık gerekli)"}`;
  }
  if (captureMode === "url") {
    return "URL / dosya girdisi";
  }
  return `Monitör #${Number(monitorIndex || 0)}`;
}

export function requiresCaptureApproval(captureMode) {
  return captureMode === "monitor" || captureMode === "window";
}
