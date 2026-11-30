import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import fs from "fs";

dotenv.config();

const __dirname = (() => {
  try {
    return path.dirname(fileURLToPath(import.meta.url));
  } catch (e) {
    return process.cwd();
  }
})();

const app = express();
app.use(express.json());

// === NATIVE OBSERVABILITY & TELEMETRY SYSTEMS ===
interface APIMetric {
  count: number;
  totalDuration: number;
  minDuration: number;
  maxDuration: number;
  errors: number;
}

const apiMetrics = new Map<string, APIMetric>();

interface LiveLog {
  timestamp: string;
  method: string;
  path: string;
  statusCode: number;
  duration: number;
  error?: string;
  info?: string;
}

const liveLogs: LiveLog[] = [];
const MAX_LIVE_LOGS = 40;

const customEvents = {
  tarotReadings: 0,
  runesCasts: 0,
  angelReadings: 0,
  numerologyProfiles: 0,
  treeOfLifeAlignments: 0,
  astrologyChecks: 0,
  audioSessions: 0,
  zenAdviceRequests: 0,
  errorsLogged: 0,
};

// Auto-instrumentation Request Interceptor middleware
app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  const method = req.method;

  // Intercept completion
  const originalEnd = res.end;
  res.end = function (chunk?: any, encoding?: any, cb?: any) {
    const duration = Date.now() - start;
    const statusCode = res.statusCode;

    // We only track /api endpoints and ignore static assets
    if (path.startsWith("/api") && path !== "/api/observability/stats") {
      let metric = apiMetrics.get(path);
      if (!metric) {
        metric = { count: 0, totalDuration: 0, minDuration: 999999, maxDuration: 0, errors: 0 };
        apiMetrics.set(path, metric);
      }
      metric.count += 1;
      metric.totalDuration += duration;
      if (duration < metric.minDuration) metric.minDuration = duration;
      if (duration > metric.maxDuration) metric.maxDuration = duration;
      
      if (statusCode >= 400) {
        metric.errors += 1;
        if (statusCode >= 500) {
          customEvents.errorsLogged += 1;
        }
      }

      // Feature usage event mapping
      if (statusCode < 400) {
        if (path === "/api/tarot") customEvents.tarotReadings += 1;
        else if (path === "/api/runes") customEvents.runesCasts += 1;
        else if (path === "/api/angels") customEvents.angelReadings += 1;
        else if (path === "/api/numerology") customEvents.numerologyProfiles += 1;
        else if (path === "/api/tree-of-life") customEvents.treeOfLifeAlignments += 1;
        else if (path === "/api/astrology") customEvents.astrologyChecks += 1;
        else if (path === "/api/zen-advice") customEvents.zenAdviceRequests += 1;
      }

      // Create a live log entry
      let info = "";
      if (req.body && typeof req.body === "object") {
        if (req.body.question) info = `Q: "${req.body.question}"`;
        else if (req.body.fullName) info = `Name: ${req.body.fullName}`;
        else if (req.body.mood) info = `Mood: ${req.body.mood}`;
      }

      const newLog: LiveLog = {
        timestamp: new Date().toLocaleTimeString(),
        method,
        path,
        statusCode,
        duration,
        info: info || undefined,
      };

      liveLogs.unshift(newLog);
      if (liveLogs.length > MAX_LIVE_LOGS) {
        liveLogs.pop();
      }
    }

    return originalEnd.apply(this, arguments as any);
  };

  next();
});

// Client-side instrumentation and event reporter endpoint
app.post("/api/observability/report", (req, res) => {
  const { type, name, message, duration, info } = req.body;

  if (type === "error") {
    customEvents.errorsLogged += 1;
    const newLog: LiveLog = {
      timestamp: new Date().toLocaleTimeString(),
      method: "CLIENT_ERROR",
      path: `Uncaught: ${name || "Exception"}`,
      statusCode: 500,
      duration: duration || 0,
      error: message,
      info: info || undefined,
    };
    liveLogs.unshift(newLog);
  } else if (type === "event") {
    if (name === "audio_start") {
      customEvents.audioSessions += 1;
    }
    const newLog: LiveLog = {
      timestamp: new Date().toLocaleTimeString(),
      method: "CLIENT_EVENT",
      path: `Action: ${name}`,
      statusCode: 200,
      duration: duration || 0,
      info: info || undefined,
    };
    liveLogs.unshift(newLog);
  }

  if (liveLogs.length > MAX_LIVE_LOGS) {
    liveLogs.pop();
  }

  res.json({ success: true });
});

// Real-time telemetry payload provider for client dashboards
app.get("/api/observability/stats", (req, res) => {
  const metricsList = Array.from(apiMetrics.entries()).map(([path, data]) => ({
    path,
    count: data.count,
    avgDuration: Math.round(data.totalDuration / data.count),
    minDuration: data.minDuration === 999999 ? 0 : data.minDuration,
    maxDuration: data.maxDuration,
    errors: data.errors,
  }));

  res.json({
    metrics: metricsList,
    events: customEvents,
    logs: liveLogs,
    isSentryConfigured: !!process.env.SENTRY_DSN,
  });
});
// =============================================

const PORT = 3000;

// Initialize Gemini Client Lazily
let aiInstance: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  if (!aiInstance) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error("GEMINI_API_KEY environment variable is required.");
    }
    aiInstance = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiInstance;
}

// Variables to manage Gemini API availability state (Circuit Breaker)
let geminiDisabledUntil = 0;
let geminiDisabledReason = "";

// Helper for sending user-friendly errors
const handleGeminiError = (res: any, error: any, message: string) => {
  console.error("Gemini API Error:", error);
  res.status(500).json({
    error: true,
    message: `${message}. Por favor, asegúrate de que tu GEMINI_API_KEY esté correctamente configurada en la sección Secrets.`,
    details: error.message || error,
  });
};

// Helper to call Gemini with retries and model fallback
async function generateContentWithRetry(params: {
  contents: any;
  config?: any;
}) {
  const key = process.env.GEMINI_API_KEY || "";
  if (!key) {
    throw new Error("GEMINI_API_KEY is not set.");
  }

  if (Date.now() < geminiDisabledUntil) {
    throw new Error(`Gemini suspended: ${geminiDisabledReason}`);
  }

  const modelsToTry = [
    "gemini-4-hydrogen",
    "gemini-3.1-flash-lite"
  ];
  let lastError: any = null;

  for (const modelName of modelsToTry) {
    let delay = 600;
    let shouldTryNextModel = false;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        console.log(`[Gemini API] Attempting generateContent with model: ${modelName}, attempt: ${attempt + 1}`);
        const ai = getAiClient();
        const response = await ai.models.generateContent({
          model: modelName,
          contents: params.contents,
          config: params.config,
        });
        return response;
      } catch (err: any) {
        lastError = err;
        
        const status = err.status || (err.error && err.error.code);
        const errStr = String(err.message || err || "").toLowerCase();
        
        // Detect non-transient errors (Quota limit 429, Invalid API key 403, etc.)
        const isQuotaExceeded = status === 429 || errStr.includes("quota") || errStr.includes("rate limit") || errStr.includes("exceeded");
        const isAuthError = status === 403 || errStr.includes("api key") || errStr.includes("unauthorized") || errStr.includes("invalid key");
        const isUnavailable = status === 503 || status === 502 || status === 504 || errStr.includes("unavailable") || errStr.includes("high demand") || errStr.includes("overloaded") || errStr.includes("capacity");
        const isNotFound = status === 404 || errStr.includes("not found");
        
        if (isQuotaExceeded) {
          console.log(`[Gemini API] Quota limit (429) on ${modelName}. Trying next model...`);
          shouldTryNextModel = true;
          break;
        }

        if (isNotFound) {
          console.log(`[Gemini API] Model ${modelName} unavailable (404). Trying next model...`);
          shouldTryNextModel = true;
          break;
        }

        if (isUnavailable) {
          console.log(`[Gemini API] Model ${modelName} busy (${status || 503}) on attempt ${attempt + 1}.`);
          if (attempt < 1) {
            await new Promise((resolve) => setTimeout(resolve, delay));
            delay *= 2;
            continue;
          }
          shouldTryNextModel = true;
          break;
        }
        
        if (isAuthError) {
          geminiDisabledUntil = Date.now() + 300000; // Disable Gemini for 5 minutes
          geminiDisabledReason = "Authentication/API Key Failure";
          console.log(`[Gemini API] Auth/API Key check failed. Activating Offline Spiritual Mode for 5 minutes.`);
          throw err;
        }

        console.log(`[Gemini API] Attempt ${attempt + 1} with ${modelName} failed (status: ${status || "unknown"}).`);
        
        if (status === 400) {
          shouldTryNextModel = true;
          break;
        }

        if (attempt < 1) {
          await new Promise((resolve) => setTimeout(resolve, delay));
          delay *= 2;
        }
      }
    }
    if (!shouldTryNextModel && lastError && lastError.status !== 429) {
      // Continue trying fallback models
    }
  }

  if (lastError) {
    const status = lastError.status || (lastError.error && lastError.error.code);
    const errStr = String(lastError.message || lastError || "").toLowerCase();
    const isQuotaExceeded = status === 429 || errStr.includes("quota") || errStr.includes("rate limit") || errStr.includes("exceeded");
    const isUnavailable = status === 503 || status === 502 || status === 504 || errStr.includes("unavailable") || errStr.includes("high demand") || errStr.includes("overloaded") || errStr.includes("capacity");
    if (isQuotaExceeded) {
      geminiDisabledUntil = Date.now() + 180000; // 3 minutes
      geminiDisabledReason = "Quota Exceeded on all models (429)";
      console.log(`[Gemini API] Activating Offline Spiritual Mode circuit breaker for 3 minutes (429).`);
    } else if (isUnavailable) {
      geminiDisabledUntil = Date.now() + 60000; // 1 minute
      geminiDisabledReason = "Temporary high demand (503)";
      console.log(`[Gemini API] Activating Offline Spiritual Mode circuit breaker for 1 minute (503).`);
    }
  }

  throw lastError;
}

// 1. Tarot Deck definition & Drawer
const TAROT_DECK = [
  "El Loco", "El Mago", "La Sacerdotisa", "La Emperatriz", "El Emperador", "El Hierofante", "Los Enamorados", "El Carro",
  "La Fuerza", "El Ermitaño", "La Rueda de la Fortuna", "La Justicia", "El Colgado", "La Muerte", "La Templanza",
  "El Diablo", "La Torre", "La Estrella", "La Luna", "El Sol", "El Juicio", "El Mundo",
  "As de Copas", "Dos de Copas", "Tres de Copas", "Cuatro de Copas", "Cinco de Copas", "Seis de Copas", "Siete de Copas", "Ocho de Copas", "Nueve de Copas", "Diez de Copas", "Sota de Copas", "Caballero de Copas", "Reina de Copas", "Rey de Copas",
  "As de Oros", "Dos de Oros", "Tres de Oros", "Cuatro de Oros", "Cinco de Oros", "Seis de Oros", "Siete de Oros", "Ocho de Oros", "Nueve de Oros", "Diez de Oros", "Sota de Oros", "Caballero de Oros", "Reina de Oros", "Rey de Oros",
  "As de Espadas", "Dos de Espadas", "Tres de Espadas", "Cuatro de Espadas", "Cinco de Espadas", "Seis de Espadas", "Siete de Espadas", "Ocho de Espadas", "Nueve de Espadas", "Diez de Espadas", "Sota de Espadas", "Caballero de Espadas", "Reina de Espadas", "Rey de Espadas",
  "As de Bastos", "Dos de Bastos", "Tres de Bastos", "Cuatro de Bastos", "Cinco de Bastos", "Seis de Bastos", "Siete de Bastos", "Ocho de Bastos", "Nueve de Bastos", "Diez de Bastos", "Sota de Bastos", "Caballero de Bastos", "Reina de Bastos", "Rey de Bastos"
];

const drawTarot = (count: number) => {
  const shuffled = [...TAROT_DECK].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count).map(card => ({
    name: card,
    isReversed: Math.random() > 0.72 // 28% chance of being reversed
  }));
};

// 2. Norse Runes definition & Drawer
const RUNES_DECK = [
  { name: "Fehu", symbol: "ᚠ", meaning: "Riqueza, Abundancia, Nuevos comienzos" },
  { name: "Uruz", symbol: "ᚢ", meaning: "Fuerza, Vitalidad, Salud, Coraje" },
  { name: "Thurisaz", symbol: "ᚦ", meaning: "Fuerza defensiva, Conflictos, Catalizador" },
  { name: "Ansuz", symbol: "ᚨ", meaning: "Sabiduría, Comunicación, Mensajes divinos" },
  { name: "Raidho", symbol: "ᚱ", meaning: "Viaje, Evolución, Ritmo de vida" },
  { name: "Kenaz", symbol: "ᚲ", meaning: "Fuego, Antorcha, Claridad, Inspiración" },
  { name: "Gebo", symbol: "ᚷ", meaning: "Regalo, Alianzas, Equilibrio, Unión" },
  { name: "Wunjo", symbol: "ᚹ", meaning: "Alegría, Armonía, Gloria, Confort" },
  { name: "Hagalaz", symbol: "ᚺ", meaning: "Granizo, Fuerzas destructivas o de cambio" },
  { name: "Nauthiz", symbol: "ᚾ", meaning: "Necesidad, Resistencia, Paciencia, Superación" },
  { name: "Isa", symbol: "ᛁ", meaning: "Hielo, Pausa, Concentración, Reflexión" },
  { name: "Jera", symbol: "ᛃ", meaning: "Cosecha, Ciclos, Recompensa al esfuerzo" },
  { name: "Eihwaz", symbol: "ᛇ", meaning: "Tejo, Fuerza, Resistencia, Árbol cósmico" },
  { name: "Perthro", symbol: "ᛈ", meaning: "Misterio, Destino, Azar, Revelación" },
  { name: "Algiz", symbol: "ᛉ", meaning: "Protección, Guía espiritual, Alerta" },
  { name: "Sowilo", symbol: "ᛊ", meaning: "Sol, Victoria, Claridad, Éxito rotundo" },
  { name: "Tiwaz", symbol: "ᛏ", meaning: "Victoria, Sacrificio, Justicia, Honor" },
  { name: "Berkano", symbol: "ᛒ", meaning: "Renacimiento, Crecimiento, Maternidad, Fertilidad" },
  { name: "Ehwaz", symbol: "ᛖ", meaning: "Caballo, Progreso, Viajes, Trabajo en equipo" },
  { name: "Mannaz", symbol: "ᛗ", meaning: "Humanidad, Autoconocimiento, Comunidad" },
  { name: "Laguz", symbol: "ᛚ", meaning: "Agua, Intuición, Fluidez, Emociones" },
  { name: "Ingwaz", symbol: "ᛜ", meaning: "Semilla, Energía creadora, Reposo protector" },
  { name: "Dagaz", symbol: "ᛞ", meaning: "Amanecer, Transformación, Despertar de conciencia" },
  { name: "Othala", symbol: "ᛟ", meaning: "Herencia, Patria, Familia, Hogar, Legado" }
];

const drawRunes = (count: number) => {
  const shuffled = [...RUNES_DECK].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count).map(rune => ({
    ...rune,
    isReversed: Math.random() > 0.75 // Runes can also be inverted
  }));
};

// 3. Astronomical Moon Phase Calculator
const getMoonPhase = (dateStr: string) => {
  const date = new Date(dateStr);
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();

  // Simple astronomical approximation for moon phase
  let c = 0;
  let e = 0;
  let jd = 0;
  let b = 0;

  if (month < 3) {
    const adjustedYear = year - 1;
    const adjustedMonth = month + 12;
    // Calculation
    const a = Math.floor(adjustedYear / 100);
    b = Math.floor(a / 4);
    c = 2 - a + b;
    e = Math.floor(365.25 * (adjustedYear + 4716));
    jd = e + Math.floor(30.6001 * (adjustedMonth + 1)) + day + c - 1524.5;
  } else {
    const a = Math.floor(year / 100);
    b = Math.floor(a / 4);
    c = 2 - a + b;
    e = Math.floor(365.25 * (year + 4716));
    jd = e + Math.floor(30.6001 * (month + 1)) + day + c - 1524.5;
  }

  const daysSinceNew = jd - 2451543.5; // New moon reference (Jan 6, 2000)
  const newMoons = daysSinceNew / 29.53058867;
  const phaseCycle = (newMoons - Math.floor(newMoons)) * 29.53058867;

  let phaseName = "";
  let icon = "";
  if (phaseCycle < 1.845) {
    phaseName = "Luna Nueva";
    icon = "🌑";
  } else if (phaseCycle < 5.5369) {
    phaseName = "Luna Creciente Cóncava (Waxing Crescent)";
    icon = "🌒";
  } else if (phaseCycle < 9.2288) {
    phaseName = "Cuarto Creciente";
    icon = "🌓";
  } else if (phaseCycle < 12.920) {
    phaseName = "Luna Creciente Giba (Waxing Gibbous)";
    icon = "🌔";
  } else if (phaseCycle < 16.611) {
    phaseName = "Luna Llena";
    icon = "🌕";
  } else if (phaseCycle < 20.30) {
    phaseName = "Luna Menguante Giba (Waning Gibbous)";
    icon = "🌖";
  } else if (phaseCycle < 23.99) {
    phaseName = "Cuarto Menguante";
    icon = "🌗";
  } else if (phaseCycle < 27.68) {
    phaseName = "Luna Menguante Cóncava (Waning Crescent)";
    icon = "🌘";
  } else {
    phaseName = "Luna Nueva";
    icon = "🌑";
  }

  return {
    cycleDay: Number(phaseCycle.toFixed(2)),
    phaseName,
    icon,
  };
};

// Numerology reduction helper
const reduceToSingleDigit = (num: number, master: boolean = true): number => {
  while (num > 9) {
    if (master && (num === 11 || num === 22 || num === 33)) {
      return num;
    }
    num = String(num).split("").reduce((sum: number, char: string) => sum + Number(char), 0);
  }
  return num;
};

// PYTHAGOREAN SYSTEM alphabet values
const N_VALUES: Record<string, number> = {
  a: 1, j: 1, s: 1,
  b: 2, k: 2, t: 2,
  c: 3, l: 3, u: 3,
  d: 4, m: 4, v: 4,
  e: 5, n: 5, w: 5,
  f: 6, o: 6, x: 6,
  g: 7, p: 7, y: 7,
  h: 8, q: 8, z: 8,
  i: 9, r: 9
};

const calculateNumerology = (fullName: string, birthDate: string) => {
  // 1. Life Path Number (Camino de Vida)
  const cleanDate = birthDate.replace(/[^0-9]/g, "");
  const sumDateDigits = cleanDate.split("").reduce((sum: number, c: string) => sum + Number(c), 0);
  const lifePath = reduceToSingleDigit(sumDateDigits, true);

  // 2. Expression/Destiny Number (Expresión / Destino)
  const cleanName = fullName.toLowerCase().replace(/[^a-zñ]/g, "");
  const nameSum = cleanName.split("").reduce((sum: number, char: string) => {
    // Treat ñ as n (5)
    const key = char === "ñ" ? "n" : char;
    return sum + (N_VALUES[key] || 0);
  }, 0);
  const expression = reduceToSingleDigit(nameSum, true);

  // 3. Soul Urge Number / Hearts Desire (Deseo del Alma - Vowels)
  const vowels = (cleanName.match(/[aeiou]/g) || []) as string[];
  const vowelSum = vowels.reduce((sum: number, char: string) => sum + (N_VALUES[char] || 0), 0);
  const soulUrge = reduceToSingleDigit(vowelSum, true);

  // 4. Personality Number (Personalidad - Consonants)
  const consonants = (cleanName.match(/[^aeiou]/g) || []) as string[];
  const consonantSum = consonants.reduce((sum: number, char: string) => {
    const key = char === "ñ" ? "n" : char;
    return sum + (N_VALUES[key] || 0);
  }, 0);
  const personality = reduceToSingleDigit(consonantSum, true);

  return {
    lifePath,
    expression,
    soulUrge,
    personality
  };
};

/* Procedural Fallback Generators when Gemini API Quota is Exceeded or Unavailable */

