/**
 * GGI Youth Sports — Google Apps Script backend (Code.gs)
 * ============================================================
 * SETUP INSTRUCTIONS
 * 1. Replace the contents of Code.gs in the GGI project and save.
 * 2. Deploy -> Manage deployments -> Edit -> New version -> Deploy.
 *    For a new deployment choose Web app, execute as Me, access Anyone.
 *    Authorize when prompted. The owner needs access to the pinned spreadsheet.
 * 3. Open /exec to check the version and database readiness. The first web
 *    request sets up the database. No manual setup run is required.
 * 4. If the deployment URL changes, update the app's GAS_URL_FALLBACK
 *    or NEXT_PUBLIC_GAS_WEB_APP_URL override and rebuild the frontend.
 * 5. SELFIE GENERATION (optional): Project Settings -> Script Properties ->
 *    add OPENROUTER_API_KEY = your OpenRouter API key (sk-or-v1-...).
 *    Ready-made avatars work without an API key.
 *    Setup copies old Users.avatarUrl values into Avatars once. Leave the
 *    original column in place as a backup until the upgrade is verified.
 *
 */

const DB_SPREADSHEET_ID = "1WxutWUuopihdH9pyOGMZafQ3_hS-svkuE2fiM6x6MXo";

const SHEETS = {
  INTEREST: "ParentInterest",
  USERS: "Users",
  AVATARS: "Avatars",
  EVENTS: "Events",
  REGISTRATIONS: "Registrations",
  SESSIONS: "Sessions",
  SETTINGS: "Settings",
  MESSAGES: "Messages",
  DIRECT_MESSAGES: "DirectMessages",
  RUSH: "DribbleRush",
  SOCCER_LOGS: "SoccerLogs"
};

const HEADERS = {
  [SHEETS.INTEREST]: ["submittedAt", "parentName", "email", "town", "status", "notes"],
  [SHEETS.RUSH]: ["userId", "town", "day", "distance", "moves"],
  [SHEETS.USERS]: ["id", "fullName", "password", "role", "createdAt", "towns", "lastSeen"],
  [SHEETS.AVATARS]: ["userId", "avatarUrl", "updatedAt"],
  [SHEETS.EVENTS]: ["id", "title", "date", "location", "description", "capacity", "createdBy", "createdAt", "town"],
  [SHEETS.REGISTRATIONS]: ["id", "eventId", "userId", "timestamp"],
  [SHEETS.SESSIONS]: ["token", "userId", "expiresAt"],
  [SHEETS.SETTINGS]: ["key", "value"],
  [SHEETS.MESSAGES]: ["id", "userId", "fullName", "text", "timestamp", "town", "reactions"],
  [SHEETS.DIRECT_MESSAGES]: ["id", "fromUserId", "toUserId", "text", "timestamp", "reactions"],
  [SHEETS.SOCCER_LOGS]: ["userId", "data", "updatedAt"]
};

const BACKEND_VERSION = "2026-12-15.2";
const SCHEMA_KEY = "schema:" + DB_SPREADSHEET_ID + ":" + BACKEND_VERSION;
const SCHEMA_CACHE_SEC = 300;        // Re-check schema at most every 5 min
const TOKEN_CACHE_SEC = 300;         // Cache validated tokens for up to 5 min
const SESSION_CLEANUP_SEC = 600;     // Purge expired sessions at most every 10 min
const HEARTBEAT_MIN_INTERVAL_MS = 5 * 60 * 1000;
const LOGIN_MAX_FAILS = 10;
const LOGIN_WINDOW_SEC = 900;        // 15-minute lockout window
const MAX_CHAT_SCAN_ROWS = 2000;
const MAX_CHAT_RETURN = 100;
const MAX_DM_RETURN = 200;

const AVATAR_FOLDER_NAME = "GGI Avatars";
const PRESET_AVATARS = ["tiger", "panda", "fox", "koala", "panther", "bunny"];
const AVATAR_MODEL = "google/gemini-2.5-flash-image";

const AVATAR_STYLES = {
  superhero: "Transform the person in this photo into a heroic comic-book superhero character for a youth sports club app. Same face and hairstyle as the photo, wearing a bold orange and navy superhero costume with a sports theme, dynamic confident pose, comic-book shading, vibrant colors, simple solid background. Kid-friendly, wholesome, energetic. Square avatar.",
  cartoon: "Transform the person in this photo into a cute 3D animated movie character (Pixar-style) for a youth sports club app. Same face, hairstyle and skin tone as the photo, big friendly eyes, wearing a sports jersey, cheerful smile, soft studio lighting, simple colorful background. Kid-friendly and wholesome. Square avatar.",
  pixel: "Transform the person in this photo into a retro 8-bit pixel-art character for a youth sports club app. Same hairstyle, hair color and skin tone as the photo, wearing a sports jersey, chunky pixels, limited bright palette, video-game avatar style, simple background. Square avatar.",
  sticker: "Transform the person in this photo into a die-cut sticker illustration for a youth sports club app. Same face and hairstyle as the photo, head and shoulders, big happy expression, thick white sticker outline, bold flat colors, glossy highlights, wearing sporty gear, plain light background. Kid-friendly. Square avatar.",
  anime: "Transform the person in this photo into a shonen anime character for a youth sports club app. Same face, hairstyle and hair color as the photo, determined happy expression, wearing a sports uniform, clean anime line art, cel shading, dynamic accent background. Kid-friendly and wholesome. Square avatar.",
  card: "Transform the person in this photo into a collectible sports trading-card portrait for a youth sports club app. Same face and hairstyle as the photo, confident athlete pose wearing a jersey, dramatic stadium lighting, orange and navy card frame design, action lines. Kid-friendly. Square avatar."
};

/** Execution-scoped database cache so openById runs only once per request. */
let _dbInstance_ = null;

/* ============================================================
   Editor Menu — First-Run Setup & Diagnostics
   ============================================================ */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("GGI Sports")
    .addItem("Run setup", "setup")
    .addItem("Run diagnostics", "diagnose")
    .addItem("Show database info", "showDatabaseInfo")
    .addToUi();
}

/**
 * Optional manual repair from the editor (or the GGI Sports menu).
 * Verifies all sheets, headers, and plain-text column formats. Safe to re-run.
 */
