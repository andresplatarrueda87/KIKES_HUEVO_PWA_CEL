/**
 * KIKES HUEVO PWA CEL - App Celular Seccional Cauca (ALKA 1 + ALKA 2 + ALKA PALMAS)
 * - Al iniciar: carga Hoy + últimos 7 días (8 días) de las 3 carpetas de Drive.
 * - En refrescos / polling: consulta ÚNICAMENTE el archivo de hoy en cada carpeta.
 */

const PLANTS = [
  {
    id: 'ALKA1',
    name: 'ALKA 1',
    sheetTabName: 'ALKA_1',
    prodLabel: 'Producción 1 (PX1) y Producción 2 (PX2)',
    rangeLabel: '1–20',
    minGalpon: 1,
    maxGalpon: 20,
    color: '#2563eb',
    defaultFolderId: '1YH-koHjnW_SowWWF5bG_2YjTrjn_CHGo',
    sections: [
      { key: 'PX1', title: 'Producción 1 · PX1', rangeLabel: '1–10', minGalpon: 1, maxGalpon: 10 },
      { key: 'PX2', title: 'Producción 2 · PX2', rangeLabel: '11–20', minGalpon: 11, maxGalpon: 20 }
    ]
  },
  {
    id: 'ALKA2',
    name: 'ALKA 2',
    sheetTabName: 'ALKA_2',
    prodLabel: 'Producción 3 · PX3',
    rangeLabel: '21–30',
    minGalpon: 21,
    maxGalpon: 30,
    color: '#f59e0b',
    defaultFolderId: '1pRKUndHR9qpDtfHAY__IIDChzHxxVUZl',
    sections: [
      { key: 'PX3', title: 'Producción 3 · PX3', rangeLabel: '21–30', minGalpon: 21, maxGalpon: 30 }
    ]
  },
  {
    id: 'PALMAS',
    name: 'ALKA PALMAS',
    sheetTabName: 'ALKA_PALMAS',
    prodLabel: 'Producción Palmas · PXPALMAS',
    rangeLabel: '1–8',
    minGalpon: 1,
    maxGalpon: 8,
    color: '#2e9e22',
    defaultFolderId: '14SYZeYfgcxoP-YxBFxTzGXkHW_Fhu1da',
    sections: [
      { key: 'PXPALMAS', title: 'Producción Palmas', rangeLabel: '1–8', minGalpon: 1, maxGalpon: 8 }
    ]
  }
];

const CAUCA_CONSOLIDATED_FOLDER_ID = '1OlZQIeF3ud7EE0SxLg9J2tNJigyKxhAs';
const REQUIRED_SCOPE_VERSION = 'v2_sheets';

const MQTT_TOPIC_DEFS = [
  { key: 'PX1', label: 'ALKA 1 · PX1 (1–10)', plantId: 'ALKA1', minGalpon: 1, maxGalpon: 10, defaultTopic: '@/KIKES/ALKA1/PX1/CONTEO' },
  { key: 'PX2', label: 'ALKA 1 · PX2 (11–20)', plantId: 'ALKA1', minGalpon: 11, maxGalpon: 20, defaultTopic: '@/KIKES/ALKA1/PX2/CONTEO' },
  { key: 'PX3', label: 'ALKA 2 · PX3 (21–30)', plantId: 'ALKA2', minGalpon: 21, maxGalpon: 30, defaultTopic: '@/KIKES/ALKA2/PX3/CONTEO' },
  { key: 'PXPALMAS', label: 'ALKA PALMAS (1–8)', plantId: 'PALMAS', minGalpon: 1, maxGalpon: 8, defaultTopic: '@/KIKES/ALKAPALMAS/PXPALMAS/CONTEO' }
];

const DEFAULT_MQTT_BROKER = 'wss://broker.emqx.io:8084/mqtt';

const CONFIG = {
  CLIENT_ID: '830764017290-lhj433d1luv0okqfefs1maba7omrjjjj.apps.googleusercontent.com',
  SCOPES: 'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email',
  STORAGE_KEYS: {
    AUTH_TOKEN: 'kikes_cauca_cel_token',
    AUTH_EXPIRY: 'kikes_cauca_cel_expiry',
    USER_INFO: 'kikes_cauca_cel_user',
    SCOPE_VERSION: 'kikes_cauca_cel_scope_ver',
    FOLDERS: 'kikes_cauca_cel_folders',
    POLL_SEC: 'kikes_cauca_cel_poll_sec',
    CACHE_DAYS: 'kikes_cauca_cel_cache_days',
    CONSOLIDATED_META: 'kikes_cauca_cel_consolidated_meta',
    HOY_SOURCE: 'kikes_cauca_cel_hoy_source',
    MQTT_CFG: 'kikes_cauca_cel_mqtt_cfg',
    MQTT_TODAY: 'kikes_cauca_cel_mqtt_today'
  }
};

function loadSavedFolders() {
  localStorage.removeItem(CONFIG.STORAGE_KEYS.FOLDERS);
  return {
    ALKA1: PLANTS[0].defaultFolderId,
    ALKA2: PLANTS[1].defaultFolderId,
    PALMAS: PLANTS[2].defaultFolderId
  };
}

function loadSavedMqttCfg() {
  let enabled = true;
  try {
    const raw = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.MQTT_CFG) || '{}');
    enabled = raw.enabled !== false;
  } catch {
    enabled = true;
  }
  localStorage.setItem(CONFIG.STORAGE_KEYS.MQTT_CFG, JSON.stringify({ enabled }));
  return {
    enabled,
    brokerUrl: DEFAULT_MQTT_BROKER,
    topics: {
      PX1: MQTT_TOPIC_DEFS[0].defaultTopic,
      PX2: MQTT_TOPIC_DEFS[1].defaultTopic,
      PX3: MQTT_TOPIC_DEFS[2].defaultTopic,
      PXPALMAS: MQTT_TOPIC_DEFS[3].defaultTopic
    }
  };
}

function loadSavedHoySource() {
  const s = localStorage.getItem(CONFIG.STORAGE_KEYS.HOY_SOURCE);
  return s === 'mqtt' || s === 'drive' || s === 'auto' ? s : 'auto';
}

const VALID_POLL_SECONDS = new Set([0, 300, 600, 900, 1800, 3600, 14400, 28800, 86400]);

function loadSavedPollSec() {
  const raw = localStorage.getItem(CONFIG.STORAGE_KEYS.POLL_SEC);
  if (raw === null || raw === '') return 0;
  const parsed = parseInt(raw, 10);
  if (VALID_POLL_SECONDS.has(parsed)) return parsed;
  localStorage.removeItem(CONFIG.STORAGE_KEYS.POLL_SEC);
  return 0;
}

const State = {
  accessToken: localStorage.getItem(CONFIG.STORAGE_KEYS.AUTH_TOKEN) || null,
  tokenExpiry: parseInt(localStorage.getItem(CONFIG.STORAGE_KEYS.AUTH_EXPIRY) || '0', 10),
  userInfo: JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.USER_INFO) || 'null'),
  folders: loadSavedFolders(),
  pollSec: loadSavedPollSec(),
  hoySource: loadSavedHoySource(),
  mqttCfg: loadSavedMqttCfg(),

  selectedPlant: 'TODAS',
  // Map<'PLANTA|YYYY-MM-DD', { planta, fecha, galpones, totalPlanta, modifiedTime, fileId }>
  storeMap: new Map(),
  // Map<'PX1'|'PX2'|'PX3'|'PXPALMAS', { fecha, valuesByNum, updatedAtByNum, total, raw, receivedAt, topic }>
  mqttDataByKey: new Map(),
  recentMqttChanges: new Map(),
  lastMqttTopicLabel: null,
  mqttState: 'offline', // offline | connecting | online
  startupLoadedForDate: null,
  isFetching: false,
  pollTimer: null,
  chart: null
};

let gisTokenClient = null;
let mqttClient = null;

// =============================================================================
// INICIALIZACIÓN
// =============================================================================
document.addEventListener('DOMContentLoaded', async () => {
  initServiceWorker();
  initEventListeners();
  initChart();
  loadCacheIntoMemory();
  loadMqttCacheIntoMemory();
  syncHoySourceButtons();
  updateUserUI();
  renderAll();
  connectMqttClient();

  const hasHash = await checkUrlHashToken();
  if (!hasHash) {
    if (State.accessToken && Date.now() < State.tokenExpiry) {
      updateUserUI();
      hideLoginModal();
      await cargarInicio8Dias();
    } else {
      showLoginModal();
    }
  }

  restartPollTimer();
  setInterval(updateAllPlantFreshnessLeds, 15000);
});

function initServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    window.location.reload();
  });

  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch((e) => console.warn('SW warning:', e));
}

function getLocalDateStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getTarget8Dates(todayStr = getLocalDateStr()) {
  const base = new Date(todayStr + 'T12:00:00');
  const dates = [];
  for (let i = 0; i <= 7; i++) {
    const dt = new Date(base);
    dt.setDate(dt.getDate() - i);
    dates.push(getLocalDateStr(dt));
  }
  return dates;
}

function cleanFolderId(raw) {
  if (!raw) return '';
  const s = String(raw).trim();
  const idx = s.toLowerCase().indexOf('/folders/');
  if (idx >= 0) return s.slice(idx + 9).split(/[?/#&]/)[0].trim();
  return s.replace(/^[/\\]+|[/\\]+$/g, '');
}

function loadCacheIntoMemory() {
  try {
    const raw = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.CACHE_DAYS) || '{}');
    const validDates = new Set(getTarget8Dates());
    State.storeMap.clear();
    for (const [k, entry] of Object.entries(raw)) {
      if (entry && validDates.has(entry.fecha)) {
        State.storeMap.set(k, entry);
      }
    }
  } catch {
    State.storeMap.clear();
  }
}

function persistCache() {
  const validDates = new Set(getTarget8Dates());
  const obj = {};
  for (const [k, entry] of State.storeMap.entries()) {
    if (validDates.has(entry.fecha)) obj[k] = entry;
  }
  localStorage.setItem(CONFIG.STORAGE_KEYS.CACHE_DAYS, JSON.stringify(obj));
}

function loadMqttCacheIntoMemory() {
  try {
    const raw = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.MQTT_TODAY) || '{}');
    const todayStr = getLocalDateStr();
    State.mqttDataByKey.clear();
    for (const def of MQTT_TOPIC_DEFS) {
      const slot = raw[def.key];
      if (slot && slot.fecha === todayStr && slot.valuesObj) {
        const valuesByNum = {};
        let total = 0;
        for (let n = def.minGalpon; n <= def.maxGalpon; n++) {
          const val = Number(slot.valuesObj[n] || 0);
          valuesByNum[n] = val;
          total += val;
        }
        State.mqttDataByKey.set(def.key, {
          fecha: todayStr,
          valuesByNum,
          updatedAtByNum: slot.updatedAtByNum || {},
          total,
          raw: slot.raw || '',
          receivedAt: slot.receivedAt || null,
          isRetained: !!slot.isRetained,
          payloadFormat: slot.payloadFormat || 'raw',
          topic: slot.topic || State.mqttCfg.topics[def.key]
        });
      }
    }
  } catch {
    State.mqttDataByKey.clear();
  }
}

function persistMqttCache() {
  const todayStr = getLocalDateStr();
  const obj = {};
  for (const [key, slot] of State.mqttDataByKey.entries()) {
    if (slot.fecha === todayStr) {
      obj[key] = {
        fecha: slot.fecha,
        valuesObj: slot.valuesByNum,
        updatedAtByNum: slot.updatedAtByNum || {},
        raw: slot.raw,
        receivedAt: slot.receivedAt,
        isRetained: !!slot.isRetained,
        payloadFormat: slot.payloadFormat || 'raw',
        topic: slot.topic
      };
    }
  }
  localStorage.setItem(CONFIG.STORAGE_KEYS.MQTT_TODAY, JSON.stringify(obj));
}

