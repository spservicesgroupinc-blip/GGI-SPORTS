/**
 * GGI Youth Sports â Google Apps Script backend (Code.gs)
 * ============================================================
 * SETUP INSTRUCTIONS
 * 1. Go to script.google.com â New project.
 * 2. Paste this ENTIRE file into Code.gs and save.
 * 3. Run the `setup` function once from the editor (authorize when prompted).
 *    - This creates the "EventSync Database" Google Sheet and all tabs.
 *    - The first user to register in the app automatically becomes admin.
 * 4. Deploy â New deployment â type: Web app
 *      Execute as: Me        Who has access: Anyone
 * 5. Copy the Web App URL (https://script.google.com/macros/s/.../exec)
 *    into the frontend .env.local as NEXT_PUBLIC_GAS_WEB_APP_URL.
 * 6. AVATAR BUILDER (optional): Project Settings â Script Properties â
 *    add OPENROUTER_API_KEY = your OpenRouter API key (sk-or-v1-â¦).
 *    Without it, everything else works; Profile â Avatar Studio will
 *    show a friendly "not configured" message instead.
 *
 * The app self-heals on first request too: every doPost calls setupSheets(),
 * so missing tabs/rows are created automatically at runtime.
 */

const SHEETS = {
  USERS: "Users",
  EVENTS: "Events",
  REGISTRATIONS: "Registrations",
  SESSIONS: "Sessions",
  SETTINGS: "Settings",
  MESSAGES: "Messages",
  DIRECT_MESSAGES: "DirectMessages",
  SOCCER_LOGS: "SoccerLogs"
};

const HEADERS = {
  [SHEETS.USERS]: ["id", "fullName", "password", "role", "createdAt", "towns", "lastSeen", "avatarUrl"],
  [SHEETS.EVENTS]: ["id", "title", "date", "location", "description", "capacity", "createdBy", "createdAt", "town"],
  [SHEETS.REGISTRATIONS]: ["id", "eventId", "userId", "timestamp"],
  [SHEETS.SESSIONS]: ["token", "userId", "expiresAt"],
  [SHEETS.SETTINGS]: ["key", "value"],
  [SHEETS.MESSAGES]: ["id", "userId", "fullName", "text", "timestamp", "town"],
  [SHEETS.DIRECT_MESSAGES]: ["id", "fromUserId", "toUserId", "text", "timestamp"],
  [SHEETS.SOCCER_LOGS]: ["userId", "data", "updatedAt"]
};

/** The admin passcode is generated randomly at setup — never ship a known
 *  default like "1234". Admins can change it in the app: Admin → Security. */

/* ============================================================
   Editor menu â makes first-run setup and diagnostics easy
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
 * Run this ONCE from the editor (or the GGI Sports menu).
 * Creates the database spreadsheet if needed, all sheets with correct
 * headers, and seeds default settings. Safe to run repeatedly.
 */

/** Plaintext of an admin passcode generated during THIS execution — lets
 *  setup() display the freshly generated code even though only its hash
 *  is stored in the sheet. */
let seededAdminPasscode_ = null;