function setup() {
  const ss = setupSheets(true);
  let userCount = 0;
  const users = ss.getSheetByName(SHEETS.USERS).getDataRange().getValues();
  for (let i = 1; i < users.length; i++) {
    if (users[i][0]) userCount++;
  }
  const message =
    "Setup complete.\n\n" +
    "Database: " + ss.getName() + "\n" +
    "URL: " + ss.getUrl() + "\n" +
    "Members: " + userCount + "\n\n" +
    "Editor version: " + BACKEND_VERSION + "\n" +
    "Open the deployed /exec URL to compare its version with the editor.";
  Logger.log(message);
  try {
    SpreadsheetApp.getUi().alert("GGI Sports Setup", message, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) { /* running outside spreadsheet UI */ }
  return message;
}

/** Sanity check: verifies all sheets, headers, and optional Script Properties. */
function diagnose() {
  const problems = [];
  const ss = getDb();
  for (const name of Object.values(SHEETS)) {
    const sheet = ss.getSheetByName(name);
    if (!sheet) {
      problems.push("Missing sheet: " + name);
      continue;
    }
    const expected = HEADERS[name];
    const actual = sheet.getRange(1, 1, 1, Math.min(sheet.getMaxColumns(), expected.length)).getValues()[0];
    for (let c = 0; c < expected.length; c++) {
      if (String(actual[c] || "").trim().toLowerCase() !== expected[c].toLowerCase()) {
        problems.push(name + ": header column " + (c + 1) + " is '" + actual[c] + "', expected '" + expected[c] + "'");
      }
    }
  }
  const selfiesEnabled = !!PropertiesService.getScriptProperties().getProperty("OPENROUTER_API_KEY");
  const message = (problems.length === 0
    ? "All good — every sheet and header checks out."
    : "Problems found:\n\n" + problems.join("\n")) +
    "\n\nSelfie generation is " + (selfiesEnabled ? "enabled." : "off. Ready-made avatars are available.");
  Logger.log(message);
  try {
    SpreadsheetApp.getUi().alert("GGI Sports Diagnostics", message, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) { /* running outside spreadsheet UI */ }
  return message;
}

function showDatabaseInfo() {
  const ss = getDb();
  const props = PropertiesService.getScriptProperties();
  const message =
    "Database: " + ss.getName() + "\n" +
    "URL: " + ss.getUrl() + "\n" +
    "Pinned DB_SPREADSHEET_ID: " + DB_SPREADSHEET_ID + "\n" +
    "Avatar Folder ID: " + (props.getProperty("AVATAR_FOLDER_ID") || "(not created yet)");
  Logger.log(message);
  try {
    SpreadsheetApp.getUi().alert("GGI Sports Database", message, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) { /* running outside spreadsheet UI */ }
  return message;
}

/* ============================================================
   Concurrency & Sheet Helpers
   ============================================================ */

function withLock_(fn, timeoutMs) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(timeoutMs || 15000)) {
    throw new Error("LOCK_TIMEOUT: Database busy — try again in a moment.");
  }
  try {
    const result = fn();
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

/** Prevents Sheets formula injection and preserves messages starting with +, -, =, @, or '. */
function sanitizeCell_(value) {
  const s = String(value == null ? "" : value);
  return /^[=+\-@\t\r']/.test(s) ? "'" + s : s;
}

function normalizeIso_(value) {
  if (value instanceof Date) return value.toISOString();
  return value == null ? "" : String(value);
}

function getOrCreateSheet_(ss, name) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(HEADERS[name]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/** 0-based index of the first data row whose column matches value, or -1. */
function findRowIndex_(rows, col, value) {
  const target = String(value);
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][col]) === target) return i;
  }
  return -1;
}

/** Safely deletes rows without triggering Sheets' "cannot delete all non-frozen rows" error. */
function safeDeleteRows_(sheet, startRow, numRows) {
  if (!sheet || numRows <= 0) return;
  const frozen = sheet.getFrozenRows();
  const maxRows = sheet.getMaxRows();
  if (maxRows - numRows <= frozen) {
    sheet.insertRowAfter(maxRows);
  }
  sheet.deleteRows(startRow, numRows);
}

/** Deletes every data row matching predicate in contiguous blocks. */
function deleteRowsWhere_(sheet, predicate) {
  if (!sheet) return 0;
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return 0;

  let deleted = 0;
  let runTop = -1;
  for (let i = data.length - 1; i >= 1; i--) {
    const hit = predicate(data[i]);
    if (hit && runTop === -1) runTop = i;
    if (!hit && runTop !== -1) {
      safeDeleteRows_(sheet, i + 2, runTop - i);
      deleted += runTop - i;
      runTop = -1;
    }
  }
  if (runTop !== -1) {
    safeDeleteRows_(sheet, 2, runTop);
    deleted += runTop;
  }
  return deleted;
}

function parseJsonArray_(raw) {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

/* ============================================================
   Database Bootstrap
   ============================================================ */

function getDb() {
  if (_dbInstance_) return _dbInstance_;
  try {
    _dbInstance_ = SpreadsheetApp.openById(DB_SPREADSHEET_ID);
    return _dbInstance_;
  } catch (e) {
    throw new Error(
      "Could not open the club database (" + DB_SPREADSHEET_ID + "). " +
      "Check that the Google account running this script still has access to it. " +
      (e && e.message ? e.message : "")
    );
  }
}

const TEXT_COLS = {
  [SHEETS.INTEREST]: [1, 2, 3, 4],
  [SHEETS.RUSH]: [1, 2, 3, 5],
  [SHEETS.USERS]: [1, 3],
  [SHEETS.AVATARS]: [1, 2],
  [SHEETS.EVENTS]: [1, 3, 7],
  [SHEETS.REGISTRATIONS]: [1, 2, 3],
  [SHEETS.SESSIONS]: [1, 2],
  [SHEETS.MESSAGES]: [1, 2, 4, 7],
  [SHEETS.DIRECT_MESSAGES]: [1, 2, 3, 4, 6],
  [SHEETS.SOCCER_LOGS]: [1]
};

// Validate before writing. A blank label is repairable, but a different
// field in the same position could mean data would go in the wrong column.
function ensureSheet_(ss, name, formatAll) {
  const expected = HEADERS[name];
  const existing = ss.getSheetByName(name);
  const sheet = existing || ss.insertSheet(name);
  const columns = sheet.getMaxColumns();
  if (columns < expected.length) sheet.insertColumnsAfter(columns, expected.length - columns);
  const header = sheet.getRange(1, 1, 1, expected.length);
  const values = header.getValues()[0];
  const missing = [];
  expected.forEach(function (field, i) {
    const label = String(values[i] || "").trim();
    if (!label) missing.push(i);
    else if (label.toLowerCase() !== field.toLowerCase()) {
      throw new Error("Setup stopped at " + name + " column " + (i + 1) +
        ". Expected " + field + ". Check the header before writing club data.");
    }
  });

  if (missing.length === expected.length) header.setValues([expected]);
  else missing.forEach(i => sheet.getRange(1, i + 1).setValue(expected[i]));

  if (formatAll || !existing || missing.length) {
    const rows = sheet.getMaxRows();
    if (rows < 2) sheet.insertRowsAfter(rows, 2 - rows);
    if (sheet.getFrozenRows() === 0) sheet.setFrozenRows(1);
    for (const col of (TEXT_COLS[name] || [])) {
      sheet.getRange(2, col, Math.max(rows - 1, 1), 1).setNumberFormat("@");
    }
  }
}

// Runs under the setup lock. Existing rows, including explicit resets, win
// even if a previous migration completed before its marker could be saved.
function migrateLegacyAvatars_(ss) {
  const users = ss.getSheetByName(SHEETS.USERS).getDataRange().getValues();
  if (String(users[0][7] || "").trim().toLowerCase() !== "avatarurl") return;
  const sheet = ss.getSheetByName(SHEETS.AVATARS);
  const existing = avatarUrls_(ss);
  const rows = [];
  const now = new Date().toISOString();
  for (let i = 1; i < users.length; i++) {
    const id = String(users[i][0] || "");
    const url = String(users[i][7] || "").trim();
    if (!id || existing.has(id) || !/^(\/club\/|https:\/\/)/i.test(url)) continue;
    rows.push([sanitizeCell_(id), url, now]);
    existing.set(id, url);
  }
  if (!rows.length) return;
  const last = sheet.getLastRow();
  const capacity = sheet.getMaxRows();
  if (last + rows.length > capacity) sheet.insertRowsAfter(capacity, last + rows.length - capacity);
  sheet.getRange(last + 1, 1, rows.length, 3).setValues(rows);
}

function setupSheets(force) {
  const ss = getDb();
  const cache = CacheService.getScriptCache();
  if (force) cache.remove(SCHEMA_KEY);
  if (!force && cache.get(SCHEMA_KEY) === "1") return ss;
  withLock_(function () {
    // Another first request may have finished initialization while we waited.
    if (!force && cache.get(SCHEMA_KEY) === "1") return;
    const props = PropertiesService.getScriptProperties();
    const formatKey = "textFormats:" + DB_SPREADSHEET_ID;
    const formatAll = force || props.getProperty(formatKey) !== "5";
    for (const name of Object.keys(HEADERS)) ensureSheet_(ss, name, formatAll);
    const migrationKey = "avatarsMigrated:" + DB_SPREADSHEET_ID;
    const migrate = props.getProperty(migrationKey) !== "1";
    if (migrate) migrateLegacyAvatars_(ss);
    SpreadsheetApp.flush();
    if (migrate) props.setProperty(migrationKey, "1");
    if (formatAll) props.setProperty(formatKey, "5");
    cache.put(SCHEMA_KEY, "1", SCHEMA_CACHE_SEC);
  });
  return ss;
}

/* ============================================================
   Web App Entry Points
   ============================================================ */

// Public status never includes member data, database IDs or credentials.
function doGet() {
  try {
    setupSheets(false);
    return sendResponse({
      success: true,
      version: BACKEND_VERSION,
      database: "ready",
      features: ["avatarsSheet", "setPresetAvatar", "reactToMessage", "messagesOnly", "penaltyWars", "dribbleRush", "parentInterest"]
    });
  } catch (err) {
    console.error("Database setup failed", err);
    return sendResponse({ success: false, version: BACKEND_VERSION, database: "setup failed" });
  }
}

// Public write only. A retry must never overwrite staff notes or disclose a match.
function saveParentInterest_(payload) {
  const name = typeof payload.parentName === "string" ? payload.parentName.trim() : "";
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const town = payload.town;
  if (payload.website || !name || name.length > 80 || /[\x00-\x1f]/.test(name) ||
      email.length > 254 || !/^[^\s@\x00-\x1f]+@[^\s@\x00-\x1f.]+(?:\.[^\s@\x00-\x1f.]+)+$/.test(email) ||
      !["Huntertown", "Auburn", "Garrett", "Fort Wayne", "Other"].includes(town)) {
    throw new Error("Check your name, email and town.");
  }
  return withLock_(function() {
    const sheet = getDb().getSheetByName(SHEETS.INTEREST);
    const count = sheet.getLastRow() - 1;
    const cell = sanitizeCell_(email);
    if (count > 0 && sheet.getRange(2, 3, count, 2).getValues().some(
      row => (row[0] === email || row[0] === cell) && row[1] === town
    )) return { saved: true };
    sheet.appendRow([new Date().toISOString(), sanitizeCell_(name), cell, town, "New", ""]);
    return { saved: true };
  });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      throw new Error("No payload provided in the POST body.");
    }

    setupSheets(false);

    let payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      throw new Error("Invalid JSON payload.");
    }

    const action = payload.action;
    let data = null;

    if (action === "parentInterest") {
      return sendResponse({ success: true, data: saveParentInterest_(payload) });
    }
    if (action === "login") {
      data = handleLogin(payload.email || payload.fullName, payload.password);
      return sendResponse({ success: true, data });
    }
    if (action === "register") {
      data = handleRegister(payload.email || payload.fullName, payload.password, payload.town);
      return sendResponse({ success: true, data });
    }
    if (action === "logout") {
      data = handleLogout(payload.token);
      return sendResponse({ success: true, data });
    }

    const token = payload.token;
    if (!token) return sendResponse({ success: false, error: "unauthorized" });

    const userId = validateToken(token);
    if (!userId) return sendResponse({ success: false, error: "unauthorized" });

    const town = payload.town;

    switch (action) {
      case "addTownToUser":
        data = addTownToUser(payload.townToAdd, userId);
        break;
      case "removeTownFromUser":
        data = removeTownFromUser(payload.townToRemove, userId);
        break;
      case "getEvents":
        data = getEvents(town);
        break;
      case "addEvent":
        data = addEvent(payload.event, userId, town);
        break;
      case "deleteEvent":
        data = deleteEvent(payload.id, userId);
        break;
      case "registerForEvent":
        data = registerForEvent(payload.eventId, userId);
        break;
      case "getMembers":
        data = getMembers(town);
        break;
      case "getMessages":
        data = getMessages(town);
        break;
      case "sendMessage":
        data = sendMessage(payload.text, userId, payload.fullName, town, payload.clientId);
        break;
      case "reactToMessage":
        data = reactToMessage_(userId, payload);
        break;
      case "updateProfile":
        data = updateProfile(userId, payload.fullName);
        break;
      case "deleteAccount":
        data = deleteAccount(userId);
        break;
      case "setPresetAvatar":
        data = setPresetAvatar_(userId, payload.presetId);
        break;
      case "generateAvatar":
        data = generateAvatar(payload, userId);
        break;
      case "resetAvatar":
        data = resetAvatar(userId);
        break;
      case "heartbeat":
        data = updateHeartbeat(userId);
        break;
      case "getDirectMessages":
        data = getDirectMessages(userId, payload.targetUserId);
        break;
      case "getAllDirectMessages":
        data = getAllDirectMessages(userId);
        break;
      case "sendDirectMessage":
        data = sendDirectMessage(userId, payload.targetUserId, payload.text, payload.clientId);
        break;
      case "pollData":
        data = pollData(userId, town, payload.messagesOnly === true);
        break;
      case "rushBoard":
      case "rushSubmit":
        data = rushBoard_(userId, payload);
        break;
      case "penaltySubmit":
      case "penaltyCancel":
        data = updatePenaltyMatch_(userId, payload);
        break;
      case "getSoccerData":
        data = getSoccerData(userId);
        break;
      case "saveSoccerData":
        data = saveSoccerData(userId, payload.blob);
        break;
      default:
        throw new Error("Unknown action: " + action);
    }

    return sendResponse({ success: true, data });
  } catch (error) {
    console.error("doPost error:", error && error.stack ? error.stack : error);
    return sendResponse({ success: false, error: error.message || "Unexpected server error." });
  }
}