// =============================================================================
// SUSCRIPCIÓN MQTT EN TIEMPO REAL (SOLO PARA EL DÍA ACTUAL)
// =============================================================================
function setMqttVisual(state, label) {
  State.mqttState = state;
  const dot = document.getElementById('mqttDot');
  const lbl = document.getElementById('lblMqttEstado');
  if (dot) {
    dot.classList.remove('online', 'connecting', 'offline');
    dot.classList.add(state);
  }
  if (lbl && label) lbl.textContent = label;
  updateAllPlantFreshnessLeds();
}

function flashMqttDot() {
  const dot = document.getElementById('mqttDot');
  if (!dot) return;
  dot.classList.add('flash');
  setTimeout(() => dot.classList.remove('flash'), 650);
}

function disconnectMqttClient() {
  if (mqttClient) {
    try {
      mqttClient.removeAllListeners();
      mqttClient.end(true);
    } catch { }
    mqttClient = null;
  }
}

function connectMqttClient() {
  disconnectMqttClient();

  if (!State.mqttCfg.enabled) {
    setMqttVisual('offline', 'MQTT desactivado');
    renderMqttDebugList();
    return;
  }

  if (typeof mqtt === 'undefined' || typeof mqtt.connect !== 'function') {
    setMqttVisual('offline', 'MQTT lib no cargada');
    return;
  }

  setMqttVisual('connecting', 'MQTT: Conectando...');

  const clientId = 'KIKES_CAUCA_CEL_' + Math.random().toString(16).slice(2, 8);
  mqttClient = mqtt.connect(State.mqttCfg.brokerUrl, {
    clientId,
    clean: true,
    reconnectPeriod: 4000,
    connectTimeout: 10000
  });

  mqttClient.on('connect', () => {
    const activeTopics = MQTT_TOPIC_DEFS
      .map((d) => State.mqttCfg.topics[d.key])
      .filter(Boolean);

    if (activeTopics.length > 0) {
      mqttClient.subscribe(activeTopics, { qos: 0 }, (err) => {
        if (err) {
          setMqttVisual('offline', 'MQTT error suscripción');
          console.warn('MQTT subscribe error:', err);
        } else {
          updateMqttStatusLabel();
        }
      });
    } else {
      updateMqttStatusLabel();
    }
  });

  mqttClient.on('reconnect', () => {
    setMqttVisual('connecting', 'MQTT: Reconectando...');
  });

  mqttClient.on('offline', () => {
    setMqttVisual('offline', 'MQTT: Sin conexión');
  });

  mqttClient.on('error', (err) => {
    console.warn('MQTT error:', err?.message || err);
    setMqttVisual('offline', 'MQTT: Error conexión');
  });

  mqttClient.on('message', (topic, payloadBuffer, packet) => {
    handleIncomingMqttMessage(topic, payloadBuffer ? payloadBuffer.toString() : '', !!packet?.retain);
  });
}

function parseMqttPayload(payloadStr) {
  const s = String(payloadStr || '').trim();
  if (!s) return { raw: '', timestampIso: null, format: 'empty' };
  if (s.startsWith('{')) {
    try {
      const obj = JSON.parse(s);
      if (obj && obj.value !== undefined && obj.value !== null) {
        const rawVal = String(obj.value).trim();
        const rawTs = obj.timestamp ?? obj.ts ?? obj.fechaHora ?? null;
        let timestampIso = null;
        if (rawTs) {
          const parsedMs = Date.parse(String(rawTs));
          if (Number.isFinite(parsedMs) && parsedMs > 0) {
            timestampIso = new Date(parsedMs).toISOString();
          }
        }
        return { raw: rawVal, timestampIso, format: 'json' };
      }
    } catch { }
  }
  return { raw: s, timestampIso: null, format: 'raw' };
}

function handleIncomingMqttMessage(topic, payloadStr, isRetained = false) {
  const matchingDefs = MQTT_TOPIC_DEFS.filter((d) => State.mqttCfg.topics[d.key] === topic);
  if (matchingDefs.length === 0) return;

  const parsedPayload = parseMqttPayload(payloadStr);
  const raw = parsedPayload.raw;
  if (!raw) return;

  const parts = raw.split(/[|,;]/).map((p) => p.trim());
  if (parts.length === 0) return;

  const todayStr = getLocalDateStr();
  if (parsedPayload.timestampIso) {
    const msgDateStr = getLocalDateStr(new Date(parsedPayload.timestampIso));
    if (msgDateStr !== todayStr) {
      // Mensaje retenido de un día anterior: no cargarlo como producción de hoy
      return;
    }
  }
  const nowIso = new Date().toISOString();
  const effectiveTs = parsedPayload.timestampIso || nowIso;
  let anyChanged = false;
  const changedPlantIds = new Set();

  for (const def of matchingDefs) {
    const prevSlot = State.mqttDataByKey.get(def.key);
    const sameDayPrev = prevSlot && prevSlot.fecha === todayStr ? prevSlot : null;
    const expectedCount = def.maxGalpon - def.minGalpon + 1;
    const valuesByNum = {};
    let total = 0;

    for (let i = 0; i < expectedCount; i++) {
      const galponNum = def.minGalpon + i;
      const cell = parts[i] !== undefined ? parts[i].replace(/[^\d-]/g, '') : '0';
      const val = parseInt(cell, 10) || 0;
      valuesByNum[galponNum] = val;
      total += val;
    }

    const sameAllValues = !!sameDayPrev && (
      sameDayPrev.raw === raw ||
      Array.from({ length: expectedCount }, (_, idx) => def.minGalpon + idx)
        .every((n) => Number(sameDayPrev.valuesByNum?.[n] ?? NaN) === Number(valuesByNum[n]))
    );

    if (sameAllValues) {
      // El valor completo no cambió: conservar intactas todas las horas (tópico, galpones y LEDs)
      continue;
    }

    const updatedAtByNum = {};
    for (let i = 0; i < expectedCount; i++) {
      const galponNum = def.minGalpon + i;
      const val = valuesByNum[galponNum];
      const prevVal = sameDayPrev?.valuesByNum?.[galponNum];
      if (!sameDayPrev || prevVal !== val) {
        updatedAtByNum[galponNum] = effectiveTs;
        if (sameDayPrev) {
          State.recentMqttChanges.set(`${def.plantId}|${galponNum}`, Date.now());
        }
      } else {
        updatedAtByNum[galponNum] = sameDayPrev.updatedAtByNum?.[galponNum] || sameDayPrev.receivedAt || effectiveTs;
      }
    }

    State.mqttDataByKey.set(def.key, {
      fecha: todayStr,
      valuesByNum,
      updatedAtByNum,
      total,
      raw,
      receivedAt: effectiveTs,
      isRetained,
      payloadFormat: parsedPayload.format,
      topic
    });
    State.lastMqttTopicLabel = def.label;
    anyChanged = true;
    changedPlantIds.add(def.plantId);
  }

  if (anyChanged) {
    persistMqttCache();
    flashMqttDot();
    updateMqttStatusLabel();
    renderAll({ animateChart: false });
    scheduleMqttFlashCleanup();
  }
}

let mqttFlashCleanupTimer = null;

function clearExpiredMqttCardFlashes() {
  const cutoff = Date.now() - 5500;
  for (const [k, ts] of State.recentMqttChanges.entries()) {
    if (ts <= cutoff) {
      State.recentMqttChanges.delete(k);
      document.querySelectorAll('.mgalpon-card.mqtt-flash').forEach((card) => {
        if (card.dataset.galponKey === k) {
          card.classList.remove('mqtt-flash');
        }
      });
    }
  }
}

function scheduleMqttFlashCleanup() {
  if (mqttFlashCleanupTimer) clearTimeout(mqttFlashCleanupTimer);
  mqttFlashCleanupTimer = setTimeout(() => {
    mqttFlashCleanupTimer = null;
    clearExpiredMqttCardFlashes();
  }, 5800);
}

function updateMqttStatusLabel() {
  const todayStr = getLocalDateStr();
  let receivedCount = 0;
  let latestIso = null;
  let latestLabel = '';

  for (const def of MQTT_TOPIC_DEFS) {
    const slot = State.mqttDataByKey.get(def.key);
    if (slot && slot.fecha === todayStr) {
      receivedCount++;
      if (slot.receivedAt && (!latestIso || slot.receivedAt > latestIso)) {
        latestIso = slot.receivedAt;
        latestLabel = def.label;
      }
    }
  }

  if (mqttClient && mqttClient.connected) {
    const labelName = latestLabel ? latestLabel.split('(')[0].trim() : (State.lastMqttTopicLabel ? State.lastMqttTopicLabel.split('(')[0].trim() : '');
    const timePart = latestIso
      ? ` · ${labelName ? labelName + ' ' : ''}${new Date(latestIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
      : '';
    setMqttVisual('online', `MQTT: ${receivedCount}/${MQTT_TOPIC_DEFS.length}${timePart}`);
  } else if (State.mqttCfg.enabled) {
    setMqttVisual('connecting', `MQTT (${receivedCount}/${MQTT_TOPIC_DEFS.length})`);
  } else {
    setMqttVisual('offline', 'MQTT desactivado');
  }

  renderMqttDebugList();
}

function renderMqttDebugList() {
  const el = document.getElementById('mqttDebugList');
  if (!el) return;
  const todayStr = getLocalDateStr();

  el.innerHTML = MQTT_TOPIC_DEFS.map((def) => {
    const topic = State.mqttCfg.topics[def.key] || def.defaultTopic;
    const slot = State.mqttDataByKey.get(def.key);
    const activeToday = slot && slot.fecha === todayStr;
    const hora = activeToday && slot.receivedAt
      ? new Date(slot.receivedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      : 'Sin datos hoy';
    const rawPreview = activeToday ? `${slot.raw} (= ${slot.total.toLocaleString()})` : '--';

    return `
      <div class="mqtt-dbg-row">
        <div class="mqtt-dbg-top">
          <span>${escapeHtml(def.label)}</span>
          <span>${escapeHtml(hora)}</span>
        </div>
        <div class="mqtt-dbg-val">${escapeHtml(topic)}</div>
        <div class="mqtt-dbg-val"><strong>${escapeHtml(rawPreview)}</strong></div>
      </div>
    `;
  }).join('');
}

function syncHoySourceButtons() {
  document.querySelectorAll('#hoySourceSeg .sseg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.source === State.hoySource);
  });
}

// =============================================================================
// GOOGLE OAUTH2 (GIS)
// =============================================================================
function initGisAuthClient() {
  if (typeof google !== 'undefined' && google.accounts?.oauth2) {
    gisTokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CONFIG.CLIENT_ID,
      scope: CONFIG.SCOPES,
      callback: async (res) => {
        if (res.error) {
          showToast('Error Google Auth: ' + res.error, 'error');
          return;
        }
        if (res.access_token) {
          State.accessToken = res.access_token;
          State.tokenExpiry = Date.now() + (parseInt(res.expires_in || '3600', 10) * 1000) - 60000;
          localStorage.setItem(CONFIG.STORAGE_KEYS.AUTH_TOKEN, State.accessToken);
          localStorage.setItem(CONFIG.STORAGE_KEYS.AUTH_EXPIRY, State.tokenExpiry.toString());
          localStorage.setItem(CONFIG.STORAGE_KEYS.SCOPE_VERSION, REQUIRED_SCOPE_VERSION);
          await onAuthenticated();
        }
      }
    });
  }
}

function loginWithGoogle() {
  if (!gisTokenClient) initGisAuthClient();
  const promptMode = localStorage.getItem(CONFIG.STORAGE_KEYS.SCOPE_VERSION) === REQUIRED_SCOPE_VERSION
    ? 'select_account'
    : 'consent select_account';
  if (gisTokenClient) {
    gisTokenClient.requestAccessToken({ prompt: promptMode });
  } else {
    const redirectUri = window.location.origin + window.location.pathname;
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
      `client_id=${encodeURIComponent(CONFIG.CLIENT_ID)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=token` +
      `&scope=${encodeURIComponent(CONFIG.SCOPES)}` +
      `&prompt=${encodeURIComponent(promptMode)}`;
    window.location.href = authUrl;
  }
}

async function checkUrlHashToken() {
  const hash = window.location.hash.substring(1);
  if (!hash) return false;
  const params = new URLSearchParams(hash);
  const token = params.get('access_token');
  const expiresIn = parseInt(params.get('expires_in') || '3600', 10);
  if (!token) return false;

  State.accessToken = token;
  State.tokenExpiry = Date.now() + (expiresIn * 1000) - 60000;
  localStorage.setItem(CONFIG.STORAGE_KEYS.AUTH_TOKEN, State.accessToken);
  localStorage.setItem(CONFIG.STORAGE_KEYS.AUTH_EXPIRY, State.tokenExpiry.toString());
  localStorage.setItem(CONFIG.STORAGE_KEYS.SCOPE_VERSION, REQUIRED_SCOPE_VERSION);
  window.history.replaceState(null, '', window.location.pathname);

  await onAuthenticated();
  return true;
}

async function onAuthenticated() {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${State.accessToken}` }
    });
    if (res.ok) {
      State.userInfo = await res.json();
      localStorage.setItem(CONFIG.STORAGE_KEYS.USER_INFO, JSON.stringify(State.userInfo));
    }
  } catch { }
  updateUserUI();
  hideLoginModal();
  showToast('Conectado a Google Drive', 'success');
  await cargarInicio8Dias();
}