function getProceduralZenAdvice(mood: string, stressLevel: number, language: string) {
  const isEn = language === "en";
  const isPt = language === "pt";
  const isDe = language === "de";
  const isFr = language === "fr";
  const isZh = language === "zh";
  const m = (mood || "neutral").toLowerCase();
  
  let title = "";
  let reflection = "";
  let exerciseName = "";
  let exerciseDesc = "";
  let mantra = "";
  let actions: string[] = [];

  if (isEn) {
    if (m === "ansioso" || m === "anxious") {
      title = "Calming the Raging River";
      reflection = "When anxiety arises, it is like a river after a storm. Do not fight the waves; instead, step onto the shore. Your thoughts are not your identity; they are simply clouds passing through an infinite sky. Breathe into the present moment.";
      exerciseName = "The Anchoring Breath (4-4-8)";
      exerciseDesc = "Inhale deeply for 4 seconds, feeling your chest expand. Hold the breath gently for 4 seconds. Exhale slowly for 8 seconds, releasing all tension from your jaw and shoulders. Repeat this cycle 10 times to ground your nervous system.";
      mantra = "I am safe, grounded, and present in this very breath.";
      actions = [
        "Drink a warm cup of herbal tea without looking at any screens.",
        "Take a slow 5-minute walk, focusing entirely on the feeling of your feet touching the earth.",
        "Place one hand on your heart, close your eyes, and feel its steady rhythm."
      ];
    } else if (m === "tired" || m === "cansado") {
      title = "Restoring the Vital Light";
      reflection = "Fatigue is not a failure; it is the body's sacred invitation to return to the source. Allow yourself to release the need to achieve, produce, or solve. True productivity begins with radical rest.";
      exerciseName = "Rejuvenating Body Scan";
      exerciseDesc = "Lie flat or sit comfortably. Bring your awareness to your toes, inviting them to soften. Slowly move this warm, loving attention up through your legs, abdomen, chest, shoulders, and head. Let go of all physical holding.";
      mantra = "My worth is not defined by my doing. I am free to rest.";
      actions = [
        "Lie down in darkness for 10 minutes, letting your thoughts drift without effort.",
        "Wash your face with cool water, breathing in the refreshing sensation.",
        "Step outside and stretch your arms up toward the sky, breathing in fresh energy."
      ];
    } else {
      title = "The Present Moment is the Path";
      reflection = "Every moment is an open door to peace. You do not need to seek enlightenment in a distant temple; it is here, in the gentle rise and fall of your chest. The past is a memory; the future is an imagination. Only this moment is real.";
      exerciseName = "Somatic Center Meditation";
      exerciseDesc = "Sit upright with a straight spine. Close your eyes and focus on the sensation of air entering your nostrils, feeling cooler as you inhale and warmer as you exhale. Observe the silence between breaths.";
      mantra = "Here and now, everything is exactly as it needs to be.";
      actions = [
        "De-clutter three objects from your immediate environment to clear visual noise.",
        "Take three deep breaths before replying to your next message.",
        "Write down three simple things you are grateful for right now."
      ];
    }
  } else if (isPt) {
    if (m === "ansioso" || m === "anxious") {
      title = "Acalmando o Rio em Fúria";
      reflection = "Quando a ansiedade surge, ela é como um rio após uma tempestade. Não lute contra as ondas; em vez disso, dê um passo para a margem. Seus pensamentos não são quem você é; eles são apenas nuvens passando por um céu infinito. Respire no agora.";
      exerciseName = "A Respiração de Ancoragem (4-4-8)";
      exerciseDesc = "Inspire profundamente por 4 segundos, sentindo seu peito se expandir. Segure o ar suavemente por 4 segundos. Expire lentamente por 8 segundos, liberando toda a tensão do maxilar e dos ombros. Repita este ciclo 10 vezes para acalmar o sistema nervoso.";
      mantra = "Estou seguro, ancorado e presente neste exato sopro de vida.";
      actions = [
        "Beba uma xícara de chá morno de ervas sem olhar para nenhuma tela.",
        "Faça uma caminhada lenta de 5 minutos, focando inteiramente na sensação dos seus pés tocando a terra.",
        "Coloque uma mão sobre o coração, feche os olhos e sinta o seu ritmo constante."
      ];
    } else if (m === "tired" || m === "cansado") {
      title = "Restaurando a Luz Vital";
      reflection = "O cansaço não é um fracasso; é o convite sagrado do corpo para retornar à fonte. Permita-se libertar a necessidade de realizar, produzir ou resolver. A verdadeira produtividade começa com o descanso radical.";
      exerciseName = "Escaneamento Corporal Rejuvenescedor";
      exerciseDesc = "Deite-se ou sente-se confortavelmente. Traga a sua atenção para os dedos dos pés, convidando-os a relaxar. Mova lentamente essa atenção calorosa e amorosa pelas pernas, abdômen, peito, ombros e cabeça.";
      mantra = "O meu valor não é definido pelo que faço. Sou livre para descansar.";
      actions = [
        "Deite-se no escuro por 10 minutos, deixando os pensamentos flutuarem sem esforço.",
        "Lave o rosto com água fria, respirando na sensação refrescante.",
        "Vá lá fora e estique os braços em direção ao céu, respirando energia nova."
      ];
    } else {
      title = "O Momento Presente é o Caminho";
      reflection = "Cada momento é uma porta aberta para a paz. Você não precisa buscar a iluminação num templo distante; ela está aqui, no subir e descer suave do seu peito. O pasado é memória; o futuro é imaginação. Apenas o agora é real.";
      exerciseName = "Meditação do Centro Somático";
      exerciseDesc = "Sente-se ereto com a coluna alinhada. Feche os olhos e concentre-se na sensação do ar entrando pelas narinas, sentindo-o mais fresco ao inspirar e mais quente ao expirar. Observe o silêncio entre as respirações.";
      mantra = "Aqui e agora, tudo está exatamente como deve ser.";
      actions = [
        "Organize três objetos do seu ambiente imediato para limpar o ruído visual.",
        "Respire fundo três vezes antes de responder à sua próxima mensagem.",
        "Escreva três coisas simples pelas quais você é grato agora."
      ];
    }
  } else if (isDe) {
    if (m === "ansioso" || m === "anxious" || m === "ängstlich") {
      title = "Beruhigung des wilden Flusses";
      reflection = "Wenn Angst aufsteigt, ist sie wie ein Fluss nach einem Sturm. Kämpfe nicht gegen die Wellen; tritt stattdessen an das Ufer. Deine Gedanken sind nicht deine Identität; sie sind nur Wolken, die durch einen unendlichen Himmel ziehen. Atme in den gegenwärtigen Moment.";
      exerciseName = "Die Verankerungsatmung (4-4-8)";
      exerciseDesc = "Atme 4 Sekunden lang tief ein und spüre, wie sich deine Brust ausdehnt. Halte den Atem sanft für 4 Sekunden. Atme 8 Sekunden lang langsam aus und lasse alle Anspannung aus Kiefer und Schultern los. Wiederhole diesen Zyklus 10 Mal.";
      mantra = "Ich bin sicher, geerdet und präsent in diesem Atemzug.";
      actions = [
        "Trinke eine warme Tasse Kräutertee, ohne auf Bildschirme zu schauen.",
        "Mache einen langsamen 5-minütigen Spaziergang und konzentriere dich ganz auf das Gefühl deiner Füße auf der Erde.",
        "Lege eine Hand auf dein Herz, schließe die Augen und spüre seinen gleichmäßigen Rhythmus."
      ];
    } else if (m === "tired" || m === "cansado" || m === "müde") {
      title = "Wiederherstellung des Lebenslichts";
      reflection = "Müdigkeit ist kein Misserfolg; sie ist die heilige Einladung des Körpers, zur Quelle zurückzukehren. Erlaube dir, das Bedürfnis loszulassen, etwas zu leisten, zu produzieren oder zu lösen. Wahre Produktivität beginnt mit radikaler Ruhe.";
      exerciseName = "Verjüngender Bodyscan";
      exerciseDesc = "Lege dich flach hin oder setze dich bequem hin. Richte deine Aufmerksamkeit auf deine Zehen und lade sie ein, weich zu werden. Bewege diese warme Aufmerksamkeit langsam nach oben durch Beine, Bauch, Brust, Schultern und Kopf.";
      mantra = "Mein Wert definiert sich nicht über mein Tun. Ich darf mich ausruhen.";
      actions = [
        "Lege dich für 10 Minuten in die Dunkelheit und lasse deine Gedanken mühelos treiben.",
        "Wasche dein Gesicht mit kaltem Wasser und atme das erfrischende Gefühl ein.",
        "Gehe kurz nach draußen, strecke deine Arme zum Himmel und atme frische Energie ein."
      ];
    } else {
      title = "Der gegenwärtige Moment ist der Pfad";
      reflection = "Jeder Moment ist ein offenes Tor zum Frieden. Du musst die Erleuchtung nicht in einem fernen Tempel suchen; sie ist hier, im sanften Heben und Senken deiner Brust. Die Vergangenheit ist eine Erinnerung; die Zukunft ist eine Vorstellung.";
      exerciseName = "Somatische Zentrierungsmeditation";
      exerciseDesc = "Sitze aufrecht mit gerader Wirbelsäule. Schließe deine Augen und konzentriere dich auf das Gefühl der Luft, die durch deine Nasenlöcher einströmt – kühler beim Einatmen, wärmer beim Ausatmen. Beobachte die Stille zwischen den Atemzügen.";
      mantra = "Hier und jetzt ist alles genau so, wie es sein muss.";
      actions = [
        "Räume drei Gegenstände aus deiner unmittelbaren Umgebung weg, um den visuellen Lärm zu reduzieren.",
        "Nimm drei tiefe Atemzüge, bevor du auf deine nächste Nachricht antwortest.",
        "Schreibe drei einfache Dinge auf, für die du jetzt gerade dankbar bist."
      ];
    }
  } else if (isFr) {
    if (m === "ansioso" || m === "anxious" || m === "anxieux") {
      title = "Apaiser le Fleuve Agité";
      reflection = "Lorsque l'anxiété monte, elle ressemble à un fleuve après l'orage. Ne luttez pas contre les vagues ; faites plutôt un pas vers la rive. Vos pensées ne sont pas votre identité : ce sont des nuages qui traversent un ciel infini. Respirez dans l'instant présent.";
      exerciseName = "Respiration d'Ancrage (4-4-8)";
      exerciseDesc = "Inspirez profondément pendant 4 secondes en sentant la poitrine s'ouvrir. Retenez doucement l'air pendant 4 secondes. Expirez lentement pendant 8 secondes en relâchant la mâchoire et les épaules. Répétez 10 fois.";
      mantra = "Je suis en sécurité, ancré(e) et pleinement présent(e) dans ce souffle.";
      actions = [
        "Savourez une tisane tiède loin de tout écran.",
        "Marchez lentement pendant 5 minutes en ressentant chaque contact de vos pieds avec le sol.",
        "Posez une main sur votre cœur, fermez les yeux et écoutez son rythme régulier."
      ];
    } else if (m === "tired" || m === "cansado" || m === "fatigué") {
      title = "Restaurer la Lumière Vitale";
      reflection = "La fatigue n'est pas un échec ; c'est l'invitation sacrée de votre corps à revenir à la source. Autorisez-vous à lâcher le besoin de produire ou de résoudre. Le véritable renouveau commence par un repos profond.";
      exerciseName = "Balayage Corporel Régénérant";
      exerciseDesc = "Allongez-vous ou asseyez-vous confortablement. Portez votre attention vers vos orteils et invitez-les à se détendre. Faites monter lentement cette présence bienveillante le long des jambes, du ventre, de la poitrine, des épaules et de la tête.";
      mantra = "Ma valeur ne dépend pas de ce que j'accomplis. Je m'autorise à me reposer.";
      actions = [
        "Allongez-vous dans la pénombre pendant 10 minutes en laissant vos pensées dériver sans effort.",
        "Rafraîchissez votre visage à l'eau fraîche en inspirant cette sensation vivifiante.",
        "Étirez doucement les bras vers le ciel et respirez un air neuf."
      ];
    } else {
      title = "L'Instant Présent est le Chemin";
      reflection = "Chaque instant est une porte ouverte vers la paix. Vous n'avez pas besoin de chercher l'éveil dans un temple lointain : il est ici, dans le doux soulèvement de votre poitrine. Le passé est souvenir ; le futur est projection. Seul cet instant est réel.";
      exerciseName = "Méditation du Centre Somatique";
      exerciseDesc = "Asseyez-vous le dos droit mais détendu. Fermez les yeux et observez la fraîcheur de l'air qui entre par les narines et la tiédeur de l'air qui en ressort. Accueillez le silence entre chaque souffle.";
      mantra = "Ici et maintenant, tout est exactement tel qu'il doit être.";
      actions = [
        "Rangez trois objets autour de vous pour apaiser votre champ visuel.",
        "Prenez trois respirations conscientes avant de répondre à votre prochain message.",
        "Notez trois choses simples pour lesquelles vous ressentez de la gratitude."
      ];
    }
  } else if (isZh) {
    if (m === "ansioso" || m === "anxious" || m === "焦虑") {
      title = "平息奔涌的心河";
      reflection = "当焦虑升起时，它就像暴雨后的河水。不要与浪涛对抗，而是退一步来到岸边。你的念头并非真正的你，它们只是飘过无垠天空的云朵。将呼吸带回此时此刻。";
      exerciseName = "锚定呼吸法 (4-4-8)";
      exerciseDesc = "深吸气 4 秒，感受胸腔扩张；轻柔屏息 4 秒；缓慢呼气 8 秒，彻底放松下颌与双肩的紧绷。重复 10 个循环，让神经系统回归安稳。";
      mantra = "在此刻的呼吸中，我是安全、扎根且清醒临在的。";
      actions = [
        "远离所有屏幕，安静地喝一杯温热的花草茶。",
        "慢走 5 分钟，全神贯注感受双脚踏在大地上的触感。",
        "将一只手放在胸口，闭上眼睛，感受心脏沉稳的跳动。"
      ];
    } else if (m === "tired" || m === "cansado" || m === "疲惫") {
      title = "恢复内在的生命之光";
      reflection = "疲惫不是失败，而是身体发出的神圣邀请，提醒你回到生命的源头。允许自己放下必须完成、产出或解决问题的执念。真正的滋养始于彻底的休息。";
      exerciseName = "身心复苏扫描";
      exerciseDesc = "舒适地躺下或坐好。将觉察力带到脚趾，邀请它们彻底放松。随后将这份温暖而慈悲的觉察缓缓向上移动，经过双腿、腹部、胸口、双肩直至头顶。";
      mantra = "我的价值不由忙碌定义，我允许自己安心休息。";
      actions = [
        "在安静昏暗的环境中闭目休息 10 分钟，任由思绪自然飘过。",
        "用清凉的水轻拍脸庞，深呼吸感受清爽的能量。",
        "走到窗边或户外，向天空舒展双臂，吸入新鲜空气。"
      ];
    } else {
      title = "当下即道";
      reflection = "每一个瞬间都是通往宁静的敞开之门。你无需去遥远的寺庙寻找觉醒；它就在这里，就在你胸口温柔的起伏之中。过去是记忆，未来是想象，唯有当下真实存在。";
      exerciseName = "身心归中冥想";
      exerciseDesc = "挺直脊背但保持肩颈放松，轻闭双眼，专注感受空气进入鼻腔时的微凉与呼出时的温热，静静观察每一次呼吸之间的寂静空间。";
      mantra = "此时此地，一切皆处于恰如其分的平衡之中。";
      actions = [
        "整理身边三件物品，清理视觉杂念。",
        "在回复下一条消息之前，先做三次深长的有意识呼吸。",
        "在心中默念三件此刻让你感到感恩的小事。"
      ];
    }
  } else {
    if (m === "ansioso" || m === "anxious") {
      title = "Calmando el Río Revuelto";
      reflection = "Cuando la ansiedad se presenta, es como un río revuelto tras una tormenta. No luches contra las olas; en lugar de eso, da un paso hacia la orilla. Tus pensamientos no te definen, son solo nubes en un cielo infinito. Respira.";
      exerciseName = "Respiración de Anclaje (4-4-8)";
      exerciseDesc = "Inhala profundamente durante 4 segundos, sintiendo el abdomen expandirse. Retén el aire con suavidad durante 4 segundos. Exhala lentamente durante 8 segundos, liberando la tensión de mandíbula y hombros. Repite 10 veces.";
      mantra = "Estoy a salvo, enraizado y presente en esta respiración.";
      actions = [
        "Toma una infusión tibia con calma y sin mirar pantallas.",
        "Camina descalzo sobre el suelo sintiendo conscientemente el contacto físico.",
        "Pon tu mano en el pecho y siente los latidos constantes de tu corazón."
      ];
    } else if (m === "tired" || m === "cansado") {
      title = "Restaurando la Luz Interna";
      reflection = "El cansancio no es un error, es el llamado sagrado del cuerpo para volver a la fuente de energía. Suelta la necesidad de producir o resolver en este instante. El descanso es un acto de amor y respeto propio.";
      exerciseName = "Escaneo Corporal de Descanso";
      exerciseDesc = "Siente el peso de tu cuerpo apoyado en el asiento o cama. Recorre mentalmente desde los pies hasta la cabeza, enviando un mensaje de calma e invitando a cada músculo a relajarse profundamente.";
      mantra = "Mi valor no depende de mi productividad. Me doy permiso de descansar.";
      actions = [
        "Recuéstate 10 minutos con los ojos cerrados, permitiendo que tu mente divague libremente.",
        "Mójate el rostro con agua fresca y respira el aire renovador.",
        "Estira tus brazos hacia el cielo suavemente, liberando la pesadez."
      ];
    } else {
      title = "El Momento Presente es el Sendero";
      reflection = "El único momento real es el ahora. Todo lo demás es memoria o proyección mental. No necesitas viajar a un templo lejano para encontrar paz; está aquí mismo, en cada ciclo de tu respiración.";
      exerciseName = "Meditación del Centro Somático";
      exerciseDesc = "Adopta una postura erguida pero relajada. Concéntrate en el roce del aire al entrar por tu nariz, notando la diferencia de temperatura. Sé testigo del espacio de silencio que precede a cada ciclo.";
      mantra = "Aquí y ahora, todo está en perfecto equilibrio.";
      actions = [
        "Ordena tres cosas de tu mesa de trabajo para despejar tu espacio visual.",
        "Realiza tres respiraciones conscientes y lentas antes de hablar.",
        "Agradece en silencio tres aspectos simples y cotidianos de tu vida."
      ];
    }
  }

  return {
    title,
    reflection,
    mindfulnessExercise: {
      name: exerciseName,
      description: exerciseDesc,
      durationMinutes: 5
    },
    mantra,
    practicalActions: actions,
    isFallback: true
  };
}

function getProceduralTarot(question: string, type: string, drawnCards: any[], language: string) {
  const isEn = language === "en";
  const isPt = language === "pt";
  const isDe = language === "de";
  const isFr = language === "fr";
  const isZh = language === "zh";

  const interpretations = drawnCards.map((card, idx) => {
    let posName = "";
    if (type === "1-card") {
      posName = isEn ? "Core Guidance" : isPt ? "Orientação Central" : isDe ? "Zentrale Führung" : isFr ? "Guidance Centrale" : isZh ? "核心指引" : "Guía Central";
    } else if (type === "3-card") {
      const positions = isEn
        ? ["Past", "Present", "Future"]
        : isPt
        ? ["Passado", "Presente", "Futuro"]
        : isDe
        ? ["Vergangenheit", "Gegenwart", "Zukunft"]
        : isFr
        ? ["Passé", "Présent", "Futur"]
        : isZh
        ? ["过去", "现在", "未来"]
        : ["Pasado", "Presente", "Futuro"];
      posName = positions[idx] || "Aspect";
    } else {
      const positions = isEn
        ? ["Socio-emotional Context", "Current Challenge", "Subconscious Anchor", "Practical Tool", "Spiritual Outcome"]
        : isPt
        ? ["Contexto Sócio-emocional", "Desafio Atual", "Âncora Subconsciente", "Ferramenta Prática", "Resultado Espiritual"]
        : isDe
        ? ["Emotionaler Kontext", "Aktuelle Herausforderung", "Unterbewusster Anker", "Praktisches Werkzeug", "Spirituelles Ergebnis"]
        : isFr
        ? ["Contexte Émotionnel", "Défi Actuel", "Ancrage Subconscient", "Outil Pratique", "Résultat Spirituel"]
        : isZh
        ? ["情感背景", "当前挑战", "潜意识锚点", "实用工具", "灵性结果"]
        : ["Contexto Socio-emocional", "Desafío Actual", "Anclaje Subconsciente", "Herramienta Práctica", "Resultado Espiritual"];
      posName = positions[idx] || "Aspect";
    }

    let meaning = "";
    if (isEn) {
      meaning = `The card ${card.name} in its ${card.isReversed ? "reversed" : "upright"} position represents a powerful mirror for your query "${question}". It suggests that you need to examine the flow of energy in this area. ${card.isReversed ? "The block here is internal; seek answers within." : "The energies are manifesting externally; move forward with confidence."}`;
    } else if (isPt) {
      meaning = `A carta ${card.name} na sua posição ${card.isReversed ? "invertida" : "direta"} representa um espelho poderoso para a sua pergunta "${question}". Sugere a necessidade de examinar o fluxo de energia nesta área. ${card.isReversed ? "O bloqueio aqui é interno; procure respostas no seu interior." : "As energias estão se manifestando externamente; siga em frente com confiança."}`;
    } else if (isDe) {
      meaning = `Die Karte ${card.name} in ihrer ${card.isReversed ? "umgekehrten" : "aufrechten"} Position spiegelt deine Frage "${question}" tief wider. Sie lädt dich ein, den Energiefluss in diesem Bereich achtsam zu betrachten. ${card.isReversed ? "Die Blockade liegt im Inneren; suche die Antwort in der Stille." : "Die Energien entfalten sich nach außen; schreite mit Vertrauen voran."}`;
    } else if (isFr) {
      meaning = `La carte ${card.name} en position ${card.isReversed ? "renversée" : "droite"} offre un miroir précieux à votre question « ${question} ». Elle vous invite à observer la circulation de l'énergie dans ce domaine. ${card.isReversed ? "Le blocage est intérieur ; cherchez la réponse dans le calme." : "Les énergies se manifestent positivement ; avancez avec confiance."}`;
    } else if (isZh) {
      meaning = `牌面「${card.name}」（${card.isReversed ? "逆位" : "正位"}）为您的问题「${question}」映照出一面清晰的镜子，提示您审视此领域的能量流动。${card.isReversed ? "当前的阻碍来自内在，请在静心中寻找答案。" : "能量正在向外显化，请怀着信心稳步前行。"}`;
    } else {
      meaning = `La carta ${card.name} en su posición ${card.isReversed ? "invertida" : "derecha"} representa un espejo poderoso para tu consulta "${question}". Sugiere la necesidad de examinar el flujo de energía en este aspecto. ${card.isReversed ? "El bloqueo aquí es de origen interno; busca las respuestas en tu interior." : "Las energías se están manifestando externamente; avanza con plena confianza."}`;
    }

    return {
      cardName: card.name,
      positionName: posName,
      isReversed: card.isReversed,
      meaning
    };
  });

  let summary = "";
  let advice = "";

  if (isEn) {
    summary = `Your tarot draw offers a deeply spiritual perspective on your path. By centering your consciousness on these archetypes, you are invited to view your challenge not as a barrier, but as a catalyst for evolution.`;
    advice = `Align your actions with your inner truth. Trust the timing of your life and do not force external outcomes.`;
  } else if (isPt) {
    summary = `O seu sorteio de tarot oferece uma perspetiva profundamente espiritual sobre o seu caminho. Ao centrar a sua consciência nestes arquétipos, é convidado a ver o seu desafio não como uma barreira, mas como um catalisador para a evolução.`;
    advice = `Alinhe as suas ações com a sua verdade interior. Confie no ritmo da sua vida e evite forçar resultados externos.`;
  } else if (isDe) {
    summary = `Deine Tarot-Legung eröffnet eine tiefgehende spirituelle Perspektive auf deinen aktuellen Weg. Indem du dein Bewusstsein auf diese Archetypen richtest, erkennst du Herausforderungen als Katalysatoren für dein Wachstum.`;
    advice = `Bringe deine Handlungen mit deiner inneren Wahrheit in Einklang und vertraue dem natürlichen Rhythmus deines Lebens.`;
  } else if (isFr) {
    summary = `Votre tirage de tarot révèle une perspective profondément spirituelle sur votre chemin actuel. En méditant sur ces archétypes, vous êtes invité(e) à voir chaque défi non comme un obstacle, mais comme un catalyseur d'évolution.`;
    advice = `Alignez vos actions avec votre vérité intérieure. Faites confiance au rythme naturel de votre vie sans forcer les résultats.`;
  } else if (isZh) {
    summary = `此次塔罗牌阵为您当前的道路提供了深邃的灵性视角。将觉察集中于这些原型象征，您将看见眼前的挑战并非障碍，而是推动灵魂成长的催化剂。`;
    advice = `让行动与内在真实保持一致，信任生命的自然节律，无需强求外在结果。`;
  } else {
    summary = `Tu tirada de tarot ofrece una perspectiva profundamente espiritual sobre tu camino actual. Al centrar tu conciencia en estos arquetipos, se te invita a contemplar tus desafíos no como barreras, sino como catalizadores sagrados para tu evolución personal.`;
    advice = `Alinea tus acciones con tu verdad más interna. Confía plenamente en el ritmo natural de tu vida y evita forzar resultados externos en este momento.`;
  }

  return {
    summary,
    interpretations,
    advice,
    isFallback: true
  };
}

function getProceduralRunes(question: string, type: string, drawnRunesList: any[], language: string) {
  const isEn = language === "en";
  const isPt = language === "pt";
  const isDe = language === "de";
  const isFr = language === "fr";
  const isZh = language === "zh";

  const interpretations = drawnRunesList.map((rune, idx) => {
    let pos = "";
    if (type === "1-rune") {
      pos = isEn ? "Active Guidance" : isPt ? "Guia Ativo" : isDe ? "Aktive Führung" : isFr ? "Guidance Active" : isZh ? "当前指引" : "Guía Activa";
    } else {
      const positions = isEn
        ? ["Origin / Root", "Current Challenge", "Future Potential"]
        : isPt
        ? ["Origem / Raiz", "Desafio Atual", "Potencial Futuro"]
        : isDe
        ? ["Ursprung / Wurzel", "Aktuelle Herausforderung", "Zukunftspotenzial"]
        : isFr
        ? ["Origine / Racine", "Défi Actuel", "Potentiel Futur"]
        : isZh
        ? ["起源 / 根基", "当前挑战", "未来潜能"]
        : ["Origen / Raíz", "Desafío Actual", "Potencial Futuro"];
      pos = positions[idx] || "Aspect";
    }

    let meaning = "";
    if (isEn) {
      meaning = `The rune ${rune.name} (${rune.symbol}) ${rune.isReversed ? "reversed" : "upright"} speaks of ${rune.meaning.toLowerCase()} in relation to "${question}". It indicates a force of nature operating in your sphere. ${rune.isReversed ? "Observe where you are leaking energy and pull back." : "The winds of change are behind you; plant seeds of action now."}`;
    } else if (isPt) {
      meaning = `A runa ${rune.name} (${rune.symbol}) na posição ${rune.isReversed ? "invertida" : "direta"} fala sobre ${rune.meaning.toLowerCase()} em relação a "${question}". Indica uma força da natureza operando em sua esfera. ${rune.isReversed ? "Observe onde você está perdendo energia e recolha-se." : "Os ventos da mudança estão a seu favor; plante as sementes da ação agora."}`;
    } else if (isDe) {
      meaning = `Die Rune ${rune.name} (${rune.symbol}) in ${rune.isReversed ? "umgekehrter" : "aufrechter"} Position spricht zu deiner Frage "${question}". Sie zeigt eine Urkraft in deinem Lebensfeld an. ${rune.isReversed ? "Achte darauf, wo du Energie verlierst, und sammle deine Kräfte." : "Die Winde des Wandels unterstützen dich; säe jetzt bewusste Handlungen."}`;
    } else if (isFr) {
      meaning = `La rune ${rune.name} (${rune.symbol}) en position ${rune.isReversed ? "renversée" : "droite"} éclaire votre question « ${question} ». Elle révèle une force primordiale à l'œuvre dans votre vie. ${rune.isReversed ? "Observez où votre énergie se disperse et recentrez-vous." : "Les vents du changement vous soutiennent ; semez vos intentions dès maintenant."}`;
    } else if (isZh) {
      meaning = `符文 ${rune.name}（${rune.symbol}，${rune.isReversed ? "逆位" : "正位"}）针对您的问题「${question}」揭示了内在的自然力量。${rune.isReversed ? "请留意能量消耗之处，适时收回心神、休养生息。" : "转变之风正在为您助力，现在正是播下行动种子的好时机。"}`;
    } else {
      meaning = `La runa ${rune.name} (${rune.symbol}) en su posición ${rune.isReversed ? "invertida" : "derecha"} nos habla de ${rune.meaning.toLowerCase()} con respecto a tu consulta "${question}". Esto señala una fuerza cósmica primordial activa en tu vida. ${rune.isReversed ? "Observa dónde estás perdiendo energía vital y opta por replegarte temporalmente." : "Los vientos del destino soplan a tu favor; es momento de sembrar intenciones claras."}`;
    }

    return {
      runeName: rune.name,
      symbol: rune.symbol,
      position: pos,
      isReversed: rune.isReversed,
      meaning
    };
  });

  let summary = "";
  let advice = "";

  if (isEn) {
    summary = `The wisdom of Odin and the ancient Norns reveals a pathway of self-mastery. The runes drawn suggest a cycle of growth that requires patience, respect for natural timing, and inner courage.`;
    advice = `"Fear not the storm, for the roots of Yggdrasil run deeper than any gale." Stand strong and rely on your ancestral strength.`;
  } else if (isPt) {
    summary = `A sabedoria de Odin e das antigas Nornas revela um caminho de autodomínio. As runas sorteadas sugerem um ciclo de crescimento que exige paciência, respeito pelos tempos naturais e coragem interior.`;
    advice = `"Não temas a tempestade, pois as raízes de Yggdrasil são mais profundas do que qualquer vendaval." Mantenha-se firme e confie na sua força ancestral.`;
  } else if (isDe) {
    summary = `Die Weisheit Odins und der Nornen offenbart einen Weg der Selbstmeisterschaft. Die gezogenen Runen deuten auf einen Reifeprozess hin, der Geduld, Vertrauen in den natürlichen Rhythmus und innere Standhaftigkeit erfordert.`;
    advice = `"Fürchte den Sturm nicht, denn die Wurzeln von Yggdrasil reichen tiefer als jeder Orkan." Bleibe in deiner Mitte verwurzelt.`;
  } else if (isFr) {
    summary = `La sagesse d'Odin et des Nornes révèle un chemin de maîtrise intérieure. Les runes tirées annoncent un cycle de croissance demandant patience, respect du rythme naturel et courage tranquille.`;
    advice = `« Ne crains pas la tempête, car les racines d'Yggdrasil s'enfoncent plus profondément que tout ouragan. » Restez ancré(e) dans votre force intérieure.`;
  } else if (isZh) {
    summary = `北欧神谕与命运三女神的智慧为您指明了一条自我修持之路。所抽取的符文预示着一个需要耐心、顺应自然节律与内在勇气的成长周期。`;
    advice = `“无惧风暴，因世界之树的根系比任何狂风都更加深远。”请稳固内在中心，信任自身的韧性。`;
  } else {
    summary = `La sabiduría rúnica de Odín y las hilanderas del destino (Nornas) revela un camino de templanza y soberanía personal. Las runas extraídas sugieren un ciclo de maduración que requiere paciencia y sincronía con los ritmos naturales.`;
    advice = `"No temas a la tormenta, pues las raíces de Yggdrasil se hunden con más fuerza que cualquier vendaval." Mantente firme en tu centro y confía en tu resiliencia natural.`;
  }

  return {
    summary,
    interpretations,
    advice,
    isFallback: true
  };
}

function getProceduralNumerology(fullName: string, birthDate: string, scores: any, language: string) {
  const isEn = language === "en";
  const isPt = language === "pt";
  const isDe = language === "de";
  const isFr = language === "fr";
  const isZh = language === "zh";

  let introduction = "";
  let lifePathInterpretation = "";
  let expressionInterpretation = "";
  let soulUrgeInterpretation = "";
  let personalityInterpretation = "";
  let cosmicAdvice = "";

  if (isEn) {
    introduction = `Welcome, ${fullName}. The cosmic sound of your name holds unique frequencies, carrying the vibrations of numbers that align with your birth date: ${birthDate}.`;
    lifePathInterpretation = `Your Life Path Number is ${scores.lifePath}. This is your primary spiritual coordinate, indicating a path of development oriented around authenticity, learning, and self-expression. You are designed to walk a path of mastership and spiritual alignment.`;
    expressionInterpretation = `Your Expression Number ${scores.expression} represents your natural talents and outer legacy. It shows how you organize thoughts, apply skills, and interact with professional environments to bring your dreams to life.`;
    soulUrgeInterpretation = `Your Soul Urge Number ${scores.soulUrge} reveals the silent longing of your inner heart. This frequency guides your most intimate desires, indicating what you truly need to feel spiritually nourished and complete.`;
    personalityInterpretation = `Your Personality Number ${scores.personality} acts as your social filter or outer cloak. It governs how people perceive you during first encounters and helps you navigate relationships while protecting your inner core.`;
    cosmicAdvice = `Focus on aligning your daily habits with your Life Path vibration (${scores.lifePath}). Avoid rushing; trust that you are exactly where your soul needs to be to grow.`;
  } else if (isPt) {
    introduction = `Seja bem-vindo, ${fullName}. O som cósmico do seu nome guarda frequências únicas, carregando as vibrações dos números que se alinham com a sua data de nascimento: ${birthDate}.`;
    lifePathInterpretation = `O seu Número de Caminho de Vida é ${scores.lifePath}. Esta é a sua coordenada espiritual primária, indicando uma trilha de desenvolvimento orientada para a autenticidade, aprendizado e autoexpressão. Você foi desenhado para trilhar uma jornada de alinhamento espiritual.`;
    expressionInterpretation = `O seu Número de Expressão ${scores.expression} representa os seus talentos naturais e legado exterior. Mostra como você organiza ideias, aplica habilidades e interage com ambientes profissionais.`;
    soulUrgeInterpretation = `O seu Número de Desejo da Alma ${scores.soulUrge} revela o anseio silencioso do seu coração. Esta frequência guia as suas aspirações mais íntimas, mostrando o que você realmente necessita para se sentir espiritualmente pleno.`;
    personalityInterpretation = `O seu Número de Personalidade ${scores.personality} funciona como o seu filtro social ou máscara externa. Governa como os outros o percebem e ajuda-o a proteger o seu núcleo íntimo.`;
    cosmicAdvice = `Foque em alinhar os seus hábitos diários com a sua vibração de Caminho de Vida (${scores.lifePath}). Evite pressas; confie que você está exatamente onde a sua alma precisa estar para evoluir.`;
  } else if (isDe) {
    introduction = `Willkommen, ${fullName}. Der kosmische Klang deines Namens trägt einzigartige Frequenzen, die mit den Zahlen deines Geburtsdatums (${birthDate}) harmonieren.`;
    lifePathInterpretation = `Deine Lebenszahl ist ${scores.lifePath}. Sie bildet deine zentrale spirituelle Koordinate und weist auf einen Weg der Authentizität, des Lernens und der Selbstentfaltung hin.`;
    expressionInterpretation = `Deine Ausdruckszahl ${scores.expression} spiegelt deine natürlichen Talente und Fähigkeiten wider – wie du Ideen ordnest und deine Visionen in der Welt umsetzt.`;
    soulUrgeInterpretation = `Deine Seelenzahl ${scores.soulUrge} offenbart die tiefste Sehnsucht deines Herzens und zeigt, was dich innerlich wahrhaft nährt.`;
    personalityInterpretation = `Deine Persönlichkeitszahl ${scores.personality} beschreibt deine äußere Ausstrahlung und wie du im ersten Kontakt auf andere wirkst.`;
    cosmicAdvice = `Richte deine täglichen Gewohnheiten auf die Schwingung deiner Lebenszahl (${scores.lifePath}) aus und vertraue dem richtigen Timing deines Wachstums.`;
  } else if (isFr) {
    introduction = `Bienvenue, ${fullName}. La vibration de votre nom porte des fréquences uniques qui s'harmonisent avec votre date de naissance : ${birthDate}.`;
    lifePathInterpretation = `Votre Chemin de Vie est le nombre ${scores.lifePath}. C'est votre boussole spirituelle principale, orientée vers l'authenticité, l'apprentissage et la réalisation intérieure.`;
    expressionInterpretation = `Votre Nombre d'Expression (${scores.expression}) révèle vos talents naturels et votre façon de concrétiser vos projets dans le monde.`;
    soulUrgeInterpretation = `Votre Nombre de l'Âme (${scores.soulUrge}) dévoile le désir profond de votre cœur et ce qui nourrit véritablement votre esprit.`;
    personalityInterpretation = `Votre Nombre de Personnalité (${scores.personality}) reflète votre rayonnement extérieur et la manière dont les autres vous perçoivent au premier abord.`;
    cosmicAdvice = `Harmonisez vos habitudes quotidiennes avec la fréquence de votre Chemin de Vie (${scores.lifePath}). Avancez sans précipitation : chaque étape arrive au moment juste.`;
  } else if (isZh) {
    introduction = `欢迎您，${fullName}。您姓名中蕴含的宇宙声频携带着独特振动，并与您的出生日期（${birthDate}）相互共振。`;
    lifePathInterpretation = `您的生命灵数为 ${scores.lifePath}。这是您最核心的灵性坐标，象征着一条以真诚、学习与自我觉醒为主轴的人生旅途。`;
    expressionInterpretation = `您的天赋表达数为 ${scores.expression}，代表您与生俱来的才能以及将理想付诸现实的行动力。`;
    soulUrgeInterpretation = `您的灵魂渴望数为 ${scores.soulUrge}，揭示了您内心深处最真实的向往，以及真正能够滋养您心灵的力量。`;
    personalityInterpretation = `您的人格外在数为 ${scores.personality}，如同一层温和的滤镜，体现了他人初次接触您时感受到的气质与风采。`;
    cosmicAdvice = `请让日常节奏与您的生命灵数（${scores.lifePath}）同频共振。不必急躁，相信生命中的每一步都正处于最恰当的时机。`;
  } else {
    introduction = `Te damos la bienvenida, ${fullName}. La vibración cósmica de tu nombre resuena con un propósito definido, entrelazándose con la fecha sagrada de tu nacimiento: ${birthDate}.`;
    lifePathInterpretation = `Tu Sendero de Vida es el número ${scores.lifePath}. Esta es tu coordenada espiritual más importante, señalando una misión enfocada en el crecimiento, el aprendizaje y la manifestación de tu autenticidad. Tu alma ha elegido este camino para dominar sus aprendizajes.`;
    expressionInterpretation = `Tu Número de Expresión es el ${scores.expression}, el cual representa tus talentos natos y tu legado exterior. Describe tus capacidades para organizar ideas, resolver problemas e interactuar de forma constructiva con el mundo profesional.`;
    soulUrgeInterpretation = `Tu Deseo del Alma es el número ${scores.soulUrge}, revelando el anhelo más íntimo y sagrado de tu corazón. Esta frecuencia rige lo que realmente necesitas experimentar y sentir para experimentar plenitud espiritual.`;
    personalityInterpretation = `Tu Número de Personalidad es el ${scores.personality}, actuando como tu máscara social y filtro protector. Determina la primera impresión que causas en los demás y cómo resguardas tu esencia.`;
    cosmicAdvice = `Sincroniza tus rutinas con la frecuencia de tu Sendero de Vida (${scores.lifePath}). Evita la impaciencia; recuerda que cada paso en tu evolución tiene un tiempo perfecto y divino.`;
  }

  return {
    introduction,
    lifePathInterpretation,
    expressionInterpretation,
    soulUrgeInterpretation,
    personalityInterpretation,
    cosmicAdvice,
    isFallback: true
  };
}