function sendResponse(responseObject) {
  return ContentService.createTextOutput(
    JSON.stringify(responseObject)
  ).setMimeType(ContentService.MimeType.JSON);
}

/* ============================================================
   Auth & Session Logic
   ============================================================ */

function passwordHash_(password, salt) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + ":" + String(password),
    Utilities.Charset.UTF_8
  );
  return digest.map(function (b) {
    return ("0" + (b & 0xFF).toString(16)).slice(-2);
  }).join("");
}

function constantTimeEqual_(a, b) {
  const sa = String(a || "");
  const sb = String(b || "");
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function makePasswordRecord_(password) {
  const salt = Utilities.getUuid().replace(/-/g, "");
  return "sha256:" + salt + ":" + passwordHash_(password, salt);
}

function passwordMatches_(stored, password) {
  const value = String(stored || "");
  if (value.indexOf("sha256:") === 0) {
    const parts = value.split(":");
    if (parts.length !== 3) return false;
    return constantTimeEqual_(passwordHash_(password, parts[1]), parts[2]);
  }
  // Legacy plaintext migration support.
  return constantTimeEqual_(value, String(password));
}

function isValidPasswordRecord_(stored) {
  return String(stored || "").indexOf("sha256:") === 0;
}

function loginRateKey_(name) {
  return "login_fail:" + String(name || "").trim().toLowerCase().slice(0, 60);
}

function handleRegister(fullName, password, town) {
  const name = String(fullName || "").trim();
  if (name.length < 2 || name.length > 40) throw new Error("Name must be 2-40 characters.");
  const pass = String(password || "");
  if (pass.length < 6 || pass.length > 100) throw new Error("Password must be at least 6 characters.");
  const cleanTown = String(town || "").trim().slice(0, 60);

  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.USERS);
    const data = sheet.getDataRange().getValues();
    const nameLower = name.toLowerCase();

    for (let i = 1; i < data.length; i++) {
      if (data[i][1] && String(data[i][1]).trim().toLowerCase() === nameLower) {
        throw new Error("Username already taken.");
      }
    }

    const userId = generateId();
    const role = "admin";
    const nowIso = new Date().toISOString();
    const townsStr = JSON.stringify(cleanTown ? [cleanTown] : []);

    sheet.appendRow([
      userId,
      sanitizeCell_(name),
      makePasswordRecord_(pass),
      role,
      nowIso,
      townsStr,
      nowIso
    ]);
    return generateSession(userId, name, role, townsStr);
  });
}

function handleLogin(fullName, password) {
  const name = String(fullName || "").trim();
  const pass = String(password || "");
  if (!name || !pass) throw new Error("Invalid username or password");

  const cache = CacheService.getScriptCache();
  const rateKey = loginRateKey_(name);
  const fails = parseInt(cache.get(rateKey) || "0", 10);
  if (fails >= LOGIN_MAX_FAILS) {
    throw new Error("Too many login attempts. Try again in a few minutes.");
  }

  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.USERS);
    const data = sheet.getDataRange().getValues();
    const nameLower = name.toLowerCase();

    for (let i = 1; i < data.length; i++) {
      if (
        data[i][1] &&
        String(data[i][1]).trim().toLowerCase() === nameLower &&
        passwordMatches_(data[i][2], pass)
      ) {
        cache.remove(rateKey);
        if (!isValidPasswordRecord_(data[i][2])) {
          sheet.getRange(i + 1, 3).setValue(makePasswordRecord_(pass));
        }
        const parsedTowns = parseJsonArray_(data[i][5]);
        const session = generateSession(String(data[i][0]), String(data[i][1]), "admin", JSON.stringify(parsedTowns));
        session.avatarUrl = avatarUrls_(ss).get(String(data[i][0])) || "";
        return session;
      }
    }

    cache.put(rateKey, String(fails + 1), LOGIN_WINDOW_SEC);
    throw new Error("Invalid username or password");
  });
}

function generateSession(userId, fullName, role, townsStr) {
  // Callers (handleRegister / handleLogin) already hold the script lock.
  const token = "t" + Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
  const ss = getDb();
  const sheet = ss.getSheetByName(SHEETS.SESSIONS);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);

  // Throttled cleanup so login bursts don't repeatedly scan/rewrite Sessions.
  const cache = CacheService.getScriptCache();
  if (!cache.get("SESS_CLEANED")) {
    const now = Date.now();
    deleteRowsWhere_(sheet, function (row) {
      const exp = row[2] instanceof Date ? row[2].getTime() : new Date(row[2]).getTime();
      return !exp || exp <= now;
    });
    cache.put("SESS_CLEANED", "1", SESSION_CLEANUP_SEC);
  }

  sheet.appendRow([token, userId, expiresAt.toISOString()]);
  cache.put("tok:" + token, String(userId), TOKEN_CACHE_SEC);

  return {
    token: token,
    userId: userId,
    fullName: fullName,
    role: role,
    towns: parseJsonArray_(townsStr)
  };
}