function setup() {
  const ss = setupSheets(true);
  let userCount = 0;
  const users = ss.getSheetByName(SHEETS.USERS).getDataRange().getValues();
  for (let i = 1; i < users.length; i++) {
    if (users[i][0]) userCount++;
  }
  // Surface the admin passcode so the owner can hand it to club admins.
  let adminPasscode = "";
  const settingRows = ss.getSheetByName(SHEETS.SETTINGS).getDataRange().getValues();
  for (let i = 1; i < settingRows.length; i++) {
    if (settingRows[i][0] === "admin_passcode") adminPasscode = String(settingRows[i][1]);
  }
  // A hashed passcode can't be displayed (that's the point of hashing it).
  // A fresh setup gets the plaintext from this same execution's seeding;
  // an older deployment still shows its stored plaintext until the first
  // successful verify migrates it to a hash.
  if (isValidPasswordRecord_(adminPasscode)) {
    adminPasscode = seededAdminPasscode_ || "(hashed — shown only when first generated)";
  }
  const message =
    "Setup complete.\n\n" +
    "Database: " + ss.getName() + "\n" +
    "URL: " + ss.getUrl() + "\n" +
    "Members: " + userCount + "\n\n" +
    "Admin passcode: " + (adminPasscode || "(missing — run setup again)") + "\n" +
    "Keep this private. Admins can change it in the app: Admin → Security.\n\n" +
    "Next: Deploy → New deployment → Web app\n" +
    "Execute as: Me · Access: Anyone\n" +
    "Then paste the /exec URL into the app's .env.local\n" +
    "as NEXT_PUBLIC_GAS_WEB_APP_URL.";
  Logger.log(message);
  try {
    SpreadsheetApp.getUi().alert("GGI Sports Setup", message, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) { /* running outside the spreadsheet UI */ }
  return message;
}

/** Sanity check you can run any time: verifies all sheets/headers/settings. */
function diagnose() {
  const problems = [];
  const ss = setupSheets();
  for (const name of Object.values(SHEETS)) {
    const sheet = ss.getSheetByName(name);
    if (!sheet) { problems.push("Missing sheet: " + name); continue; }
    const expected = HEADERS[name];
    const actual = sheet.getRange(1, 1, 1, expected.length).getValues()[0];
    for (let c = 0; c < expected.length; c++) {
      if (String(actual[c]).toLowerCase() !== String(expected[c]).toLowerCase()) {
        problems.push(name + ": header column " + (c + 1) + " is '" + actual[c] + "', expected '" + expected[c] + "'");
      }
    }
  }
  const settings = ss.getSheetByName(SHEETS.SETTINGS).getDataRange().getValues();
  if (!settings.some(r => r[0] === "admin_passcode")) {
    problems.push("Settings: admin_passcode missing (will be recreated on next request)");
  }
  if (!PropertiesService.getScriptProperties().getProperty("OPENROUTER_API_KEY")) {
    problems.push("Avatar builder: OPENROUTER_API_KEY Script Property is missing. Set it in Project Settings â Script Properties.");
  }
  const message = problems.length === 0
    ? "All good â every sheet and header checks out."
    : "Problems found:\n\n" + problems.join("\n");
  Logger.log(message);
  try {
    SpreadsheetApp.getUi().alert("GGI Sports Diagnostics", message, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) { /* running outside the spreadsheet UI */ }
  return message;
}

function showDatabaseInfo() {
  const ss = getDb();
  const props = PropertiesService.getScriptProperties();
  const message =
    "Database: " + ss.getName() + "\n" +
    "URL: " + ss.getUrl() + "\n" +
    "DB_ID property: " + (props.getProperty("DB_ID") || "(container-bound)");
  Logger.log(message);
  try {
    SpreadsheetApp.getUi().alert("GGI Sports Database", message, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) { /* running outside the spreadsheet UI */ }
  return message;
}

/* ============================================================
   Concurrency — EVERY mutating call takes the script lock.
   Google fires one execution per request; without the lock,
   simultaneous requests read-then-write and corrupt rows
   (duplicate users, lost registrations, oversubscribed events).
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

/* ============================================================
   Shared sheet helpers
   ============================================================ */

/** Fetches a sheet by name, creating it with its header row and a frozen
 *  first row when missing. Every write path that must not fail on a
 *  missing tab goes through here. */
function getOrCreateSheet_(ss, name) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(HEADERS[name]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/** 0-based index of the first data row whose column matches value, or -1.
 *  Row 0 is the header and is never scanned. */
function findRowIndex_(rows, col, value) {
  for (let i = 1; i < rows.length; i++) {
    if (rows[i][col] === value) return i;
  }
  return -1;
}

/* ============================================================
   Database bootstrap
   ============================================================ */

/** The club database spreadsheet. Pinned explicitly so re-pastes and
 *  re-deployments always target this database, never a stray
 *  container-bound spreadsheet or a stale DB_ID Script Property.
 *  (Docs: https://docs.google.com/spreadsheets/d/1WxutWUuopihdH9pyOGMZafQ3_hS-svkuE2fiM6x6MXo/edit)
 *  A brand-new club deployment must replace this ID with its own
 *  database's ID, then run setup().
 */
const DB_SPREADSHEET_ID = "1WxutWUuopihdH9pyOGMZafQ3_hS-svkuE2fiM6x6MXo";

function getDb() {
  // If the pinned database cannot be opened, FAIL LOUDLY. Silently falling
  // back would create a second, empty "EventSync Database" and split the
  // club's data across two spreadsheets — the worst possible failure.
  try {
    return SpreadsheetApp.openById(DB_SPREADSHEET_ID);
  } catch (e) {
    throw new Error(
      "Could not open the club database (" + DB_SPREADSHEET_ID + "). " +
      "Check that the Google account running this script still has access to it. " +
      (e && e.message ? e.message : "")
    );
  }
}

/** Healthy databases are re-checked at most this often (ms). */
const SCHEMA_CACHE_MS = 5 * 60 * 1000;

/** Idempotent: creates any missing sheet AND repairs short/missing header rows.
 *  Fast path is READ-ONLY and cached: a healthy database returns without taking
 *  the script lock and without re-reading every sheet on every request, so
 *  concurrent requests never queue behind housekeeping. */
function setupSheets(force) {
  const ss = getDb();
  if (!ss) throw new Error("Could not initialize database");

  const props = PropertiesService.getScriptProperties();
  const checkedAt = Number(props.getProperty("SCHEMA_CHECKED_AT") || 0);
  if (!force && checkedAt && (Date.now() - checkedAt) < SCHEMA_CACHE_MS) {
    return ss; // recently verified healthy — skip even the read checks
  }

  // Columns that must stay plain text (@) so Sheets never turns "00123"
  // or an all-digit password/id into a number (which breaks lookups).
  const TEXT_COLS = {};
  TEXT_COLS[SHEETS.USERS] = [1, 3]; // id, password hash
  TEXT_COLS[SHEETS.EVENTS] = [1, 7]; // id, createdBy
  TEXT_COLS[SHEETS.REGISTRATIONS] = [1, 2, 3];
  TEXT_COLS[SHEETS.SESSIONS] = [1, 2]; // token, userId
  TEXT_COLS[SHEETS.MESSAGES] = [1, 2]; // id, userId
  TEXT_COLS[SHEETS.DIRECT_MESSAGES] = [1, 2, 3];
  TEXT_COLS[SHEETS.SOCCER_LOGS] = [1];

  // ---- Read-only health check (no lock) ----
  let needsRepair = false;
  for (const name of Object.keys(HEADERS)) {
    const expected = HEADERS[name];
    const sheet = ss.getSheetByName(name);
    if (!sheet) { needsRepair = true; break; }
    const lastCol = sheet.getLastColumn();
    if (lastCol < expected.length) { needsRepair = true; break; }
  }
  const formatsApplied = props.getProperty("TEXT_FORMATS_V2") === "1";
  if (!formatsApplied) needsRepair = true;
  if (!needsRepair) {
    const settings = ss.getSheetByName(SHEETS.SETTINGS);
    const existing = settings.getDataRange().getValues();
    const seeded = existing.some(r => r[0] === "admin_passcode");
    if (!seeded) needsRepair = true;
  }

  if (!needsRepair) {
    props.setProperty("SCHEMA_CHECKED_AT", String(Date.now()));
    return ss; // healthy — no lock, no writes
  }

  // ---- Repair path (locked, idempotent) ----
  withLock_(function () {
    for (const name of Object.keys(HEADERS)) {
      const expected = HEADERS[name];
      let sheet = ss.getSheetByName(name);
      if (!sheet) {
        sheet = ss.insertSheet(name);
        sheet.appendRow(expected);
        sheet.setFrozenRows(1);
        // Apply plain-text formats right away on the fresh sheet.
        const textCols = TEXT_COLS[name];
        if (textCols) {
          for (const c of textCols) {
            sheet.getRange(2, c, Math.max(sheet.getMaxRows() - 1, 1), 1).setNumberFormat("@");
          }
        }
      } else {
        // Repair headers if the sheet exists but is empty or has fewer columns
        const lastCol = sheet.getLastColumn();
        if (lastCol < expected.length) {
          sheet.getRange(1, lastCol + 1, 1, expected.length - lastCol).setValues([expected.slice(lastCol)]);
          sheet.setFrozenRows(1);
        }
      }
    }

    // Backfill of plain-text formats on pre-existing sheets (v2 adds the
    // userId/createdBy columns so === lookups can't be broken by numeric coercion).
    if (props.getProperty("TEXT_FORMATS_V2") !== "1") {
      for (const name of Object.keys(HEADERS)) {
        const sheet = ss.getSheetByName(name);
        const textCols = TEXT_COLS[name];
        if (!sheet || !textCols) continue;
        for (const c of textCols) {
          sheet.getRange(2, c, Math.max(sheet.getMaxRows() - 1, 1), 1).setNumberFormat("@");
        }
      }
      props.setProperty("TEXT_FORMATS_V2", "1");
    }

    // Seed settings (idempotent). The admin passcode is random — a fresh
    // deployment must never accept a guessable default like "1234".
    const settings = ss.getSheetByName(SHEETS.SETTINGS);
    const existing = settings.getDataRange().getValues();
    let hasPasscode = false;
    for (let i = 1; i < existing.length; i++) {
      if (String(existing[i][0]) === "admin_passcode") hasPasscode = true;
    }
    if (!hasPasscode) {
      const passcode = generatePasscode_();
      // Stored hashed — anyone who can read the spreadsheet must not be
      // able to read the admin passcode off it. The plaintext exists only
      // in this execution (for setup()'s display) and in the execution log.
      settings.appendRow(["admin_passcode", makePasswordRecord_(passcode)]);
      seededAdminPasscode_ = passcode;
      Logger.log("Generated admin passcode: " + passcode);
    }
  });

  props.setProperty("SCHEMA_CHECKED_AT", String(Date.now()));
  return ss;
}

/* ============================================================
   Web app entry points
   ============================================================ */

// Basic GET handler for diagnostic/testing when clicking the Web App URL
function doGet(e) {
  return ContentService.createTextOutput(
    "Backend is running! Use POST to send data.",
  ).setMimeType(ContentService.MimeType.TEXT);
}

// Main POST handler
function doPost(e) {
  try {
    setupSheets();

    let payload;
    if (e.postData && e.postData.contents) {
      payload = JSON.parse(e.postData.contents);
    } else {
      throw new Error("No payload provided in the POST body.");
    }

    const action = payload.action;
    let data = null;

    if (action === "login") {
      data = handleLogin(payload.email, payload.password);
      return sendResponse({ success: true, data });
    } else if (action === "register") {
      data = handleRegister(payload.email, payload.password, payload.town);
      return sendResponse({ success: true, data });
    } else if (action === "logout") {
      data = handleLogout(payload.token);
      return sendResponse({ success: true, data });
    }

    const token = payload.token;
    if (!token) return sendResponse({ success: false, error: "unauthorized" });

    const userId = validateToken(token);
    if (!userId) return sendResponse({ success: false, error: "unauthorized" });

    const town = payload.town; // Optional but needed for town-specific endpoints

    switch (action) {
      case "addTownToUser":
        data = addTownToUser(payload.townToAdd, userId);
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
      case "verifyAdminPasscode":
        data = verifyAdminPasscode(payload.passcode, userId);
        break;
      case "updateAdminPasscode":
        data = updateAdminPasscode(payload.newPasscode, userId);
        break;
      case "updateUserRole":
        data = updateUserRole(payload.targetUserId, payload.newRole, userId);
        break;
      case "getMessages":
        data = getMessages(town);
        break;
      case "sendMessage":
        data = sendMessage(payload.text, userId, String(payload.fullName), town);
        break;
      case "updateProfile":
        data = updateProfile(userId, payload.fullName);
        break;
      case "deleteAccount":
        data = deleteAccount(userId);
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
        data = sendDirectMessage(userId, payload.targetUserId, payload.text);
        break;
      case "pollData":
        data = pollData(userId, town);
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
    return sendResponse({ success: false, error: error.message });
  }
}

function sendResponse(responseObject) {
  // Return JSON response.
  return ContentService.createTextOutput(
    JSON.stringify(responseObject),
  ).setMimeType(ContentService.MimeType.JSON);
}

/* ============================================================
   Auth Logic
   ============================================================ */

/** SHA-256 of "salt:password", hex encoded. */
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

/** Stored format: "sha256:<salt>:<hash>". */
function makePasswordRecord_(password) {
  const salt = Utilities.getUuid().replace(/-/g, "");
  return "sha256:" + salt + ":" + passwordHash_(password, salt);
}

/** Verifies a stored record. Legacy plaintext rows are upgraded on login. */
function passwordMatches_(stored, password) {
  const value = String(stored || "");
  if (value.indexOf("sha256:") === 0) {
    const parts = value.split(":");
    if (parts.length !== 3) return false;
    return passwordHash_(password, parts[1]) === parts[2];
  }
  // Pre-hash row from before this migration.
  return value === String(password);
}

function isValidPasswordRecord_(stored) {
  return String(stored || "").indexOf("sha256:") === 0;
}

function generatePasscode_() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    Utilities.getUuid(),
    Utilities.Charset.UTF_8
  );
  let out = "";
  for (let i = 0; i < 10; i++) out += chars.charAt(Math.abs(bytes[i]) % chars.length);
  return out;
}

function handleRegister(fullName, password, town) {
  // Locked: the duplicate-name scan, the append, and the "first user becomes
  // admin" decision must be atomic — two simultaneous signups would otherwise
  // both pass the check and both append (and possibly both become admin).
  const name = String(fullName || "").trim();
  if (name.length < 2 || name.length > 40) throw new Error("Name must be 2–40 characters.");
  const pass = String(password || "");
  if (pass.length < 4 || pass.length > 100) throw new Error("Password must be 4–100 characters.");

  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.USERS);
    const data = sheet.getDataRange().getValues();

    for (let i = 1; i < data.length; i++) {
      if (data[i][1] && String(data[i][1]).trim().toLowerCase() === name.toLowerCase()) {
        throw new Error("Username already taken.");
      }
    }

    const userId = generateId();
    const role = data.length === 1 ? "admin" : "user";
    const townsStr = JSON.stringify(town ? [town] : []);

    sheet.appendRow([userId, name, makePasswordRecord_(pass), role, new Date().toISOString(), townsStr]);
    return generateSession(userId, name, role, townsStr);
  });
}