function getProceduralTreeOfLife(birthDate: string, focusArea: string, activeSefirah: any, language: string) {
  const isEn = language === "en";
  const isPt = language === "pt";
  const isDe = language === "de";
  const isFr = language === "fr";
  const isZh = language === "zh";

  let alignmentExplanation = "";
  let sefirotMap: any[] = [];
  let kabbalisticMeditation = { title: "", practice: "" };
  let blessing = "";

  if (isEn) {
    alignmentExplanation = `Your date of birth aligns beautifully with ${activeSefirah.name} (${activeSefirah.archetype}), representing "${activeSefirah.value}". In your chosen focus area of "${focusArea}", this energy serves as an active portal for expansion and self-mastery.`;
    
    sefirotMap = [
      {
        sefirah: activeSefirah.name,
        strength: `This Sefirah provides you with a strong anchor of inner light, allowing you to face challenges in ${focusArea} with resilience and clarity.`,
        shadow: `Beware of unbalanced expressions—do not allow this energy to manifest as rigidity or excessive control. Seek the middle path.`
      },
      {
        sefirah: "Tiferet",
        strength: "Serves as the balancing center of your heart, harmonizing your thoughts and actions.",
        shadow: "Avoid taking on other people's emotional baggage at the expense of your own peace."
      },
      {
        sefirah: "Yesod",
        strength: "Aligns your subconscious desires and dreams with actual daily intentions.",
        shadow: "Do not get lost in mere daydreams; ground your visualisations into physical acts."
      }
    ];

    kabbalisticMeditation = {
      title: `The Alignment of ${activeSefirah.name}`,
      practice: `1. Sit in absolute silence, visualizing a glowing pillar of light above your crown.\n2. Imagine this light flowing down, illuminating the sphere of ${activeSefirah.name} inside your energetic body.\n3. Breathe deeply, reciting the Hebrew letters of power associated with peace.\n4. Feel the energy of ${focusArea} settling into absolute harmony.`
    };

    blessing = `May the infinite light of the Ein Sof illuminate your path and bring peace to your soul.`;
  } else if (isPt) {
    alignmentExplanation = `A sua data de nascimento alinha-se perfeitamente com ${activeSefirah.name} (${activeSefirah.archetype}), representando "${activeSefirah.value}". Na sua área de foco escolhida de "${focusArea}", esta energia serve como um portal ativo para a expansão e o autodomínio.`;
    
    sefirotMap = [
      {
        sefirah: activeSefirah.name,
        strength: `Esta Sefirah proporciona-lhe uma forte âncora de luz interior, permitindo-lhe enfrentar os desafios em ${focusArea} com resiliência e clareza.`,
        shadow: `Cuidado com expressões desequilibradas—não permita que esta energia se manifeste como rigidez ou controlo excessivo. Procure o caminho do meio.`
      },
      {
        sefirah: "Tiferet",
        strength: "Serve como o centro de equilíbrio do seu coração, harmonizando os seus pensamentos e ações.",
        shadow: "Evite carregar as bagagens emocionais alheias em detrimento da sua própria paz."
      },
      {
        sefirah: "Yesod",
        strength: "Alinha os desejos do seu subconsciente e sonhos com as intenções diárias reais.",
        shadow: "Não se perca em devaneios vazios; aterre as suas visualizações em ações físicas."
      }
    ];

    kabbalisticMeditation = {
      title: `O Alinhamento de ${activeSefirah.name}`,
      practice: `1. Sente-se em silêncio absoluto, visualizando uma coluna de luz brilhante acima da sua cabeça.\n2. Imagine esta luz descendo, iluminando a esfera de ${activeSefirah.name} dentro do seu corpo energético.\n3. Respire profundamente, recitando mentalmente as letras sagradas da paz.\n4. Sinta a energia de ${focusArea} se estabelecendo em perfeita harmonia.`
    };

    blessing = `Que a luz infinita do Ein Sof ilumine o seu caminho e traga paz à sua alma.`;
  } else if (isDe) {
    alignmentExplanation = `Dein Geburtsdatum schwingt im Einklang mit ${activeSefirah.name} (${activeSefirah.archetype}). In deinem Fokusbereich „${focusArea}“ wirkt diese Kraft als Tor zu innerem Wachstum und Klarheit.`;
    sefirotMap = [
      {
        sefirah: activeSefirah.name,
        strength: `Diese Sephira schenkt dir einen starken Anker aus innerem Licht für ${focusArea}.`,
        shadow: "Achte darauf, nicht in Starrheit oder übermäßige Kontrolle zu verfallen; wähle den Weg der Mitte."
      },
      {
        sefirah: "Tiferet",
        strength: "Wirkt als harmonisierendes Herzzentrum zwischen Denken und Handeln.",
        shadow: "Trage nicht die emotionale Last anderer auf Kosten deines eigenen Friedens."
      },
      {
        sefirah: "Yesod",
        strength: "Verbindet deine tieferen Wünsche mit konkreten täglichen Absichten.",
        shadow: "Verliere dich nicht in bloßen Tagträumen; verankere deine Visionen im Alltag."
      }
    ];
    kabbalisticMeditation = {
      title: `Die Ausrichtung auf ${activeSefirah.name}`,
      practice: `1. Sitze in stiller Präsenz und stelle dir eine leuchtende Lichtsäule über deinem Scheitel vor.\n2. Lass dieses Licht herabströmen und die Sphäre von ${activeSefirah.name} in deinem Inneren erhellen.\n3. Atme tief ein und verweile im stillen Frieden.\n4. Spüre, wie sich das Thema „${focusArea}“ in Harmonie ordnet.`
    };
    blessing = "Möge das unendliche Licht des Ein Sof deinen Weg erleuchten und deiner Seele Frieden schenken.";
  } else if (isFr) {
    alignmentExplanation = `Votre date de naissance s'aligne harmonieusement avec la Séphirah ${activeSefirah.name} (${activeSefirah.archetype}). Dans votre domaine prioritaire « ${focusArea} », cette énergie ouvre un portail de clarté et de maîtrise intérieure.`;
    sefirotMap = [
      {
        sefirah: activeSefirah.name,
        strength: `Cette Séphirah vous offre un ancrage lumineux pour traverser les enjeux liés à ${focusArea} avec sérénité.`,
        shadow: "Veillez à ne pas laisser cette énergie glisser vers la rigidité ou le besoin excessif de contrôle ; cherchez la voie du milieu."
      },
      {
        sefirah: "Tiferet",
        strength: "Agit comme le cœur équilibrant de votre arbre, unifiant pensées et actions.",
        shadow: "Évitez de porter les tensions émotionnelles d'autrui au détriment de votre propre paix."
      },
      {
        sefirah: "Yesod",
        strength: "Relie vos élans subconscients à des intentions concrètes dans votre vie quotidienne.",
        shadow: "Ne restez pas dans la rêverie ; ancrez vos inspirations par des gestes simples."
      }
    ];
    kabbalisticMeditation = {
      title: `L'Alignement de ${activeSefirah.name}`,
      practice: `1. Asseyez-vous en silence et visualisez un pilier de lumière blanche au-dessus de votre couronne.\n2. Laissez cette clarté descendre et illuminer la sphère de ${activeSefirah.name} en votre centre.\n3. Respirez posément en cultivant une paix profonde.\n4. Ressentez l'énergie de « ${focusArea} » s'harmoniser pleinement.`
    };
    blessing = "Que la lumière infinie de l'Ein Sof éclaire chacun de vos pas et comble votre âme de paix.";
  } else if (isZh) {
    alignmentExplanation = `您的出生日期与卡巴拉生命之树中的 ${activeSefirah.name}（${activeSefirah.archetype}）能量高度共振。在您关注的「${focusArea}」领域，这股力量将成为开启扩张与内在觉悟的门户。`;
    sefirotMap = [
      {
        sefirah: activeSefirah.name,
        strength: `此质点为您在「${focusArea}」方面提供稳固的内在光锚，助您以清明与韧性应对挑战。`,
        shadow: "请留意其失衡面：避免陷入思维僵化或过度控制，寻求中道平衡。"
      },
      {
        sefirah: "Tiferet（美）",
        strength: "作为您内在心轮的平衡中心，协调理性思考与实际行动。",
        shadow: "避免为了他人而背负过多情绪负担，守卫自身内在的安宁。"
      },
      {
        sefirah: "Yesod（基础）",
        strength: "连接潜意识的渴望与现实生活中的清醒意图。",
        shadow: "不要停留在空想之中，用切实的小步行动将灵感落地。"
      }
    ];
    kabbalisticMeditation = {
      title: `${activeSefirah.name} 的冥想校频`,
      practice: `1. 安坐于宁静之中，观想头顶上方升起一道纯净璀璨的白色光柱。\n2. 感受这道光芒缓缓流下，点亮您能量场中的 ${activeSefirah.name} 光球。\n3. 保持深沉均匀的呼吸，在心轮中守住平和的频率。\n4. 静心感受「${focusArea}」相关的课题回归圆满与和谐。`
    };
    blessing = "愿无限之光（Ein Sof）照亮您的道路，将深沉的宁静赐予您的灵魂。";
  } else {
    alignmentExplanation = `Tu fecha de nacimiento se alinea armoniosamente con la Sefirá de ${activeSefirah.name} (${activeSefirah.archetype}), la cual rige: "${activeSefirah.value}". En tu enfoque prioritario de "${focusArea}", esta energía actúa como un portal de conciencia activa para tu evolución.`;
    
    sefirotMap = [
      {
        sefirah: activeSefirah.name,
        strength: `Esta Sefirá te otorga un anclaje de luz interna inquebrantable, permitiéndote resolver tensiones en el área de ${focusArea} con sabiduría y ecuanimidad.`,
        shadow: `Ten precaución con su aspecto de sombra: no permitas que esta energía derive en rigidez mental o deseos excesivos de control.`
      },
      {
        sefirah: "Tiferet",
        strength: "Actúa como el corazón equilibrador de tu árbol personal, armonizando mente y acción.",
        shadow: "Evita mimetizarte con el sufrimiento o tensiones ajenas a expensas de tu propio centro."
      },
      {
        sefirah: "Yesod",
        strength: "Facilita la conexión entre tus anhelos subconscientes y tus capacidades de manifestación física.",
        shadow: "Evita la dispersión en fantasías estériles y comprométete con acciones concretas en el plano físico."
      }
    ];

    kabbalisticMeditation = {
      title: `La Alineación de ${activeSefirah.name}`,
      practice: `1. Adopta una postura cómoda y cierra los ojos, visualizando una columna de luz blanca y pura sobre tu corona.\n2. Visualiza cómo desciende este haz luminoso, encendiendo la esfera de ${activeSefirah.name} en tu centro energético.\n3. Respira de forma acompasada, sosteniendo la vibración de paz en tu plexo solar.\n4. Decreta en silencio la armonización completa del aspecto de "${focusArea}".`
    };

    blessing = `Que la luz infinita del Ein Sof guíe cada uno de tus pasos y colme de paz tu templo interior.`;
  }

  return {
    alignmentExplanation,
    sefirotMap,
    kabbalisticMeditation,
    blessing,
    isFallback: true
  };
}

function getProceduralAffirmations(mood: string, stressLevel: string, language: string = "es") {
  const m = (mood || "neutral").toLowerCase();
  const l = (language || "es").toLowerCase();

  if (l === "en") {
    let theme = "Letting Go & Trust";
    let affirmations = [
      "I breathe deeply and release tension stored in my body.",
      "I trust the natural flow of life and embrace inner stillness.",
      "I am the calm sky through which passing storms drift.",
      "My mind grows quieter with every conscious breath.",
      "Today I walk lightly with a grateful, open heart."
    ];
    let notificationText = "Pause for 10 seconds. Breathe, feel your body, and smile at this present moment. 🌸";
    if (m === "ansioso" || m === "anxious") {
      theme = "Anchored in the Present";
      affirmations = [
        "I inhale peace and exhale tomorrow's worries.",
        "I am safe here and now; calm lives within me.",
        "My thoughts are passing clouds; I am the vast sky.",
        "Breath by breath, I choose serenity and clarity.",
        "I trust my resilience to meet uncertainty with grace."
      ];
      notificationText = "Take a deep breath right now. Returning to yourself is coming home. ✨";
    } else if (m === "cansado" || m === "tired") {
      theme = "Rest & Self-Compassion";
      affirmations = [
        "My body is wise and I honor its call to rest.",
        "I release the rush of the world and restore my energy.",
        "Stillness is never wasted time; it nourishes tomorrow's clarity.",
        "I treat myself with gentleness, love, and patience.",
        "I thank myself for today's efforts and allow deep rest."
      ];
      notificationText = "Soften your shoulders, unclench your jaw, and give yourself a gentle pause. 🌙";
    }
    return { theme, affirmations, notificationText, isFallback: true };
  }

  if (l === "pt") {
    let theme = "Soltar e Confiar";
    let affirmations = [
      "Respiro fundo e escolho liberar as tensões acumuladas no meu corpo.",
      "Aceito o fluir da vida e confio que tudo acontece para o meu bem maior.",
      "Sou o espaço de calma por onde passam as tempestades.",
      "Minha mente silencia a cada ciclo de respiração consciente.",
      "Hoje escolho caminhar com passos leves e coração grato."
    ];
    let notificationText = "Faça uma pausa de 10 segundos. Respire, sinta seu corpo e sorria para o agora. 🌸";
    if (m === "ansioso" || m === "anxious") {
      theme = "Ancoragem no Presente";
      affirmations = [
        "Inalo paz, exalo toda preocupação do amanhã.",
        "Estou seguro aqui e agora; a calma habita em mim.",
        "Meus pensamentos são nuvens passageiras; eu sou o céu imenso.",
        "Respiração a respiração, escolho a minha tranquilidade.",
        "Confio na minha capacidade de atravessar incertezas com serenidade."
      ];
      notificationText = "Respire fundo agora mesmo. Tudo está bem neste instante sagrado. ✨";
    } else if (m === "cansado" || m === "tired") {
      theme = "Descanso e Autocompaixão";
      affirmations = [
        "Meu corpo é sábio e eu honro seu chamado ao descanso.",
        "Solto a pressa do mundo e permito-me renovar minha energia vital.",
        "A quietude nutre minha clareza para o amanhã.",
        "Trato-me com suavidade, amor e paciência a cada passo.",
        "Agradeço pelo esforço de hoje e me permito descansar em paz."
      ];
      notificationText = "Relaxe os ombros e o maxilar. Permita-se uma pausa gentil agora. 🌙";
    }
    return { theme, affirmations, notificationText, isFallback: true };
  }

  if (l === "de") {
    let theme = "Loslassen & Vertrauen";
    let affirmations = [
      "Ich atme tief ein und lasse alle Anspannung in meinem Körper los.",
      "Ich vertraue dem Fluss des Lebens und finde Ruhe im Jetzt.",
      "Ich bin der stille Himmel, durch den die Wolken ziehen.",
      "Mit jedem bewussten Atemzug wird mein Geist ruhiger.",
      "Heute gehe ich mit leichtem Schritt und dankbarem Herzen."
    ];
    let notificationText = "Halte 10 Sekunden inne. Atme tief durch und spüre die Stille in dir. 🌸";
    if (m === "ansioso" || m === "anxious" || m === "ängstlich") {
      theme = "Anker im Jetzt";
      affirmations = [
        "Ich atme Frieden ein und Sorgen über das Morgen aus.",
        "Hier und jetzt bin ich sicher und geerdet.",
        "Gedanken ziehen wie Wolken vorbei; ich bleibe in meiner Mitte.",
        "Atemzug für Atemzug wähle ich Gelassenheit.",
        "Ich vertraue meiner inneren Kraft in jeder Situation."
      ];
      notificationText = "Nimm jetzt einen tiefen Atemzug. In diesem Moment ist alles gut. ✨";
    } else if (m === "cansado" || m === "tired" || m === "müde") {
      theme = "Ruhe & Selbstmitgefühl";
      affirmations = [
        "Mein Körper ist weise und ich ehre sein Bedürfnis nach Ruhe.",
        "Ich lasse alle Eile los und schöpfe neue Lebenskraft.",
        "Stille ist keine verlorene Zeit, sondern Quelle der Klarheit.",
        "Ich begegne mir selbst mit Geduld und Sanftheit.",
        "Ich danke mir für alles Heute und erlaube mir tiefe Erholung."
      ];
      notificationText = "Lasse deine Schultern sinken und gönne dir einen ruhigen Moment. 🌙";
    }
    return { theme, affirmations, notificationText, isFallback: true };
  }

  if (l === "fr") {
    let theme = "Lâcher Prise et Confiance";
    let affirmations = [
      "Je respire profondément et je libère les tensions de mon corps.",
      "J'accueille le mouvement de la vie avec sérénité et confiance.",
      "Je suis l'espace paisible que traversent les nuages passagers.",
      "Mon esprit s'apaise à chaque respiration consciente.",
      "Aujourd'hui, j'avance d'un pas léger et le cœur reconnaissant."
    ];
    let notificationText = "Faites une pause de 10 secondes. Respirez et souriez à l'instant présent. 🌸";
    if (m === "ansioso" || m === "anxious" || m === "anxieux") {
      theme = "Ancrage dans le Présent";
      affirmations = [
        "J'inspire la paix, j'expire les inquiétudes de demain.",
        "Je suis en sécurité ici et maintenant ; le calme habite en moi.",
        "Mes pensées sont des nuages ; je suis le ciel vaste et tranquille.",
        "Souffle après souffle, je choisis la tranquillité.",
        "Je fais confiance à ma force intérieure pour traverser l'incertitude."
      ];
      notificationText = "Respirez profondément maintenant. Revenir à soi est un refuge sûr. ✨";
    } else if (m === "cansado" || m === "tired" || m === "fatigué") {
      theme = "Repos et Bienveillance";
      affirmations = [
        "Mon corps est sage et j'honore son besoin de repos.",
        "Je lâche la précipitation et je restaure mon énergie vitale.",
        "Le calme nourrit ma clarté pour demain.",
        "Je me traite avec douceur, amour et patience.",
        "Je remercie mon être pour cette journée et je m'autorise à me reposer."
      ];
      notificationText = "Relâchez vos épaules et votre mâchoire. Offrez-vous une pause douce. 🌙";
    }
    return { theme, affirmations, notificationText, isFallback: true };
  }

  if (l === "zh") {
    let theme = "放下与信任";
    let affirmations = [
      "我深深呼吸，选择释放积聚在身体里的紧绷感。",
      "我顺应生命的流动，信任一切正朝向最好的方向发展。",
      "我是暴风雨穿行而过的那片宁静天空。",
      "伴随着每一次有意识的呼吸，我的心境愈发澄明。",
      "今天，我怀着感恩与轻盈的心稳步前行。"
    ];
    let notificationText = "暂停 10 秒钟，深呼吸，感受身体的存在，对当下微笑。🌸";
    if (m === "ansioso" || m === "anxious" || m === "焦虑") {
      theme = "锚定当下";
      affirmations = [
        "我吸入安宁，呼出对明天的担忧。",
        "此时此刻我是安全的，平静就在我心中。",
        "念头如同飘散的云朵，而我是辽阔安稳的天空。",
        "一呼一吸之间，我选择回归从容。",
        "我信任自己拥有优雅应对未知的能力。"
      ];
      notificationText = "此刻深吸一口气，回到自己内心，便是回到了家。✨";
    } else if (m === "cansado" || m === "tired" || m === "疲惫") {
      theme = "休息与自我慈悲";
      affirmations = [
        "我的身体充满智慧，我尊重它对休息的呼唤。",
        "我放下外界的匆忙，允许自己恢复生命能量。",
        "静心不是浪费时间，而是为明日的清明蓄力。",
        "我在每一步中都以温柔、爱意与耐心对待自己。",
        "感谢自己今日的努力，现在允许身心彻底放松。"
      ];
      notificationText = "轻柔放下双肩，放松下颌，给自己片刻宁静的喘息。🌙";
    }
    return { theme, affirmations, notificationText, isFallback: true };
  }

  let theme = "Soltar y Confiar";
  let affirmations = [
    "Respiro hondo y elijo liberar las tensiones acumuladas en mi cuerpo.",
    "Acepto el fluir de la vida y confío en que todo ocurre para mi mayor bien.",
    "Soy el espacio de calma a través del cual pasan las tormentas.",
    "Mi mente se aquieta con cada ciclo de respiración consciente.",
    "Hoy decido caminar con pasos ligeros y el corazón agradecido."
  ];
  let notificationText = "Haz una pausa de 10 segundos. Respira, siente tu cuerpo y sonríe al momento presente. 🌸";

  if (m === "ansioso" || m === "anxious") {
    theme = "Anclaje en el Presente";
    affirmations = [
      "Inhalo paz, exhalo toda preocupación del mañana.",
      "Estoy a salvo aquí y ahora; la tormenta está afuera, no dentro de mí.",
      "Mis pensamientos son nubes libres, yo soy el cielo inmenso y tranquilo.",
      "Paso a paso, respiro a respiración, elijo mi tranquilidad.",
      "Confío en mi capacidad para superar las incertidumbres con elegancia."
    ];
    notificationText = "Respira hondo ahora mismo. Todo está bien en este instante sagrado. Volver a ti es tu hogar. ✨";
  } else if (m === "cansado" || m === "tired") {
    theme = "Descanso y Autocompasión";
    affirmations = [
      "Mi cuerpo es sabio y elijo honrar su llamado al descanso.",
      "Suelto la prisa del mundo y me permito reponer mi energía vital.",
      "La quietud no es tiempo perdido; es la siembra de mi claridad de mañana.",
      "Me trato con suavidad, amor y paciencia en cada paso del camino.",
      "Agradezco a mi ser todo el esfuerzo realizado hoy y le permito descansar."
    ];
    notificationText = "Suaviza tus hombros, relaja tu mandíbula. Date permiso para pausar y descansar un momento. 🌙";
  }

  return {
    theme,
    affirmations,
    notificationText,
    isFallback: true
  };
}