function validateToken(token) {
  const tokStr = String(token || "");
  if (!tokStr) return null;

  const cache = CacheService.getScriptCache();
  const cachedUserId = cache.get("tok:" + tokStr);
  if (cachedUserId) return cachedUserId;

  const ss = getDb();
  const sheet = ss.getSheetByName(SHEETS.SESSIONS);
  const data = sheet.getDataRange().getValues();
  const nowMs = Date.now();

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === tokStr) {
      const expMs = data[i][2] instanceof Date ? data[i][2].getTime() : new Date(data[i][2]).getTime();
      if (expMs > nowMs) {
        const userId = String(data[i][1]);
        const remainingSec = Math.max(1, Math.min(TOKEN_CACHE_SEC, Math.floor((expMs - nowMs) / 1000)));
        cache.put("tok:" + tokStr, userId, remainingSec);
        return userId;
      }
      return null;
    }
  }
  return null;
}

function handleLogout(token) {
  if (!token) return { success: true };
  const tokStr = String(token);
  CacheService.getScriptCache().remove("tok:" + tokStr);

  return withLock_(function () {
    const sheet = getDb().getSheetByName(SHEETS.SESSIONS);
    deleteRowsWhere_(sheet, function (row) { return String(row[0]) === tokStr; });
    return { success: true };
  }, 5000);
}

/* ============================================================
   Member & Town Logic
   ============================================================ */

function addTownToUser(town, userId) {
  const cleanTown = String(town || "").trim().slice(0, 60);
  if (!cleanTown) throw new Error("Town name is required.");

  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.USERS);
    const data = sheet.getDataRange().getValues();

    const i = findRowIndex_(data, 0, userId);
    if (i === -1) throw new Error("User not found");

    const towns = parseJsonArray_(data[i][5]);
    const exists = towns.some(function (t) {
      return String(t).trim().toLowerCase() === cleanTown.toLowerCase();
    });
    if (!exists) {
      towns.push(cleanTown);
      sheet.getRange(i + 1, 6).setValue(JSON.stringify(towns));
    }
    return { success: true, towns: towns };
  });
}

function removeTownFromUser(town, userId) {
  const targetLower = String(town || "").trim().toLowerCase();

  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.USERS);
    const data = sheet.getDataRange().getValues();

    const i = findRowIndex_(data, 0, userId);
    if (i === -1) throw new Error("User not found");

    const towns = parseJsonArray_(data[i][5]);
    const next = towns.filter(function (t) {
      return String(t).trim().toLowerCase() !== targetLower;
    });
    if (next.length === 0) throw new Error("You need to belong to at least one town.");
    if (next.length !== towns.length) {
      sheet.getRange(i + 1, 6).setValue(JSON.stringify(next));
    }
    return { success: true, towns: next };
  });
}

function getMembers(town, usersDataOpt) {
  const data = usersDataOpt || getDb().getSheetByName(SHEETS.USERS).getDataRange().getValues();
  const avatars = avatarUrls_(getDb());
  const townLower = town ? String(town).trim().toLowerCase() : "";
  const members = [];

  for (let i = 1; i < data.length; i++) {
    if (!data[i][0]) continue;
    const townsObj = parseJsonArray_(data[i][5]);
    if (townLower && townsObj.length > 0) {
      const inTown = townsObj.some(function (t) {
        return String(t).trim().toLowerCase() === townLower;
      });
      if (!inTown) continue;
    }
    members.push({
      id: String(data[i][0]),
      fullName: String(data[i][1]),
      role: data[i][3],
      towns: townsObj,
      lastSeen: normalizeIso_(data[i][6]),
      avatarUrl: avatars.get(String(data[i][0])) || ""
    });
  }
  return members;
}

function updateProfile(userId, fullName) {
  const name = String(fullName || "").trim();
  if (name.length < 2 || name.length > 40) throw new Error("Name must be 2-40 characters.");

  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.USERS);
    const data = sheet.getDataRange().getValues();

    const i = findRowIndex_(data, 0, userId);
    if (i === -1) throw new Error("User not found");

    const nameLower = name.toLowerCase();
    for (let j = 1; j < data.length; j++) {
      if (j !== i && data[j][1] && String(data[j][1]).trim().toLowerCase() === nameLower) {
        throw new Error("Username already taken.");
      }
    }
    sheet.getRange(i + 1, 2).setValue(sanitizeCell_(name));
    return { success: true, fullName: name };
  });
}

function deleteAccount(userId) {
  const uid = String(userId);
  const result = withLock_(function () {
    const ss = getDb();

    // Remove events created by this user and their registrations.
    const eventsSheet = ss.getSheetByName(SHEETS.EVENTS);
    if (eventsSheet) {
      const eventsData = eventsSheet.getDataRange().getValues();
      const ownedEventIds = {};
      let ownedCount = 0;
      for (let i = 1; i < eventsData.length; i++) {
        if (String(eventsData[i][6]) === uid) {
          ownedEventIds[String(eventsData[i][0])] = true;
          ownedCount++;
        }
      }
      if (ownedCount > 0) {
        deleteRowsWhere_(eventsSheet, function (row) { return !!ownedEventIds[String(row[0])]; });
        deleteRowsWhere_(ss.getSheetByName(SHEETS.REGISTRATIONS), function (row) {
          return !!ownedEventIds[String(row[1])];
        });
      }
    }

    const usersSheet = ss.getSheetByName(SHEETS.USERS);
    const usersData = usersSheet.getDataRange().getValues();
    const userRow = findRowIndex_(usersData, 0, uid);
    if (userRow === -1) throw new Error("User not found");
    const avatarUrl = avatarUrls_(ss).get(uid) || "";

    // Collect active session tokens to evict from cache immediately.
    const sessionsSheet = ss.getSheetByName(SHEETS.SESSIONS);
    const tokenCacheKeys = [];
    if (sessionsSheet) {
      const sessData = sessionsSheet.getDataRange().getValues();
      for (let i = 1; i < sessData.length; i++) {
        if (String(sessData[i][1]) === uid) {
          tokenCacheKeys.push("tok:" + String(sessData[i][0]));
        }
      }
      deleteRowsWhere_(sessionsSheet, function (row) { return String(row[1]) === uid; });
    }

    deletePenaltyHistory_(uid);
    deleteRowsWhere_(ss.getSheetByName(SHEETS.RUSH), row => String(row[0]) === uid);
    deleteRowsWhere_(ss.getSheetByName(SHEETS.AVATARS), row => String(row[0]) === uid);
    deleteRowsWhere_(usersSheet, function (row) { return String(row[0]) === uid; });
    deleteRowsWhere_(ss.getSheetByName(SHEETS.REGISTRATIONS), function (row) { return String(row[2]) === uid; });
    deleteRowsWhere_(ss.getSheetByName(SHEETS.MESSAGES), function (row) { return String(row[1]) === uid; });
    deleteRowsWhere_(ss.getSheetByName(SHEETS.DIRECT_MESSAGES), function (row) {
      return String(row[1]) === uid || String(row[2]) === uid;
    });
    removeMemberReactions_(ss.getSheetByName(SHEETS.MESSAGES), 7, uid);
    deleteRowsWhere_(ss.getSheetByName(SHEETS.SOCCER_LOGS), function (row) { return String(row[0]) === uid; });

    return { avatarUrl: avatarUrl, tokenCacheKeys: tokenCacheKeys };
  }, 10000);

  if (result.tokenCacheKeys.length > 0) {
    try {
      CacheService.getScriptCache().removeAll(result.tokenCacheKeys);
    } catch (e) { /* best effort */ }
  }

  trashGeneratedAvatar_(uid, result.avatarUrl);

  return { success: true };
}

function updateHeartbeat(userId, usersDataOpt) {
  const ss = getDb();
  const sheet = ss.getSheetByName(SHEETS.USERS);
  const data = usersDataOpt || sheet.getDataRange().getValues();

  const i = findRowIndex_(data, 0, userId);
  if (i === -1) return { success: false };

  const lastMs = data[i][6] ? new Date(data[i][6]).getTime() : 0;
  if (lastMs && (Date.now() - lastMs) < HEARTBEAT_MIN_INTERVAL_MS) {
    return { success: true, skipped: true };
  }

  return withLock_(function () {
    // Re-verify row inside lock in case a row above shifted during an account deletion.
    let targetRow = i + 1;
    if (targetRow > sheet.getLastRow() || String(sheet.getRange(targetRow, 1).getValue()) !== String(userId)) {
      const fresh = sheet.getDataRange().getValues();
      const freshIdx = findRowIndex_(fresh, 0, userId);
      if (freshIdx === -1) return { success: false };
      targetRow = freshIdx + 1;
    }
    sheet.getRange(targetRow, 7).setValue(new Date().toISOString());
    return { success: true };
  }, 5000);
}