function logoutGoogle() {
  State.accessToken = null;
  State.tokenExpiry = 0;
  State.userInfo = null;
  State.startupLoadedForDate = null;
  localStorage.removeItem(CONFIG.STORAGE_KEYS.AUTH_TOKEN);
  localStorage.removeItem(CONFIG.STORAGE_KEYS.AUTH_EXPIRY);
  localStorage.removeItem(CONFIG.STORAGE_KEYS.USER_INFO);
  updateUserUI();
  showLoginModal();
}

function showLoginModal() { document.getElementById('loginOverlay')?.classList.remove('hidden'); }
function hideLoginModal() { document.getElementById('loginOverlay')?.classList.add('hidden'); }

function updateUserUI() {
  const hasGoogle = !!(State.accessToken && Date.now() < State.tokenExpiry);
  document.getElementById('lblUserEmail').textContent = hasGoogle
    ? (State.userInfo?.email || 'Sesión Google activa')
    : 'Sin sesión';
  const btnLogout = document.getElementById('btnLogout');
  if (btnLogout) {
    btnLogout.textContent = hasGoogle ? 'Salir' : 'Entrar Google';
    btnLogout.classList.toggle('btn-m-danger', hasGoogle);
    btnLogout.classList.toggle('btn-m-green', !hasGoogle);
  }

  document.getElementById('inputFolderAlka1').value = State.folders.ALKA1;
  document.getElementById('inputFolderAlka2').value = State.folders.ALKA2;
  document.getElementById('inputFolderPalmas').value = State.folders.PALMAS;
  document.getElementById('selectPollSec').value = String(State.pollSec);

  const chkMqtt = document.getElementById('chkMqttEnabled');
  if (chkMqtt) chkMqtt.checked = !!State.mqttCfg.enabled;
  const inBroker = document.getElementById('inputMqttBroker');
  if (inBroker) inBroker.value = State.mqttCfg.brokerUrl;
  const inPx1 = document.getElementById('inputMqttTopicPx1');
  if (inPx1) inPx1.value = State.mqttCfg.topics.PX1;
  const inPx2 = document.getElementById('inputMqttTopicPx2');
  if (inPx2) inPx2.value = State.mqttCfg.topics.PX2;
  const inPx3 = document.getElementById('inputMqttTopicPx3');
  if (inPx3) inPx3.value = State.mqttCfg.topics.PX3;
  const inPalmas = document.getElementById('inputMqttTopicPalmas');
  if (inPalmas) inPalmas.value = State.mqttCfg.topics.PXPALMAS;

  renderMqttDebugList();
}

// =============================================================================
// DRIVE + GOOGLE SHEETS SYNC (INICIO: 8 DÍAS | DESPUÉS: SOLO HOY)
// =============================================================================
function parseIsoMs(iso) {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

async function googleApiFetchJson(url) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${State.accessToken}` }
  });
  if (res.status === 401) throw new Error('AUTH_EXPIRED');
  if (!res.ok) {
    const txt = await res.text();
    if (res.status === 403 && (/insufficient authentication scopes|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions/i.test(txt))) {
      throw new Error('SCOPE_UPGRADE_REQUIRED');
    }
    throw new Error(`HTTP ${res.status}: ${txt}`);
  }
  return res.json();
}

async function driveListByQuery(q, fields = 'nextPageToken,files(id,name,mimeType,modifiedTime)') {
  const files = [];
  let pageToken = null;
  do {
    let url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent(fields)}&orderBy=name desc&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true`;
    if (pageToken) url += `&pageToken=${encodeURIComponent(pageToken)}`;
    const data = await googleApiFetchJson(url);
    if (Array.isArray(data.files)) files.push(...data.files);
    pageToken = data.nextPageToken || null;
  } while (pageToken);
  return files;
}

function loadConsolidatedMetaCache() {
  try {
    return JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.CONSOLIDATED_META) || '{}');
  } catch {
    return {};
  }
}

function saveConsolidatedMetaCache(metaObj) {
  try {
    localStorage.setItem(CONFIG.STORAGE_KEYS.CONSOLIDATED_META, JSON.stringify(metaObj || {}));
  } catch { }
}

