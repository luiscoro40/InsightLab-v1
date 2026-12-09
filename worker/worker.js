// InsightLab API — production-hardened Cloudflare Worker
// Secrets required: APP_TOKEN, GEMINI_API_KEY, YOUTUBE_API_KEY.
// Never put provider keys in the Android app, HTML, JavaScript or local storage.

const MODEL = "gemini-3.8-flash";
const YT_ENDPOINTS = new Set(["search", "videos", "channels"]);
const MAX_INPUT = 35000;
const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 900000;
const BASE = "Trabaja siempre en español. Separa hechos observables de hipótesis, no inventes métricas, fechas ni hechos y no copies obras ajenas.";
const MODULES = {
  analyzer: BASE + " Eres analista de contenido público. Identifica ganchos, curiosidad, emoción, formatos, duración y límites de las métricas. Cita videos concretos.",
  intelligence: BASE + " Eres estratega creativo. Extrae patrones abstractos con evidencia, identifica confianza y propone experimentos originales y medibles. Analiza visualmente las miniaturas adjuntas.",
  storylab: BASE + " Eres guionista. Convierte solo hechos y recuerdos aportados por el creador en guiones. Usa los aprendizajes virales adjuntos como técnicas generales, nunca copies títulos, escenas ni frases. Si falta un dato, omítelo o señálalo.",
  results: BASE + " Eres analista de rendimiento. Calcula solo lo que permitan los datos y no atribuyas causalidad sin evidencia. Extrae aprendizajes aplicables a próximos contenidos."
};

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,X-App-Token",
  "Access-Control-Max-Age": "600",
  "Cache-Control": "no-store"
};

const windows = new Map();
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" }
});

function secureEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function limited(key, max, periodMs = 60000) {
  const now = Date.now();
  const record = windows.get(key);
  if (record && now - record.start < periodMs) {
    if (record.count >= max) return true;
    record.count++;
    return false;
  }
  windows.set(key, { start: now, count: 1 });
  if (windows.size > 10000) {
    for (const [k, v] of windows) if (now - v.start >= periodMs) windows.delete(k);
  }
  return false;
}

async function rateLimited(binding, key, fallbackKey, max) {
  if (binding && typeof binding.limit === "function") {
    const result = await binding.limit({ key });
    return !result.success;
  }
  return limited(fallbackKey, max);
}

async function timed(url, init, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal, redirect: "error" });
  } finally {
    clearTimeout(timer);
  }
}