function handleLogin(fullName, password) {
  // Locked: creates a session row (a write), so it takes the script lock.
  const name = String(fullName || "").trim();
  const pass = String(password || "");

  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.USERS);
    const data = sheet.getDataRange().getValues();

    for (let i = 1; i < data.length; i++) {
      if (
        data[i][1] &&
        String(data[i][1]).trim().toLowerCase() === name.toLowerCase() &&
        passwordMatches_(data[i][2], pass)
      ) {
        // Migrate legacy plaintext passwords the first time they are used.
        if (!isValidPasswordRecord_(data[i][2])) {
          sheet.getRange(i + 1, 3).setValue(makePasswordRecord_(pass));
        }
        const townsStr = data[i][5] || '[]';
        let parsed = [];
        try { parsed = JSON.parse(townsStr); } catch (e) {}
        if (!Array.isArray(parsed)) parsed = [];
        const session = generateSession(data[i][0], data[i][1], data[i][3] || "user", JSON.stringify(parsed));
        session.avatarUrl = data[i][7] || "";
        return session;
      }
    }
    throw new Error("Invalid username or password");
  });
}

function generateSession(userId, fullName, role, townsStr) {
  // No lock here — callers (handleRegister / handleLogin) already hold it.
  // UUIDs are unpredictable: Math.random tokens could be guessed. The "t"
  // prefix keeps Sheets from coercing an all-digit token into a number.
  const token = "t" + Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
  const ss = getDb();
  const sheet = ss.getSheetByName(SHEETS.SESSIONS);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);

  // Opportunistic cleanup: otherwise one row per login is kept forever and
  // every token validation has to scan an ever-growing Sessions sheet.
  // Batched block deletes keep the lock hold short.
  const now = Date.now();
  deleteRowsWhere_(sheet, function (row) {
    const exp = row[2] instanceof Date ? row[2].getTime() : new Date(row[2]).getTime();
    return !exp || exp <= now;
  });

  sheet.appendRow([token, userId, expiresAt.toISOString()]);
  let towns = [];
  try {
    towns = JSON.parse(townsStr || '[]');
  } catch (e) {}
  return { token, userId, fullName, role, towns };
}