/* ============================================================
   Events & Registrations
   ============================================================ */

function getEvents(town, usersDataOpt) {
  const ss = getDb();
  const eventsData = ss.getSheetByName(SHEETS.EVENTS).getDataRange().getValues();
  const regData = ss.getSheetByName(SHEETS.REGISTRATIONS).getDataRange().getValues();
  const usersData = usersDataOpt || ss.getSheetByName(SHEETS.USERS).getDataRange().getValues();

  const userMap = {};
  for (let i = 1; i < usersData.length; i++) {
    userMap[String(usersData[i][0])] = String(usersData[i][1]);
  }

  const regCounts = {};
  const regAttendees = {};
  for (let i = 1; i < regData.length; i++) {
    const eventId = String(regData[i][1]);
    const userId = String(regData[i][2]);
    const name = userMap[userId] || "Unknown User";

    regCounts[eventId] = (regCounts[eventId] || 0) + 1;
    if (!regAttendees[eventId]) regAttendees[eventId] = [];
    regAttendees[eventId].push(name);
  }

  const townLower = town ? String(town).trim().toLowerCase() : "";
  const events = [];
  for (let i = 1; i < eventsData.length; i++) {
    const rowTown = eventsData[i][8] ? String(eventsData[i][8]).trim() : "";
    if (townLower && rowTown && rowTown.toLowerCase() !== townLower) {
      continue;
    }
    const id = String(eventsData[i][0]);
    events.push({
      id: id,
      title: String(eventsData[i][1]),
      date: normalizeIso_(eventsData[i][2]),
      location: String(eventsData[i][3] || ""),
      description: String(eventsData[i][4] || ""),
      capacity: parseInt(eventsData[i][5], 10) || 0,
      createdBy: String(eventsData[i][6]),
      createdAt: normalizeIso_(eventsData[i][7]),
      town: rowTown,
      currentRegistrations: regCounts[id] || 0,
      attendees: regAttendees[id] || []
    });
  }
  return events;
}

function addEvent(evtData, userId, town) {
  if (!evtData) throw new Error("Event details are missing.");
  const title = String(evtData.title || "").trim().slice(0, 80);
  if (!title) throw new Error("Event needs a title.");
  const date = String(evtData.date || "").trim();
  if (!date || isNaN(new Date(date).getTime())) throw new Error("Event needs a valid date.");
  const capacity = Math.max(0, parseInt(evtData.capacity, 10) || 0);
  const location = String(evtData.location || "").trim().slice(0, 100);
  const description = String(evtData.description || "").trim().slice(0, 400);
  const cleanTown = String(town || "").trim().slice(0, 60);

  return withLock_(function () {
    const ss = getDb();
    const newId = generateId();
    ss.getSheetByName(SHEETS.EVENTS).appendRow([
      newId,
      sanitizeCell_(title),
      date,
      sanitizeCell_(location),
      sanitizeCell_(description),
      capacity,
      userId,
      new Date().toISOString(),
      sanitizeCell_(cleanTown)
    ]);
    return { id: newId };
  });
}

function deleteEvent(eventId) {
  if (!eventId) throw new Error("Event not found");
  const targetId = String(eventId);

  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.EVENTS);
    const deleted = deleteRowsWhere_(sheet, function (row) { return String(row[0]) === targetId; });
    if (deleted === 0) throw new Error("Event not found");

    deleteRowsWhere_(ss.getSheetByName(SHEETS.REGISTRATIONS), function (row) {
      return String(row[1]) === targetId;
    });
    return { success: true };
  });
}

function registerForEvent(eventId, userId) {
  const eid = String(eventId || "");
  const uid = String(userId);
  if (!eid) throw new Error("Event not found");

  return withLock_(function () {
    const ss = getDb();
    const regSheet = ss.getSheetByName(SHEETS.REGISTRATIONS);
    const data = regSheet.getDataRange().getValues();

    let count = 0;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][1]) === eid) {
        if (String(data[i][2]) === uid) {
          throw new Error("Already registered for this event");
        }
        count++;
      }
    }

    const eventsData = ss.getSheetByName(SHEETS.EVENTS).getDataRange().getValues();
    let capacity = 0;
    let found = false;
    for (let i = 1; i < eventsData.length; i++) {
      if (String(eventsData[i][0]) === eid) {
        capacity = parseInt(eventsData[i][5], 10) || 0;
        found = true;
        break;
      }
    }
    if (!found) throw new Error("Event not found");
    if (capacity > 0 && count >= capacity) throw new Error("Event is full");

    const newId = generateId();
    regSheet.appendRow([newId, eid, uid, new Date().toISOString()]);
    return { id: newId };
  }, 10000);
}

/* ============================================================
   Avatar Studio — built-in mascots and optional selfie generation
   ============================================================ */

function setPresetAvatar_(userId, presetId) {
  if (PRESET_AVATARS.indexOf(presetId) === -1) {
    throw new Error("Choose one of the ready-made avatars.");
  }
  const url = "/club/" + presetId + ".webp";
  replaceAvatar_(userId, url);
  return { url: url };
}

function generateAvatar(payload, userId) {
  const apiKey = PropertiesService.getScriptProperties().getProperty("OPENROUTER_API_KEY");
  if (!apiKey) {
    throw new Error("Selfie generation is off. Choose a ready-made avatar instead.");
  }
  if (!payload || !payload.image) {
    throw new Error("No photo was provided.");
  }

  const dataUrl = normalizeImageDataUrl_(payload.image, payload.mimeType);
  const styleKey = String(payload.style || "cartoon");
  const prompt = AVATAR_STYLES[styleKey] || AVATAR_STYLES.cartoon;

  if (dataUrl.length > 4500000) {
    throw new Error("That photo is too large. Try a smaller one.");
  }

  const response = UrlFetchApp.fetch("https://openrouter.ai/api/v1/images", {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: "Bearer " + apiKey },
    payload: JSON.stringify({
      model: AVATAR_MODEL,
      prompt: prompt,
      aspect_ratio: "1:1",
      n: 1,
      response_format: "b64_json",
      input_references: [
        { type: "image_url", image_url: { url: dataUrl } }
      ]
    }),
    muteHttpExceptions: true
  });

  const code = response.getResponseCode();
  const bodyText = response.getContentText();
  let body;
  try {
    body = JSON.parse(bodyText);
  } catch (e) {
    throw new Error("Avatar service returned an unreadable response (HTTP " + code + "). Try again.");
  }
  if (code !== 200) {
    const detail = body && body.error && body.error.message ? body.error.message : "";
    throw new Error("Avatar generation failed (" + code + "). " + String(detail).slice(0, 140));
  }

  let bytes = null;
  const item = body.data && body.data[0] ? body.data[0] : null;
  if (item && item.b64_json) {
    bytes = Utilities.newBlob(Utilities.base64Decode(item.b64_json), "image/png", "avatar.png");
  } else if (item && item.url) {
    const imgResp = UrlFetchApp.fetch(item.url, { muteHttpExceptions: true });
    if (imgResp.getResponseCode() !== 200) {
      throw new Error("Failed to download generated avatar image.");
    }
    bytes = imgResp.getBlob().setName("avatar.png");
  }
  if (!bytes) throw new Error("Avatar service didn't return an image. Try again.");

  const fileUrl = storeAvatarFile_(userId, bytes);
  replaceAvatar_(userId, fileUrl);
  return { url: fileUrl, style: styleKey };
}

function resetAvatar(userId) {
  replaceAvatar_(userId, "");
  return { success: true };
}

function replaceAvatar_(userId, url) {
  const oldUrl = saveAvatarUrl_(userId, url);
  if (oldUrl !== url) trashGeneratedAvatar_(userId, oldUrl);
}

function normalizeImageDataUrl_(image, mimeType) {
  const s = String(image || "").trim();
  if (s.indexOf("data:") === 0) return s;
  const mt = /^(image\/(png|jpeg|jpg|webp))$/i.test(String(mimeType || "")) ? String(mimeType) : "image/jpeg";
  return "data:" + mt + ";base64," + s;
}