function toBase64(bytes) {
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

async function getThumbnailImage(item) {
  if (!item || typeof item.url !== "string") return null;
  let u;
  try { u = new URL(item.url); } catch { return null; }
  const allowed = new Set(["i.ytimg.com", "yt3.ggpht.com"]);
  if (u.protocol !== "https:" || !allowed.has(u.hostname) || u.username || u.password) return null;

  const response = await timed(u.toString(), {}, 9000);
  if (!response.ok) return null;
  const mime = (response.headers.get("content-type") || "").split(";")[0].toLowerCase();
  if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) return null;
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > MAX_IMAGE_BYTES) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) return null;
  return {
    inlineData: { mimeType: mime, data: toBase64(bytes) },
    label: String(item.title || item.id || "Miniatura").slice(0, 160)
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    // The access secret is mandatory. A missing secret fails closed.
    if (!env.APP_TOKEN) return json({ error: "Acceso privado no configurado en el servidor." }, 503);
    const supplied = request.headers.get("X-App-Token") || "";
    if (!secureEqual(supplied, env.APP_TOKEN)) return json({ error: "Acceso privado incorrecto o faltante." }, 401);

    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (url.pathname === "/health" && request.method === "GET") {
      if (await rateLimited(env.HEALTH_LIMIT, "insightlab-owner", "health:" + ip, 30)) return json({ error: "Demasiadas comprobaciones. Espera un minuto." }, 429);
      return json({ ok: true, service: "InsightLab API", provider: "Google Gemini", model: MODEL,
        youtubeConfigured: !!env.YOUTUBE_API_KEY, geminiConfigured: !!env.GEMINI_API_KEY, protected: true });
    }

    try {
      if (url.pathname === "/api/youtube" && request.method === "GET") {
        if (await rateLimited(env.YOUTUBE_LIMIT, "insightlab-owner", "youtube:" + ip, 30)) return json({ error: "Límite de consultas alcanzado. Espera un minuto." }, 429);
        if (!env.YOUTUBE_API_KEY) return json({ error: "Falta configurar YOUTUBE_API_KEY como secreto del backend. La llave ya no se acepta desde el teléfono." }, 503);
        const endpoint = url.searchParams.get("endpoint");
        if (!YT_ENDPOINTS.has(endpoint)) return json({ error: "Consulta de YouTube no permitida." }, 400);
        const params = new URLSearchParams(url.searchParams);
        params.delete("endpoint");
        params.delete("key");
        params.set("key", env.YOUTUBE_API_KEY);
        const response = await timed("https://www.googleapis.com/youtube/v3/" + endpoint + "?" + params.toString(), {}, 20000);
        const data = await response.json().catch(() => ({}));
        if (!response.ok) return json({ error: (data.error && data.error.message) || "Error del servicio de YouTube.", providerStatus: response.status }, response.status);
        return json(data);
      }

      if (url.pathname === "/api/insight" && request.method === "POST") {
        if (await rateLimited(env.AI_LIMIT, "insightlab-owner", "ai:" + ip, 4)) return json({ error: "Límite de análisis alcanzado. Espera un minuto." }, 429);
        if (!env.GEMINI_API_KEY) return json({ error: "Falta configurar GEMINI_API_KEY en el backend." }, 503);
        const body = await request.json().catch(() => null);
        if (!body || typeof body !== "object") return json({ error: "Solicitud inválida." }, 400);
        const name = body.module;
        if (!Object.prototype.hasOwnProperty.call(MODULES, name)) return json({ error: "Módulo no válido." }, 400);
        const input = typeof body.input === "string" ? body.input.trim() : "";
        if (!input) return json({ error: "Falta el texto a analizar." }, 400);
        if (input.length > MAX_INPUT) return json({ error: "El texto supera el límite permitido." }, 413);

        const parts = [{ text: input }];
        const images = Array.isArray(body.images) ? body.images.slice(0, MAX_IMAGES) : [];
        for (const item of images) {
          try {
            const image = await getThumbnailImage(item);
            if (image) {
              parts.push({ text: "Miniatura de referencia: " + image.label });
              parts.push({ inlineData: image.inlineData });
            }
          } catch (_) {
            // A failed thumbnail must not prevent text analysis.
          }
        }

        const ask = thinking => timed("https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: MODULES[name] }] },
            contents: [{ role: "user", parts }],
            generationConfig: { maxOutputTokens: 4096, ...(thinking ? { thinkingConfig: { thinkingLevel: "low" } } : {}) }
          })
        }, 90000);

        let response = await ask(true);
        let data = await response.json().catch(() => null);
        if (response.status === 400 && /thinking/i.test(JSON.stringify(data || {}))) {
          response = await ask(false);
          data = await response.json().catch(() => null);
        }
        if (!data) return json({ error: "Gemini devolvió una respuesta ilegible." }, 502);
        if (!response.ok) return json({ error: (data.error && data.error.message) || "Error del proveedor Gemini.", providerStatus: response.status }, 502);
        const candidate = data.candidates && data.candidates[0];
        const output = ((candidate && candidate.content && candidate.content.parts) || []).map(p => p.text || "").join("").trim();
        if (!output) {
          const reason = (data.promptFeedback && data.promptFeedback.blockReason) || (candidate && candidate.finishReason);
          return json({ error: reason ? "Gemini no entregó texto (" + reason + "). Reformula la solicitud." : "Gemini no entregó texto." }, 502);
        }
        return json({ module: name, text: output, usage: data.usageMetadata || null });
      }
      return json({ error: "Ruta no encontrada." }, 404);
    } catch (error) {
      const timeout = error && error.name === "AbortError";
      return json({ error: timeout ? "El servicio tardó demasiado. Inténtalo de nuevo." : "Error interno del backend." }, timeout ? 504 : 500);
    }
  }
};