function addTownToUser(town, userId) {
  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.USERS);
    const data = sheet.getDataRange().getValues();

    const i = findRowIndex_(data, 0, userId);
    if (i === -1) throw new Error("User not found");
    let towns = [];
    try { towns = JSON.parse(data[i][5] || '[]'); } catch (e) {}
    if (!towns.includes(town)) {
      towns.push(town);
      sheet.getRange(i + 1, 6).setValue(JSON.stringify(towns));
    }
    return { success: true, towns };
  });
}

function validateToken(token) {
  const ss = getDb();
  const sheet = ss.getSheetByName(SHEETS.SESSIONS);
  const data = sheet.getDataRange().getValues();
  const now = new Date();

  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === token) {
      if (new Date(data[i][2]) > now) return data[i][1];
    }
  }
  return null;
}

/** Revokes a session server-side so a copied token stops working on logout. */
function handleLogout(token) {
  if (!token) return { success: true };
  return withLock_(function () {
    const sheet = getDb().getSheetByName(SHEETS.SESSIONS);
    deleteRowsWhere_(sheet, function (row) { return row[0] === token; });
    return { success: true };
  }, 5000);
}

/* ============================================================
   Admin Logic
   ============================================================ */

function verifyAdminPasscode(passcode, userId) {
  // Rate-limit guesses: the passcode promotes the caller to admin, so an
  // unthrottled endpoint would let anyone brute-force their way in.
  const cache = CacheService.getScriptCache();
  const attemptKey = "admin_try_" + userId;
  const attempts = Number(cache.get(attemptKey) || 0);
  if (attempts >= 5) {
    throw new Error("Too many attempts — wait 10 minutes and try again.");
  }

  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.SETTINGS);
    const data = sheet.getDataRange().getValues();
    const passIdx = findRowIndex_(data, 0, "admin_passcode");
    const stored = passIdx === -1 ? null : String(data[passIdx][1]);

    // passwordMatches_ accepts the current "sha256:salt:hash" format and
    // legacy plaintext rows from before this migration.
    if (stored !== null && passwordMatches_(stored, String(passcode))) {
      // Upgrade a legacy plaintext passcode to a salted hash on first use —
      // same migration rule as legacy user passwords at login.
      if (!isValidPasswordRecord_(stored)) {
        sheet.getRange(passIdx + 1, 2).setValue(makePasswordRecord_(passcode));
      }
      cache.remove(attemptKey);
      const usersSheet = ss.getSheetByName(SHEETS.USERS);
      const usersData = usersSheet.getDataRange().getValues();
      for (let i = 1; i < usersData.length; i++) {
        if (usersData[i][0] === userId && usersData[i][3] !== "admin") {
          usersSheet.getRange(i + 1, 4).setValue("admin");
          break;
        }
      }
      return { success: true };
    }
    cache.put(attemptKey, String(attempts + 1), 600);
    throw new Error("Invalid passcode");
  });
}

function updateAdminPasscode(newPasscode, userId) {
  if (getUserRole(userId) !== "admin")
    throw new Error("Only admins can change the passcode");
  const pass = String(newPasscode || "").trim();
  if (pass.length < 6) throw new Error("Passcode must be at least 6 characters.");

  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.SETTINGS);
    const data = sheet.getDataRange().getValues();

    // Stored hashed, same format as user passwords — never as plaintext.
    const i = findRowIndex_(data, 0, "admin_passcode");
    if (i !== -1) {
      sheet.getRange(i + 1, 2).setValue(makePasswordRecord_(pass));
      return { success: true };
    }

    sheet.appendRow(["admin_passcode", makePasswordRecord_(pass)]);
    return { success: true };
  });
}