function getAvatarFolder_() {
  const props = PropertiesService.getScriptProperties();
  const cachedId = props.getProperty("AVATAR_FOLDER_ID");
  if (cachedId) {
    try {
      const existing = DriveApp.getFolderById(cachedId);
      if (!existing.isTrashed()) return existing;
    } catch (e) { /* fall through and rediscover */ }
  }

  return withLock_(function () {
    const it = DriveApp.getFoldersByName(AVATAR_FOLDER_NAME);
    const folder = it.hasNext() ? it.next() : DriveApp.createFolder(AVATAR_FOLDER_NAME);
    props.setProperty("AVATAR_FOLDER_ID", folder.getId());
    return folder;
  }, 5000);
}

function storeAvatarFile_(userId, blob) {
  const folder = getAvatarFolder_();
  const file = folder.createFile(blob.setName("avatar-" + userId + "-" + Date.now() + ".png"));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return "https://drive.google.com/thumbnail?id=" + file.getId() + "&sz=w512";
}

function avatarUrls_(ss) {
  const rows = ss.getSheetByName(SHEETS.AVATARS).getDataRange().getValues();
  const urls = new Map();
  for (let i = 1; i < rows.length; i++) {
    if (rows[i][0]) urls.set(String(rows[i][0]), String(rows[i][1] || ""));
  }
  return urls;
}

function saveAvatarUrl_(userId, url) {
  return withLock_(function () {
    const ss = getDb();
    const users = ss.getSheetByName(SHEETS.USERS);
    const ids = users.getRange(1, 1, users.getLastRow(), 1).getValues();
    if (findRowIndex_(ids, 0, userId) === -1) throw new Error("User not found");
    const sheet = ss.getSheetByName(SHEETS.AVATARS);
    const data = sheet.getDataRange().getValues();
    const i = findRowIndex_(data, 0, userId);
    const now = new Date().toISOString();
    if (i === -1) {
      if (url) sheet.appendRow([userId, url, now]);
      return "";
    }
    sheet.getRange(i + 1, 2, 1, 2).setValues([[url, now]]);
    return data[i][1] || "";
  });
}

// A sheet URL alone is never sufficient authority to remove a Drive file.
function trashGeneratedAvatar_(userId, url) {
  const m = String(url).match(/^https:\/\/drive\.google\.com\/thumbnail\?id=([A-Za-z0-9_-]+)(?:&|$)/);
  if (!m) return;
  try {
    const folderId = PropertiesService.getScriptProperties().getProperty("AVATAR_FOLDER_ID");
    if (!folderId) return;
    const file = DriveApp.getFileById(m[1]);
    const name = file.getName();
    const prefix = "avatar-" + userId + "-";
    if (!name.startsWith(prefix) || !/^\d+\.png$/.test(name.slice(prefix.length))) return;
    const parents = file.getParents();
    while (parents.hasNext()) {
      if (parents.next().getId() === folderId) {
        file.setTrashed(true);
        return;
      }
    }
  } catch (e) { /* Best effort after the successful sheet update. */ }
}

/* ============================================================
   Chat & Direct Messages
   ============================================================ */

function messageRow_(sheet, id) {
  const count = sheet.getLastRow() - 1;
  if (count < 1) return 0;
  const cell = sheet.getRange(2, 1, count, 1).createTextFinder(id)
    .matchEntireCell(true).matchCase(true).useRegularExpression(false).findNext();
  return cell ? cell.getRow() : 0;
}

// A retry after a lost response must reuse the original ID, even for identical emoji.
function messageId_(userId, clientId) {
  if (!clientId) return generateId();
  if (typeof clientId !== "string" || !/^[a-f0-9]{32}$/.test(clientId)) {
    throw new Error("Invalid message ID.");
  }
  return userId + "_" + clientId;
}

function reactToMessage_(userId, payload) {
  const id = String(payload.messageId || "");
  const emoji = payload.emoji;
  if (!id || id.length > 100 || ["", "❤️", "👍", "😂", "🔥", "👏", "⚽"].indexOf(emoji) < 0) {
    throw new Error("Choose a reaction from the menu.");
  }
  return withLock_(function () {
    const ss = getDb();
    const direct = payload.direct === true;
    const sheet = ss.getSheetByName(direct ? SHEETS.DIRECT_MESSAGES : SHEETS.MESSAGES);
    const row = messageRow_(sheet, id);
    if (!row) throw new Error("Message unavailable.");
    const col = direct ? 6 : 7;
    const record = sheet.getRange(row, 1, 1, col).getValues()[0];
    if (direct) {
      if (String(record[1]) !== userId && String(record[2]) !== userId) throw new Error("Message unavailable.");
    } else {
      const town = String(record[5] || "").trim().toLowerCase();
      const users = ss.getSheetByName(SHEETS.USERS).getDataRange().getValues();
      const i = findRowIndex_(users, 0, userId);
      if (i < 0 || (town && (town !== String(payload.town || "").trim().toLowerCase() ||
          !parseJsonArray_(users[i][5]).some(t => String(t).trim().toLowerCase() === town)))) {
        throw new Error("Message unavailable.");
      }
    }
    const reactions = parseJsonArray_(record[col - 1]).filter(r => r && String(r.userId) !== userId);
    if (emoji) reactions.push({ userId: userId, emoji: emoji });
    sheet.getRange(row, col).setValue(JSON.stringify(reactions));
    return { reactions: reactions };
  }, 5000);
}

function removeMemberReactions_(sheet, col, userId) {
  if (!sheet || sheet.getLastRow() <= 1) return;
  const range = sheet.getRange(2, col, sheet.getLastRow() - 1, 1);
  const rows = range.getValues();
  let changed = false;
  for (const row of rows) {
    if (!row[0]) continue;
    const reactions = parseJsonArray_(row[0]);
    const kept = reactions.filter(r => r && String(r.userId) !== userId);
    if (kept.length !== reactions.length) {
      row[0] = kept.length ? JSON.stringify(kept) : "";
      changed = true;
    }
  }
  if (changed) range.setValues(rows);
}

function getMessages(town, usersDataOpt) {
  const ss = getDb();
  const sheet = ss.getSheetByName(SHEETS.MESSAGES);
  if (!sheet) return [];

  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  // Optional live-name lookup so profile renames reflect cleanly in chat.
  const userMap = {};
  if (usersDataOpt) {
    for (let i = 1; i < usersDataOpt.length; i++) {
      userMap[String(usersDataOpt[i][0])] = String(usersDataOpt[i][1]);
    }
  }

  const startRow = Math.max(2, lastRow - MAX_CHAT_SCAN_ROWS + 1);
  const data = sheet.getRange(startRow, 1, lastRow - startRow + 1, 7).getValues();
  const townLower = town ? String(town).trim().toLowerCase() : "";

  const messages = [];
  for (let i = data.length - 1; i >= 0 && messages.length < MAX_CHAT_RETURN; i--) {
    const rowTown = data[i][5] ? String(data[i][5]).trim() : "";
    if (townLower && rowTown && rowTown.toLowerCase() !== townLower) {
      continue;
    }
    const uid = String(data[i][1]);
    messages.push({
      id: String(data[i][0]),
      userId: uid,
      fullName: userMap[uid] || String(data[i][2]),
      text: String(data[i][3]),
      timestamp: normalizeIso_(data[i][4]),
      town: rowTown,
      reactions: parseJsonArray_(data[i][6])
    });
  }
  return messages.reverse();
}

function sendMessage(text, userId, fullName, town, clientId) {
  const message = String(text || "").trim();
  if (message.length > 1000) throw new Error("Message is too long.");
  if (!message) throw new Error("Message can't be empty.");
  const cleanTown = String(town || "").trim().slice(0, 60);

  const newId = messageId_(userId, clientId);
  return withLock_(function () {
    const ss = getDb();
    const sheet = getOrCreateSheet_(ss, SHEETS.MESSAGES);
    if (clientId && messageRow_(sheet, newId)) return { id: newId };

    let name = String(fullName || "Member");
    const usersData = ss.getSheetByName(SHEETS.USERS).getDataRange().getValues();
    const idx = findRowIndex_(usersData, 0, userId);
    if (idx !== -1) name = String(usersData[idx][1]);

    sheet.appendRow([
      newId,
      userId,
      sanitizeCell_(name),
      sanitizeCell_(message),
      new Date().toISOString(),
      sanitizeCell_(cleanTown),
      ""
    ]);
    return { id: newId };
  }, 5000);
}