function getProceduralArticleExpansion(title: string, language: string) {
  const isEn = language === "en";
  const isPt = language === "pt";
  const isDe = language === "de";
  const isFr = language === "fr";
  const isZh = language === "zh";

  let finalTitle = title;
  let intro = "";
  let sections: any[] = [];
  let practice = "";
  let quote = "";

  if (isEn) {
    intro = `Exploring "${title}" invites us to pause the frantic rush of daily life. It is an exploration of the subtle textures of our consciousness, showing us that stillness is not the absence of movement, but the presence of clear awareness.`;
    sections = [
      {
        heading: "The Root of the Practice",
        content: `To understand the essence of this teaching, we must observe how we react to the constant flux of thoughts. True mindfulness is not about emptying the mind; rather, it is about developing an unconditional friendship with whatever arises.`
      },
      {
        heading: "Integrating Stillness Daily",
        content: `The beauty of this approach is its simple applicability. You do not need a quiet mountain cabin to practice; you only need to bring wholehearted attention to your immediate sensory experience—be it the warmth of a cup, or the sound of the wind.`
      }
    ];
    practice = "Take 3 conscious breaths before every transition today (e.g., before standing up, opening a door, or starting a call).";
    quote = '"Quiet the mind and the soul will speak." — Zen Proverb';
  } else if (isPt) {
    intro = `Explorar "${title}" convida-nos a pausar a corrida frenética da vida quotidiana. É uma exploração das texturas subtis da nossa consciência, mostrando-nos que a quietude não é a ausência de movimento, mas a presença de uma atenção clara.`;
    sections = [
      {
        heading: "A Raiz da Prática",
        content: `Para compreender a essência deste ensinamento, devemos observar como reagimos ao fluxo constante de pensamentos. A verdadeira atenção plena não consiste em esvaziar a mente; consiste em desenvolver uma amizade incondicional com tudo o que surge.`
      },
      {
        heading: "Integrando a Quietude no Dia a Dia",
        content: `A beleza desta abordagem é a sua simplicidade prática. Não precisa de uma cabana silenciosa na montanha para praticar; apenas necessita de trazer atenção plena à sua experiência sensorial imediata.`
      }
    ];
    practice = "Faça 3 respirações conscientes antes de cada transição hoje (por exemplo, antes de se levantar, abrir uma porta ou iniciar uma chamada).";
    quote = '"Acalme a mente e a alma falará." — Provérbio Zen';
  } else if (isDe) {
    intro = `Die Beschäftigung mit „${title}“ lädt uns ein, die Hektik des Alltags für einen Moment anzuhalten. Sie zeigt uns, dass Stille nicht die Abwesenheit von Bewegung ist, sondern die Präsenz klarer Achtsamkeit.`;
    sections = [
      {
        heading: "Die Wurzel der Praxis",
        content: "Um die Essenz dieser Lehre zu verstehen, beobachten wir unseren Umgang mit dem ständigen Strom der Gedanken. Wahre Achtsamkeit bedeutet nicht, den Geist zu leeren, sondern allem, was auftaucht, mit ruhiger Freundlichkeit zu begegnen."
      },
      {
        heading: "Stille im Alltag verankern",
        content: "Du brauchst keine abgelegene Berghütte, um zu üben. Es genügt, einer ganz gewöhnlichen Handlung – wie einer Tasse Tee oder dem Klang deines Atems – ungeteilte Aufmerksamkeit zu schenken."
      }
    ];
    practice = "Nimm heute vor jedem Übergang (z. B. beim Aufstehen oder Öffnen einer Tür) drei bewusste Atemzüge.";
    quote = '„Beruhige den Geist, und die Seele beginnt zu sprechen.“ — Zen-Sprichwort';
  } else if (isFr) {
    intro = `Explorer « ${title} » nous invite à suspendre la course effrénée du quotidien. C'est une invitation à découvrir que la sérénité ne dépend pas du silence extérieur, mais de la qualité de notre présence intérieure.`;
    sections = [
      {
        heading: "La Racine de la Pratique",
        content: "Pour saisir l'essence de cet enseignement, il suffit d'observer notre relation aux pensées. La pleine conscience ne consiste pas à faire le vide, mais à accueillir chaque pensée comme une feuille glissant paisiblement sur une rivière."
      },
      {
        heading: "Intégrer le Calme au Quotidien",
        content: "Nul besoin de se retirer en montagne : vous pouvez pratiquer en portant une attention sincère à un geste simple, comme ressentir la chaleur d'une tasse entre vos mains ou écouter le vent."
      }
    ];
    practice = "Prenez 3 respirations lentes et conscientes avant chaque transition de votre journée.";
    quote = '« Apaise l’esprit, et l’âme se mettra à parler. » — Proverbe Zen';
  } else if (isZh) {
    intro = `探索「${title}」邀请我们在日常的忙碌中停下脚步，体悟内在觉察的细腻纹理——真正的宁静并非外界毫无声响，而是心境清澈临在。`;
    sections = [
      {
        heading: "修行的根基",
        content: "要领悟这一教导的精髓，我们需要观察自己如何回应不断流淌的念头。真正的正念并非强迫大脑空白，而是学会像观察溪流上的落叶一样，温和地看着念头来去。"
      },
      {
        heading: "在日常中安住静心",
        content: "这份智慧的可贵之处在于它随时随地皆可实践。你不需要隐居深山，只需全神贯注地感受眼前的感官体验——无论是手中茶杯的温热，还是耳畔微风的声音。"
      }
    ];
    practice = "今天在每次日常转换前（如起身、开门或开始通话前），先做 3 次有意识的深呼吸。";
    quote = '“止息心浪，灵魂自会诉说永恒。” —— 禅宗箴言';
  } else {
    intro = `La exploración de "${title}" nos invita a detener la inercia del día a día. Se trata de un viaje hacia la observación atenta de nuestra conciencia, recordándonos que la paz interior no depende de la ausencia de ruido externo, sino del cultivo de la presencia pura.`;
    sections = [
      {
        heading: "La Raíz de la Presencia Consciente",
        content: `Para asimilar esta enseñanza con profundidad, es indispensable observar nuestra relación con los pensamientos. Practicar atención plena no implica reprimir o vaciar la mente, sino aprender a observar cada pensamiento como una hoja que flota sobre un arroyo.`
      },
      {
        heading: "Sincronía con lo Cotidiano",
        content: `La verdadera magia de este sendero reside en su aplicación práctica. No requieres retirarte a una montaña aislada; basta con volcar una atención total y amorosa en cada acción ordinaria, como sentir el agua tibia al lavar tus manos.`
      }
    ];
    practice = "Realiza 3 respiraciones pausadas y conscientes en cada transición de tu día (ej. antes de comer, antes de abrir una puerta o al sentarte).";
    quote = '"Cuando calmas las olas de tu mente, el lago de tu alma refleja la verdad eterna." — Proverbio Zen';
  }

  return {
    title: finalTitle,
    intro,
    sections,
    practice,
    quote,
    isFallback: true
  };
}

function getProceduralAstrology(language: string) {
  const isEn = language === "en";
  const isPt = language === "pt";
  const isDe = language === "de";
  const isFr = language === "fr";
  const isZh = language === "zh";

  // Procedural variation based on day of the month
  const today = new Date();
  const day = today.getDate();
  const month = today.getMonth() + 1;
  const seed = (day * 3 + month * 7) % 4;

  let transitTitle = "";
  let generalClimate = "";
  let transits: any[] = [];
  let advice = "";
  let recommendedPractice = "";

  if (isEn) {
    const options = [
      {
        title: "Moon in Trine with Neptune",
        climate: "Today the celestial skies flow with an exceptionally high vibrational, mystical wave. Neptune softens the sharp edges of Saturn, allowing our intuition to run deep and our spiritual channels to open wide. It is a golden window for active imagination, tarot guidance, and dream analysis.",
        transits: [
          { aspect: "Moon Trine Neptune", influence: "Deepens emotional empathy, vivid dreaming, and our innate psychic sensitivity. A highly magical flow.", score: 5 },
          { aspect: "Sun Sextile Uranus", influence: "Brings subtle sparks of awakening, unexpected spiritual insights, and creative breakthroughs.", score: 4 },
          { aspect: "Mercury Conjunction Venus", influence: "Softens communications. Words flow with compassion and aesthetic grace, ideal for soul connection.", score: 4 }
        ],
        advice: "Avoid force and rigidity today. Let yourself float. The cosmos is telling you that the answers you seek do not lie in logical struggle, but in quiet receptivity.",
        practice: "Light a yellow candle or incense, close your eyes, and meditate on a deep blue ocean representing Neptune. Let any thoughts drift away without engagement."
      },
      {
        title: "Sun Sextile Mars & Jupiter",
        climate: "A solar current of pure vitality and growth dominates the sky. Fire and Air elements are perfectly balanced. This is an auspicious moment to initiate spiritual projects, take actions aligned with your soul path, and declare active intentions.",
        transits: [
          { aspect: "Sun Sextile Mars", influence: "Gives focused courage, active physical vitality, and the drive to overcome stagnations.", score: 5 },
          { aspect: "Moon Sextile Jupiter", influence: "Expands the heart, increases emotional generosity, and opens our perception to abundance.", score: 4 },
          { aspect: "Saturn Retrograde in Pisces", influence: "Forces internal structural auditing. We must build spiritual foundations rather than superficial facades.", score: 3 }
        ],
        advice: "Channel this active fire into conscious devotion. Avoid scattered talk or arguments; the energy is highly creative if concentrated on a single purpose.",
        practice: "Write down 3 active goals on a piece of paper, hold it over a burning flame (safely) or a crystal, and visualize yourself taking bold, centered steps."
      },
      {
        title: "Venus in Square with Pluto",
        climate: "The cosmos is touching deep emotional waters today. Pluto demands absolute honesty and transformation in how we relate to ourselves and others. Do not fear the shadows; they are simply unintegrated parts of your sacred light.",
        transits: [
          { aspect: "Venus Square Pluto", influence: "Intensifies desires, exposes attachment fears, and forces old psychological patterns to rise and be healed.", score: 2 },
          { aspect: "Moon Conjunction Saturn", influence: "Creates a temporary feeling of emotional isolation, urging us to find self-soothing from within.", score: 3 },
          { aspect: "Neptune Sextile Pluto", influence: "A generational aspect that slowly converts collective distress into compassionate action and intuitive rebirth.", score: 5 }
        ],
        advice: "Take deep breaths whenever you feel triggered. Pluto's tension is not a punishment, but a sacred fire designed to burn away what no longer serves your path.",
        practice: "Box breathing for 5 minutes, followed by writing a letter of forgiveness to an old memory, then shredding or safely burning it as a symbol of release."
      },
      {
        title: "Mercury Trine Saturn in Air Signs",
        climate: "A day of profound mental clarity, logic paired with spiritual wisdom, and structured thinking. The air is calm and the minds are sharp. Perfect for study, Kabbalistic contemplation, or organizing your spiritual logs.",
        transits: [
          { aspect: "Mercury Trine Saturn", influence: "Enhances concentration, discipline, and the ability to articulate deep mysteries in simple words.", score: 5 },
          { aspect: "Sun Conjunction Mercury", influence: "Illuminates our intellect. A powerful alignment for writing, speaking truth, and clear decisions.", score: 4 },
          { aspect: "Moon Trine Mars", influence: "Supplies precise emotional drive, enabling us to execute tasks with elegant agility and zero procrastination.", score: 4 }
        ],
        advice: "Dedicate time to deep reading or structured study. The stars favor ancient systems like Kabbalah, Numerology, or geometry today.",
        practice: "Spend 10 minutes in absolute silence. Then, write a structured list of your current mental habits, marking which ones are building a solid foundation."
      }
    ];
    const sel = options[seed];
    transitTitle = sel.title;
    generalClimate = sel.climate;
    transits = sel.transits;
    advice = sel.advice;
    recommendedPractice = sel.practice;
  } else if (isPt) {
    const options = [
      {
        title: "Lua em Trígono com Netuno",
        climate: "Hoje os céus celestes fluem com uma onda mística de versão excepcionalmente elevada. Netuno suaviza as arestas de Saturno, permitindo que nossa intuição se aprofunde e nossos canais espirituais se abram amplamente. É uma janela de ouro para imaginação ativa, orientação de tarô e análise de sonhos.",
        transits: [
          { aspect: "Lua Trígono Netuno", influence: "Aprofunda a empatia emocional, os sonhos vívidos e nossa sensibilidade psíquica inata. Um fluxo altamente mágico.", score: 5 },
          { aspect: "Sol Sextil Urano", influence: "Traz faíscas sutis de despertar, insights espirituais inesperados e avanços criativos.", score: 4 },
          { aspect: "Mercúrio Conjunção Vênus", influence: "Suaviza as comunicações. As palavras fluem com compaixão e graça estética, ideais para a conexão da alma.", score: 4 }
        ],
        advice: "Evite a força e a rigidez hoje. Deixe-se flutuar. O cosmos está lhe dizendo que as respostas que você busca não residem na luta lógica, mas na receptividade silenciosa.",
        practice: "Acenda uma vela amarela ou incenso, feche os olhos e medite em um oceano azul profundo representando Netuno. Deixe que quaisquer pensamentos se afastem sem engajamento."
      },
      {
        title: "Sol Sextil Marte e Júpiter",
        climate: "Uma corrente solar de pura vitalidade e crescimento domina o céu. Os elementos Fogo e Ar estão perfeitamente equilibrados. Este é um momento auspicioso para iniciar projetos espirituais, realizar ações alinhadas com o caminho de sua alma e declarar intenções ativas.",
        transits: [
          { aspect: "Sol Sextil Marte", influence: "Dá coragem concentrada, vitalidade física ativa e impulso para superar estagnações.", score: 5 },
          { aspect: "Lua Sextil Júpiter", influence: "Expande o coração, aumenta a generosidade emocional e abre nossa percepção à abundância.", score: 4 },
          { aspect: "Saturno Retrógrado em Peixes", influence: "Força a auditoria estrutural interna. Devemos construir bases espirituais em vez de fachadas superficiais.", score: 3 }
        ],
        advice: "Canalize este fogo ativo em devoção consciente. Evite conversas dispersas ou discussões; a energia é altamente criativa se concentrada em um único propósito.",
        practice: "Anote 3 objetivos ativos em um pedaço de papel, segure-o sobre uma chama acesa (com segurança) ou um cristal e visualize-se dando passos ousados e centrados."
      },
      {
        title: "Vênus em Quadratura com Plutão",
        climate: "O cosmos está tocando águas emocionais profundas hoje. Plutão exige honestidade absoluta e transformação em como nos relacionamos com nós mesmos e com os outros. Não tema as sombras; elas são simplesmente partes não integradas de sua luz sagrada.",
        transits: [
          { aspect: "Vênus Quadratura Plutão", influence: "Intensifica desejos, expõe medos de apego e força velhos padrões psicológicos a surgir e serem curados.", score: 2 },
          { aspect: "Lua Conjunção Saturno", influence: "Cria um sentimento temporário de isolamento emocional, incitando-nos a encontrar auto-conforto a partir de dentro.", score: 3 },
          { aspect: "Netuno Sextil Plutão", influence: "Um aspecto geracional que converte lentamente a angústia coletiva em ação compassiva e renascimento intuitivo.", score: 5 }
        ],
        advice: "Respire fundo sempre que se sentir afetado. A tensão de Plutão não é um castigo, mas um fogo sagrado projetado para queimar o que já não serve ao seu caminho.",
        practice: "Respiração quadrada por 5 minutos, seguida pela escrita de uma carta de perdão para uma velha memória, e depois rasgá-la ou queimá-la com segurança como um símbolo de libertação."
      },
      {
        title: "Mercúrio Trígono Saturno em Signos de Ar",
        climate: "Um dia de profunda clareza mental, lógica combinada com sabedoria espiritual e pensamento estruturado. O ar está calmo e as mentes afiadas. Perfeito para estudo, contemplação cabalística ou organização de seus registros espirituais.",
        transits: [
          { aspect: "Mercúrio Trígono Saturno", influence: "Melhora a concentração, a disciplina e a capacidade de articular mistérios profundos em palavras simples.", score: 5 },
          { aspect: "Sol Conjunção Mercúrio", influence: "Ilumina nosso intelecto. Um alinhamento poderoso para escrever, falar a verdade e tomar decisões claras.", score: 4 },
          { aspect: "Lua Trígono Marte", influence: "Fornece impulso emocional preciso, permitindo-nos executar tarefas com agilidade elegante e zero procrastinação.", score: 4 }
        ],
        advice: "Dedique tempo à leitura profunda ou ao estudo estruturado. Os astros favorecem sistemas antigos como Cabala, Numerologia ou geometria hoje.",
        practice: "Passe 10 minutos em silêncio absoluto. Depois, escreva uma lista estruturada de seus hábitos mentais atuais, marcando quais estão construindo uma base sólida."
      }
    ];
    const sel = options[seed];
    transitTitle = sel.title;
    generalClimate = sel.climate;
    transits = sel.transits;
    advice = sel.advice;
    recommendedPractice = sel.practice;
  } else if (isDe) {
    const options = [
      {
        title: "Mond im Trigon zu Neptun",
        climate: "Heute strömt der Himmel in einer besonders feinfühligen, mystischen Schwingung. Neptun weicht die Strenge Saturns auf, stärkt die Intuition und öffnet innere Kanäle für Träume und Kontemplation.",
        transits: [
          { aspect: "Mond Trigon Neptun", influence: "Vertieft Mitgefühl, lebhafte Träume und intuitive Wahrnehmung.", score: 5 },
          { aspect: "Sonne Sextil Uranus", influence: "Schenkt unerwartete Geistesblitze und kreative Erneuerung.", score: 4 },
          { aspect: "Merkur Konjunktion Venus", influence: "Fördert sanfte, herzliche Kommunikation.", score: 4 }
        ],
        advice: "Vermeide heute Härte oder Zwang. Die Antworten kommen nicht aus dem Kampf, sondern aus stiller Empfänglichkeit.",
        practice: "Zünde eine Kerze an, schließe die Augen und meditiere fünf Minuten lang über das Bild eines ruhigen blauen Ozeans."
      },
      {
        title: "Sonne Sextil Mars & Jupiter",
        climate: "Eine kraftvolle Sonnenströmung aus Vitalität und Wachstum prägt den Tag. Feuer und Luft sind im Gleichgewicht – ideal, um bewusste Vorhaben mit Mut zu beginnen.",
        transits: [
          { aspect: "Sonne Sextil Mars", influence: "Verleiht klaren Mut und zielgerichtete Tatkraft.", score: 5 },
          { aspect: "Mond Sextil Jupiter", influence: "Weitet das Herz und öffnet den Blick für Fülle.", score: 4 },
          { aspect: "Saturn in den Fischen", influence: "Erinnert daran, tragfähige innere Fundamente zu bauen.", score: 3 }
        ],
        advice: "Lenke diese Energie auf ein einziges sinnvolles Ziel statt in Diskussionen.",
        practice: "Notiere 3 klare Absichten auf Papier und visualisiere ruhig deinen ersten Schritt."
      },
      {
        title: "Venus im Quadrat zu Pluto",
        climate: "Tiefe emotionale Strömungen berühren heute dein Inneres. Pluto lädt zu radikaler Ehrlichkeit und Transformation in Beziehungen und Selbstwert ein.",
        transits: [
          { aspect: "Venus Quadrat Pluto", influence: "Macht alte Bindungsmuster sichtbar, damit sie heilen können.", score: 2 },
          { aspect: "Mond Konjunktion Saturn", influence: "Lädt zu innerer Sammlung und Selbstfürsorge ein.", score: 3 },
          { aspect: "Neptun Sextil Pluto", influence: "Wandelt alte Schwere langsam in Mitgefühl um.", score: 5 }
        ],
        advice: "Atme ruhig durch, wenn alte Trigger auftauchen. Wandel reinigt den Weg.",
        practice: "Praktiziere 5 Minuten Box-Breathing und lasse innerlich los, was dir nicht mehr dient."
      },
      {
        title: "Merkur Trigon Saturn in Luftzeichen",
        climate: "Ein Tag tiefer geistiger Klarheit und geordneter Weisheit. Ideal für Studium, Kontemplation und strukturierte innere Arbeit.",
        transits: [
          { aspect: "Merkur Trigon Saturn", influence: "Stärkt Konzentration, Disziplin und klares Denken.", score: 5 },
          { aspect: "Sonne Konjunktion Merkur", influence: "Erhellt den Geist für klare Entscheidungen und Schreiben.", score: 4 },
          { aspect: "Mond Trigon Mars", influence: "Gibt ruhigen Schwung für zügiges Handeln.", score: 4 }
        ],
        advice: "Widme dich ruhiger Lektüre oder dem Ordnen deiner Gedanken.",
        practice: "Verbringe 10 Minuten in Stille und schreibe anschließend deine wichtigsten Prioritäten auf."
      }
    ];
    const sel = options[seed];
    transitTitle = sel.title;
    generalClimate = sel.climate;
    transits = sel.transits;
    advice = sel.advice;
    recommendedPractice = sel.practice;
  } else if (isFr) {
    const options = [
      {
        title: "Lune en Trigone avec Neptune",
        climate: "Aujourd'hui, le ciel vibre d'une onde mystique particulièrement élevée. Neptune adoucit la rigueur de Saturne, ouvrant largement les canaux de l'intuition, de la contemplation et de l'écoute onirique.",
        transits: [
          { aspect: "Lune Trigone Neptune", influence: "Approfondit l'empathie émotionnelle, les rêves vifs et la sensibilité intuitive.", score: 5 },
          { aspect: "Soleil Sextil Uranus", influence: "Apporte des étincelles d'éveil et des élans créatifs inattendus.", score: 4 },
          { aspect: "Mercure Conjonction Vénus", influence: "Adoucit les échanges : les mots coulent avec grâce et compassion.", score: 4 }
        ],
        advice: "Évitez de forcer les situations aujourd'hui. Les réponses naissent dans la réceptivité silencieuse plutôt que dans la lutte mentale.",
        practice: "Allumez une bougie douce, fermez les yeux et méditez sur un océan bleu calme en laissant passer vos pensées."
      },
      {
        title: "Soleil Sextil Mars & Jupiter",
        climate: "Un courant solaire de vitalité et d'expansion éclaire la voûte céleste. Les éléments Feu et Air s'harmonisent pour soutenir vos élans spirituels et vos intentions conscientes.",
        transits: [
          { aspect: "Soleil Sextil Mars", influence: "Offre un courage centré et une belle énergie pour dépasser l'inertie.", score: 5 },
          { aspect: "Lune Sextil Jupiter", influence: "Ouvre le cœur et amplifie le sentiment de gratitude et d'abondance.", score: 4 },
          { aspect: "Saturne en Poissons", influence: "Invite à bâtir des fondations intérieures solides plutôt que des apparences.", score: 3 }
        ],
        advice: "Canalisez ce feu créateur vers une intention unique et lumineuse, loin des disputes stériles.",
        practice: "Écrivez 3 intentions claires sur papier et visualisez calmement votre prochain pas."
      },
      {
        title: "Vénus en Carré avec Pluton",
        climate: "Le cosmos explore aujourd'hui des eaux émotionnelles profondes. Pluton appelle à une authenticité sincère et à la transformation de nos attachements.",
        transits: [
          { aspect: "Vénus Carré Pluton", influence: "Met en lumière d'anciens schémas affectifs prêts à être apaisés.", score: 2 },
          { aspect: "Lune Conjonction Saturne", influence: "Invite au recueillement et à trouver votre propre réconfort intérieur.", score: 3 },
          { aspect: "Neptune Sextil Pluton", influence: "Transmute peu à peu les tensions collectives en compassion.", score: 5 }
        ],
        advice: "Respirez profondément face aux émotions intenses : la transformation libère ce qui ne vous sert plus.",
        practice: "Pratiquez la respiration carrée pendant 5 minutes et notez ce que vous choisissez de lâcher."
      },
      {
        title: "Mercure Trigone Saturne en Signes d'Air",
        climate: "Une journée d'une grande clarté mentale, unissant lucidité et sagesse intérieure. Idéal pour l'étude, la contemplation ou l'organisation de votre journal.",
        transits: [
          { aspect: "Mercure Trigone Saturne", influence: "Renforce la concentration et la capacité à formuler des idées profondes.", score: 5 },
          { aspect: "Soleil Conjonction Mercure", influence: "Éclaire le discernement pour écrire et décider avec justesse.", score: 4 },
          { aspect: "Lune Trigone Mars", influence: "Apporte un élan émotionnel fluide pour agir sans procrastination.", score: 4 }
        ],
        advice: "Accordez un moment à une lecture inspirante ou à l'étude calme.",
        practice: "Passez 10 minutes en silence, puis listez les habitudes qui soutiennent votre paix."
      }
    ];
    const sel = options[seed];
    transitTitle = sel.title;
    generalClimate = sel.climate;
    transits = sel.transits;
    advice = sel.advice;
    recommendedPractice = sel.practice;
  } else if (isZh) {
    const options = [
      {
        title: "月亮三合海王星",
        climate: "今日天象流淌着极为柔和而深邃的灵性波动。海王星柔化了土星的紧绷感，让直觉力大幅提升，是进行静心冥想、塔罗觉察与梦境解析的黄金窗口。",
        transits: [
          { aspect: "月亮三合海王星", influence: "深化情感共鸣、清晰梦境与内在直觉敏感度。", score: 5 },
          { aspect: "太阳六合天王星", influence: "带来灵光乍现的觉醒时刻与创造性突破。", score: 4 },
          { aspect: "水星合相金星", influence: "柔化日常沟通，言语中流露慈悲与美感。", score: 4 }
        ],
        advice: "今日避免强求或执着控制。让答案在安静的接纳中自然浮现。",
        practice: "点亮一盏柔和的蜡烛或线香，闭眼观想深邃宁静的蓝色海洋，让思绪随波远去。"
      },
      {
        title: "太阳六合火星与木星",
        climate: "一股充满生机与扩展感的太阳能量主导今日星象，火元素与风元素和谐共振，非常适宜开启灵性计划与设定积极意图。",
        transits: [
          { aspect: "太阳六合火星", influence: "赋予专注的勇气与行动力，打破内在停滞。", score: 5 },
          { aspect: "月亮六合木星", influence: "敞开心轮，增强善意与丰盛的感知力。", score: 4 },
          { aspect: "土星双鱼座", influence: "提醒我们打下坚实的内在根基，而非追求表面形式。", score: 3 }
        ],
        advice: "将充沛的活力聚焦于一件有意义的事情上，远离无谓争执。",
        practice: "在纸上写下 3 个清晰的灵性目标，沉稳地观想自己迈出笃定的第一步。"
      },
      {
        title: "金星四分冥王星",
        climate: "今日宇宙能量触及深层情感水域。冥王星呼唤我们在自我价值与亲密关系中保持彻底的真诚与转化。",
        transits: [
          { aspect: "金星四分冥王星", influence: "照见潜藏的执着与情绪模式，促成深层疗愈。", score: 2 },
          { aspect: "月亮合相土星", influence: "引导我们向内收摄，在独处中建立内在安稳。", score: 3 },
          { aspect: "海王星六合冥王星", influence: "将深层焦虑逐步转化为慈悲与直觉重生。", score: 5 }
        ],
        advice: "当情绪波动出现时，先深呼吸。转化的火焰旨在净化不再服务于你的旧模式。",
        practice: "练习 5 分钟箱式呼吸，随后写下并放下令你感到沉重的一段执念。"
      },
      {
        title: "水星三合土星（风象共振）",
        climate: "这是思维澄明、理性与古老智慧交融的一天。非常适合研习卡巴拉、数字命理或整理灵性日志。",
        transits: [
          { aspect: "水星三合土星", influence: "提升专注力与条理性，能将深奥洞见清晰表达。", score: 5 },
          { aspect: "太阳合相水星", influence: "照亮心智，助力书写、坦诚沟通与明智抉择。", score: 4 },
          { aspect: "月亮三合火星", influence: "提供温和而果断的行动力，远离拖延。", score: 4 }
        ],
        advice: "留出一段安静阅读或系统思考的时间。",
        practice: "在绝对安静中静坐 10 分钟，然后列出最能守护你内心平静的习惯。"
      }
    ];
    const sel = options[seed];
    transitTitle = sel.title;
    generalClimate = sel.climate;
    transits = sel.transits;
    advice = sel.advice;
    recommendedPractice = sel.practice;
  } else {
    const options = [
      {
        title: "Luna en Trígono con Neptuno",
        climate: "Hoy los cielos fluyen con una vibración excepcionalmente elevada y mística. Neptuno suaviza la disciplina de Saturno, permitiendo que nuestra intuición se profundice y que los canales espirituales se abran de par en par. Es un portal de oro para la imaginación activa, lecturas de tarot y análisis de sueños.",
        transits: [
          { aspect: "Luna en Trígono con Neptuno", influence: "Profundiza la empatía emocional, los sueños vívidos y nuestra sensibilidad psíquica innata. Un flujo de alta magia cósmica.", score: 5 },
          { aspect: "Sun Sextil Urano", influence: "Aporta chispas de despertar interior, ideas espirituales inesperadas y avances creativos.", score: 4 },
          { aspect: "Mercurio en Conjunción con Venus", influence: "Suaviza la comunicación cotidiana. Las palabras fluyen con compasión y gracia estética.", score: 4 }
        ],
        advice: "Evita forzar situaciones o caer en rigideces hoy. Déjate flotar con gracia. El cosmos te susurra que las respuestas que buscas no se encuentran en la lucha racional, sino en la receptividad silenciosa.",
        practice: "Enciende una vela de color amarillo, cierra los ojos y medita visualizando un océano azul profundo que representa a Neptuno. Observa tus pensamientos pasar como barcos lejanos."
      },
      {
        title: "Sol en Sextil con Marte y Júpiter",
        climate: "Una corriente solar de pura vitalidad, crecimiento y expansión domina la bóveda celeste. Los elementos de Fuego y Aire están en perfecta sincronía. Es un momento propicio para iniciar proyectos espirituales, actuar conforme al dictado de tu alma y declarar intenciones.",
        transits: [
          { aspect: "Sol Sextil Marte", influence: "Aporta coraje enfocado, vitalidad física robusta y un impulso interno para disolver cualquier estancamiento.", score: 5 },
          { aspect: "Luna Sextil Júpiter", influence: "Expande el centro del corazón, incrementa la generosidad emocional y nos sintoniza con la frecuencia de la abundancia.", score: 4 },
          { aspect: "Saturno Retrógrado en Piscis", influence: "Demanda una revisión estructural de nuestras creencias internas para construir cimientos sólidos.", score: 3 }
        ],
        advice: "Canaliza este fuego activo en devoción consciente. Evita discusiones o dispersión de energía; el flujo cósmico es inmenamente creativo si lo concentras en un solo propósito elevado.",
        practice: "Escribe 3 propósitos activos en un papel, sosténlo cerca de un cuarzo o cristal y visualízate dando pasos firmes y seguros para materializar tus sueños."
      },
      {
        title: "Venus en Cuadratura con Plutón",
        climate: "El cosmos remueve hoy aguas emocionales profundas. Plutón nos exige honestidad radical y transmutación en la forma en que nos valoramos y nos relacionamos con el prójimo. No temas a las sombras que emergen; son solo porciones de tu luz sagrada esperando ser integradas.",
        transits: [
          { aspect: "Venus Cuadratura Plutón", influence: "Intensifica los deseos del alma, expone apegos sutiles y nos invita a sanar viejas dinámicas relacionales.", score: 2 },
          { aspect: "Luna en Conjunción con Saturno", influence: "Genera una sensación pasajera de soledad o melancolía, invitándote a hallar tu propio refugio espiritual.", score: 3 },
          { aspect: "Neptuno Sextil Plutón", influence: "Aspecto generacional que transmuta los dolores colectivos en renacimiento intuitivo y amor universal.", score: 5 }
        ],
        advice: "Respira hondo cada vez que sientas una tensión emocional. La influencia de Plutón no es un castigo, sino un fuego sagrado alquímico diseñado para purificar tu esencia.",
        practice: "Práctica respiración cuadrada durante 5 minutos. Escribe en un papel un viejo dolor emocional que desees soltar y, con cuidado, tritúralo o quémalo como un acto de liberación simbólica."
      },
      {
        title: "Mercurio en Trígono con Saturno en Signos de Aire",
        climate: "Un día de profunda claridad mental, lógica enlazada con sabiduría ancestral y pensamiento estructurado. El viento cósmico se calma y el intelecto se agudiza. Es ideal para el estudio sagrado, la contemplación cabalística o la organización de tu progreso.",
        transits: [
          { aspect: "Mercurio Trígono Saturno", influence: "Potencia la concentración mental, la disciplina del estudio y la habilidad de plasmar misterios complejos en palabras sencillas.", score: 5 },
          { aspect: "Sol Conjunción Mercurio", influence: "Ilumina el intelecto. Una alineación de gran poder para la escritura inspirada, la oratoria y las decisiones lúcidas.", score: 4 },
          { aspect: "Luna Trígono Marte", influence: "Inyecta un impulso resolutivo ideal para ejecutar tareas con agilidad y elegancia, eliminando la pereza.", score: 4 }
        ],
        advice: "Dedica un espacio del día a la lectura consciente. Los astros bendicen hoy la investigación de sistemas antiguos de sabiduría (Cábala, Numerología o geometría sagrada).",
        practice: "Pasa 10 minutos en silencio absoluto contemplando un símbolo sagrado. Luego, escribe una lista de las ideas que consideras bases fundamentales para tu paz."
      }
    ];
    const sel = options[seed];
    transitTitle = sel.title;
    generalClimate = sel.climate;
    transits = sel.transits;
    advice = sel.advice;
    recommendedPractice = sel.practice;
  }

  return {
    date: today.toISOString().split("T")[0],
    transitTitle,
    generalClimate,
    transits,
    advice,
    recommendedPractice,
    isFallback: true
  };
}