function updateUserRole(targetUserId, newRole, userId) {
  if (getUserRole(userId) !== "admin")
    throw new Error("Only admins can change roles");

  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.USERS);
    const data = sheet.getDataRange().getValues();

    const i = findRowIndex_(data, 0, targetUserId);
    if (i === -1) throw new Error("User not found");
    sheet.getRange(i + 1, 4).setValue(newRole);
    return { success: true };
  });
}

/* ============================================================
   Data Logic
   ============================================================ */

function getEvents(town) {
  const ss = getDb();
  const eventsData = ss
    .getSheetByName(SHEETS.EVENTS)
    .getDataRange()
    .getValues();
  const regData = ss
    .getSheetByName(SHEETS.REGISTRATIONS)
    .getDataRange()
    .getValues();
  const usersData = ss
    .getSheetByName(SHEETS.USERS)
    .getDataRange()
    .getValues();

  const userMap = {};
  for (let i = 1; i < usersData.length; i++) {
    userMap[usersData[i][0]] = usersData[i][1];
  }

  const regCounts = {};
  const regAttendees = {};
  for (let i = 1; i < regData.length; i++) {
    const eventId = regData[i][1];
    const userId = regData[i][2];
    const name = userMap[userId] || "Unknown User";

    regCounts[eventId] = (regCounts[eventId] || 0) + 1;
    if (!regAttendees[eventId]) regAttendees[eventId] = [];
    regAttendees[eventId].push(name);
  }

  const events = [];
  for (let i = 1; i < eventsData.length; i++) {
    if (town && eventsData[i][8] && String(eventsData[i][8]).toLowerCase() !== String(town).toLowerCase()) {
      continue;
    }
    events.push({
      id: eventsData[i][0],
      title: eventsData[i][1],
      // Sheets may hand back a Date for datetime-local strings. Normalize so
      // the client always receives a predictable ISO string.
      date: eventsData[i][2] instanceof Date ? eventsData[i][2].toISOString() : String(eventsData[i][2]),
      location: eventsData[i][3],
      description: eventsData[i][4],
      capacity: parseInt(eventsData[i][5], 10) || 0,
      createdBy: eventsData[i][6],
      createdAt: eventsData[i][7] instanceof Date ? eventsData[i][7].toISOString() : String(eventsData[i][7]),
      town: eventsData[i][8] || '',
      currentRegistrations: regCounts[eventsData[i][0]] || 0,
      attendees: regAttendees[eventsData[i][0]] || [],
    });
  }
  return events;
}

/** Deletes every data row matching predicate, in contiguous blocks.
 *  Batched deletes keep lock holds short on large sheets. */
function deleteRowsWhere_(sheet, predicate) {
  if (!sheet) return 0;
  const data = sheet.getDataRange().getValues();
  let deleted = 0;
  let runTop = -1;
  for (let i = data.length - 1; i >= 1; i--) {
    const hit = predicate(data[i]);
    if (hit && runTop === -1) runTop = i;
    if (!hit && runTop !== -1) {
      sheet.deleteRows(i + 2, runTop - i);
      deleted += runTop - i;
      runTop = -1;
    }
  }
  if (runTop !== -1) {
    sheet.deleteRows(2, runTop);
    deleted += runTop;
  }
  return deleted;
}

function addEvent(evtData, userId, town) {
  // Any signed-in member can organize and schedule events.
  // Validation kept server-side: a bad row would poison the whole board.
  if (!evtData) throw new Error("Event details are missing.");
  const title = String(evtData.title || "").trim().slice(0, 80);
  if (!title) throw new Error("Event needs a title.");
  const date = String(evtData.date || "").trim();
  if (!date || isNaN(new Date(date).getTime())) throw new Error("Event needs a valid date.");
  const capacity = Math.max(0, parseInt(evtData.capacity, 10) || 0);
  const location = String(evtData.location || "").trim().slice(0, 100);
  const description = String(evtData.description || "").trim().slice(0, 400);

  return withLock_(function () {
    const ss = getDb();
    const newId = generateId();
    ss.getSheetByName(SHEETS.EVENTS).appendRow([
      newId,
      title,
      date,
      location,
      description,
      capacity,
      userId,
      new Date().toISOString(),
      town || ""
    ]);
    return { id: newId };
  });
}

function deleteEvent(eventId, userId) {
  if (!eventId) throw new Error("Event not found");

  // Resolve the role before taking the lock so the critical section only
  // covers the events/registrations writes.
  const isAdmin = getUserRole(userId) === "admin";

  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.EVENTS);
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === eventId) {
        // The organizer (creator) or an admin can delete an event.
        const isCreator = data[i][6] === userId;
        if (!isCreator && !isAdmin) {
          throw new Error("Only the organizer or an admin can delete this event.");
        }
        sheet.deleteRow(i + 1);
        // Clean up stale registrations for the deleted event (batched).
        deleteRowsWhere_(ss.getSheetByName(SHEETS.REGISTRATIONS), function (row) {
          return row[1] === eventId;
        });
        return { success: true };
      }
    }
    throw new Error("Event not found");
  });
}

function registerForEvent(eventId, userId) {
  // Locked so concurrent taps can't oversubscribe past capacity.
  return withLock_(function () {
    const ss = getDb();
    const regSheet = ss.getSheetByName(SHEETS.REGISTRATIONS);
    const data = regSheet.getDataRange().getValues();

    for (let i = 1; i < data.length; i++) {
      if (data[i][1] === eventId && data[i][2] === userId) {
        throw new Error("Already registered for this event");
      }
    }

    // Enforce capacity server-side (the UI gate alone is not trustworthy)
    const eventsData = ss.getSheetByName(SHEETS.EVENTS).getDataRange().getValues();
    let capacity = 0;
    let found = false;
    for (let i = 1; i < eventsData.length; i++) {
      if (eventsData[i][0] === eventId) {
        capacity = parseInt(eventsData[i][5], 10) || 0;
        found = true;
        break;
      }
    }
    if (!found) throw new Error("Event not found");

    let count = 0;
    for (let i = 1; i < data.length; i++) {
      if (data[i][1] === eventId) count++;
    }
    if (capacity > 0 && count >= capacity) {
      throw new Error("Event is full");
    }

    const newId = generateId();
    regSheet.appendRow([newId, eventId, userId, new Date().toISOString()]);
    return { id: newId };
  }, 10000);
}