function getDirectMessages(userId1, userId2) {
  const ss = getDb();
  const sheet = getOrCreateSheet_(ss, SHEETS.DIRECT_MESSAGES);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const u1 = String(userId1);
  const u2 = String(userId2);
  const startRow = Math.max(2, lastRow - MAX_CHAT_SCAN_ROWS + 1);
  const data = sheet.getRange(startRow, 1, lastRow - startRow + 1, 6).getValues();
  const messages = [];

  for (let i = data.length - 1; i >= 0 && messages.length < MAX_DM_RETURN; i--) {
    const fromId = String(data[i][1]);
    const toId = String(data[i][2]);
    if ((fromId === u1 && toId === u2) || (fromId === u2 && toId === u1)) {
      messages.push({
        id: String(data[i][0]),
        fromUserId: fromId,
        toUserId: toId,
        text: String(data[i][3]),
        reactions: parseJsonArray_(data[i][5]),
        timestamp: normalizeIso_(data[i][4])
      });
    }
  }
  return messages.reverse();
}

function getAllDirectMessages(userId) {
  const ss = getDb();
  const sheet = getOrCreateSheet_(ss, SHEETS.DIRECT_MESSAGES);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const uid = String(userId);
  const startRow = Math.max(2, lastRow - MAX_CHAT_SCAN_ROWS + 1);
  const data = sheet.getRange(startRow, 1, lastRow - startRow + 1, 6).getValues();
  const messages = [];

  for (let i = data.length - 1; i >= 0 && messages.length < MAX_DM_RETURN; i--) {
    const fromId = String(data[i][1]);
    const toId = String(data[i][2]);
    if (fromId === uid || toId === uid) {
      messages.push({
        id: String(data[i][0]),
        fromUserId: fromId,
        toUserId: toId,
        text: String(data[i][3]),
        reactions: parseJsonArray_(data[i][5]),
        timestamp: normalizeIso_(data[i][4])
      });
    }
  }
  return messages.reverse();
}

function sendDirectMessage(userId, targetUserId, text, clientId) {
  const message = String(text || "").trim();
  if (message.length > 1000) throw new Error("Message is too long.");
  if (!message) throw new Error("Message can't be empty.");
  const target = String(targetUserId || "").trim();
  if (!target) throw new Error("Recipient is missing.");

  const newId = messageId_(userId, clientId);
  return withLock_(function () {
    const ss = getDb();
    const sheet = getOrCreateSheet_(ss, SHEETS.DIRECT_MESSAGES);

    if (clientId && messageRow_(sheet, newId)) return { id: newId };
    sheet.appendRow([newId, userId, target, sanitizeCell_(message), new Date().toISOString(), ""]);
    return { id: newId };
  }, 5000);
}

function pollData(userId, town, messagesOnly) {
  if (messagesOnly) {
    return { messages: getMessages(town), directMessages: getAllDirectMessages(userId) };
  }
  const ss = getDb();
  const usersSheet = ss.getSheetByName(SHEETS.USERS);
  const usersData = usersSheet ? usersSheet.getDataRange().getValues() : [];

  // Best-effort heartbeat: never fail the full poll if another write holds the lock.
  try {
    updateHeartbeat(userId, usersData);
  } catch (e) { /* stale presence is harmless */ }

  return {
    events: getEvents(town, usersData),
    messages: getMessages(town, usersData),
    directMessages: getAllDirectMessages(userId),
    members: getMembers(town, usersData),
    penaltyMatches: penaltyFeed_(userId, town)
  };
}

function generateId() {
  return "id" + Utilities.getUuid().replace(/-/g, "").slice(0, 16);
}

/* ============================================================
   Soccer Habit Tracker — Per-User JSON Blob Storage
   ============================================================ */

function getSoccerData(userId) {
  const sheet = getOrCreateSheet_(getDb(), SHEETS.SOCCER_LOGS);
  const data = sheet.getDataRange().getValues();
  const i = findRowIndex_(data, 0, userId);
  if (i !== -1) {
    try {
      return JSON.parse(data[i][1]);
    } catch (e) { /* corrupt blob — fall through to default */ }
  }
  return { logs: {}, records: { jugglePb: 0, wallPb: null } };
}

function saveSoccerData(userId, blob) {
  if (!blob || typeof blob !== "object") throw new Error("Invalid soccer data blob.");

  return withLock_(function () {
    const sheet = getOrCreateSheet_(getDb(), SHEETS.SOCCER_LOGS);
    const data = sheet.getDataRange().getValues();
    const json = JSON.stringify(blob);
    if (json.length > 45000) throw new Error("Soccer data is too large to save.");

    const nowIso = new Date().toISOString();
    const i = findRowIndex_(data, 0, userId);
    if (i !== -1) {
      sheet.getRange(i + 1, 2, 1, 2).setValues([[json, nowIso]]);
      return { saved: true };
    }
    sheet.appendRow([userId, json, nowIso]);
    return { saved: true };
  });
}

// Penalty Wars. Keep hidden picks out of chat and spreadsheets. One bounded
// mailbox per member lets a full poll fetch the latest games in one read.
const PENALTY_KEY = "penalty:v1:";
function penaltyBox_(uid) {
  const raw = PropertiesService.getScriptProperties().getProperty(PENALTY_KEY + uid);
  return parseJsonArray_(raw).filter(m => m && Date.now() - m.time < 7 * 86400000);
}

function penaltyFeed_(uid, town) {
  const key = String(town || "").trim().toLowerCase();
  return penaltyBox_(uid).filter(m => m.town === key && !m.closed).map(m => {
    const sent = m.from === uid;
    const view = { id: m.id, peer: sent ? m.to : m.from, time: m.time,
      status: m.reply ? "finished" : sent ? "sent" : "received" };
    if (m.reply) {
      view.mine = sent ? m.plan : m.reply;
      view.theirs = sent ? m.reply : m.plan;
      view.score = sent ? m.score : [m.score[1], m.score[0]];
    }
    return view;
  });
}

function penaltyPlan_(plan) {
  const valid = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;
  if (!plan || !valid(plan.kit, 3) || !Array.isArray(plan.shots) || plan.shots.length !== 5 ||
      !Array.isArray(plan.dives) || plan.dives.length !== 5 || !plan.dives.every(d => valid(d, 2)) ||
      !plan.shots.every(s => Array.isArray(s) && s.length === 3 && valid(s[0], 5) &&
        valid(s[1], 4) && valid(s[2], 2))) throw new Error("Finish all five shots and saves.");
  return { kit: plan.kit, shots: plan.shots, dives: plan.dives };
}

function penaltyGoals_(attacker, defender) {
  return attacker.shots.filter((shot, i) => shot[0] % 3 !== defender.dives[i]).length;
}

function updatePenaltyMatch_(uid, payload) {
  const peer = String(payload.targetUserId || "");
  const town = String(payload.town || "").trim().toLowerCase();
  const id = String(payload.matchId || "");
  if (!/^[a-f0-9]{32}$/.test(id) || !town || town.length > 60 || peer === uid || !peer || peer.length > 64)
    throw new Error("Choose a teammate from this town.");
  return withLock_(function () {
    const mine = penaltyBox_(uid), theirs = penaltyBox_(peer);
    const found = mine.find(m => m.id === id && m.town === town &&
      ((m.from === uid && m.to === peer) || (m.to === uid && m.from === peer)));
    const now = Date.now();
    let match;
    if (payload.action === "penaltyCancel") {
      if (!found || found.reply || found.closed) return penaltyFeed_(uid, town);
      match = { id, from: found.from, to: found.to, town, time: now, closed: true };
    } else {
      const plan = penaltyPlan_(payload.plan);
      const users = getDb().getSheetByName(SHEETS.USERS).getDataRange().getValues();
      for (const player of [uid, peer]) {
        const index = findRowIndex_(users, 0, player);
        if (index < 0 || !parseJsonArray_(users[index][5]).some(t => String(t).trim().toLowerCase() === town))
          throw new Error("Both players must belong to this town.");
      }
      if (payload.reply === true) {
        if (!found || found.closed || found.to !== uid) throw new Error("This challenge is no longer open.");
        if (found.reply) return penaltyFeed_(uid, town);
        match = Object.assign({}, found, { reply: plan, time: now,
          score: [penaltyGoals_(found.plan, plan), penaltyGoals_(plan, found.plan)] });
      } else {
        if (found && found.from === uid && !found.closed) return penaltyFeed_(uid, town);
        if (mine.concat(theirs).some(m => m.id === id)) throw new Error("This challenge is closed.");
        const messages = getAllDirectMessages(uid);
        if (!messages.some(m => m.toUserId === peer) || !messages.some(m => m.fromUserId === peer))
          throw new Error("Choose a teammate you have exchanged direct messages with.");
        const pending = box => box.filter(m => !m.reply && !m.closed);
        if (pending(mine).some(m => m.from === peer || m.to === peer))
          throw new Error("You already have an open match together.");
        if (pending(mine).length >= 4 || pending(theirs).length >= 4)
          throw new Error("Finish an open challenge first.");
        if (mine.some(m => m.closed && m.to === peer && now - m.time < 86400000))
          throw new Error("Give this teammate a day before inviting them again.");
        match = { id, from: uid, to: peer, time: now, town, plan };
      }
    }
    function pack(box) {
      const next = [match].concat(box.filter(m => m.id !== id));
      let history = 0;
      return JSON.stringify(next.filter(m => (!m.reply && !m.closed) || ++history <= 6));
    }
    const changes = {};
    changes[PENALTY_KEY + uid] = pack(mine);
    changes[PENALTY_KEY + peer] = pack(theirs);
    PropertiesService.getScriptProperties().setProperties(changes);
    return penaltyFeed_(uid, town);
  });
}