/* API ENDPOINTS */

const getLanguageInstruction = (lang?: string) => {
  const l = (lang || "es").toLowerCase();
  if (l === "en") {
    return "All response texts (including titles, descriptions, reflections, names, keys, advices, meanings, quotes, mantras, practicalActions, blessings, sefirot, pathDescription, runes, summary, interpretations, etc.) MUST be written in English. Do NOT use Spanish.";
  }
  if (l === "pt") {
    return "All response texts (including titles, descriptions, reflections, names, keys, advices, meanings, quotes, mantras, practicalActions, blessings, sefirot, pathDescription, runes, summary, interpretations, etc.) MUST be written in Portuguese. Do NOT use Spanish.";
  }
  if (l === "de") {
    return "All response texts (including titles, descriptions, reflections, names, keys, advices, meanings, quotes, mantras, practicalActions, blessings, sefirot, pathDescription, runes, summary, interpretations, etc.) MUST be written in German. Do NOT use Spanish.";
  }
  if (l === "fr") {
    return "All response texts (including titles, descriptions, reflections, names, keys, advices, meanings, quotes, mantras, practicalActions, blessings, sefirot, pathDescription, runes, summary, interpretations, etc.) MUST be written in French. Do NOT use Spanish.";
  }
  if (l === "zh") {
    return "All response texts (including titles, descriptions, reflections, names, keys, advices, meanings, quotes, mantras, practicalActions, blessings, sefirot, pathDescription, runes, summary, interpretations, etc.) MUST be written in Simplified Mandarin Chinese (简体中文). Do NOT use Spanish.";
  }
  return "All response texts (including titles, descriptions, reflections, names, keys, advices, meanings, quotes, mantras, practicalActions, blessings, sefirot, pathDescription, runes, summary, interpretations, etc.) MUST be written in Spanish.";
};

// 1. Mood-Based Daily Zen Advice & Breathing Exercise
app.post("/api/zen-advice", async (req, res) => {
  const { mood, stressLevel, language } = req.body;
  const stress = stressLevel || 5;
  const userMood = mood || "neutral";

  try {
    const prompt = `Actúa como un sabio maestro zen, mentor de mindfulness y terapeuta holístico.
A partir de mi estado de ánimo actual: "${userMood}" y mi nivel de estrés: ${stress}/10, genera un reporte inspirador, altamente espiritual y reconfortante.
${getLanguageInstruction(language)}
Debes devolver la respuesta en formato JSON con la siguiente estructura exacta:
{
  "title": "Un título corto y poético para mi meditación u enfoque de hoy",
  "reflection": "Una reflexión profunda, poética y sanadora de 2 o 3 párrafos cortos que hable sobre mi estado de ánimo actual y cómo transformarlo en paz.",
  "mindfulnessExercise": {
    "name": "Nombre de un ejercicio de respiración o mindfulness personalizado",
    "description": "Explicación paso a paso de cómo realizar este ejercicio de respiración consciente, meditación o técnica corporal de 5 minutos, adaptado a mi nivel de estrés.",
    "durationMinutes": 5
  },
  "mantra": "Un mantra poderoso y corto que pueda repetir hoy en momentos de agitación.",
  "practicalActions": [
    "Acción práctica 1 concreta y simple para hoy (ej. tomar un té de hierbas, caminar 5 minutos descalzo, etc.)",
    "Acción práctica 2 concreta y simple para hoy",
    "Acción práctica 3 concreta y simple para hoy"
  ]
}`;

    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            reflection: { type: Type.STRING },
            mindfulnessExercise: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                description: { type: Type.STRING },
                durationMinutes: { type: Type.INTEGER }
              },
              required: ["name", "description"]
            },
            mantra: { type: Type.STRING },
            practicalActions: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            }
          },
          required: ["title", "reflection", "mindfulnessExercise", "mantra", "practicalActions"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    res.json(result);
  } catch (err: any) {
    console.log(`[Offline Spiritual Mode] Zen Advice fallback active (status: ${err?.status || "unavailable"}).`);
    const fallback = getProceduralZenAdvice(userMood, stress, language);
    res.json(fallback);
  }
});

// 2. Tarot Reading
app.post("/api/tarot", async (req, res) => {
  const { question, spreadType, language } = req.body;
  const type = spreadType || "3-card";
  const userQuestion = question || "Guía general para mi momento actual.";

  // Determine card draw count
  const cardCount = type === "1-card" ? 1 : type === "3-card" ? 3 : 5;
  const drawnCards = drawTarot(cardCount);

  try {
    const cardsListStr = drawnCards.map((c, i) => `${i + 1}. ${c.name} (${c.isReversed ? "Invertida" : "Derecha"})`).join(", ");
    const prompt = `Actúa como una tarotista intuitiva, compasiva y profundamente conectada con los arquetipos junguianos y la cábala.
He realizado una lectura de tarot de tipo "${type}" para responder a la siguiente pregunta: "${userQuestion}".
Las cartas que han salido aleatoriamente del mazo son: [${cardsListStr}].

Escribe una lectura de tarot hermosa, mística, terapéutica y motivadora. Evita predicciones fatalistas; enfócate en el autoconocimiento, el libre albedrío y el crecimiento interior.
${getLanguageInstruction(language)}
Devuelve el resultado estructurado en JSON con el siguiente formato exacto:
{
  "summary": "Un resumen místico e inspirador de la lectura completa (1 o 2 párrafos).",
  "interpretations": [
    {
      "cardName": "Nombre de la carta (ej: El Loco)",
      "positionName": "La posición en la tirada (ej: Pasado, Presente, Futuro, o Aspecto Favorable, Obstáculo si es tirada de 1 o 5 cartas)",
      "isReversed": true o false,
      "meaning": "Explicación mística e íntima de cómo esta carta responde a la pregunta en su posición actual."
    }
  ],
  "advice": "El consejo definitivo de las cartas para superar mis tensiones o avanzar con confianza."
}`;

    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            interpretations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  cardName: { type: Type.STRING },
                  positionName: { type: Type.STRING },
                  isReversed: { type: Type.BOOLEAN },
                  meaning: { type: Type.STRING }
                },
                required: ["cardName", "positionName", "meaning"]
              }
            },
            advice: { type: Type.STRING }
          },
          required: ["summary", "interpretations", "advice"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    // Attach the drawn cards raw details so client can display icons or state
    res.json({
      ...result,
      drawnCards
    });
  } catch (err: any) {
    console.log(`[Offline Spiritual Mode] Tarot fallback active (status: ${err?.status || "unavailable"}).`);
    const fallback = getProceduralTarot(userQuestion, type, drawnCards, language);
    res.json({
      ...fallback,
      drawnCards
    });
  }
});

// 3. Norse Runes Reading
app.post("/api/runes", async (req, res) => {
  const { question, spreadType, language } = req.body;
  const type = spreadType || "3-runes";
  const userQuestion = question || "Guía rúnica general.";

  const runeCount = type === "1-rune" ? 1 : 3;
  const drawn = drawRunes(runeCount);

  try {
    const runesListStr = drawn.map((r, i) => `${i + 1}. ${r.name} - Símbolo: ${r.symbol} (${r.isReversed ? "Invertida" : "Derecha"})`).join(", ");
    const prompt = `Actúa como un Völva (sabio o vidente de las runas nórdicas) y erudito del misticismo de Odín.
He realizado una lectura rúnica de tipo "${type}" para la pregunta: "${userQuestion}".
Las runas extraídas del saquito de madera son: [${runesListStr}].

Escribe una interpretación rúnica rústica, profunda, conectada con las fuerzas de la naturaleza (viento, hielo, fuego, tierra) y el Yggdrasil. No utilices predicciones fatalistas, sino consejos de sabiduría vikinga (Hávamál) y auto-superación.
${getLanguageInstruction(language)}
Devuelve el resultado en JSON con el formato:
{
  "summary": "Un resumen épico, sabio y natural de la lectura completa (1 o 2 párrafos).",
  "interpretations": [
    {
      "runeName": "Nombre de la runa (ej: Fehu)",
      "symbol": "Símbolo de la runa (ej: ᚠ)",
      "position": "Rol en la tirada (ej: Origen, Desafío, Guía)",
      "isReversed": true o false,
      "meaning": "Explicación sobre el mensaje ancestral de esta runa en relación con la pregunta."
    }
  ],
  "advice": "El consejo rúnico final (un proverbio de sabiduría vikinga adaptado al presente del consultante)."
}`;

    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            interpretations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  runeName: { type: Type.STRING },
                  symbol: { type: Type.STRING },
                  position: { type: Type.STRING },
                  isReversed: { type: Type.BOOLEAN },
                  meaning: { type: Type.STRING }
                },
                required: ["runeName", "symbol", "position", "meaning"]
              }
            },
            advice: { type: Type.STRING }
          },
          required: ["summary", "interpretations", "advice"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    res.json({
      ...result,
      drawn
    });
  } catch (err: any) {
    console.log(`[Offline Spiritual Mode] Runes fallback active (status: ${err?.status || "unavailable"}).`);
    const fallback = getProceduralRunes(userQuestion, type, drawn, language);
    res.json({
      ...fallback,
      drawn
    });
  }
});

// 4. Numerology Report
app.post("/api/numerology", async (req, res) => {
  const { fullName, birthDate, language } = req.body;
  if (!fullName || !birthDate) {
    return res.status(400).json({ error: true, message: "Nombre y fecha son requeridos." });
  }

  const scores = calculateNumerology(fullName, birthDate);

  try {
    const prompt = `Actúa como un numerólogo pitagórico y cabalista experto.
El consultante es "${fullName}", nacido el "${birthDate}".
Hemos calculado matemáticamente los siguientes números vibracionales clave para esta persona:
- Número de Sendero de Vida (Life Path Number): ${scores.lifePath} (representa la misión y el camino de vida).
- Número de Expresión (Expression Number): ${scores.expression} (los talentos y la personalidad exterior).
- Número de Deseo del Alma (Soul Urge / Heart's Desire): ${scores.soulUrge} (las motivaciones íntimas, lo que el alma anhela).
- Número de Personalidad (Personality Number): ${scores.personality} (cómo lo perciben los demás).

Escribe un informe numerológico fascinante, detallado, espiritualmente enriquecedor y redactado con elegancia.
${getLanguageInstruction(language)}
Devuelve el resultado en JSON con el formato:
{
  "introduction": "Un saludo personalizado analizando la sonoridad y energía cósmica del nombre y su vibración general.",
  "lifePathInterpretation": "Análisis profundo de la misión de vida asociada al número ${scores.lifePath}. Cuáles son sus mayores fortalezas, su karma latente y sus desafíos.",
  "expressionInterpretation": "Análisis del número de expresión ${scores.expression}, explicando sus habilidades innatas y cómo se proyecta profesional y socialmente.",
  "soulUrgeInterpretation": "La vibración secreta de su alma (${scores.soulUrge}), qué anhelos profundos guían sus decisiones más íntimas y qué necesita para sentirse pleno.",
  "personalityInterpretation": "Análisis de su número de personalidad ${scores.personality}, explaining el filtro o máscara social y cómo interactúa con el mundo exterior.",
  "cosmicAdvice": "Un consejo de alineación cósmica final para que aproveche estas vibraciones a su favor en este año."
}`;

    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            introduction: { type: Type.STRING },
            lifePathInterpretation: { type: Type.STRING },
            expressionInterpretation: { type: Type.STRING },
            soulUrgeInterpretation: { type: Type.STRING },
            personalityInterpretation: { type: Type.STRING },
            cosmicAdvice: { type: Type.STRING }
          },
          required: ["introduction", "lifePathInterpretation", "expressionInterpretation", "soulUrgeInterpretation", "personalityInterpretation", "cosmicAdvice"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    res.json({
      ...result,
      scores
    });
  } catch (err: any) {
    console.log(`[Offline Spiritual Mode] Numerology fallback active (status: ${err?.status || "unavailable"}).`);
    const fallback = getProceduralNumerology(fullName, birthDate, scores, language);
    res.json({
      ...fallback,
      scores
    });
  }
});

// 5. Tree of Life (Kabbalah Alignment)
app.post("/api/tree-of-life", async (req, res) => {
  const { birthDate, focusArea, language } = req.body;
  const area = focusArea || "Desarrollo Espiritual";

  // Use date numbers to find an aligned "Active Sefirah"
  const cleanDate = (birthDate || "2000-01-01").replace(/[^0-9]/g, "");
  const sumDateDigits = cleanDate.split("").reduce((sum, c) => sum + Number(c), 0);
  // Match index (0 to 9) for 10 Sefirot
  const sefirahIndex = sumDateDigits % 10;

  const sefirotList = [
    { name: "Keter", archetype: "La Corona", value: "Consciencia Suprema, Voluntad divina, el Origen" },
    { name: "Chokhmah", archetype: "La Sabiduría", value: "Inspiración pura, fuerza creativa, intuición" },
    { name: "Binah", archetype: "La Comprensión", value: "Estructura, entendimiento lógico, la gran madre" },
    { name: "Chesed", archetype: "La Misericordia", value: "Amor ilimitado, generosidad, expansión" },
    { name: "Gevurah", archetype: "La Severidad / Fuerza", value: "Disciplina, justicia, límites, rigor" },
    { name: "Tiferet", archetype: "La Belleza", value: "Equilibrio, corazón, armonía, autoconocimiento" },
    { name: "Netzah", archetype: "La Victoria", value: "Emociones, persistencia, pasión, fuerza artística" },
    { name: "Hod", archetype: "El Esplendor", value: "Intelecto, comunicación, verdad, magia práctica" },
    { name: "Yesod", archetype: "El Fundamento", value: "Inconsciente, sueños, energía psíquica, canalización" },
    { name: "Malkuth", archetype: "El Reino", value: "El mundo físico, manifestación real, conexión con la tierra" }
  ];

  const activeSefirah = sefirotList[sefirahIndex];

  try {
    const prompt = `Actúa como un místico cabalista, psicólogo transpersonal y guía espiritual.
El consultante nació el "${birthDate}" y tiene un enfoque prioritario en la siguiente área de vida: "${area}".
A través de la cábala numérica, hemos determinado que su Sefirah predominante o "vibración de alineación" actual es:
"${activeSefirah.name}" (${activeSefirah.archetype}), que rige: "${activeSefirah.value}".

Por favor, genera un mapa de alineación espiritual y meditación cabalística en base al Árbol de la Vida.
${getLanguageInstruction(language)}
Devuelve el resultado en JSON con el formato:
{
  "alignmentExplanation": "Un análisis místico, poético y alentador de cómo se relaciona su fecha de nacimiento y su Sefirah activa '${activeSefirah.name}' con su área de enfoque '${area}'.",
  "sefirotMap": [
    {
      "sefirah": "Nombre de la Sefirah (ej: Tiferet)",
      "strength": "Explicación de cómo esta fuerza se manifiesta en la psicología del consultante para el área de ${area}.",
      "shadow": "El desafío, exceso o sombra de esta Sefirah que debe equilibrar (ej: el exceso de rigor en Gevurah, o la dispersión en Netzah)."
    }
  ],
  "kabbalisticMeditation": {
    "title": "Nombre de una visualización o meditación cabalística sagrada",
    "practice": "Guía detallada paso a paso para meditar en la Sefirah '${activeSefirah.name}', conectando con las energías divinas y destrabando el canal de manifestación."
  },
  "blessing": "Una bendición mística cabalística o frase de poder basada en las letras hebreas o las esferas del Árbol."
}`;

    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            alignmentExplanation: { type: Type.STRING },
            sefirotMap: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  sefirah: { type: Type.STRING },
                  strength: { type: Type.STRING },
                  shadow: { type: Type.STRING }
                },
                required: ["sefirah", "strength", "shadow"]
              }
            },
            kabbalisticMeditation: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                practice: { type: Type.STRING }
              },
              required: ["title", "practice"]
            },
            blessing: { type: Type.STRING }
          },
          required: ["alignmentExplanation", "sefirotMap", "kabbalisticMeditation", "blessing"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    res.json({
      ...result,
      activeSefirah
    });
  } catch (err: any) {
    console.log(`[Offline Spiritual Mode] Tree of Life fallback active (status: ${err?.status || "unavailable"}).`);
    const fallback = getProceduralTreeOfLife(birthDate, area, activeSefirah, language);
    res.json({
      ...fallback,
      activeSefirah
    });
  }
});

// 6. Custom Affirmations based on Mood / Stress
// (Provides direct tailored text, used for personalized notifications & daily affirmations)
app.post("/api/affirmations", async (req, res) => {
  const { mood, stressLevel, language } = req.body;
  const userMood = mood || "neutral";
  const userStress = stressLevel || "moderado";
  const lang = language || "es";

  try {
    const prompt = `Actúa como un consejero de mindfulness y bienestar emocional.
El usuario se siente con un ánimo de tipo "${userMood}" y tiene un nivel de estrés o cansancio de tipo "${userStress}".
${getLanguageInstruction(lang)}

Genera una lista de 5 afirmaciones poderosas y un recordatorio de notificación de atención plena.
Devuelve el resultado en JSON con el formato:
{
  "theme": "El tema o enfoque energético de hoy (ej: Soltar el Control, Conexión y Paz, Fuerza Interior)",
  "affirmations": [
    "Afirmación 1 de alta frecuencia y escrita en primera persona del presente (ej. 'Respiro hondo y elijo liberar la tensión de mis hombros.')",
    "Afirmación 2",
    "Afirmación 3",
    "Afirmación 4",
    "Afirmación 5"
  ],
  "notificationText": "Un mensaje de notificación de mindfulness hermoso y corto (menos de 100 caracteres) para enviarle al usuario durante el día como pausa de conciencia."
}`;

    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            theme: { type: Type.STRING },
            affirmations: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            notificationText: { type: Type.STRING }
          },
          required: ["theme", "affirmations", "notificationText"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    res.json(result);
  } catch (err: any) {
    console.log(`[Offline Spiritual Mode] Affirmations fallback active (status: ${err?.status || "unavailable"}).`);
    const fallback = getProceduralAffirmations(userMood, userStress, lang);
    res.json(fallback);
  }
});



// 7. Interactive Mindfulness Articles Expansion
app.post("/api/articles/expand", async (req, res) => {
  const { title, language } = req.body;
  if (!title) {
    return res.status(400).json({ error: true, message: "Título del artículo es requerido." });
  }

  try {
    const prompt = `Actúa como un escritor experto en budismo, zen, bienestar mental y técnicas de reducción de estrés.
Escribe un artículo de blog extenso y bellamente estructurado (alrededor de 300-400 palabras) sobre el siguiente tema de mindfulness: "${title}".
El tono debe ser minimalista, elegante, acogedor y profundamente educativo.
${getLanguageInstruction(language)}

Devuelve la respuesta en formato JSON con la siguiente estructura:
{
  "title": "El título final estilizado del artículo",
  "intro": "Párrafo introductorio poético que ancla al lector en la importancia de este tema.",
  "sections": [
    {
      "heading": "Subtítulo de la Sección 1 (ej: El Arte de la Respiración Consciente)",
      "content": "Contenido detallado y reflexivo para esta sección (1 o 2 párrafos completos)."
    },
    {
      "heading": "Subtítulo de la Sección 2",
      "content": "Contenido detallado y reflexivo para esta sección (1 o 2 párrafos completos)."
    }
  ],
  "practice": "Una práctica diaria de 1 minuto para poner en marcha hoy mismo relacionada con este tema.",
  "quote": "Una cita budista o zen de inspiración (real o inspirada en la tradición)."
}`;

    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            intro: { type: Type.STRING },
            sections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  heading: { type: Type.STRING },
                  content: { type: Type.STRING }
                },
                required: ["heading", "content"]
              }
            },
            practice: { type: Type.STRING },
            quote: { type: Type.STRING }
          },
          required: ["title", "intro", "sections", "practice", "quote"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    res.json(result);
  } catch (err: any) {
    console.log(`[Offline Spiritual Mode] Article Expansion fallback active (status: ${err?.status || "unavailable"}).`);
    const fallback = getProceduralArticleExpansion(title, language);
    res.json(fallback);
  }
});

// 8. Daily Astrological Transits
app.post("/api/astrology", async (req, res) => {
  const { language } = req.body;
  const lang = language || "es";

  try {
    const prompt = `Actúa como un astrólogo profesional místico, erudito de la astrología humanista y psicológica.
Genera los tránsitos astrológicos y el clima cósmico actual del día.
El tono debe ser poético, místico, sabio y alentador.
${getLanguageInstruction(lang)}

Devuelve la respuesta en formato JSON con la siguiente estructura:
{
  "transitTitle": "Un título corto y místico para la configuración celeste de hoy (ej: Luna en Trígono con Neptuno)",
  "generalClimate": "Un párrafo descriptivo y poético sobre la vibración general de hoy y el estado de la bóveda celeste (alrededor de 60-80 palabras).",
  "transits": [
    {
      "aspect": "Nombre del aspecto planetario (ej: Sol en Sextil con Marte)",
      "influence": "Descripción mística e influencia en nuestra vida interior (1 o 2 frases).",
      "score": 4
    }
  ],
  "advice": "Un consejo astrológico profundo y práctico para guiar nuestra conciencia en el día de hoy.",
  "recommendedPractice": "Una pequeña práctica de mindfulness o ritual zen para realizar hoy sintonizado con esta energía."
}`;

    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            transitTitle: { type: Type.STRING },
            generalClimate: { type: Type.STRING },
            transits: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  aspect: { type: Type.STRING },
                  influence: { type: Type.STRING },
                  score: { type: Type.INTEGER }
                },
                required: ["aspect", "influence", "score"]
              }
            },
            advice: { type: Type.STRING },
            recommendedPractice: { type: Type.STRING }
          },
          required: ["transitTitle", "generalClimate", "transits", "advice", "recommendedPractice"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    res.json({
      ...result,
      date: new Date().toISOString().split("T")[0]
    });
  } catch (err: any) {
    console.log(`[Offline Spiritual Mode] Astrology fallback active (status: ${err?.status || "unavailable"}).`);
    const fallback = getProceduralAstrology(lang);
    res.json(fallback);
  }
});

// Zodiac Sign calculation and procedural generator helper functions
function getZodiacSign(dateStr: string): string {
  if (!dateStr) return "aries";
  const parts = dateStr.split("-");
  if (parts.length < 3) return "aries";
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(month) || isNaN(day)) return "aries";

  if ((month === 3 && day >= 21) || (month === 4 && day <= 19)) return "aries";
  if ((month === 4 && day >= 20) || (month === 5 && day <= 20)) return "taurus";
  if ((month === 5 && day >= 21) || (month === 6 && day <= 20)) return "gemini";
  if ((month === 6 && day >= 21) || (month === 7 && day <= 22)) return "cancer";
  if ((month === 7 && day >= 23) || (month === 8 && day <= 22)) return "leo";
  if ((month === 8 && day >= 23) || (month === 9 && day <= 22)) return "virgo";
  if ((month === 9 && day >= 23) || (month === 10 && day <= 22)) return "libra";
  if ((month === 10 && day >= 23) || (month === 11 && day <= 21)) return "scorpio";
  if ((month === 11 && day >= 22) || (month === 12 && day <= 21)) return "sagittarius";
  if ((month === 12 && day >= 22) || (month === 1 && day <= 19)) return "capricorn";
  if ((month === 1 && day >= 20) || (month === 2 && day <= 18)) return "aquarius";
  return "pisces";
}