function getMembers(town) {
  const ss = getDb();
  const data = ss.getSheetByName(SHEETS.USERS).getDataRange().getValues();
  const members = [];
  for (let i = 1; i < data.length; i++) {
    let townsObj = [];
    try { townsObj = JSON.parse(data[i][5] || '[]'); } catch (e) {}
    // Members with no towns yet stay visible everywhere; members with towns
    // only appear in towns they belong to. (Stored "[]" is a truthy string,
    // so a second guard here would wrongly hide them from every town.)
    if (town && !townsObj.includes(town) && townsObj.length > 0) continue;
    members.push({ id: data[i][0], fullName: data[i][1], role: data[i][3], towns: townsObj, lastSeen: data[i][6], avatarUrl: data[i][7] || "" });
  }
  return members;
}

function updateProfile(userId, fullName) {
  const name = String(fullName || "").trim();
  if (name.length < 2 || name.length > 40) throw new Error("Name must be 2–40 characters.");

  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.USERS);
    const data = sheet.getDataRange().getValues();

    const i = findRowIndex_(data, 0, userId);
    if (i === -1) throw new Error("User not found");
    // Match registration's uniqueness rule — login and attendee lists
    // assume names identify a member.
    for (let j = 1; j < data.length; j++) {
      if (j !== i && data[j][1] && String(data[j][1]).trim().toLowerCase() === name.toLowerCase()) {
        throw new Error("Username already taken.");
      }
    }
    sheet.getRange(i + 1, 2).setValue(name);
    return { success: true, fullName: name };
  });
}

/**
 * Permanently deletes a member: user record, sessions, registrations,
 * and every message they sent or received.
 */
function deleteAccount(userId) {
  const result = withLock_(function () {
    const ss = getDb();

    // Users sheet: find the member (and their avatar) first.
    const usersSheet = ss.getSheetByName(SHEETS.USERS);
    const usersData = usersSheet.getDataRange().getValues();
    const userRow = findRowIndex_(usersData, 0, userId);
    if (userRow === -1) throw new Error("User not found");
    const avatarUrl = usersData[userRow][7] || "";

    // Delete in contiguous blocks instead of row-by-row — every deleteRow
    // call is a separate Sheets write while the script lock is held.
    deleteRowsWhere_(usersSheet, function (row) { return row[0] === userId; });
    deleteRowsWhere_(ss.getSheetByName(SHEETS.SESSIONS), function (row) { return row[1] === userId; });
    deleteRowsWhere_(ss.getSheetByName(SHEETS.REGISTRATIONS), function (row) { return row[2] === userId; });
    const messagesSheet = ss.getSheetByName(SHEETS.MESSAGES);
    if (messagesSheet) {
      deleteRowsWhere_(messagesSheet, function (row) { return row[1] === userId; });
    }
    const dmSheet = ss.getSheetByName(SHEETS.DIRECT_MESSAGES);
    if (dmSheet) {
      deleteRowsWhere_(dmSheet, function (row) { return row[1] === userId || row[2] === userId; });
    }
    const soccerSheet = ss.getSheetByName(SHEETS.SOCCER_LOGS);
    if (soccerSheet) {
      deleteRowsWhere_(soccerSheet, function (row) { return row[0] === userId; });
    }

    return { avatarUrl: avatarUrl };
  }, 10000);

  // Generated avatar file (best effort). Drive calls happen AFTER the lock:
  // network work must never extend the critical section.
  if (result.avatarUrl) {
    try {
      const fileId = extractDriveFileId_(result.avatarUrl);
      if (fileId) DriveApp.getFileById(fileId).setTrashed(true);
    } catch (e) { /* file already gone — fine */ }
  }

  return { success: true };
}

/** Only write lastSeen when it is older than this (ms). */
const HEARTBEAT_MIN_INTERVAL_MS = 5 * 60 * 1000;

function updateHeartbeat(userId) {
  // Read first WITHOUT the lock: an up-to-date heartbeat is a no-op, so the
  // app's 15-second poll does not queue a script-lock write each time.
  const ss = getDb();
  const sheet = ss.getSheetByName(SHEETS.USERS);
  const data = sheet.getDataRange().getValues();

  const i = findRowIndex_(data, 0, userId);
  if (i === -1) return { success: false };
  const lastMs = data[i][6] ? new Date(data[i][6]).getTime() : 0;
  if (lastMs && (Date.now() - lastMs) < HEARTBEAT_MIN_INTERVAL_MS) {
    return { success: true, skipped: true };
  }

  return withLock_(function () {
    sheet.getRange(i + 1, 7).setValue(new Date().toISOString());
    return { success: true };
  }, 5000);
}

function getUserRole(userId) {
  const data = getDb().getSheetByName(SHEETS.USERS).getDataRange().getValues();
  const roleRow = findRowIndex_(data, 0, userId);
  return roleRow === -1 ? "user" : data[roleRow][3];
}

/* ============================================================
   Avatar Builder â photo â kid-friendly avatar via OpenRouter
   ============================================================
   One-time setup (admin): Project Settings â Script Properties â
   add OPENROUTER_API_KEY with an OpenRouter API key.
   Generated PNGs are stored in a "GGI Avatars" Drive folder and
   shared "anyone with the link", and the URL is saved on the
   user's row in the Users sheet (column H: avatarUrl).
   ============================================================ */

const AVATAR_FOLDER_NAME = "GGI Avatars";
const AVATAR_MODEL = "google/gemini-2.5-flash-image";