async function listCaucaConsolidatedSheets(neededMonthSet = null) {
  const rootFolders = await driveListByQuery(
    `'${CAUCA_CONSOLIDATED_FOLDER_ID}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed=false`,
    'nextPageToken,files(id,name)'
  );
  const yearSet = neededMonthSet && neededMonthSet.size > 0
    ? new Set(Array.from(neededMonthSet).map((mk) => mk.slice(0, 4)))
    : null;
  const yearFolders = rootFolders.filter((f) => {
    const y = String(f.name || '').trim();
    return /^\d{4}$/.test(y) && (!yearSet || yearSet.has(y));
  });
  const byMonthKey = new Map();

  for (const yf of yearFolders) {
    const yearStr = String(yf.name).trim();
    const sheets = await driveListByQuery(
      `'${yf.id}' in parents and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed=false`,
      'nextPageToken,files(id,name,modifiedTime)'
    );

    for (const f of sheets) {
      const m = String(f.name || '').trim().match(/^(?:Consolidado_)?CAUCA_(\d{4})_(\d{2})$/);
      if (!m || m[1] !== yearStr) continue;
      const monthNum = parseInt(m[2], 10);
      if (monthNum < 1 || monthNum > 12) continue;

      const monthKey = `${m[1]}-${m[2]}`;
      if (neededMonthSet && neededMonthSet.size > 0 && !neededMonthSet.has(monthKey)) continue;

      const expectedName = `CAUCA_${m[1]}_${m[2]}`;
      const prev = byMonthKey.get(monthKey);
      if (!prev || f.name === expectedName) {
        byMonthKey.set(monthKey, {
          year: m[1],
          mm: m[2],
          monthNum,
          monthKey,
          sheet: f
        });
      }
    }
  }

  return Array.from(byMonthKey.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
}

function normalizePlantDayRows(plant, rawRows) {
  const byNum = new Map();
  for (const r of (rawRows || [])) {
    const num = Number(r.numeroGalpon);
    if (!Number.isFinite(num)) continue;
    byNum.set(num, {
      numeroGalpon: num,
      codigoGalpon: String(r.codigoGalpon || '').trim() || `GALPON${num}`,
      nombreGalpon: String(r.nombreGalpon || '').trim() || `Galpón ${num}`,
      totalProduccion: Number(r.totalProduccion || 0)
    });
  }

  const galpones = [];
  const used = new Set();
  if (plant && Number.isFinite(plant.minGalpon) && Number.isFinite(plant.maxGalpon)) {
    for (let n = plant.minGalpon; n <= plant.maxGalpon; n++) {
      used.add(n);
      const found = byNum.get(n);
      galpones.push(found || {
        numeroGalpon: n,
        codigoGalpon: `GALPON${n}`,
        nombreGalpon: `Galpón ${n}`,
        totalProduccion: 0
      });
    }
  }

  for (const [n, row] of byNum.entries()) {
    if (!used.has(n)) galpones.push(row);
  }

  galpones.sort((a, b) => a.numeroGalpon - b.numeroGalpon);
  const totalPlanta = galpones.reduce((acc, g) => acc + Number(g.totalProduccion || 0), 0);
  return { galpones, totalPlanta };
}

function areDayRowsIdentical(existingGalpones, normalizedGalpones) {
  if (!Array.isArray(existingGalpones) || existingGalpones.length === 0) return false;
  if (existingGalpones.length !== normalizedGalpones.length) return false;

  const prevByNum = new Map(existingGalpones.map((g) => [Number(g.numeroGalpon), Number(g.totalProduccion || 0)]));
  for (const g of normalizedGalpones) {
    if (!prevByNum.has(g.numeroGalpon)) return false;
    if (prevByNum.get(g.numeroGalpon) !== Number(g.totalProduccion || 0)) return false;
  }
  return true;
}

function parseCaucaTabDays(plant, yearStr, mmStr, rows, todayStr, targetSet) {
  if (!Array.isArray(rows) || rows.length < 2) return [];

  const headers = rows[0] || [];
  const dayCols = [];
  for (let c = 2; c < headers.length; c++) {
    const m = String(headers[c] || '').trim().match(/^(\d{2})\/\d{2}$/);
    if (!m) continue;
    const dayNum = parseInt(m[1], 10);
    if (dayNum < 1 || dayNum > 31) continue;
    const fecha = `${yearStr}-${mmStr}-${String(dayNum).padStart(2, '0')}`;
    if (fecha >= todayStr) continue;
    if (targetSet && !targetSet.has(fecha)) continue;
    dayCols.push({ colIdx: c, fecha, hasAnyNumeric: false, rawRows: [] });
  }
  if (dayCols.length === 0) return [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const col0 = String(row[0] || '').trim();
    const code = String(row[1] || '').trim().toUpperCase();
    if (code === 'TOTAL' || col0.toUpperCase().startsWith('TOTAL')) continue;

    const gm = code.match(/^GALPON(\d+)$/) || col0.match(/(\d+)/);
    if (!gm) continue;
    const gNum = parseInt(gm[1], 10);
    if (gNum < plant.minGalpon || gNum > plant.maxGalpon) continue;

    for (const dc of dayCols) {
      const rawVal = row[dc.colIdx];
      if (rawVal === '' || rawVal === null || rawVal === undefined) continue;
      const numVal = typeof rawVal === 'number'
        ? rawVal
        : Number(String(rawVal).replace(/[^\d.-]/g, ''));
      if (!Number.isFinite(numVal)) continue;

      dc.hasAnyNumeric = true;
      dc.rawRows.push({
        numeroGalpon: gNum,
        codigoGalpon: code || `GALPON${gNum}`,
        nombreGalpon: col0 || `Galpón ${gNum}`,
        totalProduccion: Math.round(numVal)
      });
    }
  }

  const out = [];
  for (const dc of dayCols) {
    if (!dc.hasAnyNumeric) continue;
    const normalized = normalizePlantDayRows(plant, dc.rawRows);
    out.push({ fecha: dc.fecha, ...normalized });
  }
  return out;
}

async function fetchAndParseCaucaWorkbook(caucaItem, plantsList, todayStr, targetSet) {
  const ranges = plantsList.map((p) => `${p.sheetTabName}!A2:AZ200`);
  const qs = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(caucaItem.sheet.id)}/values:batchGet?${qs}&valueRenderOption=UNFORMATTED_VALUE`;
  const data = await googleApiFetchJson(url);
  const valueRanges = data?.valueRanges || [];

  const resultByPlant = new Map();
  for (let i = 0; i < plantsList.length; i++) {
    const plant = plantsList[i];
    const rows = valueRanges[i]?.values || [];
    resultByPlant.set(
      plant.id,
      parseCaucaTabDays(plant, caucaItem.year, caucaItem.mm, rows, todayStr, targetSet)
    );
  }
  return resultByPlant;
}

async function syncConsolidatedForPast8Days(rootCsvMapByPlant, targetDates, targetSet, todayStr, forceRefreshAll) {
  const neededMonths = new Set(targetDates.filter((f) => f < todayStr).map((f) => f.slice(0, 7)));
  if (neededMonths.size === 0) return { updated: 0, updatedKeys: new Set() };

  const workbooks = await listCaucaConsolidatedSheets(neededMonths);
  const wbMetaCache = loadConsolidatedMetaCache();
  const updatedKeys = new Set();
  let updated = 0;

  for (const wb of workbooks) {
    const pastDatesInMonth = targetDates.filter((f) => f < todayStr && f.startsWith(wb.monthKey));
    const knownWb = wbMetaCache[wb.sheet.id];
    const wbMod = wb.sheet.modifiedTime || '';
    const wbUnchanged = !forceRefreshAll
      && knownWb
      && knownWb.modifiedTime === wbMod
      && pastDatesInMonth.every((f) => PLANTS.every((p) => {
        const c = State.storeMap.get(`${p.id}|${f}`);
        return c && c.sourceType;
      }));

    if (wbUnchanged) continue;

    const parsedByPlant = await fetchAndParseCaucaWorkbook(wb, PLANTS, todayStr, targetSet);
    const wbModMs = parseIsoMs(wbMod);

    for (const plant of PLANTS) {
      const days = parsedByPlant.get(plant.id) || [];
      const plantCsvMap = rootCsvMapByPlant.get(plant.id);

      for (const day of days) {
        if (day.fecha >= todayStr || !targetSet.has(day.fecha)) continue;

        const rootCsv = plantCsvMap?.get(day.fecha);
        if (rootCsv && parseIsoMs(rootCsv.modifiedTime) > wbModMs) {
          // Si el CSV diario en Drive fue actualizado DESPUÉS del consolidado, prevalece el CSV en Fase 2
          continue;
        }

        const key = `${plant.id}|${day.fecha}`;
        const cached = State.storeMap.get(key);
        if (!forceRefreshAll && cached && cached.sourceType) {
          const cachedModMs = parseIsoMs(cached.modifiedTime);
          const sameConsolidated = cached.sourceType === 'CONSOLIDADO_CAUCA' && cached.modifiedTime === wbMod;
          if (sameConsolidated || (cachedModMs > wbModMs && areDayRowsIdentical(cached.galpones, day.galpones))) {
            continue;
          }
          if (cachedModMs >= wbModMs && areDayRowsIdentical(cached.galpones, day.galpones)) {
            continue;
          }
        }

        State.storeMap.set(key, {
          planta: plant.id,
          fecha: day.fecha,
          galpones: day.galpones,
          totalPlanta: day.totalPlanta,
          modifiedTime: wbMod,
          fileId: wb.sheet.id,
          sourceType: 'CONSOLIDADO_CAUCA'
        });
        updatedKeys.add(key);
        updated++;
      }
    }

    wbMetaCache[wb.sheet.id] = { modifiedTime: wbMod, monthKey: wb.monthKey };
  }

  saveConsolidatedMetaCache(wbMetaCache);
  return { updated, updatedKeys };
}

async function cargarInicio8Dias(forceRefreshAll = false) {
  if (!ensureValidSession() || State.isFetching) return;

  State.isFetching = true;
  setSyncVisual('syncing', 'Cargando Cauca 7d...');

  try {
    const todayStr = getLocalDateStr();
    const targetDates = getTarget8Dates(todayStr);
    const targetSet = new Set(targetDates);

    let downloaded = 0;

    // Fase 1: Listar todos los CSVs recientes de cada planta y quedarse siempre con el más reciente por fecha
    const rootCsvMapByPlant = new Map();
    await Promise.all(PLANTS.map(async (plant) => {
      const folderId = cleanFolderId(State.folders[plant.id]) || plant.defaultFolderId;
      const byDate = new Map();
      rootCsvMapByPlant.set(plant.id, byDate);
      if (!folderId) return;

      try {
        const q = `'${folderId}' in parents and mimeType != 'application/vnd.google-apps.folder' and trashed=false`;
        const files = await driveListByQuery(q, 'nextPageToken,files(id,name,modifiedTime)');
        for (const file of files) {
          const m = String(file.name).match(/(\d{4})(\d{2})(\d{2})\.csv$/i);
          if (!m) continue;
          const fecha = `${m[1]}-${m[2]}-${m[3]}`;
          if (!targetSet.has(fecha)) continue;

          const prev = byDate.get(fecha);
          if (!prev || parseIsoMs(file.modifiedTime) > parseIsoMs(prev.modifiedTime)) {
            byDate.set(fecha, file);
          }
        }
      } catch (e) {
        if (e.message === 'AUTH_EXPIRED' || e.message === 'SCOPE_UPGRADE_REQUIRED') throw e;
        console.warn(`Error listando ${plant.name}:`, e);
      }
    }));

    // Fase 2: Consolidados mensuales Cauca (CAUCA_YYYY_MM en Google Sheets para días < hoy)
    let updatedKeysByCauca = new Set();
    try {
      const consRes = await syncConsolidatedForPast8Days(
        rootCsvMapByPlant,
        targetDates,
        targetSet,
        todayStr,
        forceRefreshAll
      );
      downloaded += consRes.updated;
      updatedKeysByCauca = consRes.updatedKeys;
    } catch (e) {
      if (e.message === 'AUTH_EXPIRED' || e.message === 'SCOPE_UPGRADE_REQUIRED') throw e;
      console.warn('Aviso leyendo consolidados Cauca (usando CSVs):', e);
    }

    // Fase 3: CSVs diarios (Hoy + días pasados sin consolidar o modificados después del consolidado)
    await Promise.all(PLANTS.map(async (plant) => {
      const byDate = rootCsvMapByPlant.get(plant.id) || new Map();
      for (const [fecha, file] of byDate.entries()) {
        const key = `${plant.id}|${fecha}`;
        if (updatedKeysByCauca.has(key)) continue;

        const cached = State.storeMap.get(key);
        const isPast = fecha < todayStr;
        const fileModMs = parseIsoMs(file.modifiedTime);

        if (!forceRefreshAll && cached && cached.sourceType) {
          if (!isPast && cached.modifiedTime === (file.modifiedTime || '')) continue;
          if (isPast) {
            const localModMs = parseIsoMs(cached.modifiedTime);
            const csvIsNewer = fileModMs > 0 && localModMs > 0
              ? fileModMs > localModMs
              : (file.modifiedTime || '') > (cached.modifiedTime || '');
            if (!csvIsNewer) continue;
          }
        }

        try {
          const parsed = await downloadAndParseCsv(file.id, plant);
          if (parsed) {
            State.storeMap.set(key, {
              planta: plant.id,
              fecha,
              galpones: parsed.galpones,
              totalPlanta: parsed.totalPlanta,
              modifiedTime: file.modifiedTime || '',
              fileId: file.id,
              sourceType: 'CSV'
            });
            downloaded++;
          }
        } catch (e) {
          if (e.message === 'AUTH_EXPIRED' || e.message === 'SCOPE_UPGRADE_REQUIRED') throw e;
          console.warn(`Error descargando ${plant.name} (${fecha}):`, e);
        }
      }
    }));

    for (const [k, v] of Array.from(State.storeMap.entries())) {
      if (!targetSet.has(v.fecha)) State.storeMap.delete(k);
    }

    State.startupLoadedForDate = todayStr;
    persistCache();
    renderAll();
    setSyncVisual('ready', `Hoy (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`);

    if (downloaded > 0) {
      showToast(`Cauca cargado: ${downloaded} archivo(s)/registro(s) actualizados.`, 'success');
    }
  } catch (err) {
    handleDriveError(err);
  } finally {
    State.isFetching = false;
  }
}

async function refrescarSoloHoy(manual = false) {
  if (!ensureValidSession() || State.isFetching) return;

  const todayStr = getLocalDateStr();
  if (State.startupLoadedForDate !== todayStr) {
    await cargarInicio8Dias();
    return;
  }

  State.isFetching = true;
  setSyncVisual('syncing', 'Consultando hoy...');

  try {
    const ymd = todayStr.replace(/-/g, '');
    let updatedCount = 0;

    await Promise.all(PLANTS.map(async (plant) => {
      const folderId = cleanFolderId(State.folders[plant.id]) || plant.defaultFolderId;
      if (!folderId) return;

      try {
        const q = `'${folderId}' in parents and name contains '${ymd}.csv' and trashed=false`;
        const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,modifiedTime)&pageSize=10&supportsAllDrives=true&includeItemsFromAllDrives=true`;
        const data = await googleApiFetchJson(url);
        const candidates = data.files || [];
        if (candidates.length === 0) return;

        let file = candidates[0];
        for (const cand of candidates) {
          if (parseIsoMs(cand.modifiedTime) > parseIsoMs(file.modifiedTime)) {
            file = cand;
          }
        }

        const key = `${plant.id}|${todayStr}`;
        const existing = State.storeMap.get(key);
        if (existing && existing.sourceType && existing.modifiedTime === (file.modifiedTime || '')) return;

        const parsed = await downloadAndParseCsv(file.id, plant);
        if (parsed) {
          State.storeMap.set(key, {
            planta: plant.id,
            fecha: todayStr,
            galpones: parsed.galpones,
            totalPlanta: parsed.totalPlanta,
            modifiedTime: file.modifiedTime || '',
            fileId: file.id,
            sourceType: 'CSV'
          });
          updatedCount++;
        }
      } catch (e) {
        if (e.message === 'AUTH_EXPIRED' || e.message === 'SCOPE_UPGRADE_REQUIRED') throw e;
        console.warn(`Error hoy ${plant.name}:`, e);
      }
    }));

    if (updatedCount > 0) {
      persistCache();
      renderAll();
      if (manual) showToast(`Hoy actualizado (${updatedCount} planta(s)).`, 'success');
    } else if (manual) {
      showToast('Hoy ya está actualizado.', 'info');
    }

    setSyncVisual('ready', `Hoy (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`);
  } catch (err) {
    handleDriveError(err);
  } finally {
    State.isFetching = false;
  }
}