function getProceduralZodiac(birthDate: string, language: string) {
  const sign = getZodiacSign(birthDate);
  const isEn = language === "en";
  const isPt = language === "pt";
  const isDe = language === "de";
  const isFr = language === "fr";
  const isZh = language === "zh";

  const signNames: any = {
    aries: { es: "Aries ♈", en: "Aries ♈", pt: "Áries ♈", de: "Widder ♈", fr: "Bélier ♈", zh: "白羊座 ♈" },
    taurus: { es: "Tauro ♉", en: "Taurus ♉", pt: "Touro ♉", de: "Stier ♉", fr: "Taureau ♉", zh: "金牛座 ♉" },
    gemini: { es: "Géminis ♊", en: "Gemini ♊", pt: "Gêmeos ♊", de: "Zwillinge ♊", fr: "Gémeaux ♊", zh: "双子座 ♊" },
    cancer: { es: "Cáncer ♋", en: "Cancer ♋", pt: "Câncer ♋", de: "Krebs ♋", fr: "Cancer ♋", zh: "巨蟹座 ♋" },
    leo: { es: "Leo ♌", en: "Leo ♌", pt: "Leão ♌", de: "Löwe ♌", fr: "Lion ♌", zh: "狮子座 ♌" },
    virgo: { es: "Virgo ♍", en: "Virgo ♍", pt: "Virgem ♍", de: "Jungfrau ♍", fr: "Vierge ♍", zh: "处女座 ♍" },
    libra: { es: "Libra ♎", en: "Libra ♎", pt: "Libra ♎", de: "Waage ♎", fr: "Balance ♎", zh: "天秤座 ♎" },
    scorpio: { es: "Escorpio ♏", en: "Scorpio ♏", pt: "Escorpião ♏", de: "Skorpion ♏", fr: "Scorpion ♏", zh: "天蝎座 ♏" },
    sagittarius: { es: "Sagitario ♐", en: "Sagittarius ♐", pt: "Sagitário ♐", de: "Schütze ♐", fr: "Sagittaire ♐", zh: "射手座 ♐" },
    capricorn: { es: "Capricornio ♑", en: "Capricorn ♑", pt: "Capricórnio ♑", de: "Steinbock ♑", fr: "Capricorne ♑", zh: "摩羯座 ♑" },
    aquarius: { es: "Acuario ♒", en: "Aquarius ♒", pt: "Aquário ♒", de: "Wassermann ♒", fr: "Verseau ♒", zh: "水瓶座 ♒" },
    pisces: { es: "Piscis ♓", en: "Pisces ♓", pt: "Peixes ♓", de: "Fische ♓", fr: "Poissons ♓", zh: "双鱼座 ♓" },
  };

  const elements: any = {
    aries: { es: "Fuego (Iniciación y Coraje)", en: "Fire (Initiation & Courage)", pt: "Fogo (Iniciação e Coragem)", de: "Feuer (Aufbruch & Mut)", fr: "Feu (Initiation & Courage)", zh: "火象（开启与勇气）" },
    taurus: { es: "Tierra (Estabilidad y Sensualidad)", en: "Earth (Stability & Sensuality)", pt: "Terra (Estabilidade e Sensualidade)", de: "Erde (Stabilität & Sinnlichkeit)", fr: "Terre (Stabilité & Ancrage)", zh: "土象（稳固与感知）" },
    gemini: { es: "Aire (Intelecto y Versatilidad)", en: "Air (Intellect & Versatility)", pt: "Ar (Intelecto e Versatilidade)", de: "Luft (Geist & Vielseitigkeit)", fr: "Air (Esprit & Curiosité)", zh: "风象（心智与灵动）" },
    cancer: { es: "Agua (Emoción y Nutrición)", en: "Water (Emotion & Nurture)", pt: "Água (Emoção e Nutrição)", de: "Wasser (Gefühl & Fürsorge)", fr: "Eau (Émotion & Intuition)", zh: "水象（情感与滋养）" },
    leo: { es: "Fuego (Brillo y Expresión)", en: "Fire (Radiance & Expression)", pt: "Fogo (Brilho e Expressão)", de: "Feuer (Strahlkraft & Ausdruck)", fr: "Feu (Rayonnement & Expression)", zh: "火象（光芒与创造）" },
    virgo: { es: "Tierra (Análisis y Purificación)", en: "Earth (Analysis & Purification)", pt: "Terra (Análise e Purificação)", de: "Erde (Klarheit & Heilung)", fr: "Terre (Discernement & Service)", zh: "土象（洞察与净化）" },
    libra: { es: "Aire (Armonía y Relación)", en: "Air (Harmony & Relationship)", pt: "Ar (Harmonia e Relação)", de: "Luft (Harmonie & Balance)", fr: "Air (Harmonie & Équilibre)", zh: "风象（和谐与联结）" },
    scorpio: { es: "Agua (Transmutación y Misterio)", en: "Water (Transmutation & Mystery)", pt: "Água (Transmutação e Mistério)", de: "Wasser (Wandlung & Tiefe)", fr: "Eau (Transmutation & Profondeur)", zh: "水象（蜕变与深邃）" },
    sagittarius: { es: "Fuego (Búsqueda y Filosofía)", en: "Fire (Search & Philosophy)", pt: "Fogo (Busca e Filosofia)", de: "Feuer (Weite & Weisheit)", fr: "Feu (Quête & Sagesse)", zh: "火象（求索与哲思）" },
    capricorn: { es: "Tierra (Estructura y Maestría)", en: "Earth (Structure & Mastery)", pt: "Terra (Estrutura e Maestria)", de: "Erde (Struktur & Meisterschaft)", fr: "Terre (Structure & Maîtrise)", zh: "土象（秩序与修持）" },
    aquarius: { es: "Aire (Visión y Revolución)", en: "Air (Vision & Revolution)", pt: "Ar (Visão e Revolução)", de: "Luft (Vision & Freiheit)", fr: "Air (Vision & Fraternité)", zh: "风象（远见与革新）" },
    pisces: { es: "Agua (Trascendencia y Disolución)", en: "Water (Transcendence & Dissolution)", pt: "Água (Trascendência e Dissolução)", de: "Wasser (Transzendenz & Mitgefühl)", fr: "Eau (Transcendance & Compassion)", zh: "水象（超脱与慈悲）" },
  };

  const rulingPlanets: any = {
    aries: { es: "Marte, el impulso de vida", en: "Mars, the life impulse", pt: "Marte, o impulso da vida" },
    taurus: { es: "Venus, la belleza de la forma", en: "Venus, the beauty of form", pt: "Vênus, a beleza da forma" },
    gemini: { es: "Mercurio, el puente mental", en: "Mercury, the mental bridge", pt: "Mercúrio, a ponte mental" },
    cancer: { es: "La Luna, el útero de la memoria", en: "The Moon, the womb of memory", pt: "A Lua, o útero da memória" },
    leo: { es: "El Sol, la chispa de la conciencia", en: "The Sun, the spark of consciousness", pt: "O Sol, a centelha da consciência" },
    virgo: { es: "Mercurio, la alquimia del detalle", en: "Mercury, the alchemy of detail", pt: "Mercúrio, la alquimia del detalle" },
    libra: { es: "Venus, el espejo del alma", en: "Venus, the mirror of the soul", pt: "Vênus, o espelho da alma" },
    scorpio: { es: "Plutón, el guardián del inframundo", en: "Pluto, the guardian of the underworld", pt: "Plutão, o guardião do submundo" },
    sagittarius: { es: "Júpiter, la flecha de la fe", en: "Jupiter, the arrow of faith", pt: "Júpiter, a flecha da fé" },
    capricorn: { es: "Saturno, el señor del tiempo", en: "Saturn, the lord of time", pt: "Saturno, o senhor do tempo" },
    aquarius: { es: "Urano, el rayo de la liberación", en: "Uranus, the lightning of liberation", pt: "Urano, o raio da libertação" },
    pisces: { es: "Neptuno, el océano cósmico", en: "Neptune, the cosmic ocean", pt: "Netuno, o oceano cósmico" },
  };

  const personalities: any = {
    aries: {
      es: "Posees un espíritu pionero ardiente, empujado por la fuerza vital que rompe la inercia del invierno espiritual. Eres la primera chispa, el guerrero que busca definir su identidad mediante la acción pura.",
      en: "You possess a burning pioneering spirit, driven by the vital force that breaks the inertia of the spiritual winter. You are the first spark, the warrior seeking to define their identity through pure action.",
      pt: "Você possui um espírito pioneiro ardente, impulsionado pela força vital que quebra a inércia do inverno espiritual. Você é a primeira centelha, o guerreiro que busca definir sua identidade através da ação pura."
    },
    taurus: {
      es: "Tu alma se sintoniza con el ritmo lento de la tierra primaveral, materializando las ideas en formas bellas, estables y duraderas. Encuentras la divinidad en la naturaleza, el silencio contemplativo y los goces de la existencia terrenal.",
      en: "Your soul tunes to the slow rhythm of the spring earth, materializing ideas into beautiful, stable, and lasting forms. You find divinity in nature, contemplative silence, and the joys of earthly existence.",
      pt: "Sua alma sintoniza com o ritmo lento da terra primaveral, materializando ideias em formas belas, estáveis e duradouras. Você encontra a divindade na natureza, no silêncio contemplativo e nos prazeres da existência terrena."
    },
    gemini: {
      es: "Eres un tejedor de vientos, el mensajero alado que conecta mundos mediante la palabra y la curiosidad infinita. Tu mente es un caleidoscopio sagrado sediento de capturar el reflejo de la verdad en todas sus infinitas facetas.",
      en: "You are a weaver of winds, the winged messenger connecting worlds through the word and infinite curiosity. Your mind is a sacred kaleidoscope thirsty to capture the reflection of truth in all its infinite facets.",
      pt: "Você é um tecedor de ventos, o mensageiro alado que conecta mundos através da palavra e da curiosidade infinita. Sua mente é um caleidoscópio sagrado sedento por capturar o reflexo da verdade em todas as suas infinitas facetas."
    },
    cancer: {
      es: "Tu refugio es el océano del sentimiento profundo, el protector de la memoria del alma y el nido sagrado donde se nutre la vida. Posees una intuición psíquica tan profunda como las mareas de la Luna rítmica.",
      en: "Your shelter is the ocean of deep feeling, the protector of the soul's memory and the sacred nest where life is nurtured. You possess a psychic intuition as deep as the tides of the rhythmic Moon.",
      pt: "Seu refúgio é o oceano do sentimento profundo, o protetor da memória da alma e o ninho sagrado onde a vida é nutrida. Você possui uma intuição psíquica tão profunda quanto as marés da Lua rítmica."
    },
    leo: {
      es: "Llevas en el corazón la hoguera de la soberanía interior y la luz creativa. Eres el Sol que busca expresarse sin máscaras, derramando generosidad, nobleza y calor espiritual a todo lo que te rodea.",
      en: "You carry in your heart the bonfire of inner sovereignty and creative light. You are the Sun seeking to express itself without masks, pouring generosity, nobility, and spiritual warmth on all around you.",
      pt: "Você carrega no coração a fogueira da soberania interior e a luz criativa. Você é o Sol que busca se expressar sem máscaras, derramando generosidade, nobreza e calor espiritual a tudo que o cerca."
    },
    virgo: {
      es: "Eres el purificador del templo, el devoto que busca el orden cósmico en los pequeños detalles. Tu mente analítica es un instrumento de sanación y servicio sagrado, capaz de clasificar el caos en patrones armónicos.",
      en: "You are the purifier of the temple, the devotee seeking cosmic order in the small details. Your analytical mind is an instrument of healing and sacred service, capable of sorting chaos into harmonic patterns.",
      pt: "Você é o purificador do templo, o devoto que busca a ordem cósmica nos pequenos detalhes. Sua mente analítica é um instrumento de cura e serviço sagrado, capaz de classificar o caos em padrões harmônicos."
    },
    libra: {
      es: "Tu sendero es la danza sagrada del equilibrio, la búsqueda de la belleza en las relaciones y la geometría oculta de la armonía cósmica. Eres el puente de paz que reconcilia las polaridades opuestas del ser.",
      en: "Your path is the sacred dance of balance, the search for beauty in relationships and the hidden geometry of cosmic harmony. You are the bridge of peace reconciling the opposite polarities of being.",
      pt: "Seu caminho é a dança sagrada do equilíbrio, a busca da beleza nos relacionamentos e a geometria oculta da harmonia cósmica. Você é a ponte de paz que reconcilia as polaridades opostas do ser."
    },
    scorpio: {
      es: "Habitas en los misterios de la transmutación y los abismos curativos. Tu alma no teme a la muerte ni al renacimiento, poseyendo una intensidad magnética capaz de sumergirse en la sombra para rescatar el oro del espíritu.",
      en: "You dwell in the mysteries of transmutation and healing abysses. Your soul fears neither death nor rebirth, possessing a magnetic intensity capable of diving into the shadow to rescue the gold of the spirit.",
      pt: "Você habita nos mistérios da transmutação e nos abismos curativos. Sua alma não teme a morte nem o renascimento, possuindo uma intensidade magnética capaz de mergulhar na sombra para resgatar o ouro do espírito."
    },
    sagittarius: {
      es: "Eres el buscador incansable de la verdad, el centauro cuya flecha apunta a los astros de la fe y el sentido trascendental. Tu espíritu es un viento expansivo que viaja más allá de las fronteras físicas y mentales.",
      en: "You are the tireless seeker of truth, the centaur whose arrow points to the stars of faith and transcendental meaning. Your spirit is an expansive wind traveling beyond physical and mental borders.",
      pt: "Você é o buscador incansável da verdade, o centauro cuja flecha aponta para as estrelas da fé e do sentido transcendental. Seu espírito é um vento expansivo que viaja além das fronteiras físicas e mentais."
    },
    capricorn: {
      es: "Construyes tu fortaleza en la roca firme del tiempo y la disciplina. Tu sendero es el ascenso perseverante de la montaña de la maestría interior, asumiendo la responsabilidad sagrada del orden y la estructura en el plano terrenal.",
      en: "You build your fortress on the solid rock of time and discipline. Your path is the persevering ascent of the mountain of inner mastery, assuming the sacred responsibility for order and structure in the earthly plane.",
      pt: "Você constrói sua fortaleza na rocha firme do tempo e da disciplina. Seu caminho é a subida perseverante da montanha da maestria interior, assumindo a responsabilidade sagrada da ordem e da estrutura no plano terreno."
    },
    aquarius: {
      es: "Eres el aguador cósmico, el visionario que derrama las aguas de la conciencia del futuro sobre la humanidad sedienta. Tu mente rompe dogmas y estructuras obsoletas para dar paso a la fraternidad universal y la revolución espiritual.",
      en: "You are the cosmic water bearer, the visionary pouring the waters of future consciousness upon thirsty humanity. Your mind breaks obsolete dogmas and structures to make way for universal brotherhood and spiritual revolution.",
      pt: "Você é o aguador cósmico, o visionário que derrama as águas da consciência do futuro sobre a humanidade sedenta. Sua mente quebra dogmas e estruturas obsoletas para dar lugar à fraternidade universal e à revolução espiritual."
    },
    pisces: {
      es: "Tu alma es el gran océano místico donde todos los ríos del zodiaco se disuelven y regresan a la unidad divina. Eres la compasión infinita, la sensibilidad psíquica pura que sueña los sueños del Creador y fluye sin barreras.",
      en: "Your soul is the great mystical ocean where all the rivers of the zodiac dissolve and return to divine unity. You are infinite compassion, pure psychic sensitivity dreaming the dreams of the Creator and flowing without barriers.",
      pt: "Sua alma é o grande oceano místico onde todos os rios do zodíaco se dissolvem e retornam à unidade divina. Você é a compaixão infinita, a sensibilidade psíquica pura que sonha os sonhos do Criador e flui sem barreiras."
    }
  };

  const strengths: any = {
    aries: {
      es: ["Iniciativa imparable", "Coraje audaz", "Pasión contagiosa", "Liderazgo natural"],
      en: ["Unstoppable initiative", "Bold courage", "Contagious passion", "Natural leadership"],
      pt: ["Iniciativa imparável", "Coragem audaz", "Paixão contagiosa", "Liderança natural"]
    },
    taurus: {
      es: ["Paciencia sabia", "Fidelidad inquebrantable", "Sentido estético", "Perseverancia firme"],
      en: ["Wise patience", "Unwavering fidelity", "Aesthetic sense", "Firm perseverance"],
      pt: ["Paciência sábia", "Fidelidade inabalável", "Sentido estético", "Perseverança firme"]
    },
    gemini: {
      es: ["Mente brillante", "Adaptabilidad veloz", "Elocuencia mágica", "Entusiasmo contagioso"],
      en: ["Brilliant mind", "Fast adaptability", "Magical eloquence", "Contagious enthusiasm"],
      pt: ["Mente brilhante", "Adaptabilidade veloz", "Eloquência mágica", "Entusiasmo contagioso"]
    },
    cancer: {
      es: ["Compasión infinita", "Memoria emocional", "Protección maternal", "Intuición mística"],
      en: ["Infinite compassion", "Emotional memory", "Maternal protection", "Mystical intuition"],
      pt: ["Compaixão infinita", "Memória emocional", "Proteção maternal", "Intuição mística"]
    },
    leo: {
      es: ["Magnetismo solar", "Nobleza de espíritu", "Generosidad dorada", "Poder creativo"],
      en: ["Solar magnetism", "Nobility of spirit", "Golden generosity", "Creative power"],
      pt: ["Magnetismo solar", "Nobreza de espírito", "Generosidade dourada", "Poder criativo"]
    },
    virgo: {
      es: ["Atención sagrada", "Discernimiento agudo", "Espíritu de servicio", "Sanación intuitiva"],
      en: ["Sacred attention", "Sharp discernment", "Service spirit", "Intuitive healing"],
      pt: ["Atenção sagrada", "Discernimento agudo", "Espírito de serviço", "Cura intuitiva"]
    },
    libra: {
      es: ["Sentido de justicia", "Diplomacia exquisita", "Gracia artística", "Armonía interior"],
      en: ["Sense of justice", "Exquisite diplomacy", "Artistic grace", "Inner harmony"],
      pt: ["Sentido de justiça", "Diplomacia requintada", "Graça artística", "Harmonia interior"]
    },
    scorpio: {
      es: ["Fuerza transformadora", "Lealtad profunda", "Enfoque implacable", "Alquimia emocional"],
      en: ["Transformative force", "Deep loyalty", "Relentless focus", "Emotional alchemy"],
      pt: ["Força transformadora", "Lealdade profunda", "Foco implacável", "Alquimia emocional"]
    },
    sagittarius: {
      es: ["Optimismo sagrado", "Sabiduría filosófica", "Generosidad vital", "Espíritu libre"],
      en: ["Sacred optimism", "Philosophical wisdom", "Vital generosity", "Free spirit"],
      pt: ["Otimismo sagrado", "Sabedoria filosófica", "Generosidade vital", "Espírito livre"]
    },
    capricorn: {
      es: ["Disciplina regia", "Responsabilidad sabia", "Perseverancia de montaña", "Integridad noble"],
      en: ["Regal discipline", "Wise responsibility", "Mountain perseverance", "Noble integrity"],
      pt: ["Disciplina régia", "Responsabilidade sábia", "Perseverança de montanha", "Integridade nobre"]
    },
    aquarius: {
      es: ["Visión humanitaria", "Originalidad pura", "Independencia mental", "Genio revolucionario"],
      en: ["Humanitarian vision", "Pure originality", "Mental independence", "Revolutionary genius"],
      pt: ["Visão humanitária", "Originalidade pura", "Independência mental", "Gênio revolucionário"]
    },
    pisces: {
      es: ["Empatía espiritual", "Imaginación mística", "Devoción pura", "Conexión cósmica"],
      en: ["Spiritual empathy", "Mystical imagination", "Pure devotion", "Cosmic connection"],
      pt: ["Empatia espiritual", "Imaginação mística", "Devoção pura", "Conexão cósmica"]
    }
  };

  const challenges: any = {
    aries: {
      es: ["Impaciencia impulsiva", "Tendencia a la irritación", "Dificultad para terminar tareas"],
      en: ["Impulsive impatience", "Tendency to irritation", "Difficulty finishing tasks"],
      pt: ["Impaciência impulsiva", "Tendência à irritação", "Dificuldade para terminar tarefas"]
    },
    taurus: {
      es: ["Apego posesivo", "Resistencia extrema al cambio", "Rigidez de opinión"],
      en: ["Possessive attachment", "Extreme resistance to change", "Rigidity of opinion"],
      pt: ["Apego possessivo", "Resistência extrema à mudança", "Rigidez de opinião"]
    },
    gemini: {
      es: ["Dispersión de energía", "Inconstancia mental", "Falta de profundidad inicial"],
      en: ["Energy dispersion", "Mental inconstancy", "Lack of initial depth"],
      pt: ["Dispersão de energia", "Inconstância mental", "Falta de profundidade inicial"]
    },
    cancer: {
      es: ["Fluctuaciones anímicas", "Hipersensibilidad herida", "Apego al pasado nostálgico"],
      en: ["Mood fluctuations", "Hurt hypersensitivity", "Attachment to nostalgic past"],
      pt: ["Flutuações anímicas", "Hipersensibilidade ferida", "Apego ao passado nostálgico"]
    },
    leo: {
      es: ["Orgullo excesivo", "Necesidad de aprobación constante", "Dificultad para ceder el centro"],
      en: ["Excessive pride", "Need for constant approval", "Difficulty yielding the center"],
      pt: ["Orgulho excessivo", "Necessidade de aprovação constante", "Dificuldade em ceder o centro"]
    },
    virgo: {
      es: ["Crítica perfeccionista", "Ansiedad mental por el control", "Preocupación hipocondríaca"],
      en: ["Perfectionist criticism", "Mental anxiety for control", "Hypochondriac worry"],
      pt: ["Crítica perfeccionista", "Ansiedade mental pelo controle", "Preocupação hipocondríaca"]
    },
    libra: {
      es: ["Indecisión paralizante", "Evitación temerosa del conflicto", "Dependencia de la mirada ajena"],
      en: ["Paralyzing indecision", "Fearful avoidance of conflict", "Dependence on others' gaze"],
      pt: ["Indecisão paralisante", "Evitação temorosa do conflito", "Dependência do olhar alheio"]
    },
    scorpio: {
      es: ["Celos posesivos", "Rencor acumulado difícil de soltar", "Tendencia a los extremos dramáticos"],
      en: ["Possessive jealousy", "Accumulated resentment hard to release", "Tendency to dramatic extremes"],
      pt: ["Ciúmes possessivos", "Rancor acumulado difícil de soltar", "Tendência aos extremos dramáticos"]
    },
    sagittarius: {
      es: ["Exceso de optimismo ciego", "Dogmatismo de opinión", "Evasión de los límites cotidianos"],
      en: ["Blind over-optimism", "Dogmatism of opinion", "Evasion of everyday limits"],
      pt: ["Excesso de otimismo cego", "Dogmatismo de opinião", "Evasão dos limites cotidianos"]
    },
    capricorn: {
      es: ["Rigidez fría", "Pesimismo defensivo", "Excesiva autoexigencia implacable"],
      en: ["Cold rigidity", "Defensive pessimism", "Excessive relentless self-demand"],
      pt: ["Rigidez fria", "Pessimismo defensivo", "Excessiva autoexigência implacável"]
    },
    aquarius: {
      es: ["Distanciamiento emocional frío", "Rebeldía caprichosa", "Dificultad para la intimidad tierna"],
      en: ["Cold emotional detachment", "Capricious rebelliousness", "Difficulty with tender intimacy"],
      pt: ["Distanciamento emocional frio", "Rebeldia caprichosa", "Dificuldade para a intimidade terna"]
    },
    pisces: {
      es: ["Evasión de la realidad cruda", "Sacrificio de mártir", "Dispersión de límites personales"],
      en: ["Escape from harsh reality", "Martyr sacrifice", "Dispersion of personal boundaries"],
      pt: ["Evasão da realidade crua", "Sacrifício de mártir", "Dispersão de limites pessoais"]
    }
  };

  const adviceList: any = {
    aries: {
      es: "Aprende el arte de la espera sagrada. El fuego concentrado calienta y transmuta, mientras que el fuego desbocado solo consume.",
      en: "Learn the art of sacred waiting. Concentrated fire warms and transmutes, while runaway fire only consumes.",
      pt: "Aprenda a arte da espera sagrada. O fogo concentrado aquece e transmuta, enquanto o fogo descontrolado apenas consome."
    },
    taurus: {
      es: "La verdadera estabilidad reside en fluir con el río de la impermanencia. Suelta los lazos invisibles de la posesión.",
      en: "True stability lies in flowing with the river of impermanence. Release the invisible bonds of possession.",
      pt: "A verdadeira estabilidade reside em fluir com o rio da impermanência. Solte os laços invisíveis da posse."
    },
    gemini: {
      es: "Ancla tu vuelo mental en el silencio del centro del pecho. Busca la verdad que no se puede decir con palabras, sino con presencia.",
      en: "Anchor your mental flight in the silence of the center of your chest. Seek the truth that cannot be said with words, but with presence.",
      pt: "Ancore seu voo mental no silêncio do centro do peito. Busque a verdade que não se pode dizer com palavras, mas com presença."
    },
    cancer: {
      es: "Tu hogar más seguro es tu propia presencia consciente. Aprende a maternalizar tus propias sombras sin miedo.",
      en: "Your safest home is your own conscious presence. Learn to mother your own shadows without fear.",
      pt: "Seu lar mais seguro é sua própria presença consciente. Aprenda a maternalizar suas próprias sombras sem medo."
    },
    leo: {
      es: "Tu verdadera realeza no necesita coronas ni aplausos del mundo exterior. Brilla por el puro gozo del servicio y el amor desinteresado.",
      en: "Your true royalty needs no crowns or applause from the outer world. Shine for the pure joy of service and selfless love.",
      pt: "Sua verdadeira realeza não precisa de coroas ou aplausos do mundo exterior. Brilhe pelo puro prazer do serviço e do amor desinteressado."
    },
    virgo: {
      es: "Confía en la sabiduría perfecta del caos natural. No todo necesita ser arreglado; la existencia ya es divinamente perfecta.",
      en: "Trust in the perfect wisdom of natural chaos. Not everything needs to be fixed; existence is already divinely perfect.",
      pt: "Confie na sabedoria perfeita do caos natural. Nem tudo precisa ser consertado; a existência já é divinamente perfeita."
    },
    libra: {
      es: "Decidir es un acto de amor y soberanía interior. No temas perturbar la paz exterior para salvaguardar tu verdad interna.",
      en: "Deciding is an act of love and inner sovereignty. Do not fear disturbing outer peace to safeguard your inner truth.",
      pt: "Decidir é um ato de amor e soberania interior. Não tema perturbar a paz exterior para salvaguardar sua verdade interna."
    },
    scorpio: {
      es: "Abre tus compuertas de agua profunda y permite que el perdón limpie tus canales. Quien perdona recupera el poder de su energía sagrada.",
      en: "Open your deep water floodgates and allow forgiveness to cleanse your channels. He who forgives reclaims the power of their sacred energy.",
      pt: "Abra suas comportas de água profunda e permita que o perdão limpe seus canais. Quem perdoa recupera o poder de sua energia sagrada."
    },
    sagittarius: {
      es: "La mayor aventura mística está aquí y ahora, en la respiración presente. Los límites terrenales son los peldaños de tu templo.",
      en: "The greatest mystical adventure is here and now, in the present breath. Earthly limits are the steps of your temple.",
      pt: "A maior aventura mística está aqui e agora, na respiração presente. Os limites terrenos são os degraus do seu templo."
    },
    capricorn: {
      es: "Suelta la pesada carga de sostener el mundo. Permítete ser vulnerable y humilde; el agua blanda moldea la roca más dura.",
      en: "Release the heavy burden of holding up the world. Allow yourself to be vulnerable and humble; soft water molds the hardest rock.",
      pt: "Solte o pesado fardo de sustentar o mundo. Permita-se ser vulnerável e humilde; a água macia molda a rocha mais dura."
    },
    aquarius: {
      es: "La mayor revolución comienza abriendo tu corazón a la intimidad profunda de un solo ser, en lugar de diluirte en el colectivo impersonal.",
      en: "The greatest revolution begins by opening your heart to the deep intimacy of a single being, rather than diluting yourself in the impersonal collective.",
      pt: "A maior revolução começa abrindo seu coração para a intimidade profunda de um único ser, em vez de diluir-se no coletivo impessoal."
    },
    pisces: {
      es: "Dibuja fronteras de amor para proteger tu sensibilidad sagrada. Eres un canal divino; aprende a vaciar tu copa para no abrumarte.",
      en: "Draw boundaries of love to protect your sacred sensitivity. You are a divine channel; learn to empty your cup to avoid getting overwhelmed.",
      pt: "Desenhe fronteiras de amor para proteger sua sensibilidade sagrada. Você é um canal divino; aprenda a esvaziar sua taça para não se sobrecarregar."
    }
  };

  const l = isEn ? "en" : isPt ? "pt" : isDe ? "de" : isFr ? "fr" : isZh ? "zh" : "es";

  const deExtras: Record<string, { planet: string; personality: string; strengths: string[]; challenges: string[]; advice: string }> = {
    aries: { planet: "Mars, der Funke des Lebens", personality: "Du trägst einen mutigen Pioniergeist in dir, der Neues wagt und Klarheit durch entschlossenes Handeln sucht.", strengths: ["Starke Initiative", "Mutiges Herz", "Natürliche Führung"], challenges: ["Ungeduld", "Rasche Reizbarkeit"], advice: "Verbinde dein inneres Feuer mit ruhigem Atem, bevor du handelst." },
    taurus: { planet: "Venus, die Schönheit der Form", personality: "Deine Seele schwingt im ruhigen Rhythmus der Erde und findet Frieden in Beständigkeit, Natur und Achtsamkeit.", strengths: ["Geduld", "Verlässlichkeit", "Sinn für Schönheit"], challenges: ["Festhalten", "Starrsinn"], advice: "Vertraue dem Wandel und öffne die Hände für das Neue." },
    gemini: { planet: "Merkur, die Brücke des Geistes", personality: "Ein wacher, neugieriger Geist verbindet Welten durch Sprache, Leichtigkeit und vielseitiges Denken.", strengths: ["Geistige Beweglichkeit", "Ausdruckskraft", "Wissensdurst"], challenges: ["Zerstreuung", "Innere Unruhe"], advice: "Ankere deinen schnellen Geist regelmäßig in fünf Minuten Stille." },
    cancer: { planet: "Der Mond, Hüter der Erinnerung", personality: "Tiefe Empathie und feine Intuition machen dein Herz zu einem schützenden Raum für dich und andere.", strengths: ["Mitgefühl", "Tiefe Intuition", "Fürsorge"], challenges: ["Stimmungsschwankungen", "Überempfindlichkeit"], advice: "Nähre zuerst dein eigenes Herz, bevor du für andere sorgst." },
    leo: { planet: "Die Sonne, Strahlkraft des Bewusstseins", personality: "Ein warmes, großzügiges Herz sucht ehrlichen Ausdruck, Kreativität und innere Würde.", strengths: ["Herzlichkeit", "Kreativität", "Großmut"], challenges: ["Stolz", "Wunsch nach Bestätigung"], advice: "Strahle aus stiller innerer Freude, unabhängig vom äußeren Beifall." },
    virgo: { planet: "Merkur, Alchemie des Details", personality: "Dein scharfer Geist erkennt feine Zusammenhänge und verwandelt Unruhe durch Achtsamkeit in Ordnung.", strengths: ["Klarheit", "Hilfsbereitschaft", "Feinsinn"], challenges: ["Perfektionismus", "Sorgenkreisen"], advice: "Erlaube dem Leben, unvollkommen und dennoch heil zu sein." },
    libra: { planet: "Venus, Spiegel der Harmonie", personality: "Dein Weg ist das Gleichgewicht zwischen Innen und Außen, geprägt von Sinn für Gerechtigkeit und Schönheit.", strengths: ["Diplomatie", "Gerechtigkeitssinn", "Anmut"], challenges: ["Unentschlossenheit", "Konfliktscheu"], advice: "Triff Entscheidungen aus deiner eigenen Mitte heraus." },
    scorpio: { planet: "Pluto, Hüter der Wandlung", personality: "Du scheust keine Tiefe und besitzt die Kraft, Krisen in innere Klarheit und Erneuerung zu verwandeln.", strengths: ["Tiefgang", "Loyalität", "Transformationskraft"], challenges: ["Misstrauen", "Festhalten an Schmerz"], advice: "Lasse durch Vergebung alte Lasten los und gewinne neue Freiheit." },
    sagittarius: { planet: "Jupiter, Pfeil der Erkenntnis", personality: "Ein weiter, suchender Geist strebt nach Sinn, Wahrheit und innerer Freiheit.", strengths: ["Optimismus", "Weitsicht", "Freiheitsliebe"], challenges: ["Ungeduld", "Übertreibung"], advice: "Entdecke das große Abenteuer direkt in diesem gegenwärtigen Atemzug." },
    capricorn: { planet: "Saturn, Meister der Zeit", personality: "Mit Ausdauer und ruhiger Disziplin baust du Schritt für Schritt tragfähige Fundamente.", strengths: ["Verantwortung", "Ausdauer", "Integrität"], challenges: ["Härte gegen sich selbst", "Pessimismus"], advice: "Erlaube dir auch Weichheit und Ruhe abseits aller Pflichten." },
    aquarius: { planet: "Uranus, Funke der Befreiung", personality: "Ein freier, visionärer Geist denkt über gewohnte Grenzen hinaus und sucht echte Verbundenheit.", strengths: ["Originalität", "Weitblick", "Unabhängigkeit"], challenges: ["Emotionale Distanz", "Trotz"], advice: "Verbinde deine großen Ideen mit warmer Nähe zu den Menschen um dich." },
    pisces: { planet: "Neptun, Ozean des Mitgefühls", personality: "Deine feinfühlige Seele nimmt Stimmungen tief wahr und findet in Stille, Kunst und Mitgefühl ihre Kraft.", strengths: ["Empathie", "Fantasie", "Spirituelle Tiefe"], challenges: ["Realitätsflucht", "Grenzenlosigkeit"], advice: "Schütze deine Sensibilität durch liebevolle Grenzen und Erdung." },
  };
  const frExtras: Record<string, { planet: string; personality: string; strengths: string[]; challenges: string[]; advice: string }> = {
    aries: { planet: "Mars, l'élan de vie", personality: "Vous portez un esprit pionnier ardent, animé par le courage d'ouvrir de nouveaux chemins avec authenticité.", strengths: ["Initiative audacieuse", "Courage sincère", "Élan naturel"], challenges: ["Impatience", "Impulsivité"], advice: "Alliez votre feu intérieur à une respiration calme avant d'agir." },
    taurus: { planet: "Vénus, beauté de la forme", personality: "Votre âme s'accorde au rythme paisible de la terre, trouvant sa force dans la constance, la nature et la présence.", strengths: ["Patience sage", "Fidélité", "Sens esthétique"], challenges: ["Attachement", "Résistance au changement"], advice: "Accueillez l'impermanence avec douceur et lâchez les prises inutiles." },
    gemini: { planet: "Mercure, pont de l'esprit", personality: "Esprit vif et curieux, vous reliez les idées et les cœurs par la parole et une soif infinie de comprendre.", strengths: ["Vivacité d'esprit", "Adaptabilité", "Éloquence"], challenges: ["Dispersion", "Agitation mentale"], advice: "Ancrez votre esprit dans le silence du cœur quelques minutes par jour." },
    cancer: { planet: "La Lune, mémoire de l'âme", personality: "Votre refuge est l'océan du ressenti profond, porté par une intuition fine et une grande bienveillance protectrice.", strengths: ["Compassion", "Intuition profonde", "Écoute bienveillante"], challenges: ["Hypersensibilité", "Nostalgie"], advice: "Prenez soin de votre propre paix intérieure avec autant de tendresse que pour autrui." },
    leo: { planet: "Le Soleil, clarté de conscience", personality: "Vous portez une flamme généreuse et créative, appelée à rayonner avec noblesse et authenticité.", strengths: ["Générosité", "Chaleur créative", "Noblesse de cœur"], challenges: ["Orgueil", "Besoin de reconnaissance"], advice: "Rayonnez pour la joie simple d'offrir et de servir, sans attendre d'applaudissements." },
    virgo: { planet: "Mercure, alchimie du détail", personality: "Votre regard attentif discerne l'ordre caché dans les petites choses et transforme le chaos en soin concret.", strengths: ["Discernement", "Sens du service", "Attention juste"], challenges: ["Perfectionnisme", "Anxiété de contrôle"], advice: "Faites confiance à la perfection imparfaite de la vie telle qu'elle est." },
    libra: { planet: "Vénus, miroir d'harmonie", personality: "Votre chemin est une danse d'équilibre à la recherche de la paix, de la beauté et de la justesse relationnelle.", strengths: ["Diplomatie", "Sens de la justice", "Grâce intérieure"], challenges: ["Indécision", "Peur du conflit"], advice: "Décider avec douceur est un acte de respect envers votre vérité intérieure." },
    scorpio: { planet: "Pluton, gardien de la mue", personality: "Vous n'avez pas peur des profondeurs : votre force transforme chaque épreuve en renaissance lucide.", strengths: ["Force de transformation", "Loyauté", "Lucidité"], challenges: ["Rancune", "Contrôle émotionnel"], advice: "Laissez le pardon nettoyer vos eaux intérieures pour retrouver votre pleine liberté." },
    sagittarius: { planet: "Jupiter, flèche de la quête", personality: "Chercheur infatigable de sens et d'horizons, votre esprit s'épanouit dans la foi, l'étude et la liberté.", strengths: ["Optimisme", "Sagesse philosophique", "Esprit libre"], challenges: ["Dispersion", "Impatience"], advice: "La plus grande aventure spirituelle commence ici même, dans le souffle présent." },
    capricorn: { planet: "Saturne, maître du temps", personality: "Vous bâtissez avec persévérance et droiture, gravissant pas à pas la montagne de la maîtrise intérieure.", strengths: ["Discipline sereine", "Responsabilité", "Intégrité"], challenges: ["Rigueur excessive", "Auto-exigence"], advice: "Autorisez-vous la douceur et le repos : l'eau souple polit la roche la plus dure." },
    aquarius: { planet: "Uranus, souffle d'éveil", personality: "Visionnaire et indépendant(e), vous aspirez à renouveler les idées et à tisser une fraternité sincère.", strengths: ["Originalité", "Vision humaniste", "Indépendance d'esprit"], challenges: ["Détachement froid", "Rébellion"], advice: "Ouvrez votre cœur à la tendresse du lien proche autant qu'aux grands idéaux." },
    pisces: { planet: "Neptune, océan d'unité", personality: "Âme sensible et contemplative, vous percevez les courants subtils avec une compassion infinie.", strengths: ["Empathie profonde", "Imagination mystique", "Dévotion"], challenges: ["Fuite du réel", "Oubli de soi"], advice: "Posez des limites douces pour préserver votre sensibilité sacrée." },
  };
  const zhExtras: Record<string, { planet: string; personality: string; strengths: string[]; challenges: string[]; advice: string }> = {
    aries: { planet: "火星（生命原动力）", personality: "你拥有炽热的开创精神，如破晓的第一缕微光，渴望通过真诚而果断的行动展现自我。", strengths: ["果敢行动力", "赤诚勇气", "自然领导力"], challenges: ["容易急躁", "冲动情绪"], advice: "学习神圣的等待，在行动前先让呼吸沉淀片刻。" },
    taurus: { planet: "金星（形式之美）", personality: "你的灵魂与大地沉稳的节律共振，在自然、静谧与踏实创造中寻得深沉的安宁。", strengths: ["沉稳耐心", "忠诚可靠", "审美感知"], challenges: ["执念不放", "抗拒改变"], advice: "真正的稳定来自顺应无常的流动，温和地松开过度紧握的双手。" },
    gemini: { planet: "水星（心智桥梁）", personality: "你是敏锐的讯息传递者，以语言和无尽的好奇心连接不同世界，渴望看见真理的多重面向。", strengths: ["思维敏捷", "适应力强", "善于表达"], challenges: ["精力分散", "思虑过多"], advice: "将飞翔的思绪锚定在胸口的宁静之中，在言语之外感受临在。" },
    cancer: { planet: "月亮（灵魂记忆）", personality: "你栖居于深邃的情感海洋之中，拥有如潮汐般细腻的直觉与守护他人的温柔力量。", strengths: ["深厚共情", "灵性直觉", "温暖守护"], challenges: ["情绪起伏", "过度敏感"], advice: "先用慈悲滋养自己的心灵家园，再向外界分享温柔。" },
    leo: { planet: "太阳（觉知之光）", personality: "你心中燃着创造与尊严的火焰，渴望坦荡表达真我，将温暖与慷慨带给周围的人。", strengths: ["阳光魅力", "慷慨赤诚", "创造力量"], challenges: ["过度骄傲", "渴望认可"], advice: "真正的高贵无需外在掌声，只需因纯粹的爱与奉献而发光。" },
    virgo: { planet: "水星（细节炼金）", personality: "你以清明的洞察力在细微处寻找秩序与疗愈之道，能将纷乱梳理为和谐的节奏。", strengths: ["细致觉察", "清明分辨", "服务精神"], challenges: ["苛求完美", "控制焦虑"], advice: "信任生命天然的完整，不必事事修正，接纳当下的本来面目。" },
    libra: { planet: "金星（和谐之镜）", personality: "你的人生如同一场追求平衡与美感的优雅之舞，渴望在关系与内心中搭建和平之桥。", strengths: ["公正视野", "外交智慧", "艺术优雅"], challenges: ["犹豫不决", "回避冲突"], advice: "果断抉择是一种自爱，不必为了迎合他人而委屈内在真实。" },
    scorpio: { planet: "冥王星（蜕变守望者）", personality: "你不畏惧幽微与深渊，拥有在历练中蜕变重生的强大定力与洞察本质的深度。", strengths: ["蜕变魄力", "深沉忠诚", "高度专注"], challenges: ["执着心结", "防备猜疑"], advice: "让宽恕如清泉般流过心田，放下沉重执念，重获轻盈自由。" },
    sagittarius: { planet: "木星（真理之箭）", personality: "你是永不停歇的真理求索者，向往辽阔远方、哲思智慧与心灵的自在飞翔。", strengths: ["豁达乐观", "哲学远见", "自由精神"], challenges: ["盲目冒进", "忽略当下细节"], advice: "最宏大的灵性冒险就在此时此地的呼吸里，踏实走好眼前每一步。" },
    capricorn: { planet: "土星（时间大师）", personality: "你以坚毅与自律在时间的基石上稳步攀登，承担责任并构建长久稳固的成就。", strengths: ["沉稳自律", "责任担当", "坚韧不拔"], challenges: ["自我苛责", "过度紧绷"], advice: "允许自己偶尔柔软与歇息，柔水亦能温润坚石。" },
    aquarius: { planet: "天王星（觉醒之光）", personality: "你是目光远大的革新者，敢于打破陈旧框限，追求心灵自由与超越小我的博爱。", strengths: ["独特视野", "人道关怀", "独立思考"], challenges: ["情感疏离", "刻意反叛"], advice: "在拥抱宏大理想的同时，也向身边具体的人敞开温柔的心门。" },
    pisces: { planet: "海王星（宇宙之海）", personality: "你的灵魂如浩瀚海洋般慈悲而富有灵性，能敏锐感知无形之美，与万物温柔相连。", strengths: ["无私同理", "艺术灵感", "灵性联结"], challenges: ["逃避现实", "边界模糊"], advice: "建立温柔而清晰的心理边界，呵护自己珍贵的灵性敏感度。" },
  };

  if (l === "de" && deExtras[sign]) {
    const d = deExtras[sign];
    return {
      sign,
      signName: signNames[sign]?.de || sign,
      element: elements[sign]?.de || "",
      rulingPlanet: d.planet,
      personality: d.personality,
      strengths: d.strengths,
      challenges: d.challenges,
      advice: d.advice,
      isFallback: true
    };
  }
  if (l === "fr" && frExtras[sign]) {
    const f = frExtras[sign];
    return {
      sign,
      signName: signNames[sign]?.fr || sign,
      element: elements[sign]?.fr || "",
      rulingPlanet: f.planet,
      personality: f.personality,
      strengths: f.strengths,
      challenges: f.challenges,
      advice: f.advice,
      isFallback: true
    };
  }
  if (l === "zh" && zhExtras[sign]) {
    const z = zhExtras[sign];
    return {
      sign,
      signName: signNames[sign]?.zh || sign,
      element: elements[sign]?.zh || "",
      rulingPlanet: z.planet,
      personality: z.personality,
      strengths: z.strengths,
      challenges: z.challenges,
      advice: z.advice,
      isFallback: true
    };
  }

  return {
    sign: sign,
    signName: signNames[sign]?.[l] || signNames[sign]?.es || sign,
    element: elements[sign]?.[l] || elements[sign]?.es || "",
    rulingPlanet: rulingPlanets[sign]?.[l] || rulingPlanets[sign]?.es || "",
    personality: personalities[sign]?.[l] || personalities[sign]?.es || "",
    strengths: strengths[sign]?.[l] || strengths[sign]?.es || [],
    challenges: challenges[sign]?.[l] || challenges[sign]?.es || [],
    advice: adviceList[sign]?.[l] || adviceList[sign]?.es || "",
    isFallback: true
  };
}