// Style presets â the fun menu kids pick from.
const AVATAR_STYLES = {
  superhero: "Transform the person in this photo into a heroic comic-book superhero character for a youth sports club app. Same face and hairstyle as the photo, wearing a bold orange and navy superhero costume with a sports theme, dynamic confident pose, comic-book shading, vibrant colors, simple solid background. Kid-friendly, wholesome, energetic. Square avatar.",
  cartoon: "Transform the person in this photo into a cute 3D animated movie character (Pixar-style) for a youth sports club app. Same face, hairstyle and skin tone as the photo, big friendly eyes, wearing a sports jersey, cheerful smile, soft studio lighting, simple colorful background. Kid-friendly and wholesome. Square avatar.",
  pixel: "Transform the person in this photo into a retro 8-bit pixel-art character for a youth sports club app. Same hairstyle, hair color and skin tone as the photo, wearing a sports jersey, chunky pixels, limited bright palette, video-game avatar style, simple background. Square avatar.",
  sticker: "Transform the person in this photo into a die-cut sticker illustration for a youth sports club app. Same face and hairstyle as the photo, head and shoulders, big happy expression, thick white sticker outline, bold flat colors, glossy highlights, wearing sporty gear, plain light background. Kid-friendly. Square avatar.",
  anime: "Transform the person in this photo into a shonen anime character for a youth sports club app. Same face, hairstyle and hair color as the photo, determined happy expression, wearing a sports uniform, clean anime line art, cel shading, dynamic accent background. Kid-friendly and wholesome. Square avatar.",
  card: "Transform the person in this photo into a collectible sports trading-card portrait for a youth sports club app. Same face and hairstyle as the photo, confident athlete pose wearing a jersey, dramatic stadium lighting, orange and navy card frame design, action lines. Kid-friendly. Square avatar."
};

/**
 * Generates an avatar from the user's uploaded photo and saves it.
 * payload: { image: dataURL or bare base64, mimeType, style }
 */
function generateAvatar(payload, userId) {
  const apiKey = PropertiesService.getScriptProperties().getProperty("OPENROUTER_API_KEY");
  if (!apiKey) {
    throw new Error("Avatar builder isn't configured yet. Ask the club admin to add an OPENROUTER_API_KEY in the Apps Script settings.");
  }

  const dataUrl = normalizeImageDataUrl_(payload.image, payload.mimeType);
  const styleKey = String(payload.style || "cartoon");
  const prompt = AVATAR_STYLES[styleKey] || AVATAR_STYLES.cartoon;

  // Never let one photo-orientation mistake break the payload ( UrlFetchApp limits )
  if (dataUrl.length > 4500000) { // ~3.3 MB image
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
  try { body = JSON.parse(bodyText); } catch (e) {
    throw new Error("Avatar service returned an unreadable response (HTTP " + code + "). Try again.");
  }
  if (code !== 200) {
    const detail = body && body.error && body.error.message ? body.error.message : "";
    throw new Error("Avatar generation failed (" + code + "). " + String(detail).slice(0, 140));
  }

  // The API returns inline bytes; fall back to fetching the signed URL server-side
  // (URLs expire in 24h, so we must capture the actual bytes).
  let bytes = null;
  const item = body.data && body.data[0] ? body.data[0] : null;
  if (item && item.b64_json) {
    bytes = Utilities.newBlob(Utilities.base64Decode(item.b64_json), "image/png", "avatar.png");
  } else if (item && item.url) {
    bytes = UrlFetchApp.fetch(item.url).getBlob().setName("avatar.png");
  }
  if (!bytes) throw new Error("Avatar service didn't return an image. Try again.");

  const fileUrl = storeAvatarFile_(userId, bytes);
  const previousUrl = saveAvatarUrl_(userId, fileUrl);
  // Drop the previous avatar file so retries/regenerations don't orphan it.
  if (previousUrl && previousUrl !== fileUrl) {
    try {
      const oldFileId = extractDriveFileId_(previousUrl);
      if (oldFileId) DriveApp.getFileById(oldFileId).setTrashed(true);
    } catch (e) { /* file already gone — fine */ }
  }
  return { url: fileUrl, style: styleKey };
}

/** Clears the member's avatar (optionally deleting the stored file). */
function resetAvatar(userId) {
  const oldUrl = saveAvatarUrl_(userId, "");
  if (oldUrl) {
    try {
      const fileId = extractDriveFileId_(oldUrl);
      if (fileId) DriveApp.getFileById(fileId).setTrashed(true);
    } catch (e) { /* file already gone â fine */ }
  }
  return { success: true };
}

/* ---------- Avatar helpers ---------- */

/** Accepts a data URL or bare base64 and returns a strict data URL. */
function normalizeImageDataUrl_(image, mimeType) {
  const s = String(image || "");
  if (s.startsWith("data:")) return s;
  const mt = /^(image\/(png|jpeg|jpg|webp))$/i.test(String(mimeType || "")) ? String(mimeType) : "image/jpeg";
  return "data:" + mt + ";base64," + s;
}

/** Saves the PNG in the club's Drive and returns a link-style URL. */
function storeAvatarFile_(userId, blob) {
  const ss = getDb();
  const it = DriveApp.getFoldersByName(AVATAR_FOLDER_NAME);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(AVATAR_FOLDER_NAME);

  const file = folder.createFile(blob.setName("avatar-" + userId + "-" + Date.now() + ".png"));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  // thumbnail endpoint renders inline in <img> without auth once shared by link
  return "https://drive.google.com/thumbnail?id=" + file.getId() + "&sz=w512";
}

/** Writes the URL into the Users sheet (column H) and returns the previous one. */
function saveAvatarUrl_(userId, url) {
  // Locked (a write); called from generateAvatar/resetAvatar which do their
  // slow network/Drive work OUTSIDE the lock so we never hold it long.
  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.USERS);
    const data = sheet.getDataRange().getValues();
    const i = findRowIndex_(data, 0, userId);
    if (i === -1) throw new Error("User not found");
    const previous = data[i][7] || "";
    sheet.getRange(i + 1, 8).setValue(url);
    return previous;
  });
}