async function downloadAndParseCsv(fileId, plant = null) {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`, {
    headers: { Authorization: `Bearer ${State.accessToken}` }
  });
  if (res.status === 401) throw new Error('AUTH_EXPIRED');
  if (!res.ok) return null;
  return parseProductionCsv(await res.text(), plant);
}

function splitCsvLine(line) {
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQ = !inQ;
    else if (ch === ',' && !inQ) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

function parseProductionCsv(csvText, plant = null) {
  const clean = csvText.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length <= 1) return { galpones: [], totalPlanta: 0 };

  const galpones = [];
  let totalPlanta = null;

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 5) continue;
    const gCol = String(cols[1]).trim().toUpperCase();
    const codigo = String(cols[2]).trim();
    const nombre = String(cols[3]).trim();
    const val = parseInt(String(cols[4]).replace(/[^\d-]/g, ''), 10) || 0;

    if (gCol === 'TOTAL' || codigo === 'TOTAL') {
      totalPlanta = val;
    } else {
      const num = parseInt(gCol, 10);
      if (!isNaN(num)) {
        galpones.push({
          numeroGalpon: num,
          codigoGalpon: codigo || `GALPON${num}`,
          nombreGalpon: nombre || `Galpón ${num}`,
          totalProduccion: val
        });
      }
    }
  }

  if (plant) {
    return normalizePlantDayRows(plant, galpones);
  }

  galpones.sort((a, b) => a.numeroGalpon - b.numeroGalpon);
  if (totalPlanta === null) totalPlanta = galpones.reduce((s, g) => s + g.totalProduccion, 0);
  return { galpones, totalPlanta };
}

function ensureValidSession() {
  if (!State.accessToken || Date.now() >= State.tokenExpiry) {
    showLoginModal();
    return false;
  }
  return true;
}

function handleDriveError(err) {
  if (err.message === 'SCOPE_UPGRADE_REQUIRED') {
    localStorage.removeItem(CONFIG.STORAGE_KEYS.SCOPE_VERSION);
    logoutGoogle();
    showToast('Inicia sesión de nuevo para autorizar lectura de Google Sheets (una sola vez).', 'info');
  } else if (err.message === 'AUTH_EXPIRED') {
    logoutGoogle();
    showToast('Sesión expirada. Entra nuevamente.', 'error');
  } else {
    setSyncVisual('error', 'Error Drive');
    showToast('Error Drive: ' + err.message, 'error');
  }
}

function setSyncVisual(state, label) {
  const dot = document.getElementById('syncDot');
  const ico = document.getElementById('refreshIcon');
  const sub = document.getElementById('lblHeaderStatus');
  dot.classList.remove('syncing', 'error');
  ico.classList.remove('spin');
  if (state === 'syncing') { dot.classList.add('syncing'); ico.classList.add('spin'); }
  else if (state === 'error') dot.classList.add('error');
  if (sub && label) sub.textContent = label;
}

// =============================================================================
// RESOLUCIÓN DE FUENTE POR CADA DATO GALPÓN (SOLO HOY: AUTO / MQTT / ARCHIVOS)
// =============================================================================
function selectGalponReadingToday(driveItem, driveTime, mqttSlot, galponNum, mode) {
  const driveVal = driveItem ? Number(driveItem.totalProduccion || 0) : null;
  const hasMqtt = !!mqttSlot;
  const mqttVal = hasMqtt ? Number(mqttSlot.valuesByNum[galponNum] || 0) : null;
  const mqttTime = hasMqtt ? (mqttSlot.updatedAtByNum?.[galponNum] || mqttSlot.receivedAt) : null;

  if (mode === 'mqtt') {
    return {
      val: mqttVal ?? 0,
      source: hasMqtt ? 'MQTT' : 'NONE',
      updatedAt: mqttTime,
      diffVsDrive: 0
    };
  }

  if (mode === 'drive') {
    return {
      val: driveVal ?? 0,
      source: driveItem ? 'DRIVE' : 'NONE',
      updatedAt: driveTime,
      diffVsDrive: 0
    };
  }

  // Modo AUTO (automático por cada dato galpón):
  if (!hasMqtt && !driveItem) {
    return { val: 0, source: 'NONE', updatedAt: null, diffVsDrive: 0 };
  }
  if (hasMqtt && !driveItem) {
    return { val: mqttVal, source: 'MQTT', updatedAt: mqttTime, diffVsDrive: 0 };
  }
  if (!hasMqtt && driveItem) {
    return { val: driveVal, source: 'DRIVE', updatedAt: driveTime, diffVsDrive: 0 };
  }

  // Ambos existen para este galpón hoy:
  // Si MQTT trae 0 mientras Archivo ya tenía dato > 0 hoy, proteger dato de Archivo;
  // en otro caso preferir MQTT si es mensaje en vivo más reciente o un conteo >= Archivo.
  if (mqttVal === 0 && driveVal > 0) {
    return { val: driveVal, source: 'DRIVE', updatedAt: driveTime, diffVsDrive: 0 };
  }

  const isLiveNewer = !mqttSlot.isRetained && mqttTime && driveTime && mqttTime >= driveTime;
  if (isLiveNewer || mqttVal >= driveVal) {
    return {
      val: mqttVal,
      source: 'MQTT',
      updatedAt: mqttTime,
      diffVsDrive: driveVal > 0 ? (mqttVal - driveVal) : 0
    };
  }

  return { val: driveVal, source: 'DRIVE', updatedAt: driveTime, diffVsDrive: 0 };
}

function getEffectivePlantEntry(plantId, fecha) {
  const todayStr = getLocalDateStr();
  const driveEntry = State.storeMap.get(`${plantId}|${fecha}`);

  // Días anteriores a hoy siempre salen exclusivamente de archivos Drive
  if (fecha !== todayStr || State.hoySource === 'drive') {
    if (!driveEntry) {
      return { planta: plantId, fecha, galpones: [], totalPlanta: 0, modifiedTime: null, source: 'NONE' };
    }
    const galpones = (driveEntry.galpones || []).map((g) => ({
      ...g,
      source: 'DRIVE',
      updatedAt: driveEntry.modifiedTime || null,
      diffVsDrive: 0
    }));
    return { ...driveEntry, galpones, source: 'DRIVE' };
  }

  const driveByNum = new Map((driveEntry?.galpones || []).map((g) => [g.numeroGalpon, g]));
  const topicDefs = MQTT_TOPIC_DEFS.filter((d) => d.plantId === plantId);
  const galpones = [];
  let totalPlanta = 0;
  let mqttGalponCount = 0;
  let driveGalponCount = 0;
  let latestMod = null;
  let latestMqttMod = null;

  for (const def of topicDefs) {
    const slot = State.mqttDataByKey.get(def.key);
    const mqttSlot = slot && slot.fecha === todayStr ? slot : null;

    for (let n = def.minGalpon; n <= def.maxGalpon; n++) {
      const dMeta = driveByNum.get(n);
      const picked = selectGalponReadingToday(dMeta, driveEntry?.modifiedTime || null, mqttSlot, n, State.hoySource);

      if (picked.source === 'MQTT') {
        mqttGalponCount++;
        if (picked.updatedAt) {
          latestMqttMod = pickLatestIso(latestMqttMod, picked.updatedAt);
        }
      } else if (picked.source === 'DRIVE') {
        driveGalponCount++;
      }

      if (picked.updatedAt) {
        latestMod = pickLatestIso(latestMod, picked.updatedAt);
      }

      totalPlanta += picked.val;
      galpones.push({
        numeroGalpon: n,
        codigoGalpon: dMeta?.codigoGalpon || `GALPON${n}`,
        nombreGalpon: dMeta?.nombreGalpon || `Galpón ${n}`,
        totalProduccion: picked.val,
        source: picked.source,
        updatedAt: picked.updatedAt,
        diffVsDrive: picked.diffVsDrive
      });
    }
  }

  let source = 'NONE';
  if (mqttGalponCount > 0 && driveGalponCount > 0) source = 'MIX';
  else if (mqttGalponCount > 0) source = 'MQTT';
  else if (driveGalponCount > 0) source = 'DRIVE';

  // Si toda la planta proviene exclusivamente de Drive, conservar el total declarado del CSV
  if (source === 'DRIVE' && driveEntry) {
    return {
      ...driveEntry,
      galpones,
      source: 'DRIVE',
      latestMqttMod: null
    };
  }

  galpones.sort((a, b) => a.numeroGalpon - b.numeroGalpon);
  return { planta: plantId, fecha, galpones, totalPlanta, modifiedTime: latestMod, latestMqttMod, source };
}

function getSourceBadgeMeta(source) {
  if (source === 'MQTT') return { cls: 'src-mqtt', text: 'MQTT' };
  if (source === 'DRIVE') return { cls: 'src-drive', text: 'Archivo' };
  if (source === 'MIX') return { cls: 'src-mix', text: 'MQTT+Arch' };
  return { cls: 'src-none', text: 'Sin dato' };
}

function pickLatestIso(curIso, candIso) {
  if (!candIso) return curIso || null;
  const candMs = new Date(candIso).getTime();
  if (!Number.isFinite(candMs) || candMs <= 0) return curIso || null;
  if (!curIso) return candIso;
  const curMs = new Date(curIso).getTime();
  return !Number.isFinite(curMs) || candMs > curMs ? candIso : curIso;
}

function getMostRecentCardTimestampIso(entry) {
  let latestIso = null;
  for (const g of (entry?.galpones || [])) {
    if (g?.updatedAt) {
      latestIso = pickLatestIso(latestIso, g.updatedAt);
    }
  }
  return latestIso || entry?.modifiedTime || null;
}

/**
 * Calcula el estado del LED evaluando directamente una hora de actualización (card galpón, sección PX o planta):
 * - Verde (< 5 min)
 * - Amarillo (>= 5 min y < 10 min)
 * - Rojo (>= 10 min o sin actualización tras conectar)
 * - Verde-amarillo parpadeante (solo mientras conecta sin datos previos)
 */
function getTimestampFreshnessMeta(tsIso, nowMs = Date.now(), allowConnectingPending = true) {
  const tsMs = tsIso ? new Date(tsIso).getTime() : NaN;
  if (!Number.isFinite(tsMs) || tsMs <= 0) {
    if (allowConnectingPending && State.mqttState === 'connecting') {
      return {
        cls: 'led-pending',
        status: 'pending',
        tsIso: '',
        diffMin: null,
        title: 'Conectando / esperando datos...'
      };
    }
    return {
      cls: 'led-red',
      status: 'red',
      tsIso: '',
      diffMin: null,
      title: 'Sin actualización registrada hoy'
    };
  }

  const diffMin = Math.max(0, (nowMs - tsMs) / 60000);
  const minsInt = Math.floor(diffMin);
  const timeStr = new Date(tsMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  if (diffMin >= 10) {
    return {
      cls: 'led-red',
      status: 'red',
      tsIso,
      diffMin,
      title: `Última act.: ${timeStr} (hace ${minsInt} min · >=10 min)`
    };
  }
  if (diffMin >= 5) {
    return {
      cls: 'led-yellow',
      status: 'yellow',
      tsIso,
      diffMin,
      title: `Última act.: ${timeStr} (hace ${minsInt} min · 5-10 min)`
    };
  }
  return {
    cls: 'led-green',
    status: 'green',
    tsIso,
    diffMin,
    title: `Última act.: ${timeStr} (hace ${minsInt} min · al día)`
  };
}

function getPlantFreshnessMeta(plantId, entry, nowMs = Date.now()) {
  const latestCardIso = getMostRecentCardTimestampIso(entry);
  return getTimestampFreshnessMeta(latestCardIso, nowMs, true);
}

function applyLedElementState(el, freshness) {
  if (!el) return;
  el.classList.remove('led-green', 'led-yellow', 'led-red', 'led-pending');
  el.classList.add(freshness.cls);
  el.title = freshness.title;
  if (freshness.tsIso !== undefined && el.dataset && el.dataset.ledTs !== undefined) {
    el.dataset.ledTs = freshness.tsIso || '';
  }
}

function updateAllPlantFreshnessLeds() {
  const todayStr = getLocalDateStr();
  const nowMs = Date.now();
  const targets = [
    { id: 'ALKA1', heroLed: 'ledHeroAlka1', chipLed: 'ledChipAlka1' },
    { id: 'ALKA2', heroLed: 'ledHeroAlka2', chipLed: 'ledChipAlka2' },
    { id: 'PALMAS', heroLed: 'ledHeroPalmas', chipLed: 'ledChipPalmas' }
  ];
  for (const t of targets) {
    const entry = getEffectivePlantEntry(t.id, todayStr);
    const freshness = getPlantFreshnessMeta(t.id, entry, nowMs);
    applyLedElementState(document.getElementById(t.heroLed), freshness);
    applyLedElementState(document.getElementById(t.chipLed), freshness);
    const blockLed = document.querySelector(`.plant-block[data-planta="${t.id}"] .pb-right .plant-led`);
    applyLedElementState(blockLed, freshness);
  }

  document.querySelectorAll('[data-led-ts]').forEach((el) => {
    const tsIso = el.dataset.ledTs || null;
    applyLedElementState(el, getTimestampFreshnessMeta(tsIso, nowMs, true));
  });
}

// =============================================================================
// RENDERIZADO MÓVIL CAUCA
// =============================================================================
function getVisiblePlants() {
  return State.selectedPlant === 'TODAS' ? PLANTS : PLANTS.filter((p) => p.id === State.selectedPlant);
}

function getDayTotalForVisible(fecha) {
  let total = 0;
  let activos = 0;
  for (const p of getVisiblePlants()) {
    const entry = getEffectivePlantEntry(p.id, fecha);
    if (entry) {
      total += Number(entry.totalPlanta || 0);
      activos += (entry.galpones || []).filter((g) => g.totalProduccion > 0).length;
    }
  }
  return { total, activos };
}

const HERO_LAST_SHOWN = {
  fecha: null,
  scope: null,
  totalHoy: null,
  alka1: null,
  alka2: null,
  palmas: null
};
const HERO_FLASH_TIMERS = new WeakMap();

/**
 * Dispara animación visual temporal cuando cambia un valor numérico en la tarjeta hero.
 * Reinicia limpiamente la animación CSS si llegan actualizaciones seguidas.
 */
function triggerHeroChangeEffect(el) {
  if (!el) return;
  const prevTimer = HERO_FLASH_TIMERS.get(el);
  if (prevTimer) clearTimeout(prevTimer);

  el.classList.remove('val-changed');
  void el.offsetWidth;
  el.classList.add('val-changed');

  const tid = setTimeout(() => {
    el.classList.remove('val-changed');
    HERO_FLASH_TIMERS.delete(el);
  }, 1900);
  HERO_FLASH_TIMERS.set(el, tid);
}

/**
 * Actualiza el total y las 3 píldoras (ALKA 1, ALKA 2, PALMAS) disparando efecto solo cuando cambia el dato.
 */
function updateHeroMetricsUi(todayStr, scope, totalHoy, totalAlka1, totalAlka2, totalPalmas) {
  const elTotal = document.getElementById('lblHeroTotal');
  const elAlka1 = document.getElementById('lblHoyAlka1');
  const elAlka2 = document.getElementById('lblHoyAlka2');
  const elPalmas = document.getElementById('lblHoyPalmas');

  elAlka1.textContent = totalAlka1.toLocaleString();
  elAlka2.textContent = totalAlka2.toLocaleString();
  elPalmas.textContent = totalPalmas.toLocaleString();
  elTotal.textContent = totalHoy.toLocaleString();

  if (HERO_LAST_SHOWN.fecha === todayStr) {
    if (HERO_LAST_SHOWN.scope === scope && HERO_LAST_SHOWN.totalHoy !== totalHoy) {
      triggerHeroChangeEffect(elTotal);
    }
    if (HERO_LAST_SHOWN.alka1 !== totalAlka1) {
      triggerHeroChangeEffect(elAlka1.closest('.hp-pill'));
    }
    if (HERO_LAST_SHOWN.alka2 !== totalAlka2) {
      triggerHeroChangeEffect(elAlka2.closest('.hp-pill'));
    }
    if (HERO_LAST_SHOWN.palmas !== totalPalmas) {
      triggerHeroChangeEffect(elPalmas.closest('.hp-pill'));
    }
  }

  HERO_LAST_SHOWN.fecha = todayStr;
  HERO_LAST_SHOWN.scope = scope;
  HERO_LAST_SHOWN.totalHoy = totalHoy;
  HERO_LAST_SHOWN.alka1 = totalAlka1;
  HERO_LAST_SHOWN.alka2 = totalAlka2;
  HERO_LAST_SHOWN.palmas = totalPalmas;
}

/**
 * Construye las tarjetas y el resumen (total y fuente) para una sección de producción (PX1/PX2/PX3/Palmas).
 */
function buildPlantSectionRender(plant, section, byNum, recentCutoff) {
  const cards = [];
  let sectionTotal = 0;
  let sectionDiff = 0;
  let mqttCount = 0;
  let driveCount = 0;
  let latestUpdatedAt = null;
  const nowMs = Date.now();

  for (let n = section.minGalpon; n <= section.maxGalpon; n++) {
    const g = byNum.get(n);
    const val = Number(g?.totalProduccion || 0);
    sectionTotal += val;

    const gSrc = g?.source || 'NONE';
    if (gSrc === 'MQTT') {
      mqttCount++;
      if (g?.diffVsDrive > 0) sectionDiff += g.diffVsDrive;
    } else if (gSrc === 'DRIVE') {
      driveCount++;
    }

    if (g?.updatedAt) {
      latestUpdatedAt = pickLatestIso(latestUpdatedAt, g.updatedAt);
    }

    const recentTs = State.recentMqttChanges.get(`${plant.id}|${n}`) || 0;
    const isFlash = gSrc === 'MQTT' && recentTs > recentCutoff;
    const tsMs = g?.updatedAt ? new Date(g.updatedAt).getTime() : NaN;
    const gTimeStr = Number.isFinite(tsMs) && tsMs > 0
      ? new Date(tsMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';
    const gFreshness = getTimestampFreshnessMeta(g?.updatedAt || null, nowMs, true);

    const hasDiff = gSrc === 'MQTT' && g?.diffVsDrive > 0;
    const tagHtml = hasDiff
      ? `<span class="mgalpon-tag tag-mqtt">+${g.diffVsDrive.toLocaleString()}</span>`
      : '';

    let srcLabel = 'Sin dato';
    let metaCls = 'is-none-txt';
    if (gSrc === 'MQTT') {
      srcLabel = 'MQTT';
      metaCls = 'is-mqtt-txt';
    } else if (gSrc === 'DRIVE') {
      srcLabel = 'Archivo';
      metaCls = 'is-drive-txt';
    }

    const metaHtml = `
      <div class="mgalpon-meta ${metaCls}">
        ${gTimeStr ? `<span class="mgalpon-meta-time">${escapeHtml(gTimeStr)}</span>` : ''}
        <span class="mgalpon-meta-src">${escapeHtml(srcLabel)}</span>
      </div>
    `;

    cards.push(`
      <div class="mgalpon-card p-${plant.id} ${val === 0 ? 'zero' : ''} ${gSrc === 'MQTT' ? 'is-mqtt' : ''} ${isFlash ? 'mqtt-flash' : ''}" data-galpon-key="${plant.id}|${n}">
        <div class="mgalpon-top">
          <span class="mgalpon-name-wrap">
            <span class="plant-led mini-led ${gFreshness.cls}" data-led-ts="${escapeHtml(gFreshness.tsIso)}" title="${escapeHtml(gFreshness.title)}"></span>
            <span class="mgalpon-name">${escapeHtml(g?.nombreGalpon || `Galpón ${n}`)}</span>
          </span>
          ${tagHtml}
        </div>
        <div class="mgalpon-main-row">
          <div class="mgalpon-val">${val.toLocaleString()}</div>
          ${metaHtml}
        </div>
      </div>
    `);
  }

  let sectionSource = 'NONE';
  if (mqttCount > 0 && driveCount > 0) sectionSource = 'MIX';
  else if (mqttCount > 0) sectionSource = 'MQTT';
  else if (driveCount > 0) sectionSource = 'DRIVE';

  return { cardsHtml: cards.join(''), total: sectionTotal, diff: sectionDiff, source: sectionSource, latestUpdatedAt };
}

function renderAll(options = {}) {
  const animateChart = options.animateChart !== false;
  const todayStr = getLocalDateStr();
  const targetDates = getTarget8Dates(todayStr);
  const visiblePlants = getVisiblePlants();

  const todayAlka1 = getEffectivePlantEntry('ALKA1', todayStr);
  const todayAlka2 = getEffectivePlantEntry('ALKA2', todayStr);
  const todayPalmas = getEffectivePlantEntry('PALMAS', todayStr);

  const totalAlka1 = Number(todayAlka1?.totalPlanta || 0);
  const totalAlka2 = Number(todayAlka2?.totalPlanta || 0);
  const totalPalmas = Number(todayPalmas?.totalPlanta || 0);

  const { total: totalHoy } = getDayTotalForVisible(todayStr);

  let latestMod = null;
  let hasAnyMqttVisible = false;
  for (const p of visiblePlants) {
    const pEntry = getEffectivePlantEntry(p.id, todayStr);
    if (pEntry?.source === 'MQTT' || pEntry?.source === 'MIX') hasAnyMqttVisible = true;
    const mt = pEntry?.modifiedTime;
    if (mt && (!latestMod || mt > latestMod)) latestMod = mt;
  }

  const labelScope = State.selectedPlant === 'TODAS' ? 'SECCIONAL CAUCA' : visiblePlants[0].name;
  const modeLabel = State.hoySource === 'mqtt' ? 'MQTT' : State.hoySource === 'drive' ? 'ARCHIVOS' : 'AUTO';
  document.getElementById('lblHoyFecha').textContent = `${labelScope} · ${todayStr} · ${modeLabel}`;
  document.getElementById('lblExportHoyTitle').textContent = `Exportar reporte de Hoy (${labelScope})`;
  document.getElementById('lblUltimaHora').textContent = latestMod
    ? `${hasAnyMqttVisible ? 'MQTT' : 'Act.'} ${new Date(latestMod).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : '--:--';
  updateHeroMetricsUi(todayStr, State.selectedPlant, totalHoy, totalAlka1, totalAlka2, totalPalmas);
  updateAllPlantFreshnessLeds();

  const recentCutoff = Date.now() - 5500;

  // Render galpones por planta y secciones de producción (dividiendo PX1 y PX2 en ALKA 1)
  const blocksHtml = visiblePlants.map((plant) => {
    const entry = getEffectivePlantEntry(plant.id, todayStr);
    const totalP = Number(entry?.totalPlanta || 0);
    const badge = getSourceBadgeMeta(entry?.source);
    const freshness = getPlantFreshnessMeta(plant.id, entry);
    const byNum = new Map((entry?.galpones || []).map((g) => [g.numeroGalpon, g]));
    const sections = plant.sections || [{ key: plant.id, title: plant.prodLabel, rangeLabel: plant.rangeLabel, minGalpon: plant.minGalpon, maxGalpon: plant.maxGalpon }];
    const splitBySection = sections.length > 1;

    const renderedSections = sections.map((sec) => ({
      sec,
      rendered: buildPlantSectionRender(plant, sec, byNum, recentCutoff)
    }));
    const totalDiffP = renderedSections.reduce((s, item) => s + item.rendered.diff, 0);

    const sectionsHtml = renderedSections.map(({ sec, rendered }) => {
      if (!splitBySection) {
        return `<div class="galpones-mobile-grid">${rendered.cardsHtml}</div>`;
      }
      const secBadge = getSourceBadgeMeta(rendered.source);
      const secFreshness = getTimestampFreshnessMeta(rendered.latestUpdatedAt, Date.now(), true);
      return `
        <div class="prod-subsection">
          <div class="prod-subhead">
            <span class="prod-sub-title">${escapeHtml(sec.title)} (${sec.rangeLabel})</span>
            <div class="prod-sub-right">
              <span class="plant-led sec-led ${secFreshness.cls}" data-led-ts="${escapeHtml(secFreshness.tsIso)}" title="${escapeHtml(secFreshness.title)}"></span>
              <span class="src-pill ${secBadge.cls}">${secBadge.text}</span>
              <div class="pb-total-box">
                <div class="prod-sub-total">${rendered.total.toLocaleString()} huevos</div>
                ${rendered.diff > 0 ? `<div class="pb-diff">(+${rendered.diff.toLocaleString()})</div>` : ''}
              </div>
            </div>
          </div>
          <div class="galpones-mobile-grid">${rendered.cardsHtml}</div>
        </div>
      `;
    }).join('');

    return `
      <div class="plant-block" data-planta="${plant.id}">
        <div class="plant-block-head">
          <div class="pb-title">
            <span class="pb-dot" style="background:${plant.color};"></span>
            <div class="pb-name-col">
              <span class="pb-name">${plant.name} (${plant.rangeLabel})</span>
              <span class="pb-prod-lbl">${escapeHtml(plant.prodLabel)}</span>
            </div>
          </div>
          <div class="pb-right">
            <span class="plant-led ${freshness.cls}" title="${escapeHtml(freshness.title)}"></span>
            <span class="src-pill ${badge.cls}">${badge.text}</span>
            <div class="pb-total-box">
              <div class="pb-total">${totalP.toLocaleString()} huevos</div>
              ${totalDiffP > 0 ? `<div class="pb-diff">(+${totalDiffP.toLocaleString()})</div>` : ''}
            </div>
          </div>
        </div>
        ${sectionsHtml}
      </div>
    `;
  }).join('');

  document.getElementById('contenedorGalponesHoy').innerHTML = blocksHtml;
  renderWeekView(targetDates, todayStr, visiblePlants, labelScope, { animateChart });
}

const WEEK_VIEW_CACHE = {
  lastChartSignature: null,
  lastListSignature: null
};

function renderWeekView(targetDates, todayStr, visiblePlants, labelScope, options = {}) {
  const animateChart = options.animateChart !== false;
  const ascDates = [...targetDates].reverse();
  const labels = ascDates.map((f) => (f === todayStr ? 'Hoy' : f.slice(5)));

  const nextSeries = visiblePlants.map((p) => ({
    id: p.id,
    label: p.name,
    color: p.color,
    data: ascDates.map((f) => Number(getEffectivePlantEntry(p.id, f)?.totalPlanta || 0))
  }));
  const dataSignature = JSON.stringify({
    scope: labelScope,
    labels,
    series: nextSeries.map((s) => ({ id: s.id, data: s.data }))
  });

  if (State.chart && WEEK_VIEW_CACHE.lastChartSignature !== dataSignature) {
    WEEK_VIEW_CACHE.lastChartSignature = dataSignature;

    const currentDatasets = State.chart.data.datasets || [];
    const currentIds = currentDatasets.map((d) => d._plantId).join(',');
    const nextIds = nextSeries.map((s) => s.id).join(',');
    const currentLabelsJson = JSON.stringify(State.chart.data.labels || []);
    const sameStructure = currentDatasets.length === nextSeries.length
      && currentIds === nextIds
      && currentLabelsJson === JSON.stringify(labels);

    if (sameStructure) {
      for (let i = 0; i < nextSeries.length; i++) {
        currentDatasets[i].data = nextSeries[i].data;
      }
      State.chart.update(animateChart ? undefined : 'none');
    } else {
      State.chart.data.labels = labels;
      State.chart.data.datasets = nextSeries.map((s) => ({
        _plantId: s.id,
        label: s.label,
        data: s.data,
        backgroundColor: s.color,
        borderRadius: 4,
        maxBarThickness: 28
      }));
      State.chart.options.scales.y.grace = (labels.length > 0 && labels.length <= MAX_BARS_FOR_VALUE_LABELS) ? '12%' : 0;
      State.chart.update();
    }
  }

  if (WEEK_VIEW_CACHE.lastListSignature === dataSignature) {
    return;
  }
  WEEK_VIEW_CACHE.lastListSignature = dataSignature;

  const dayTotals = ascDates.map((f) => getDayTotalForVisible(f).total);
  const totalSemana = dayTotals.reduce((a, b) => a + b, 0);
  const diasConDato = dayTotals.filter((v) => v > 0).length;
  const promSemana = diasConDato > 0 ? Math.round(totalSemana / diasConDato) : 0;

  document.getElementById('lbl7DiasTitle').textContent = `${labelScope} · Hoy + 7 Días`;
  document.getElementById('lblRango7Dias').textContent = `${ascDates[0].slice(5)} → ${todayStr.slice(5)}`;
  document.getElementById('lblTotalSemana').textContent = totalSemana.toLocaleString();
  document.getElementById('lblPromSemana').textContent = promSemana.toLocaleString();
  document.getElementById('lblDiasCargados').textContent = `${diasConDato} / 8`;

  const listaEl = document.getElementById('lista7Dias');
  const expandedDates = new Set(
    Array.from(listaEl.querySelectorAll('.day-item'))
      .filter((el) => !el.querySelector('.day-detail')?.classList.contains('hidden'))
      .map((el) => el.dataset.fecha)
      .filter(Boolean)
  );

  const listHtml = targetDates.map((f) => {
    const isToday = f === todayStr;
    const { total } = getDayTotalForVisible(f);
    const isOpen = expandedDates.has(f);

    const plantDetails = visiblePlants.map((p) => {
      const e = getEffectivePlantEntry(p.id, f);
      const pTotal = Number(e?.totalPlanta || 0);
      const byNum = new Map((e?.galpones || []).map((g) => [g.numeroGalpon, g.totalProduccion]));
      const cells = [];
      for (let n = p.minGalpon; n <= p.maxGalpon; n++) {
        cells.push(`<div class="day-detail-cell"><span>G${n}</span><strong>${Number(byNum.get(n) || 0).toLocaleString()}</strong></div>`);
      }
      return `
        <div class="day-plant-subhead">
          <span>${p.name}</span>
          <span>${pTotal.toLocaleString()}</span>
        </div>
        <div class="day-detail-grid">${cells.join('')}</div>
      `;
    }).join('');

    return `
      <div class="day-item ${isToday ? 'is-today' : ''}" data-fecha="${f}">
        <button class="day-row-btn" onclick="this.nextElementSibling.classList.toggle('hidden')">
          <div class="day-left">
            <strong>${isToday ? `${f} (Hoy)` : formatFriendlyDate(f)}</strong>
            <span>Toca para ver desglose</span>
          </div>
          <div class="day-right">
            <strong>${total.toLocaleString()}</strong>
            <span>huevos</span>
          </div>
        </button>
        <div class="day-detail ${isOpen ? '' : 'hidden'}">
          ${plantDetails}
          <div class="day-detail-actions">
            <button type="button" class="btn-m btn-m-outline btn-day-export" data-export-csv="${f}">&#128196; Plano (.csv)</button>
            <button type="button" class="btn-m btn-m-green btn-day-export" data-export-xlsx="${f}">&#128202; Excel (.xlsx)</button>
            <button type="button" class="btn-m btn-m-outline btn-day-export" data-export-galpon-csv="${f}">&#127968; Por Galpón (.csv)</button>
            <button type="button" class="btn-m btn-m-blue btn-day-export" data-export-galpon-xlsx="${f}">&#127968; Por Galpón (.xlsx)</button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  listaEl.innerHTML = listHtml;
}

function formatFriendlyDate(dateStr) {
  const d = new Date(dateStr + 'T12:00:00');
  const dias = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  return `${dias[d.getDay()]} ${dateStr}`;
}

const MAX_BARS_FOR_VALUE_LABELS = 15;

function formatChartBarValue(val) {
  const n = Number(val || 0);
  if (n >= 999500) return `${(n / 1000000).toFixed(2)} M`;
  if (n >= 100000) return `${Math.round(n / 1000)} k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)} k`;
  return `${Math.round(n)}`;
}

const barValueLabelsPlugin = {
  id: 'barValueLabels',
  afterDatasetsDraw(chart) {
    const labels = chart.data?.labels;
    const labelCount = Array.isArray(labels) ? labels.length : 0;
    if (labelCount === 0 || labelCount > MAX_BARS_FOR_VALUE_LABELS) return;

    const { ctx, chartArea } = chart;
    if (!chartArea) return;

    const datasets = chart.data?.datasets || [];
    const fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

    ctx.save();
    ctx.textAlign = 'center';

    for (let i = 0; i < labelCount; i++) {
      let total = 0;
      let topMostY = Infinity;
      let centerX = null;
      const segments = [];

      for (let dsIdx = 0; dsIdx < datasets.length; dsIdx++) {
        if (!chart.isDatasetVisible(dsIdx)) continue;
        const meta = chart.getDatasetMeta(dsIdx);
        if (!meta || meta.hidden) continue;

        const raw = datasets[dsIdx].data?.[i];
        const val = Number(raw || 0);
        if (raw === null || raw === undefined || val <= 0) continue;

        const bar = meta.data?.[i];
        if (!bar || bar.skip) continue;

        total += val;
        if (bar.y < topMostY) topMostY = bar.y;
        if (centerX === null) centerX = bar.x;

        const segH = Math.abs((bar.base ?? bar.y) - bar.y);
        segments.push({ plantId: datasets[dsIdx]._plantId, val, bar, segH });
      }

      if (total <= 0 || centerX === null || !Number.isFinite(topMostY)) continue;

      if (segments.length > 1) {
        for (const seg of segments) {
          const segW = Math.abs(seg.bar.width || 0);
          if (seg.segH < 18 || segW < 34) continue;

          const midY = (seg.bar.y + (seg.bar.base ?? seg.bar.y)) / 2;
          ctx.font = `700 8.5px ${fontFamily}`;
          ctx.fillStyle = seg.plantId === 'ALKA2' ? '#0f172a' : '#ffffff';
          ctx.textBaseline = 'middle';
          ctx.fillText(formatChartBarValue(seg.val), seg.bar.x, midY);
        }
      }

      ctx.font = `800 9.5px ${fontFamily}`;
      ctx.fillStyle = '#0f172a';
      ctx.textBaseline = 'bottom';
      const totalY = Math.max(chartArea.top + 11, topMostY - 4);
      ctx.fillText(formatChartBarValue(total), centerX, totalY);
    }

    ctx.restore();
  }
};

function initChart() {
  const ctx = document.getElementById('chart7Dias').getContext('2d');
  State.chart = new Chart(ctx, {
    type: 'bar',
    plugins: [barValueLabelsPlugin],
    data: { labels: [], datasets: [] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const val = Number(ctx.parsed?.y || 0);
              return ` ${ctx.dataset.label}: ${val.toLocaleString()} huevos`;
            },
            footer: (items) => {
              if (!items || items.length === 0) return '';
              const chart = items[0].chart;
              const idx = items[0].dataIndex;
              let total = 0;
              chart.data.datasets.forEach((ds, i) => {
                if (chart.isDatasetVisible(i)) {
                  total += Number(ds.data[idx] || 0);
                }
              });
              return `Total: ${total.toLocaleString()} huevos`;
            }
          }
        }
      },
      scales: {
        x: { stacked: true, grid: { display: false }, ticks: { font: { size: 10, weight: 'bold' } } },
        y: {
          stacked: true,
          beginAtZero: true,
          grace: '12%',
          ticks: { font: { size: 10 }, callback: (v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v) }
        }
      }
    }
  });
}

// =============================================================================
// EXPORTACIONES (HOY Y DISPONIBLES -> PLANO CSV Y EXCEL XLSX)
// =============================================================================
function resolveExportScope(scope) {
  const todayStr = getLocalDateStr();
  if (scope === true) {
    return { dates: [todayStr], prefix: `Hoy_${State.selectedPlant}_${todayStr}` };
  }
  if (typeof scope === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(scope)) {
    return { dates: [scope], prefix: `Dia_${State.selectedPlant}_${scope}` };
  }
  return { dates: getTarget8Dates(todayStr), prefix: `7Dias_${State.selectedPlant}_${todayStr}` };
}

function getRowsForExport(scope) {
  const { dates } = resolveExportScope(scope);
  const visiblePlants = getVisiblePlants();
  const entries = [];

  for (const fecha of dates) {
    for (const p of visiblePlants) {
      const entry = getEffectivePlantEntry(p.id, fecha);
      if (entry && entry.source !== 'NONE' && (entry.galpones?.length > 0 || entry.totalPlanta > 0)) {
        entries.push(entry);
      }
    }
  }
  return entries.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.planta.localeCompare(b.planta));
}

function exportPlainCsv(scope) {
  const entries = getRowsForExport(scope);
  if (entries.length === 0) {
    showToast('No hay datos para exportar.', 'error');
    return;
  }

  const sep = document.getElementById('selectCsvSep').value || ',';
  const lines = [['Planta', 'Fecha', 'Galpon', 'Codigo_Galpon', 'Nombre_Galpon', 'Total_Produccion'].join(sep)];

  const byDate = new Map();
  for (const e of entries) {
    if (!byDate.has(e.fecha)) byDate.set(e.fecha, []);
    byDate.get(e.fecha).push(e);
  }

  for (const fecha of Array.from(byDate.keys()).sort()) {
    let totalCauca = 0;
    for (const dayEntry of byDate.get(fecha)) {
      for (const g of (dayEntry.galpones || [])) {
        lines.push([dayEntry.planta, fecha, g.numeroGalpon, g.codigoGalpon, g.nombreGalpon, g.totalProduccion].join(sep));
      }
      lines.push([dayEntry.planta, fecha, 'SUBTOTAL', `TOTAL_${dayEntry.planta}`, `TOTAL ${dayEntry.planta}`, dayEntry.totalPlanta].join(sep));
      totalCauca += Number(dayEntry.totalPlanta || 0);
    }
    lines.push(['CAUCA', fecha, 'TOTAL', 'TOTAL_CAUCA', 'TOTAL SECCIONAL CAUCA', totalCauca].join(sep));
  }

  const { prefix } = resolveExportScope(scope);
  const filename = `KIKES_CAUCA_${prefix}.csv`;

  triggerDownload(new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }), filename);
  showToast(`Plano exportado: ${filename}`, 'success');
}

function exportExcel(scope) {
  const entries = getRowsForExport(scope);
  if (entries.length === 0) {
    showToast('No hay datos para exportar.', 'error');
    return;
  }
  if (typeof XLSX === 'undefined') {
    showToast('Librería XLSX no disponible.', 'error');
    return;
  }

  const byDate = new Map();
  const detalle = [];
  for (const e of entries) {
    if (!byDate.has(e.fecha)) byDate.set(e.fecha, { Fecha: e.fecha, ALKA_1: 0, ALKA_2: 0, ALKA_PALMAS: 0, Total_Cauca: 0 });
    const sumRow = byDate.get(e.fecha);
    const val = Number(e.totalPlanta || 0);
    if (e.planta === 'ALKA1') sumRow.ALKA_1 += val;
    else if (e.planta === 'ALKA2') sumRow.ALKA_2 += val;
    else if (e.planta === 'PALMAS') sumRow.ALKA_PALMAS += val;
    sumRow.Total_Cauca += val;

    for (const g of (e.galpones || [])) {
      detalle.push({
        Planta: e.planta,
        Fecha: e.fecha,
        Galpon: g.numeroGalpon,
        Codigo: g.codigoGalpon,
        Nombre: g.nombreGalpon,
        Total_Produccion: g.totalProduccion
      });
    }
  }

  const resumen = Array.from(byDate.values()).sort((a, b) => b.Fecha.localeCompare(a.Fecha));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumen), 'Resumen_Cauca');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detalle), 'Detalle_Galpones');

  const { prefix } = resolveExportScope(scope);
  const filename = `KIKES_CAUCA_${prefix}.xlsx`;
  XLSX.writeFile(wb, filename);
  showToast(`Excel exportado: ${filename}`, 'success');
}

function buildGalponDividedData(scope) {
  const entries = getRowsForExport(scope);
  if (entries.length === 0) {
    showToast('No hay datos para exportar.', 'error');
    return null;
  }

  const { dates, prefix } = resolveExportScope(scope);
  const datesAsc = dates.slice().sort();
  const isMultiDay = datesAsc.length > 1;
  const visiblePlants = getVisiblePlants();

  const entryMap = new Map();
  for (const e of entries) {
    entryMap.set(`${e.planta}|${e.fecha}`, e);
  }

  const colHeaders = ['Planta', 'Galpon', 'Codigo', 'Nombre', ...datesAsc, ...(isMultiDay ? ['Total'] : [])];
  const sections = [];
  const aoa = [];
  const caucaByDate = new Map(datesAsc.map((f) => [f, 0]));

  for (const p of visiblePlants) {
    const byDateGalpon = new Map();
    const galponMeta = new Map();
    for (const f of datesAsc) {
      const e = entryMap.get(`${p.id}|${f}`);
      const m = new Map();
      for (const g of (e?.galpones || [])) {
        m.set(g.numeroGalpon, Number(g.totalProduccion || 0));
        if (!galponMeta.has(g.numeroGalpon)) {
          galponMeta.set(g.numeroGalpon, {
            codigo: g.codigoGalpon || `GALPON${g.numeroGalpon}`,
            nombre: g.nombreGalpon || `Galpón ${g.numeroGalpon}`
          });
        }
      }
      byDateGalpon.set(f, m);
    }

    const plantSubtotals = new Map(datesAsc.map((f) => [f, 0]));
    const plantRows = [];

    for (let n = p.minGalpon; n <= p.maxGalpon; n++) {
      const meta = galponMeta.get(n) || { codigo: `GALPON${n}`, nombre: `Galpón ${n}` };
      let rowTotal = 0;
      const dateVals = datesAsc.map((f) => {
        const val = byDateGalpon.get(f)?.get(n) || 0;
        rowTotal += val;
        plantSubtotals.set(f, plantSubtotals.get(f) + val);
        caucaByDate.set(f, caucaByDate.get(f) + val);
        return val;
      });
      plantRows.push([p.name, n, meta.codigo, meta.nombre, ...dateVals, ...(isMultiDay ? [rowTotal] : [])]);
    }

    let plantGrandTotal = 0;
    const subtotalVals = datesAsc.map((f) => {
      const s = plantSubtotals.get(f) || 0;
      plantGrandTotal += s;
      return s;
    });
    const subtotalRow = [p.name, 'SUBTOTAL', `TOTAL_${p.id}`, `SUBTOTAL ${p.name}`, ...subtotalVals, ...(isMultiDay ? [plantGrandTotal] : [])];
    const sheetName = p.name.replace(/\s+/g, '_').slice(0, 31);
    const titleBanner = `=== ${p.name} (Galpones ${p.rangeLabel}) ===`;

    sections.push({
      plant: p,
      sheetName,
      titleBanner,
      sheetAoa: [[titleBanner], colHeaders, ...plantRows, subtotalRow]
    });

    if (aoa.length > 0) aoa.push([]);
    aoa.push([titleBanner]);
    aoa.push(colHeaders);
    for (const r of plantRows) aoa.push(r);
    aoa.push(subtotalRow);
  }

  if (visiblePlants.length > 1) {
    let caucaGrandTotal = 0;
    const caucaVals = datesAsc.map((f) => {
      const s = caucaByDate.get(f) || 0;
      caucaGrandTotal += s;
      return s;
    });
    aoa.push([]);
    aoa.push(['CAUCA', 'TOTAL', 'TOTAL_CAUCA', 'TOTAL SECCIONAL CAUCA', ...caucaVals, ...(isMultiDay ? [caucaGrandTotal] : [])]);
  }

  return { prefix, aoa, sections, colCount: colHeaders.length };
}

function exportGalponCsv(scope) {
  const data = buildGalponDividedData(scope);
  if (!data) return;

  const sep = document.getElementById('selectCsvSep').value || ',';
  const lines = data.aoa.map((row) => row.join(sep));
  const filename = `KIKES_CAUCA_Galpones_${data.prefix}.csv`;

  triggerDownload(new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }), filename);
  showToast(`Plano por galpón exportado: ${filename}`, 'success');
}

function exportGalponExcel(scope) {
  if (typeof XLSX === 'undefined') {
    showToast('Librería XLSX no disponible.', 'error');
    return;
  }
  const data = buildGalponDividedData(scope);
  if (!data) return;

  const applyCols = (ws, colCount) => {
    const cols = [{ wch: 15 }, { wch: 10 }, { wch: 14 }, { wch: 24 }];
    for (let i = 4; i < colCount; i++) cols.push({ wch: 13 });
    ws['!cols'] = cols;
    return ws;
  };

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, applyCols(XLSX.utils.aoa_to_sheet(data.aoa), data.colCount), 'Por_Galpon');
  if (data.sections.length > 1) {
    for (const sec of data.sections) {
      XLSX.utils.book_append_sheet(wb, applyCols(XLSX.utils.aoa_to_sheet(sec.sheetAoa), data.colCount), sec.sheetName);
    }
  }

  const filename = `KIKES_CAUCA_Galpones_${data.prefix}.xlsx`;
  XLSX.writeFile(wb, filename);
  showToast(`Excel por galpón exportado: ${filename}`, 'success');
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// =============================================================================
// EVENTOS
// =============================================================================
function initEventListeners() {
  document.getElementById('btnGoogleLogin').addEventListener('click', loginWithGoogle);
  document.getElementById('btnLogout').addEventListener('click', logoutGoogle);
  document.getElementById('btnRefreshHoy').addEventListener('click', () => refrescarSoloHoy(true));
  document.getElementById('btnRecargar8Dias').addEventListener('click', () => cargarInicio8Dias(true));

  document.querySelectorAll('#hoySourceSeg .sseg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const src = btn.dataset.source;
      if (src !== 'auto' && src !== 'mqtt' && src !== 'drive') return;
      State.hoySource = src;
      localStorage.setItem(CONFIG.STORAGE_KEYS.HOY_SOURCE, src);
      syncHoySourceButtons();
      renderAll();
      const desc = src === 'mqtt' ? 'Hoy: solo MQTT' : src === 'drive' ? 'Hoy: solo Archivos Drive' : 'Hoy: Auto (MQTT si llega > Archivos)';
      showToast(desc, 'info');
    });
  });

  document.querySelectorAll('#plantBar .pchip').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#plantBar .pchip').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      State.selectedPlant = btn.dataset.planta;
      renderAll();
    });
  });

  document.querySelectorAll('.bnav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.bnav-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.m-view').forEach((v) => v.classList.add('hidden'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.view).classList.remove('hidden');
      if (btn.dataset.view === 'view7Dias' && State.chart) State.chart.resize();
    });
  });

  document.getElementById('btnQuickHoyCsv').addEventListener('click', () => exportPlainCsv(true));
  document.getElementById('btnQuickHoyExcel').addEventListener('click', () => exportExcel(true));
  document.getElementById('btnQuickHoyGalponCsv').addEventListener('click', () => exportGalponCsv(true));
  document.getElementById('btnQuickHoyGalponExcel').addEventListener('click', () => exportGalponExcel(true));
  document.getElementById('btnQuickDispCsv').addEventListener('click', () => exportPlainCsv(false));
  document.getElementById('btnQuickDispExcel').addEventListener('click', () => exportExcel(false));
  document.getElementById('btnQuickDispGalponCsv').addEventListener('click', () => exportGalponCsv(false));
  document.getElementById('btnQuickDispGalponExcel').addEventListener('click', () => exportGalponExcel(false));
  document.getElementById('btnExpHoyCsv').addEventListener('click', () => exportPlainCsv(true));
  document.getElementById('btnExpHoyExcel').addEventListener('click', () => exportExcel(true));
  document.getElementById('btnExpHoyGalponCsv').addEventListener('click', () => exportGalponCsv(true));
  document.getElementById('btnExpHoyGalponExcel').addEventListener('click', () => exportGalponExcel(true));
  document.getElementById('btnExpDispCsv').addEventListener('click', () => exportPlainCsv(false));
  document.getElementById('btnExpDispExcel').addEventListener('click', () => exportExcel(false));
  document.getElementById('btnExpDispGalponCsv').addEventListener('click', () => exportGalponCsv(false));
  document.getElementById('btnExpDispGalponExcel').addEventListener('click', () => exportGalponExcel(false));
  document.getElementById('lista7Dias').addEventListener('click', (e) => {
    const csvBtn = e.target.closest('[data-export-csv]');
    if (csvBtn) {
      exportPlainCsv(csvBtn.dataset.exportCsv);
      return;
    }
    const xlsxBtn = e.target.closest('[data-export-xlsx]');
    if (xlsxBtn) {
      exportExcel(xlsxBtn.dataset.exportXlsx);
      return;
    }
    const galponCsvBtn = e.target.closest('[data-export-galpon-csv]');
    if (galponCsvBtn) {
      exportGalponCsv(galponCsvBtn.dataset.exportGalponCsv);
      return;
    }
    const galponXlsxBtn = e.target.closest('[data-export-galpon-xlsx]');
    if (galponXlsxBtn) {
      exportGalponExcel(galponXlsxBtn.dataset.exportGalponXlsx);
    }
  });

  document.getElementById('btnGuardarConfig').addEventListener('click', () => {
    State.folders = loadSavedFolders();
    const poll = Math.max(0, parseInt(document.getElementById('selectPollSec').value || '0', 10));
    State.pollSec = poll;
    localStorage.setItem(CONFIG.STORAGE_KEYS.POLL_SEC, String(poll));
    restartPollTimer();
    showToast('Configuración guardada.', 'success');
  });

  document.getElementById('btnGuardarMqtt')?.addEventListener('click', () => {
    const enabled = !!document.getElementById('chkMqttEnabled')?.checked;
    localStorage.setItem(CONFIG.STORAGE_KEYS.MQTT_CFG, JSON.stringify({ enabled }));
    State.mqttCfg = loadSavedMqttCfg();
    connectMqttClient();
    showToast('Configuración MQTT guardada y reconectando.', 'success');
  });

  document.getElementById('btnReconectarMqtt')?.addEventListener('click', () => {
    connectMqttClient();
    showToast('Reconectando MQTT...', 'info');
  });
}

function restartPollTimer() {
  if (State.pollTimer) { clearInterval(State.pollTimer); State.pollTimer = null; }
  if (State.pollSec > 0) {
    State.pollTimer = setInterval(() => {
      if (State.accessToken && Date.now() < State.tokenExpiry) refrescarSoloHoy(false);
    }, State.pollSec * 1000);
  }
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = msg;
  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('show'));
  setTimeout(() => { toast.classList.remove('show'); setTimeout(() => toast.remove(), 250); }, 2800);
}

function escapeHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