// 9. Zodiac Profile Generator API
app.post("/api/zodiac-profile", async (req, res) => {
  const { birthDate, language } = req.body;
  const lang = language || "es";
  const sign = getZodiacSign(birthDate);

  try {
    const prompt = `Actúa como un astrólogo profesional místico, erudito de la astrología humanista y psicológica.
Genera el perfil zodiacal detallado para alguien nacido el ${birthDate}, cuyo signo solar es ${sign}.
El tono debe ser poético, místico, sabio, sumamente alentador y espiritual, evitando clichés y profundizando en el viaje evolutivo del alma.
${getLanguageInstruction(lang)}

Devuelve la respuesta en formato JSON con la siguiente estructura:
{
  "signName": "Nombre místico del signo con su emoji correspondiente (ej: Cáncer ♋)",
  "element": "El elemento de la naturaleza y su energía vibracional oculta (ej: Agua (Emoción y Nutrición))",
  "rulingPlanet": "El planeta regente y la esencia mística de su fuerza (ej: La Luna, el útero de la memoria)",
  "personality": "Un párrafo extenso, místico, poético y profundo sobre el carácter sagrado, el temperamento y la misión evolutiva de este signo solar (aproximadamente 100-130 palabras).",
  "strengths": [
    "Un poder del alma o fortaleza expresada con misticismo y poesía",
    "Un segundo poder del alma místico y evocador"
  ],
  "challenges": [
    "Un desafío espiritual o sombra evolutiva a transmutar",
    "Un segundo desafío espiritual o sombra evolutiva"
  ],
  "advice": "Un consejo místico del astrólogo enfocado en cómo armonizar la energía de este signo mediante la meditación y la atención plena (mindfulness)."
}`;

    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            signName: { type: Type.STRING },
            element: { type: Type.STRING },
            rulingPlanet: { type: Type.STRING },
            personality: { type: Type.STRING },
            strengths: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            challenges: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            advice: { type: Type.STRING }
          },
          required: ["signName", "element", "rulingPlanet", "personality", "strengths", "challenges", "advice"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    res.json({
      ...result,
      sign
    });
  } catch (err: any) {
    console.log(`[Offline Spiritual Mode] Zodiac fallback active (status: ${err?.status || "unavailable"}).`);
    const fallback = getProceduralZodiac(birthDate, lang);
    res.json(fallback);
  }
});

// Visits persistence and counter logic
const VISITS_FILE = path.join(process.cwd(), "visits.json");

function getVisits(): number {
  try {
    if (fs.existsSync(VISITS_FILE)) {
      const data = fs.readFileSync(VISITS_FILE, "utf-8");
      const parsed = JSON.parse(data);
      if (typeof parsed.count === "number") {
        return parsed.count;
      }
    }
  } catch (e) {
    console.error("Error reading visits file, using default:", e);
  }
  return 0; // Default initial visits count
}

function saveVisits(count: number) {
  try {
    fs.writeFileSync(VISITS_FILE, JSON.stringify({ count }), "utf-8");
  } catch (e) {
    console.error("Error writing visits file:", e);
  }
}


const ANGELS_LIST = [
  { name: "Arcángel Miguel", key: "michael", color: "#3b82f6", crystal: "Lapislázuli", virtue: "Protección y Fuerza", title: "Defensor de la Luz y de tu Poder Personal" },
  { name: "Arcángel Gabriel", key: "gabriel", color: "#e2e8f0", crystal: "Cuarzo Hialino", virtue: "Comunicación y Creatividad", title: "Mensajero de Nuevos Comienzos y Revelaciones" },
  { name: "Arcángel Rafael", key: "raphael", color: "#10b981", crystal: "Aventurina Verde", virtue: "Sanación y Armonía", title: "Médico del Alma y Guía en el Camino" },
  { name: "Arcángel Uriel", key: "uriel", color: "#f59e0b", crystal: "Ojo de Tigre", virtue: "Sabiduría y Paz", title: "Luz de la Sabiduría Divina y Abundancia de Ideas" },
  { name: "Arcángel Chamuel", key: "chamuel", color: "#ec4899", crystal: "Cuarzo Rosa", virtue: "Amor Incondicional", title: "Faro del Amor Divino y Sanador del Corazón" },
  { name: "Arcángel Jofiel", key: "jophiel", color: "#eab308", crystal: "Citrino", virtue: "Belleza e Inspiración", title: "Iluminador de Mentes y Despertador de la Belleza Interior" },
  { name: "Arcángel Zadquiel", key: "zadkiel", color: "#a855f7", crystal: "Amatista", virtue: "Transmutación y Perdón", title: "Guardián de la Llama Violeta y de la Libertad Espiritual" },
  { name: "Ángel de la Armonía", key: "harmony", color: "#14b8a6", crystal: "Aguamarina", virtue: "Paz Mental", title: "Traedor de Calma en Tiempos de Tempestad" },
  { name: "Ángel de la Abundancia", key: "abundance", color: "#eab308", crystal: "Pirita", virtue: "Prosperidad", title: "Canal de Flujo Infinito de Bendiciones de la Tierra" },
  { name: "Ángel de la Gratitud", key: "gratitude", color: "#f43f5e", crystal: "Turmalina Rosa", virtue: "Alineación del Corazón", title: "Despertador del Gozo Sagrado y del Aprecio Diario" }
];

function getProceduralAngelAdvice(angel: any, question: string, language: string) {
  const isEn = language === "en";
  const isPt = language === "pt";
  const isDe = language === "de";
  const isFr = language === "fr";
  const isZh = language === "zh";

  let message = "";
  let affirmation = "";
  let practicalAction = "";

  if (angel.key === "michael") {
    message = isEn 
      ? "Archangel Michael stands by you, offering a shield of deep blue light. He reminds you that you possess the courage and strength to overcome any challenge currently on your mind. Fear is merely an illusion of separation."
      : isPt
      ? "O Arcanjo Miguel está ao seu lado, oferecendo um escudo de luz azul profunda. Ele lembra que você possui a coragem e a força para superar qualquer desafio em sua mente. O medo é apenas uma ilusão."
      : isDe
      ? "Erzengel Michael steht dir bei und umhüllt dich mit einem Schild aus tiefblauem Licht. Er erinnert dich daran, dass du den Mut und die innere Kraft besitzt, jede Sorge zu überwinden."
      : isFr
      ? "L'Archange Michel veille près de vous et déploie un bouclier de lumière bleu profond. Il vous rappelle que vous possédez le courage et la force intérieure pour traverser toute épreuve avec sérénité."
      : isZh
      ? "大天使米迦勒守护在您身旁，为您展开一道深邃蓝光的护盾。他温柔提醒您：您内在早已具足面对一切挑战的勇气与力量，恐惧只是暂时的幻象。"
      : "El Arcángel Miguel está a tu lado, ofreciéndote un escudo de luz azul profunda. Te recuerda que posees el coraje y la fuerza para superar cualquier desafío en tu mente. El miedo es solo una ilusión de separación; recupera hoy tu poder personal.";
    affirmation = isEn
      ? "I am protected, strong, and walking in my ultimate truth."
      : isPt
      ? "Estou protegido, sou forte e sigo na minha verdade suprema."
      : isDe
      ? "Ich bin beschützt, stark und gehe in meiner inneren Wahrheit."
      : isFr
      ? "Je suis protégé(e), fort(e) et j'avance dans ma vérité intérieure."
      : isZh
      ? "我被温柔守护着，内心坚定而有力，行走在真实之光中。"
      : "Estoy protegido, fuerte y camino en la verdad de mi alma.";
    practicalAction = isEn
      ? "Inhale deeply and visualize a circle of electric blue light guarding your energy."
      : isPt
      ? "Respire fundo e visualize um círculo de luz azul elétrica protegendo sua energia."
      : isDe
      ? "Atme tief ein und stelle dir einen schützenden Kreis aus klarem blauem Licht um dich herum vor."
      : isFr
      ? "Inspirez profondément et visualisez un cercle de lumière bleu saphir protégeant votre espace."
      : isZh
      ? "深吸一口气，观想一圈清澈明亮的蓝色光芒环绕并守护着您的能量场。"
      : "Inhala profundamente y visualiza un círculo de luz azul eléctrica protegiendo tu energía.";
  } else if (angel.key === "raphael") {
    message = isEn
      ? "Archangel Raphael pours green emerald light over your body and mind, nurturing your physical and emotional wellbeing. Allow yourself to rest and release any emotional burdens."
      : isPt
      ? "O Arcanjo Rafael derrama luz verde esmeralda sobre seu corpo e mente, nutrindo seu bem-estar físico e emocional. Permita-se descansar e liberar fardos."
      : isDe
      ? "Erzengel Raphael gießt smaragdgrünes Heilungslicht über deinen Körper und Geist. Erlaube dir Ruhe und lasse alte emotionale Lasten los."
      : isFr
      ? "L'Archange Raphaël répand une lumière vert émeraude apaisante sur votre corps et votre esprit. Autorisez-vous à vous reposer et à déposer vos fardeaux émotionnels."
      : isZh
      ? "大天使拉斐尔将翡翠般的疗愈绿光洒向您的身心，温柔滋养您的健康与情绪。请允许自己休息，放下不再需要背负的心结。"
      : "El Arcángel Rafael vierte luz verde esmeralda sobre tu cuerpo y mente, nutriendo tu bienestar físico y emocional. Permítete descansar y liberar cualquier carga emocional acumulada.";
    affirmation = isEn
      ? "Every cell of my body and thought of my mind is healing in harmony."
      : isPt
      ? "Cada célula do meu corpo e pensamento da minha mente se cura em harmonia."
      : isDe
      ? "Jede Zelle meines Körpers und jeder Gedanke findet in harmonische Heilung."
      : isFr
      ? "Chaque cellule de mon corps et chaque pensée s'apaisent dans une douce harmonie."
      : isZh
      ? "我身体的每一个细胞与脑海中的每一个念头，都在和谐中获得疗愈。"
      : "Cada célula de mi cuerpo y pensamiento de mi mente sana en armonía perfecta.";
    practicalAction = isEn
      ? "Take a glass of pure water, bless it with your hands, and drink it with mindfulness."
      : isPt
      ? "Beba um copo de água pura, abençoe-o com as mãos e beba-o com atenção plena."
      : isDe
      ? "Nimm ein Glas klares Wasser in beide Hände und trinke es langsam voller Achtsamkeit."
      : isFr
      ? "Prenez un verre d'eau pure entre vos mains avec gratitude et buvez-le en pleine conscience."
      : isZh
      ? "倒一杯清澈的温水，带着感恩静静捧在手中片刻，随后怀着正念慢慢饮下。"
      : "Toma un vaso de agua pura, bendícelo con tus manos y bébelo con atención plena.";
  } else {
    message = isEn
      ? `The ${angel.name} brings the energy of ${angel.virtue} to your life. Focus on this attribute to find the guidance you need for: "${question}". Everything is aligned in divine timing.`
      : isPt
      ? `O ${angel.name} traz a energia de ${angel.virtue} para a sua vida. Concentre-se nisso para obter orientação para: "${question}". Tudo está alinhado no tempo divino.`
      : isDe
      ? `Der ${angel.name} bringt dir heute neue Klarheit und inneren Frieden zu deiner Frage „${question}“. Alles entfaltet sich zur rechten Zeit.`
      : isFr
      ? `Ce messager de lumière vous apporte paix, clarté et douceur pour éclairer votre question « ${question} ». Tout s'harmonise au moment juste.`
      : isZh
      ? `光明天使为您带来纯净的祝福与力量，温柔回应您关于「${question}」的祈问。一切都在最恰当的时机和谐展开。`
      : `El ${angel.name} trae la energía de ${angel.virtue} a tu vida. Concéntrate en este atributo para hallar la guía que requieres sobre: "${question}". Todo está perfectamente alineado en el tiempo sagrado de tu alma.`;
    affirmation = isEn
      ? `I align with the flow of ${angel.virtue} in my life.`
      : isPt
      ? `Eu me alinho com o fluxo de ${angel.virtue} na minha vida.`
      : isDe
      ? "Ich öffne mein Herz für inneren Frieden, Klarheit und Vertrauen."
      : isFr
      ? "Je m'aligne avec la paix, la lumière et la sérénité dans ma vie."
      : isZh
      ? "我与内在的光明、平和与神圣指引同频共振。"
      : `Me alineo con el flujo infinito de ${angel.virtue} en mi vida diaria.`;
    practicalAction = isEn
      ? "Close your eyes for 2 minutes and focus your attention entirely on your breathing, inviting peace."
      : isPt
      ? "Feche os olhos por 2 minutos e foque na sua respiração, convidando a paz."
      : isDe
      ? "Schließe für 2 Minuten die Augen und richte deine ganze Aufmerksamkeit ruhig auf deinen Atem."
      : isFr
      ? "Fermez les yeux pendant 2 minutes et portez toute votre attention sur votre respiration."
      : isZh
      ? "闭上双眼静坐 2 分钟，将全部注意力温柔放在一呼一吸之间，迎接宁静。"
      : "Cierra los ojos por 2 minutos y enfoca tu atención enteramente en tu respiración, invitando la calma.";
  }

  return {
    angelName: angel.name,
    angelTitle: angel.title,
    coreMessage: message,
    crystal: angel.crystal,
    affirmation: affirmation,
    practicalAction: practicalAction
  };
}

app.post("/api/angels", async (req, res) => {
  const { question, language } = req.body;
  const userQuestion = question || "Guía y luz para mi momento actual.";
  
  const randomIndex = Math.floor(Math.random() * ANGELS_LIST.length);
  const selectedAngel = ANGELS_LIST[randomIndex];

  try {
    const prompt = `Actúa como una canalizadora de ángeles, terapeuta holística y guía espiritual compasiva de luz.
He solicitado una carta o mensaje del Oráculo de los Ángeles de Luz para responder o guiar mi situación: "${userQuestion}".
El ángel o arcángel que ha salido aleatoriamente para guiarme es: "${selectedAngel.name}" (Símbolo o Cristal: ${selectedAngel.crystal}, Virtud: ${selectedAngel.virtue}).

Escribe una canalización angélica hermosa, amorosa, mística y altamente reconfortante.
${getLanguageInstruction(language)}
Devuelve el resultado estructurado en JSON con el siguiente formato exacto:
{
  "angelName": "${selectedAngel.name}",
  "angelTitle": "Un título celestial y poético adaptado a este ángel (ej: Defensor Celestial de tu Poder Personal)",
  "coreMessage": "Mensaje celestial detallado, profundo, compasivo y terapéutico de 2 o 3 párrafos cortos que hable sobre mi inquietud, me traiga calma y guíe mi corazón.",
  "crystal": "${selectedAngel.crystal}",
  "affirmation": "Una afirmación afirmativa y poderosa en primera persona, para repetir y sintonizar con la energía de este ángel hoy.",
  "practicalAction": "Un ejercicio o acción práctica muy sencilla, amorosa y espiritual para hacer hoy mismo y sintonizar con esta vibración."
}`;

    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            angelName: { type: Type.STRING },
            angelTitle: { type: Type.STRING },
            coreMessage: { type: Type.STRING },
            crystal: { type: Type.STRING },
            affirmation: { type: Type.STRING },
            practicalAction: { type: Type.STRING }
          },
          required: ["angelName", "angelTitle", "coreMessage", "crystal", "affirmation", "practicalAction"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    res.json(result);
  } catch (err: any) {
    console.log(`[Offline Spiritual Mode] Angel Oracle fallback active (status: ${err?.status || "unavailable"}).`);
    const fallback = getProceduralAngelAdvice(selectedAngel, userQuestion, language || "es");
    res.json(fallback);
  }
});