/** Pulls the Drive file id back out of a thumbnail URL. */
function extractDriveFileId_(url) {
  const m = String(url).match(/[?&]id=([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

/* ============================================================
   Chat Logic
   ============================================================ */

function getMessages(town) {
  const ss = getDb();
  const sheet = ss.getSheetByName(SHEETS.MESSAGES);
  if (!sheet) return [];

  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  // Scan BACKWARD until we collect 100 messages for this town. Taking the
  // last 100 rows globally let one busy town hide another town's chat.
  // 2000 rows is a safety cap for very large sheets.
  const maxScan = 2000;
  const startRow = Math.max(2, lastRow - maxScan + 1);
  const data = sheet.getRange(startRow, 1, lastRow - startRow + 1, 6).getValues();

  const messages = [];
  for (let i = data.length - 1; i >= 0 && messages.length < 100; i--) {
    if (town && data[i][5] && String(data[i][5]).toLowerCase() !== String(town).toLowerCase()) {
      continue;
    }
    messages.push({
      id: data[i][0],
      userId: data[i][1],
      fullName: data[i][2],
      text: data[i][3],
      timestamp:
        data[i][4] instanceof Date
          ? data[i][4].toISOString()
          : String(data[i][4]),
      town: data[i][5] || ''
    });
  }
  return messages.reverse();
}

function sendMessage(text, userId, fullName, town) {
  const message = String(text || "").trim().slice(0, 1000);
  if (!message) throw new Error("Message can't be empty.");

  return withLock_(function () {
    const ss = getDb();
    const sheet = getOrCreateSheet_(ss, SHEETS.MESSAGES);

    // Never trust the client-supplied display name — look the real one up.
    let name = String(fullName || "Member");
    const usersData = ss.getSheetByName(SHEETS.USERS).getDataRange().getValues();
    for (let i = 1; i < usersData.length; i++) {
      if (usersData[i][0] === userId) {
        name = usersData[i][1];
        break;
      }
    }

    const newId = generateId();
    sheet.appendRow([newId, userId, name, message, new Date().toISOString(), town]);
    return { id: newId };
  }, 5000);
}

function getDirectMessages(userId1, userId2) {
  const ss = getDb();
  const sheet = getOrCreateSheet_(ss, SHEETS.DIRECT_MESSAGES);

  const data = sheet.getDataRange().getValues();
  const messages = [];

  for (let i = 1; i < data.length; i++) {
    const fromId = data[i][1];
    const toId = data[i][2];
    if ((fromId === userId1 && toId === userId2) || (fromId === userId2 && toId === userId1)) {
      messages.push({
        id: data[i][0],
        fromUserId: fromId,
        toUserId: toId,
        text: data[i][3],
        timestamp: data[i][4] instanceof Date ? data[i][4].toISOString() : String(data[i][4])
      });
    }
  }
  return messages;
}

function getAllDirectMessages(userId) {
  const ss = getDb();
  const sheet = getOrCreateSheet_(ss, SHEETS.DIRECT_MESSAGES);

  const data = sheet.getDataRange().getValues();
  const messages = [];

  for (let i = 1; i < data.length; i++) {
    const fromId = data[i][1];
    const toId = data[i][2];
    if (fromId === userId || toId === userId) {
      messages.push({
        id: data[i][0],
        fromUserId: fromId,
        toUserId: toId,
        text: data[i][3],
        timestamp: data[i][4] instanceof Date ? data[i][4].toISOString() : String(data[i][4])
      });
    }
  }
  return messages;
}

function pollData(userId, town) {
  // Heartbeat is best-effort: a busy database must never fail the poll that
  // renders the entire app (events, chat, members).
  try {
    updateHeartbeat(userId);
  } catch (e) {
    // Ignore — stale presence is harmless; a failed poll is not.
  }
  return {
    events: getEvents(town),
    messages: getMessages(town),
    directMessages: getAllDirectMessages(userId),
    members: getMembers(town)
  };
}

function sendDirectMessage(userId, targetUserId, text) {
  const message = String(text || "").trim().slice(0, 1000);
  if (!message) throw new Error("Message can't be empty.");
  if (!targetUserId) throw new Error("Recipient is missing.");

  return withLock_(function () {
    const ss = getDb();
    const sheet = getOrCreateSheet_(ss, SHEETS.DIRECT_MESSAGES);

    const newId = generateId();
    sheet.appendRow([newId, userId, targetUserId, message, new Date().toISOString()]);
    return { id: newId };
  }, 5000);
}

function generateId() {
  // UUID-based ids are unpredictable and collision-resistant; Math.random
  // ids were guessable and made session tokens weak. The "id" prefix keeps
  // Sheets from ever coercing an all-digit id into a number.
  return "id" + Utilities.getUuid().replace(/-/g, "").slice(0, 16);
}

/* ============================================================
   Soccer Habit Tracker  per-user blob storage (one row per user)
   The blob holds { logs: { 'YYYY-MM-DD': [habitIds] }, records: {...} }
   ============================================================ */

function getSoccerData(userId) {
  const sheet = getDb().getSheetByName(SHEETS.SOCCER_LOGS);
  const data = sheet.getDataRange().getValues();
  const i = findRowIndex_(data, 0, userId);
  if (i !== -1) {
    try {
      return JSON.parse(data[i][1]);
    } catch (e) {
      // Corrupt blob — fall through to the empty default below.
    }
  }
  return { logs: {}, records: { jugglePb: 0, wallPb: null } };
}

function saveSoccerData(userId, blob) {
  if (!blob || typeof blob !== "object") throw new Error("Invalid soccer data blob.");
  // Locked: the find-row-or-append decision is read-modify-write; two
  // concurrent saves would otherwise append a duplicate row for the user.
  return withLock_(function () {
    const sheet = getDb().getSheetByName(SHEETS.SOCCER_LOGS);
    const data = sheet.getDataRange().getValues();
    const json = JSON.stringify(blob);
    // Sheets cells cap at 50k characters; fail early with a clear message.
    if (json.length > 45000) throw new Error("Soccer data is too large to save.");
    const i = findRowIndex_(data, 0, userId);
    if (i !== -1) {
      sheet.getRange(i + 1, 2).setValue(json);
      sheet.getRange(i + 1, 3).setValue(new Date().toISOString());
      return { saved: true };
    }
    sheet.appendRow([userId, json, new Date().toISOString()]);
    return { saved: true };
  });
}
