/**
 * Centralized API service for the Sinhala ASR Model UI backend.
 *
 * ─── HOW TO CONNECT ANDROID ────────────────────────────────────────────────
 * OPTION A (ngrok — works from anywhere, recommended):
 *   1. Run:  python run_with_ngrok.py   in the backend folder
 *   2. Copy the URL it prints (e.g. https://xxxx.ngrok-free.app)
 *   3. Paste it below as NGROK_URL and set USE_NGROK = true
 *   4. Run: npm run build && npx cap sync  in frontend folder
 *   5. Rebuild APK in Android Studio
 *
 * OPTION B (same WiFi — both devices on same router):
 *   1. Set USE_NGROK = false
 *   2. Set LAPTOP_WIFI_IP to your laptop's IP (run ipconfig to find it)
 *   3. Same rebuild steps
 * ───────────────────────────────────────────────────────────────────────────
 */

// ─── PERMANENT CLOUD BACKEND (RAILWAY) ───────────────────────────────────────
const RAILWAY_URL = "https://sinhala-asr-model-ui-production.up.railway.app";

// BASE_URL selection:
//   • In production, when hosted directly on Railway, use relative "" for same-origin requests.
//   • In ALL other environments (Capacitor Android APK, local dev server, mobile testing),
//     connect directly to the permanent Railway cloud backend.
const isHostedOnRailway = typeof window !== "undefined" && (
  window.location.hostname.endsWith("railway.app") ||
  window.location.hostname.endsWith("up.railway.app")
);
const BASE_URL = isHostedOnRailway ? "" : RAILWAY_URL;


// ─── Helper ───────────────────────────────────────────────────────────────────

// Timeouts for API calls (ms)
const DEFAULT_TIMEOUT_MS = 30_000;   // 30 seconds
const VOICE_TIMEOUT_MS   = 120_000;  // 120 seconds — Gemini Multimodal ASR + NLP extraction
const SCAN_TIMEOUT_MS    = 300_000;  // 300 seconds — Surya OCR on CPU with large images is slow

// Centralized fetch with appropriate timeouts and headers
async function apiFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});
  
  // Only add ngrok header if connecting through ngrok tunnel
  if (url.includes("ngrok")) {
    headers.append("ngrok-skip-browser-warning", "69420");
  }

  // Determine appropriate timeout
  let timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
  if (url.includes("/api/scan/")) {
    timeoutMs = SCAN_TIMEOUT_MS;
  } else if (url.includes("/api/voice/")) {
    timeoutMs = VOICE_TIMEOUT_MS;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });
    return res;
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error(
        `Request timed out after ${timeoutMs / 1000}s. Please check your internet connection.`
      );
    }
    if (err.name === "TypeError" && (err.message === "Failed to fetch" || err.message?.includes("fetch"))) {
      throw new Error(
        `Network connection failed. Unable to reach backend. Please verify your internet connection.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function handleResponse(res) {
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "API Error");
  }
  if (res.status === 204) return null;
  return res.json();
}

// ─── Records ──────────────────────────────────────────────────────────────────

export const recordsApi = {
  /** Fetch all records */
  getAll: () =>
    apiFetch(`${BASE_URL}/api/records/`).then(handleResponse),

  /** Get dashboard stats */
  getStats: () =>
    apiFetch(`${BASE_URL}/api/stats`).then(handleResponse),

  /** Create a new record */
  create: (data) =>
    apiFetch(`${BASE_URL}/api/records/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).then(handleResponse),

  /** Update an existing record */
  update: (id, data) =>
    apiFetch(`${BASE_URL}/api/records/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).then(handleResponse),

  /** Delete a record */
  delete: (id) =>
    apiFetch(`${BASE_URL}/api/records/${id}`, {
      method: "DELETE",
    }).then(handleResponse),
};

// ─── Stats ────────────────────────────────────────────────────────────────────

export const statsApi = {
  get: () =>
    apiFetch(`${BASE_URL}/api/records/stats`).then(handleResponse),
};

// ─── Voice / ASR ─────────────────────────────────────────────────────────────

export const voiceApi = {
  /**
   * Send an audio Blob to the ASR stub endpoint.
   * Returns { success, transcript, language, confidence, message }
   */
  transcribe: (audioBlob) => {
    const formData = new FormData();
    const ext = audioBlob.type?.includes("mp4") ? "mp4" : (audioBlob.type?.includes("ogg") ? "ogg" : "webm");
    formData.append("file", audioBlob, `recording.${ext}`);
    return apiFetch(`${BASE_URL}/api/voice/transcribe`, {
      method: "POST",
      body: formData,
    }).then(handleResponse);
  },
  
  extract: (fieldLabel, rawAsrText) => {
    return apiFetch(`${BASE_URL}/api/voice/extract`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ field_label: fieldLabel, raw_asr_text: rawAsrText }),
    }).then(handleResponse);
  },

  fill: (fieldLabel, audioBlob) => {
    const formData = new FormData();
    formData.append("field_label", fieldLabel);
    const ext = audioBlob.type?.includes("mp4") ? "mp4" : (audioBlob.type?.includes("ogg") ? "ogg" : "webm");
    formData.append("file", audioBlob, `recording.${ext}`);
    return apiFetch(`${BASE_URL}/api/voice/fill`, {
      method: "POST",
      body: formData,
    }).then(handleResponse);
  },
};

// ─── Scan / OCR ───────────────────────────────────────────────────────────────

export const scanApi = {
  /**
   * Send an image (File or Blob) to the OCR endpoint.
   * Returns { success, field_count, raw_text, detected_fields, message }
   */
  analyze: (imageBlob, filename = "capture.jpg", engine = "surya") => {
    const formData = new FormData();
    formData.append("file", imageBlob, filename);
    const urlString = `${BASE_URL}/api/scan/analyze?engine=${encodeURIComponent(engine)}`;
    return apiFetch(urlString, {
      method: "POST",
      body: formData,
    }).then(handleResponse);
  },
};

// ─── Templates ────────────────────────────────────────────────────────────────
export const templateApi = {
  getAll: () =>
    apiFetch(`${BASE_URL}/api/templates/`).then(handleResponse),
    
  get: (id) =>
    apiFetch(`${BASE_URL}/api/templates/${id}`).then(handleResponse),

  create: (title, fields) =>
    apiFetch(`${BASE_URL}/api/templates/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, fields }),
    }).then(handleResponse),
};

// ─── Health ───────────────────────────────────────────────────────────────────

export const healthApi = {
  check: () =>
    apiFetch(`${BASE_URL}/api/health`)
      .then((r) => r.ok)
      .catch(() => false),
};