/* Procedural Fallback Helpers for New Spiritual Features */
function getProceduralAkashicRecord(name: string, birthdate: string, question: string, lang: string) {
  const isEn = lang === "en";
  const isPt = lang === "pt";
  const isDe = lang === "de";
  const isFr = lang === "fr";
  const isZh = lang === "zh";

  if (isEn) {
    return {
      vibration: "528Hz - Soul Transformation Frequency",
      akashicKey: "Gateway of Divine Remembrance",
      soulOrigin: "Andromedan Empath Soul Group",
      pastLifeLesson: "Learning to balance individual autonomy with loving relationships, transcending past dependency.",
      presentBlockage: "An unconscious fear of showing your true spiritual potential due to ancient tribal exile.",
      futurePotential: "Expanding your voice and creating high-frequency sanctuaries that ground cosmic light.",
      advice: "Release all expectations, breathe deeply into your heart center, and speak your truth with boundless compassion.",
      mantra: "I AM the light that illuminates all darkness within and without."
    };
  } else if (isPt) {
    return {
      vibration: "528Hz - Frequência de Transformação do Ser",
      akashicKey: "Portal da Lembrança Divina",
      soulOrigin: "Grupo de Almas Empatas de Andrômeda",
      pastLifeLesson: "Aprender a equilibrar a autonomia individual com relações amorosas, transcendendo a dependência.",
      presentBlockage: "Um medo inconsciente de expressar sua verdadeira essência espiritual por medo de julgamento.",
      futurePotential: "Expandir sua voz e co-criar santuários de cura que aterram luz cósmica.",
      advice: "Solte todas as expectativas, respire profundamente no centro do seu coração e expresse sua verdade com compaixão divina.",
      mantra: "EU SOU a luz que ilumina toda a escuridão interior e exterior."
    };
  } else if (isDe) {
    return {
      vibration: "528Hz - Frequenz der Seelentransformation",
      akashicKey: "Tor der göttlichen Erinnerung",
      soulOrigin: "Andromedanische Empath-Seelengruppe",
      pastLifeLesson: "Lernen, die persönliche Autonomie mit liebevollen Beziehungen in Einklang zu bringen.",
      presentBlockage: "Eine unbewusste Angst vor Ablehnung hindert dich daran, dein volles spirituelles Potenzial zu entfalten.",
      futurePotential: "Erweiterung deiner Stimme und Erschaffung von hochschwingenden Räumen der Ruhe.",
      advice: "Lass alle Erwartungen los, atme tief in dein Herzzentrum und sprich deine Wahrheit mit Mitgefühl aus.",
      mantra: "ICH BIN das Licht, das alle Dunkelheit erhellt."
    };
  } else if (isFr) {
    return {
      vibration: "528Hz - Fréquence de Transformation de l'Âme",
      akashicKey: "Portail du Souvenir Divin",
      soulOrigin: "Famille d'Âmes Empathiques d'Andromède",
      pastLifeLesson: "Apprendre à équilibrer votre autonomie intérieure et des relations aimantes, en dépassant d'anciennes dépendances.",
      presentBlockage: "Une crainte inconsciente de révéler votre plein potentiel spirituel par peur du jugement.",
      futurePotential: "Rayonner votre voix authentique et créer des espaces de paix à haute fréquence.",
      advice: "Relâchez toute attente, respirez profondément dans le centre du cœur et exprimez votre vérité avec compassion.",
      mantra: "JE SUIS la lumière qui éclaire chaque ombre en moi et autour de moi."
    };
  } else if (isZh) {
    return {
      vibration: "528Hz - 灵魂蜕变频率",
      akashicKey: "神圣记忆之门",
      soulOrigin: "仙女座共情灵魂群落",
      pastLifeLesson: "学习在个人独立自主与深厚爱的关系之间取得平衡，超越过往的依赖模式。",
      presentBlockage: "潜意识里因担忧被误解或排斥，而对展现真实灵性潜能存有顾虑。",
      futurePotential: "舒展您真实的声音，在现实中建立高频率的宁静庇护空间。",
      advice: "放下对结果的执着期待，将呼吸深沉地送入心轮，以慈悲之心表达内在真实。",
      mantra: "我是照亮内外一切迷雾的清澈之光。"
    };
  } else {
    return {
      vibration: "528Hz - Frecuencia de la Transformación del Ser",
      akashicKey: "Portal del Recuerdo Divino",
      soulOrigin: "Grupo de Almas Empáticas de Andrómeda",
      pastLifeLesson: "Aprender a equilibrar la autonomía individual con las relaciones amorosas, trascendiendo la dependencia ancestral.",
      presentBlockage: "Un miedo inconsciente a expresar tu verdadero potencial espiritual debido al temor ancestral al rechazo.",
      futurePotential: "Expandir tu voz y co-crear espacios de alta frecuencia que anclen la luz cósmica en la Tierra.",
      advice: "Suelta todas las expectativas terrenales, respira profundamente en tu centro cardíaco y expresa tu verdad con compasión divina.",
      mantra: "YO SOY la luz crística que ilumina toda oscuridad dentro y fuera de mí."
    };
  }
}

function getProceduralDreamInterpretation(description: string, mood: string, lang: string) {
  const isEn = lang === "en";
  const isPt = lang === "pt";
  const isDe = lang === "de";
  const isFr = lang === "fr";
  const isZh = lang === "zh";

  if (isEn) {
    return {
      symbols: [
        { name: "Deep Water", meaning: "Represents the vastness of your unconscious mind and deep hidden emotional currents." },
        { name: "Mystic Light", meaning: "A symbol of awakening consciousness and spiritual guidance from your Higher Self." }
      ],
      psychologicalMeaning: "Your psyche is integrating raw unresolved emotions, urging you to pay attention to your emotional needs.",
      mysticalMeaning: "You are crossing an energetic threshold; your spirit is preparing for a significant vibrational shift.",
      message: "The subconscious is urging you to flow with the changes instead of resisting them.",
      advice: "Take a few minutes after waking up to sit in silence and write down any feelings that surface."
    };
  } else if (isPt) {
    return {
      symbols: [
        { name: "Água Profunda", meaning: "Representa a imensidão da sua mente inconsciente e correntes emocionais ocultas." },
        { name: "Luz Mística", meaning: "Um símbolo de despertar da consciência e orientação espiritual do seu Eu Superior." }
      ],
      psychologicalMeaning: "Sua psique está integrando emoções não resolvidas, instando você a prestar atenção às suas necessidades emocionais.",
      mysticalMeaning: "Você está cruzando um limiar energético; seu espírito está se preparando para uma mudança vibracional significativa.",
      message: "O subconsciente está instando você a fluir com as mudanças em vez de resistir a elas.",
      advice: "Reserve alguns minutos após acordar para sentar em silêncio e anotar quaisquer sentimentos que surjam."
    };
  } else if (isDe) {
    return {
      symbols: [
        { name: "Tiefes Wasser", meaning: "Repräsentiert die unendliche Tiefe deines Unterbewusstseins und verborgene Gefühle." },
        { name: "Mystisches Licht", meaning: "Symbol für erwachendes Bewusstsein und Führung durch dein Höheres Selbst." }
      ],
      psychologicalMeaning: "Deine Psyche verarbeitet ungelöste Emotionen und fordert dich auf, achtsamer mit dir selbst zu sein.",
      mysticalMeaning: "Du überschreitest eine energetische Schwelle; ein spiritueller Transformationsprozess steht bevor.",
      message: "Dein Unterbewusstsein rät dir, mit dem Fluss des Lebens zu schwimmen.",
      advice: "Nimm dir nach dem Aufwachen ein paar Minuten Zeit, um in der Stille deine Träume aufzuschreiben."
    };
  } else if (isFr) {
    return {
      symbols: [
        { name: "Eau Profonde", meaning: "Représente l'immensité de votre inconscient et les courants émotionnels enfouis." },
        { name: "Lumière Mystique", meaning: "Symbole d'éveil de la conscience et de guidance intérieure de votre Moi Supérieur." }
      ],
      psychologicalMeaning: "Votre psyché intègre des émotions encore vives et vous invite à écouter vos besoins profonds.",
      mysticalMeaning: "Vous franchissez un seuil énergétique ; votre esprit se prépare à une transition vibratoire importante.",
      message: "Votre subconscient vous invite à accompagner le changement avec souplesse plutôt que d'y résister.",
      advice: "Prenez quelques minutes au réveil pour méditer en silence et noter les images marquantes du rêve."
    };
  } else if (isZh) {
    return {
      symbols: [
        { name: "深邃水域", meaning: "象征潜意识的辽阔深处以及内心深藏的情感暗流。" },
        { name: "神秘微光", meaning: "代表意识的觉醒以及来自高我的内在灵性指引。" }
      ],
      psychologicalMeaning: "您的心灵正在整合尚未完全表达的情绪，提醒您温柔关照自己真实的情感需求。",
      mysticalMeaning: "您正跨越一道能量门槛，内在精神准备迎来一次重要的频率跃迁。",
      message: "潜意识正提示您顺应生命的变化而流动，而非执着抗拒。",
      advice: "清晨醒来后留出几分钟静坐，记录梦境留下的画面与情绪感受。"
    };
  } else {
    return {
      symbols: [
        { name: "Agua Profunda", meaning: "Representa la inmensidad de tu mente inconsciente y las corrientes emocionales ocultas." },
        { name: "Luz Mística", meaning: "Un símbolo de despertar de la conciencia y guía espiritual directa de tu Yo Superior." }
      ],
      psychologicalMeaning: "Tu psique está integrando emociones puras que no han sido expresadas, instándote a prestar atención a tus necesidades emocionales.",
      mysticalMeaning: "Estás cruzando un umbral energético en el plano astral; tu espíritu se prepara para una transición vibracional significativa.",
      message: "El subconsciente te pide que dejes fluir los cambios en lugar de aferrarte al control.",
      advice: "Dedica unos minutos al despertar para meditar en silencio e integrar las imágenes simbólicas de este sueño."
    };
  }
}

function getProceduralAstralTravel(intent: string, lang: string) {
  const isEn = lang === "en";
  const isPt = lang === "pt";
  const isDe = lang === "de";
  const isFr = lang === "fr";
  const isZh = lang === "zh";

  if (isEn) {
    return {
      frequency: "963Hz - Divine Gateway Resonance",
      vibrationalAnchor: "A brilliant indigo crystal radiating from your third eye.",
      astralSafetyMantra: "I am light, I am safe, I return to my body with full memory and peace.",
      guidedJourney: "Feel your physical body become heavy and warm. As you exhale, imagine your consciousness rising like a gentle mist above your forehead. You float effortlessly, looking down at your peaceful body. A beam of white-violet light invites you to travel to a Temple of Wisdom...",
      planarDestination: "Higher Astral Plane - Archives of Light",
      guardiansMessage: "Do not fear the transition; your thread of light is eternal. Travel with love and pure curiosity."
    };
  } else if (isPt) {
    return {
      frequency: "963Hz - Ressonância do Portal Divino",
      vibrationalAnchor: "Um cristal índigo brilhante radiando a partir do seu terceiro olho.",
      astralSafetyMantra: "Eu sou luz, estou seguro, volto ao meu corpo com plena memória e paz.",
      guidedJourney: "Sinta seu corpo físico se tornar pesado e quente. Ao expirar, imagine sua consciência subindo como uma névoa suave acima da testa. Você flutua sem esforço, olhando para o seu corpo pacífico. Um feixe de luz branco-violeta convida você a viajar...",
      planarDestination: "Plano Astral Superior - Arquivos de Luz",
      guardiansMessage: "Não tenha medo da transição; seu fio de prata é eterno. Viaje com amor e pura curiosidade espiritual."
    };
  } else if (isDe) {
    return {
      frequency: "963Hz - Göttliche Portal-Resonanz",
      vibrationalAnchor: "Ein strahlender indigoblauer Kristall auf deinem Dritten Auge.",
      astralSafetyMantra: "Ich bin Licht, ich bin sicher, ich kehre mit voller Erinnerung zurück.",
      guidedJourney: "Spüre, wie dein physischer Körper schwer wird. Atme aus und stelle dir vor, wie dein Bewusstsein wie ein sanfter Nebel über deine Stirn aufsteigt. Du schwebst mühelos und blickst auf deinen Körper hinab. Ein Lichtstrahl lädt dich auf eine weise Reise ein...",
      planarDestination: "Höhere Astralebene - Tempel der Weisheit",
      guardiansMessage: "Fürchte dich nicht vor dem Übergang; deine silberne Schnur ist ewig. Reise mit reinem Herzen."
    };
  } else if (isFr) {
    return {
      frequency: "963Hz - Résonance du Portail Divin",
      vibrationalAnchor: "Un cristal indigo rayonnant depuis votre troisième œil.",
      astralSafetyMantra: "Je suis lumière, je suis en sécurité, je reviens dans mon corps en pleine paix.",
      guidedJourney: "Sentez votre corps physique devenir lourd, tiède et paisible. À l'expiration, imaginez votre conscience s'élever telle une brume argentée au-dessus de votre front. Un rayon blanc-violet s'ouvre devant vous, vous invitant vers un sanctuaire de sagesse...",
      planarDestination: "Plan Astral Supérieur - Sanctuaires de Lumière",
      guardiansMessage: "Ne craignez pas la transition ; votre fil de lumière est éternel. Voyagez avec amour et curiosité sereine."
    };
  } else if (isZh) {
    return {
      frequency: "963Hz - 神圣门户共振频率",
      vibrationalAnchor: "一枚在你眉心轮散发光芒的璀璨靛蓝水晶。",
      astralSafetyMantra: "我是光，我安全无虞，我将带着清晰的记忆与安宁回到身体。",
      guidedJourney: "感受你的肉身变得沉稳、温暖而彻底放松。伴随深长的呼气，观想你的意识化作一缕轻柔的银白色薄雾从眉心缓缓升起。你轻盈地漂浮在宁静之中，一道白紫色的光束在前方展开，引领你前往光之智慧圣殿……",
      planarDestination: "高维星光界 - 光之智慧殿堂",
      guardiansMessage: "无需畏惧这份轻盈的抽离，你的银线永恒稳固。怀着爱与纯净的好奇心去探索吧。"
    };
  } else {
    return {
      frequency: "963Hz - Resonancia del Portal Divino",
      vibrationalAnchor: "Un brillante cristal índigo que irradia desde tu entrecejo (tercer ojo).",
      astralSafetyMantra: "Yo soy luz, estoy a salvo, regreso a mi cuerpo físico con memoria plena y en paz.",
      guidedJourney: "Siente tu cuerpo físico volverse pesado, cálido y relajado. Al exhalar, imagina tu conciencia elevándose como una suave bruma plateada por encima de tu frente. Flotas sin esfuerzo en la habitación, observando tu envoltura física en paz. Un rayo de luz blanco-violeta se abre, invitándote a ascender hacia tu destino sagrado...",
      planarDestination: "Plano Astral Superior - Santuarios de Luz y Sabiduría",
      guardiansMessage: "No temas a la separación sutil; tu cordón de plata es inquebrantable y eterno. Viaja con el corazón lleno de amor y curiosidad pura."
    };
  }
}

/* API Route: Registros Akashicos */
app.post("/api/akashic-records", async (req, res) => {
  const { name, birthdate, question, language } = req.body;
  const userName = name || "Buscador de la Luz";
  const userBirth = birthdate || "Desconocida";
  const userQuestion = question || "Guía general para mi evolución de alma.";
  const lang = language || "es";

  try {
    const prompt = `Actúa como un lector de Registros Akáshicos profundamente canalizado, intuitivo y místico.
Estás abriendo el Libro de la Vida y los Registros Akáshicos del Alma de la persona con nombre '${userName}' nacida el '${userBirth}'.
Su consulta o intención para esta apertura es: '${userQuestion}'.
Sintonízate con los guías espirituales, maestros ascendidos y seres de luz para canalizar la sabiduría de su registro akáshico.
Proporciona una lectura de alma mística, compasiva, esclarecedora y reconfortante. Evita predicciones de tipo fatalista o asustadizas.
${getLanguageInstruction(lang)}
Devuelve el resultado estructurado en JSON con el siguiente formato exacto:
{
  "vibration": "Una frecuencia vibratoria cósmica recomendada (ej: '780Hz - Frecuencia del Despertar')",
  "akashicKey": "El nombre de una clave o sello sagrado espiritual canalizado para esta consulta",
  "soulOrigin": "El grupo de origen del alma o constelación de procedencia (ej: 'Semilla Estelar de las Pléyades', 'Alma Antigua Terrestre', 'Lira')",
  "pastLifeLesson": "Una memoria o lección pendiente que se arrastra de una encarnación pasada relacionada con su pregunta",
  "presentBlockage": "Un patrón energético o bloqueo en esta vida que necesita disolver para avanzar",
  "futurePotential": "La vibración de mayor potencial o línea temporal positiva de evolución espiritual basada en sus decisiones",
  "advice": "El consejo sagrado canalizado por los Guías Akáshicos.",
  "mantra": "Un mantra canalizado de alta vibración para anclar esta lectura."
}`;

    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            vibration: { type: Type.STRING },
            akashicKey: { type: Type.STRING },
            soulOrigin: { type: Type.STRING },
            pastLifeLesson: { type: Type.STRING },
            presentBlockage: { type: Type.STRING },
            futurePotential: { type: Type.STRING },
            advice: { type: Type.STRING },
            mantra: { type: Type.STRING }
          },
          required: ["vibration", "akashicKey", "soulOrigin", "pastLifeLesson", "presentBlockage", "futurePotential", "advice", "mantra"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    res.json(result);
  } catch (err: any) {
    console.log(`[Offline Spiritual Mode] Akashic records fallback active (status: ${err?.status || "unavailable"}).`);
    const fallback = getProceduralAkashicRecord(userName, userBirth, userQuestion, lang);
    res.json(fallback);
  }
});

/* API Route: Interpretacion de Suenos */
app.post("/api/dream-interpretation", async (req, res) => {
  const { dreamDescription, dreamMood, language } = req.body;
  const description = dreamDescription || "Un sueño borroso que no recuerdo bien.";
  const mood = dreamMood || "pensive";
  const lang = language || "es";

  try {
    const prompt = `Actúa como un intérprete de sueños junguiano de renombre mundial, místico y analista del subconsciente profundo.
El usuario ha tenido un sueño con tonalidad emocional '${mood}' y lo ha descrito así: '${description}'.
Analiza detalladamente los símbolos místico-espirituales, los arquetipos, el significado psicológico y el mensaje profundo del alma en este sueño.
${getLanguageInstruction(lang)}
Devuelve el resultado estructurado en JSON con el siguiente formato exacto:
{
  "symbols": [
    {
      "name": "Nombre del símbolo (ej: Agua Turbia)",
      "meaning": "Significado simbólico y arquetípico místico"
    }
  ],
  "psychologicalMeaning": "Análisis junguiano y emocional de lo que representa en su psique actual.",
  "mysticalMeaning": "La revelación espiritual o advertencia del plano astral.",
  "message": "Un mensaje breve y contundente sintetizado de su subconsciente.",
  "advice": "Un consejo práctico y espiritual para integrar el aprendizaje de este sueño en su vida despierta."
}`;

    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            symbols: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  meaning: { type: Type.STRING }
                },
                required: ["name", "meaning"]
              }
            },
            psychologicalMeaning: { type: Type.STRING },
            mysticalMeaning: { type: Type.STRING },
            message: { type: Type.STRING },
            advice: { type: Type.STRING }
          },
          required: ["symbols", "psychologicalMeaning", "mysticalMeaning", "message", "advice"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    res.json(result);
  } catch (err: any) {
    console.log(`[Offline Spiritual Mode] Dream interpretation fallback active (status: ${err?.status || "unavailable"}).`);
    const fallback = getProceduralDreamInterpretation(description, mood, lang);
    res.json(fallback);
  }
});

/* API Route: Viajes Astrales */
app.post("/api/astral-travel", async (req, res) => {
  const { intent, language } = req.body;
  const userIntent = intent || "Viaje de exploración general en paz.";
  const lang = language || "es";

  try {
    const prompt = `Actúa como un maestro de proyección astral, místico de la conciencia extracorpórea y guía del plano sutil.
El usuario desea sintonizar su energía para realizar una proyección o viaje astral con la siguiente intención o destino: '${userIntent}'.
Proporciona una sintonización vibratoria detallada, un anclaje energético y un mensaje del plano astral para guiar su desdoblamiento seguro y lúcido.
${getLanguageInstruction(lang)}
Devuelve el resultado estructurado en JSON con el siguiente formato exacto:
{
  "frequency": "Frecuencia de sintonización astral sugerida (ej: '963Hz - Conexión Cósmica')",
  "vibrationalAnchor": "Un objeto, símbolo o visualización para usar como anclaje antes de salir del cuerpo",
  "astralSafetyMantra": "Un mantra de protección y lucidez astral para repetir mentalmente durante la transición",
  "guidedJourney": "Una narración corta y hermosa guiando los primeros momentos del desdoblamiento astral enfocado en su intención.",
  "planarDestination": "El plano o reino de destino sutil sugerido para su consulta (ej: 'Plano Astral Superior - Templo de Sabiduría')",
  "guardiansMessage": "Un mensaje o consejo de los Guardianes del Umbral Astral."
}`;

    const response = await generateContentWithRetry({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            frequency: { type: Type.STRING },
            vibrationalAnchor: { type: Type.STRING },
            astralSafetyMantra: { type: Type.STRING },
            guidedJourney: { type: Type.STRING },
            planarDestination: { type: Type.STRING },
            guardiansMessage: { type: Type.STRING }
          },
          required: ["frequency", "vibrationalAnchor", "astralSafetyMantra", "guidedJourney", "planarDestination", "guardiansMessage"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    res.json(result);
  } catch (err: any) {
    console.log(`[Offline Spiritual Mode] Astral travel guide fallback active (status: ${err?.status || "unavailable"}).`);
    const fallback = getProceduralAstralTravel(userIntent, lang);
    res.json(fallback);
  }
});

const activeSessions = new Map<string, number>();

function cleanActiveSessions() {
  const now = Date.now();
  for (const [key, timestamp] of activeSessions.entries()) {
    if (now - timestamp > 60000) { // 1 minute window
      activeSessions.delete(key);
    }
  }
}

function isSelfExcluded(req?: any): boolean {
  if (!req) return false;
  return (
    req.headers?.["x-zen-exclude-self"] === "true" ||
    req.query?.excludeSelf === "true" ||
    req.body?.excludeSelf === true
  );
}

function getSessionKey(req?: any): string {
  if (!req) return "";
  const headerId = req.headers?.["x-zen-session-id"];
  const queryId = req.query?.sessionId;
  const bodyId = req.body?.sessionId;
  const raw = headerId || queryId || bodyId || req.ip || "";
  return String(raw).trim();
}

function getOnlineCount(req?: any): number {
  const sessionKey = getSessionKey(req);
  const excludeSelf = isSelfExcluded(req);

  if (sessionKey) {
    if (excludeSelf) {
      activeSessions.delete(sessionKey);
    } else {
      activeSessions.set(sessionKey, Date.now());
    }
  }
  cleanActiveSessions();
  return activeSessions.size;
}

app.get("/api/visits", (req, res) => {
  const count = getVisits();
  const online = getOnlineCount(req);
  res.json({ count, online });
});

app.post("/api/visits/increment", (req, res) => {
  let count = getVisits();
  const excludeSelf = isSelfExcluded(req);
  if (!excludeSelf) {
    count += 1;
    saveVisits(count);
  }
  const online = getOnlineCount(req);
  res.json({ count, online });
});

app.post("/api/visits/leave", (req, res) => {
  const sessionKey = getSessionKey(req);
  if (sessionKey) {
    activeSessions.delete(sessionKey);
  }
  cleanActiveSessions();
  res.json({ ok: true, online: activeSessions.size });
});

const MONETIZATION_FILE = path.join(process.cwd(), "monetization.json");
const DEFAULT_MONETIZATION_CONFIG = {
  mpAlias: "",
  mpLink: "https://mpago.la/1LHyBwV",
  paypalLink: "https://paypal.me/margsaft?locale.x=es_XC&country.x=AR",
  digitalKitTitle: "",
  digitalKitDescription: "",
  digitalKitPrice: "",
  digitalKitUrl: "",
};

function sanitizeHttpUrl(value: unknown, fallback = ""): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim().slice(0, 500);
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }
  return fallback;
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function getMonetizationConfig() {
  try {
    if (fs.existsSync(MONETIZATION_FILE)) {
      const raw = JSON.parse(fs.readFileSync(MONETIZATION_FILE, "utf-8"));
      return {
        mpAlias: sanitizeText(raw.mpAlias, 80),
        mpLink: sanitizeHttpUrl(raw.mpLink, DEFAULT_MONETIZATION_CONFIG.mpLink) || DEFAULT_MONETIZATION_CONFIG.mpLink,
        paypalLink: sanitizeHttpUrl(raw.paypalLink, DEFAULT_MONETIZATION_CONFIG.paypalLink) || DEFAULT_MONETIZATION_CONFIG.paypalLink,
        digitalKitTitle: sanitizeText(raw.digitalKitTitle, 100),
        digitalKitDescription: sanitizeText(raw.digitalKitDescription, 220),
        digitalKitPrice: sanitizeText(raw.digitalKitPrice, 32),
        digitalKitUrl: sanitizeHttpUrl(raw.digitalKitUrl, ""),
      };
    }
  } catch (e) {
    console.error("Failed to read monetization.json:", e);
  }
  return { ...DEFAULT_MONETIZATION_CONFIG };
}

app.get("/api/monetization-config", (_req, res) => {
  res.json(getMonetizationConfig());
});

app.post("/api/monetization-config", (req, res) => {
  const body = req.body || {};
  const nextConfig = {
    mpAlias: sanitizeText(body.mpAlias, 80),
    mpLink: sanitizeHttpUrl(body.mpLink, DEFAULT_MONETIZATION_CONFIG.mpLink) || DEFAULT_MONETIZATION_CONFIG.mpLink,
    paypalLink: sanitizeHttpUrl(body.paypalLink, DEFAULT_MONETIZATION_CONFIG.paypalLink) || DEFAULT_MONETIZATION_CONFIG.paypalLink,
    digitalKitTitle: sanitizeText(body.digitalKitTitle, 100),
    digitalKitDescription: sanitizeText(body.digitalKitDescription, 220),
    digitalKitPrice: sanitizeText(body.digitalKitPrice, 32),
    digitalKitUrl: sanitizeHttpUrl(body.digitalKitUrl, ""),
  };
  try {
    fs.writeFileSync(MONETIZATION_FILE, JSON.stringify(nextConfig, null, 2), "utf-8");
    res.json({ ok: true, config: nextConfig });
  } catch (e) {
    console.error("Failed to write monetization.json:", e);
    res.status(500).json({ error: "Failed to save monetization config" });
  }
});

app.get("/ads.txt", (req, res) => {
  res.type("text/plain");
  res.send("google.com, pub-8099027931324700, DIRECT, f08c47fec0942fa0");
});

app.get("/app-ads.txt", (req, res) => {
  res.type("text/plain");
  res.send("google.com, pub-8099027931324700, DIRECT, f08c47fec0942fa0");
});

// Vite middleware configuration for full-stack SPA
const startServer = async () => {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: { server: httpServer },
        watch: process.env.DISABLE_HMR === "true" ? null : undefined,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Momentos Zen server running on http://localhost:${PORT}`);
  });
};

startServer();