function deletePenaltyHistory_(uid) {
  const props = PropertiesService.getScriptProperties();
  // A peer can retain a result longer than the deleted player's own history.
  for (const key of props.getKeys()) {
    if (key.indexOf(PENALTY_KEY) !== 0) continue;
    const rows = parseJsonArray_(props.getProperty(key));
    const kept = rows.filter(m => m.from !== uid && m.to !== uid);
    if (key === PENALTY_KEY + uid || !kept.length) props.deleteProperty(key);
    else if (kept.length !== rows.length) props.setProperty(key, JSON.stringify(kept));
  }
}


// Only explicitly posted runs are shared. One best per player and town,
// overwritten on the next day. Reconstruct the result from inputs alone.
function rushVerify_(day, moves) {
  if (!Array.isArray(moves) || moves.length > 3600) throw new Error("Invalid replay.");
  let last = -1;
  for (const input of moves) {
    if (!Array.isArray(input) || input.length !== 2 || !Number.isInteger(input[0]) ||
        input[0] <= last || input[0] > 36000 || ![-2,-1,1,2].includes(input[1]))
      throw new Error("Invalid move.");
    last = input[0];
  }
  const game = rushEngine_(day);
  let index = 0;
  while (!game.state.hit && game.state.tick < 36000) {
    const input = moves[index];
    game.step(input && input[0] === game.state.tick ? moves[index++][1] : 0);
  }
  if (!game.state.hit || index !== moves.length) throw new Error("Incomplete replay.");
  return Math.floor(game.state.distance);
}

function rushBoard_(uid, payload) {
  const day = new Date().toISOString().slice(0,10);
  const town = String(payload.town || "").trim().toLowerCase();
  if (!town || town.length > 60 || /^[=+@-]/.test(town)) throw new Error("Select a town.");
  if (day !== payload.day) throw new Error("Start today's course.");
  const ss = getDb();
  const members = new Set(ss.getSheetByName(SHEETS.USERS).getDataRange().getValues()
    .slice(1).filter(row => parseJsonArray_(row[5]).some(t => String(t).trim().toLowerCase() === town))
    .map(row => String(row[0])));
  if (!members.has(uid)) throw new Error("Join this town to race.");
  const sheet = ss.getSheetByName(SHEETS.RUSH);
  if (payload.action === "rushSubmit") {
    const distance = rushVerify_(day, payload.moves);
    withLock_(function () {
      const rows = sheet.getDataRange().getValues();
      const index = rows.findIndex(r => r[0] === uid && r[1] === town);
      const row = [uid, town, day, distance, JSON.stringify(payload.moves)];
      if (index < 0) sheet.appendRow(row);
      else if (rows[index][2] !== day || rows[index][3] < distance)
        sheet.getRange(index+1,1,1,row.length).setValues([row]);
    });
  }
  return sheet.getDataRange().getValues().slice(1)
    .filter(r => r[1] === town && r[2] === day && members.has(String(r[0])))
    .sort((a,b) => b[3]-a[3])
    .map(r => ({ id:String(r[0]), distance:Number(r[3]), moves:parseJsonArray_(r[4]) }));
}

// GENERATED Dribble Rush rules
// Shared with Code.gs. Run node scripts/sync-rush.mjs after editing.
// Metres, 60 fixed ticks per second. Replays contain only [tick, move] pairs.
/** @param {string} day */
function rushEngine_(day) {
  let seed = Number(day.replace(/-/g, '')) + 319;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const lanes = [-1, 0, 1];
  const width = 1.55;
  /** @type {{row:number,z:number,lane:number,x:number,defender:boolean,slide:number,beaten:boolean}[]} */
  const obstacles = [];
  let row = 0, next = 13, safe = 0;
  function generate() {
    const level = Math.min(5, Math.floor(next / 85));
    const options = lanes.filter(l => Math.abs(safe-l) <= 1 && l !== safe);
    safe = options[Math.floor(random()*options.length)];
    const blocked = lanes.filter(l => l !== safe);
    if (random() < .5) blocked.reverse();
    const double = row > 1 && random() < .28 + level*.12;
    for (const lane of double ? blocked : [row === 0 ? 0 : blocked[0]]) {
      const defender = level >= 2 && lane === blocked[0] && random() < .3 + .12*level;
      obstacles.push({beaten:false, row, z:next, lane, x:lane*width, defender, slide:defender && level >= 3 ? safe-lane : 0});
    }
    // Adjacent safe gaps and a guaranteed reaction window even at top speed.
    next += 10.5 - .34*level + random()*1.3;
    row++;
  }
  const state = {
    tick:0, distance:0, lane:0, x:0, dx:0, speed:5, steps:0, ballX:0, lead:.6,
    level:0, clears:0, charge:3, boost:0, brake:0, cooldown:0, skill:0, tricks:0,
    passed:-1, hit:'', obstacles
  };
  while (next < 60) generate();

  // -1/1 steer, 2 burst, -2 pull back. Only one command per tick.
  function step(move = 0) {
    const s = state;
    if (s.hit) return;
    s.tick++;
    if (move === 1 || move === -1) s.lane = Math.max(-1, Math.min(1, s.lane + move));
    if (s.boost) s.boost--;
    if (s.brake) s.brake--;
    if (s.cooldown) s.cooldown--;
    if (move === 2 && s.charge === 3 && !s.brake && !s.boost) {
      s.boost = 52;
      s.charge = 0;
      s.skill = s.tricks++ % 4;
    }
    if (move === -2 && !s.cooldown && !s.boost) {
      s.brake = 52;
      s.cooldown = 240;
    }
    const delta = s.lane * width - s.x;
    s.dx = Math.sign(delta)*Math.min(Math.abs(delta), .142);
    s.x += s.dx;
    s.level = Math.min(5, Math.floor(s.distance/85));
    const pace = 5 + Math.min(6, s.distance/75);
    s.speed = pace * (s.boost ? 1.31 : s.brake ? .48 : 1);
    s.distance += s.speed/60;
    s.steps += Math.min(4.9, s.speed/(1.24 + s.speed*.062))/60;
    // A touch every three strides alternates the striking foot and lets the ball roll ahead.
    const swing = Math.sin(Math.PI * ((s.steps/3)%1));
    s.ballX = s.x + .17 * Math.cos(Math.PI*s.steps/3);
    s.lead = .60 + swing*(s.boost ? 1.24 : s.brake ? .49 : 1.02);
    while (next < s.distance+60) generate();
    while (obstacles.length && obstacles[0].z < s.distance-6) obstacles.shift();
    for (const o of obstacles) {
      const gap = o.z - s.distance;
      const slide = Math.max(0, Math.min(1,(gap-4.5)/5));
      o.x = width*(o.lane + o.slide*slide*slide*(3-2*slide));
      if (o.row <= s.passed) continue;
      const radius = o.defender ? .6 : .47;
      const body = Math.abs(gap) < .35 && Math.abs(s.x-o.x) < radius;
      const ball = Math.abs(gap-s.lead) < .28 && Math.abs(s.ballX-o.x) < radius-.1;
      if (!o.beaten && (body || ball)) {
        if (!s.boost) {
          s.hit = o.defender ? 'Tackled' : ball ? 'Ball hit a cone' : 'Clipped a cone';
          break;
        }
        // A skill that reaches the obstacle protects the entire follow-through.
        o.beaten = true;
      }
      if (gap < -.36) {
        s.passed = o.row;
        s.clears++;
        s.charge = Math.min(3, s.charge+1);
      }
    }
  }
  return { state, step };
}
// END Dribble Rush rules
