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

const DEFAULT_SETTINGS = [
  ["admin_passcode", "1234"] // Change this in the app: Admin â Security (strongly recommended)
];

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
function setup() {
  const ss = setupSheets();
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
    "Next: Deploy â New deployment â Web app\n" +
    "Execute as: Me Â· Access: Anyone\n" +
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
   Database bootstrap
   ============================================================ */

/** The club database spreadsheet. Pinned explicitly so re-pastes and
 *  re-deployments always target this database, never a stray
 *  container-bound spreadsheet or a stale DB_ID Script Property.
 *  (Docs: https://docs.google.com/spreadsheets/d/1WxutWUuopihdH9pyOGMZafQ3_hS-svkuE2fiM6x6MXo/edit)
 */
const DB_SPREADSHEET_ID = "1WxutWUuopihdH9pyOGMZafQ3_hS-svkuE2fiM6x6MXo";

function getDb() {
  // EXPLICIT database first: the pinned club spreadsheet wins over anything
  // else so a re-paste/redeploy can never silently point at a stray
  // container-bound spreadsheet or an old DB_ID property.
  const props = PropertiesService.getScriptProperties();
  const explicit = DB_SPREADSHEET_ID || props.getProperty("DB_ID");
  if (explicit) {
    try {
      const ss = SpreadsheetApp.openById(explicit);
      if (ss) return ss;
    } catch (e) {}
  }

  let ss;
  try {
    ss = SpreadsheetApp.getActiveSpreadsheet();
  } catch (e) {} // Ignore if not container bound

  if (!ss) {
    const id = props.getProperty("DB_ID");
    if (id) {
      try {
        ss = SpreadsheetApp.openById(id);
      } catch (e) {}
    }
    if (!ss) {
      ss = SpreadsheetApp.create("EventSync Database");
      props.setProperty("DB_ID", ss.getId());
    }
  }
  return ss;
}

/** Idempotent: creates any missing sheet AND repairs short/missing header rows. */
function setupSheets() {
  const ss = getDb();
  if (!ss) throw new Error("Could not initialize database");

  // Columns that must stay plain text (@) so Sheets never turns "00123"
  // or an all-digit password/id into a number (which breaks lookups).
  const TEXT_COLS = {};
  TEXT_COLS[SHEETS.USERS] = [1, 3]; // id, password
  TEXT_COLS[SHEETS.EVENTS] = [1];
  TEXT_COLS[SHEETS.REGISTRATIONS] = [1, 2, 3];
  TEXT_COLS[SHEETS.SESSIONS] = [1];
  TEXT_COLS[SHEETS.MESSAGES] = [1];
  TEXT_COLS[SHEETS.DIRECT_MESSAGES] = [1, 2, 3];
  TEXT_COLS[SHEETS.SOCCER_LOGS] = [1];

  withLock_(function () {
    for (const name of Object.keys(HEADERS)) {
      const expected = HEADERS[name];
      let sheet = ss.getSheetByName(name);
      if (!sheet) {
        sheet = ss.insertSheet(name);
        sheet.appendRow(expected);
        sheet.setFrozenRows(1);
      } else {
        // Repair headers if the sheet exists but is empty or has fewer columns
        const lastCol = sheet.getLastColumn();
        if (lastCol < expected.length) {
          sheet.getRange(1, lastCol + 1, 1, expected.length - lastCol).setValues([expected.slice(lastCol)]);
          sheet.setFrozenRows(1);
        }
      }
      // Enforce plain-text format on id-like columns (new and existing sheets).
      const textCols = TEXT_COLS[name];
      if (textCols) {
        for (const c of textCols) {
          sheet.getRange(2, c, Math.max(sheet.getMaxRows() - 1, 1), 1).setNumberFormat("@");
        }
      }
    }

    // Seed default settings (idempotent)
    const settings = ss.getSheetByName(SHEETS.SETTINGS);
    const existing = settings.getDataRange().getValues();
    const keys = {};
    for (let i = 1; i < existing.length; i++) keys[String(existing[i][0])] = true;
    const missing = DEFAULT_SETTINGS.filter(r => !keys[r[0]]);
    if (missing.length > 0) {
      settings.getRange(settings.getLastRow() + 1, 1, missing.length, 2).setValues(missing);
    }
  });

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
  const origin = e.parameter.origin || "*";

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

function handleRegister(fullName, password, town) {
  // Locked: the duplicate-name scan, the append, and the "first user becomes
  // admin" decision must be atomic — two simultaneous signups would otherwise
  // both pass the check and both append (and possibly both become admin).
  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.USERS);
    const data = sheet.getDataRange().getValues();

    for (let i = 1; i < data.length; i++) {
      if (data[i][1] && String(data[i][1]).toLowerCase() === String(fullName).toLowerCase()) {
        throw new Error("Username already taken.");
      }
    }

    const userId = generateId();
    const role = data.length === 1 ? "admin" : "user";
    const townsStr = JSON.stringify(town ? [town] : []);

    sheet.appendRow([userId, fullName, password, role, new Date().toISOString(), townsStr]);
    return generateSession(userId, fullName, role, townsStr);
  });
}

function handleLogin(fullName, password) {
  // Locked: creates a session row (a write), so it takes the script lock.
  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.USERS);
    const data = sheet.getDataRange().getValues();

    for (let i = 1; i < data.length; i++) {
      if (
        data[i][1] &&
        String(data[i][1]).toLowerCase() === String(fullName).toLowerCase() &&
        String(data[i][2]) === String(password)
      ) {
        const townsStr = data[i][5] || '[]';
        let parsed = [];
        try { parsed = JSON.parse(townsStr); } catch (e) {}
        if (!Array.isArray(parsed)) parsed = [];
        const session = generateSession(data[i][0], fullName, data[i][3], JSON.stringify(parsed));
        session.avatarUrl = data[i][7] || "";
        return session;
      }
    }
    throw new Error("Invalid username or password");
  });
}

function generateSession(userId, fullName, role, townsStr) {
  // No lock here — callers (handleRegister / handleLogin) already hold it.
  const token = generateId() + generateId();
  const ss = getDb();
  const sheet = ss.getSheetByName(SHEETS.SESSIONS);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);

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

    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === userId) {
        let towns = [];
        try { towns = JSON.parse(data[i][5] || '[]'); } catch (e) {}
        if (!towns.includes(town)) {
          towns.push(town);
          sheet.getRange(i + 1, 6).setValue(JSON.stringify(towns));
        }
        return { success: true, towns };
      }
    }
    throw new Error("User not found");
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

/* ============================================================
   Admin Logic
   ============================================================ */

function verifyAdminPasscode(passcode, userId) {
  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.SETTINGS);
    const data = sheet.getDataRange().getValues();
    let actualPasscode = "1234";

    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === "admin_passcode") {
        actualPasscode = String(data[i][1]);
        break;
      }
    }

    if (String(passcode) === actualPasscode) {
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
    throw new Error("Invalid passcode");
  });
}

function updateAdminPasscode(newPasscode, userId) {
  if (getUserRole(userId) !== "admin")
    throw new Error("Only admins can change the passcode");

  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.SETTINGS);
    const data = sheet.getDataRange().getValues();

    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === "admin_passcode") {
        sheet.getRange(i + 1, 2).setValue(newPasscode);
        return { success: true };
      }
    }

    sheet.appendRow(["admin_passcode", newPasscode]);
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

    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === targetUserId) {
        sheet.getRange(i + 1, 4).setValue(newRole);
        return { success: true };
      }
    }
    throw new Error("User not found");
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
    if (eventsData[i][8] && String(eventsData[i][8]).toLowerCase() !== String(town).toLowerCase()) {
      continue;
    }
    events.push({
      id: eventsData[i][0],
      title: eventsData[i][1],
      date: eventsData[i][2],
      location: eventsData[i][3],
      description: eventsData[i][4],
      capacity: parseInt(eventsData[i][5], 10) || 0,
      createdBy: eventsData[i][6],
      createdAt: eventsData[i][7],
      town: eventsData[i][8] || '',
      currentRegistrations: regCounts[eventsData[i][0]] || 0,
      attendees: regAttendees[eventsData[i][0]] || [],
    });
  }
  return events;
}

function addEvent(evtData, userId, town) {
  if (getUserRole(userId) !== "admin")
    throw new Error("Only admins can create events");

  return withLock_(function () {
    const ss = getDb();
    const newId = generateId();
    ss.getSheetByName(SHEETS.EVENTS).appendRow([
      newId,
      evtData.title,
      evtData.date,
      evtData.location,
      evtData.description,
      evtData.capacity,
      userId,
      new Date().toISOString(),
      town
    ]);
    return { id: newId };
  });
}

function deleteEvent(eventId, userId) {
  if (getUserRole(userId) !== "admin")
    throw new Error("Only admins can delete events");

  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.EVENTS);
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === eventId) {
        sheet.deleteRow(i + 1);
        // Clean up stale registrations for the deleted event
        const regSheet = ss.getSheetByName(SHEETS.REGISTRATIONS);
        const regData = regSheet.getDataRange().getValues();
        for (let r = regData.length - 1; r >= 1; r--) {
          if (regData[r][1] === eventId) regSheet.deleteRow(r + 1);
        }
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
    if (town && !townsObj.includes(town) && townsObj.length > 0) continue;
    if (town && !townsObj.includes(town) && data[i][5]) continue;
    members.push({ id: data[i][0], fullName: data[i][1], role: data[i][3], towns: townsObj, lastSeen: data[i][6], avatarUrl: data[i][7] || "" });
  }
  return members;
}

function updateProfile(userId, fullName) {
  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.USERS);
    const data = sheet.getDataRange().getValues();

    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === userId) {
        sheet.getRange(i + 1, 2).setValue(fullName);
        return { success: true, fullName };
      }
    }
    throw new Error("User not found");
  });
}

/**
 * Permanently deletes a member: user record, sessions, registrations,
 * and every message they sent or received.
 */
function deleteAccount(userId) {
  return withLock_(function () {
    const ss = getDb();

    // Users sheet: find and delete the member row.
    const usersSheet = ss.getSheetByName(SHEETS.USERS);
    const usersData = usersSheet.getDataRange().getValues();
    let found = false;
    for (let i = usersData.length - 1; i >= 1; i--) {
      if (usersData[i][0] === userId) {
        usersSheet.deleteRow(i + 1);
        found = true;
      }
    }
    if (!found) throw new Error("User not found");

    // Sessions: invalidate every token for this user.
    const sessionsSheet = ss.getSheetByName(SHEETS.SESSIONS);
    const sessionsData = sessionsSheet.getDataRange().getValues();
    for (let i = sessionsData.length - 1; i >= 1; i--) {
      if (sessionsData[i][1] === userId) sessionsSheet.deleteRow(i + 1);
    }

    // Registrations: remove their sign-ups so capacity counts stay truthful.
    const regSheet = ss.getSheetByName(SHEETS.REGISTRATIONS);
    const regData = regSheet.getDataRange().getValues();
    for (let i = regData.length - 1; i >= 1; i--) {
      if (regData[i][2] === userId) regSheet.deleteRow(i + 1);
    }

    // Group messages.
    const messagesSheet = ss.getSheetByName(SHEETS.MESSAGES);
    if (messagesSheet) {
      const msgData = messagesSheet.getDataRange().getValues();
      for (let i = msgData.length - 1; i >= 1; i--) {
        if (msgData[i][1] === userId) messagesSheet.deleteRow(i + 1);
      }
    }

    // Direct messages, both directions.
    const dmSheet = ss.getSheetByName(SHEETS.DIRECT_MESSAGES);
    if (dmSheet) {
      const dmData = dmSheet.getDataRange().getValues();
      for (let i = dmData.length - 1; i >= 1; i--) {
        if (dmData[i][1] === userId || dmData[i][2] === userId) dmSheet.deleteRow(i + 1);
      }
    }

    return { success: true };
  }, 10000);
}

function updateHeartbeat(userId) {
  return withLock_(function () {
    const ss = getDb();
    const sheet = ss.getSheetByName(SHEETS.USERS);
    const data = sheet.getDataRange().getValues();

    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === userId) {
        sheet.getRange(i + 1, 7).setValue(new Date().toISOString());
        return { success: true };
      }
    }
    return { success: false };
  });
}

function getUserRole(userId) {
  const data = getDb().getSheetByName(SHEETS.USERS).getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === userId) return data[i][3];
  }
  return "user";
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
  saveAvatarUrl_(userId, fileUrl);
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
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === userId) {
        const previous = data[i][7] || "";
        sheet.getRange(i + 1, 8).setValue(url);
        return previous;
      }
    }
    throw new Error("User not found");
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

  // Return last 100 messages for performance
  const startRow = Math.max(2, lastRow - 99);
  const numRows = lastRow - startRow + 1;
  const data = sheet.getRange(startRow, 1, numRows, 6).getValues();

  const messages = [];

  for (let i = 0; i < data.length; i++) {
    if (data[i][5] && String(data[i][5]).toLowerCase() !== String(town).toLowerCase()) {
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
  return messages;
}

function sendMessage(text, userId, fullName, town) {
  return withLock_(function () {
    const ss = getDb();
    let sheet = ss.getSheetByName(SHEETS.MESSAGES);
    if (!sheet) {
      sheet = ss.insertSheet(SHEETS.MESSAGES);
      sheet.appendRow(HEADERS[SHEETS.MESSAGES]);
      sheet.setFrozenRows(1);
    }

    const newId = generateId();
    sheet.appendRow([newId, userId, fullName, text, new Date().toISOString(), town]);
    return { id: newId };
  }, 5000);
}

function getDirectMessages(userId1, userId2) {
  const ss = getDb();
  let sheet = ss.getSheetByName(SHEETS.DIRECT_MESSAGES);
  if (!sheet) {
    sheet = ss.insertSheet(SHEETS.DIRECT_MESSAGES);
    sheet.appendRow(HEADERS[SHEETS.DIRECT_MESSAGES]);
    sheet.setFrozenRows(1);
  }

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
  let sheet = ss.getSheetByName(SHEETS.DIRECT_MESSAGES);
  if (!sheet) {
    sheet = ss.insertSheet(SHEETS.DIRECT_MESSAGES);
    sheet.appendRow(HEADERS[SHEETS.DIRECT_MESSAGES]);
    sheet.setFrozenRows(1);
  }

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
  updateHeartbeat(userId);
  return {
    events: getEvents(town),
    messages: getMessages(town),
    directMessages: getAllDirectMessages(userId),
    members: getMembers(town)
  };
}

function sendDirectMessage(userId, targetUserId, text) {
  return withLock_(function () {
    const ss = getDb();
    let sheet = ss.getSheetByName(SHEETS.DIRECT_MESSAGES);
    if (!sheet) {
      sheet = ss.insertSheet(SHEETS.DIRECT_MESSAGES);
      sheet.appendRow(HEADERS[SHEETS.DIRECT_MESSAGES]);
      sheet.setFrozenRows(1);
    }

    const newId = generateId();
    sheet.appendRow([newId, userId, targetUserId, text, new Date().toISOString()]);
    return { id: newId };
  }, 5000);
}

function generateId() {
  return Math.random().toString(36).slice(2, 11);
}

/* ============================================================
   Soccer Habit Tracker  per-user blob storage (one row per user)
   The blob holds { logs: { 'YYYY-MM-DD': [habitIds] }, records: {...} }
   ============================================================ */

function getSoccerData(userId) {
  const sheet = getDb().getSheetByName(SHEETS.SOCCER_LOGS);
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === userId) {
      try {
        return JSON.parse(data[i][1]);
      } catch (e) {
        return { logs: {}, records: { jugglePb: 0, wallPb: null } };
      }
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
    for (let i = 1; i < data.length; i++) {
      if (data[i][0] === userId) {
        sheet.getRange(i + 1, 2).setValue(json);
        sheet.getRange(i + 1, 3).setValue(new Date().toISOString());
        return { saved: true };
      }
    }
    sheet.appendRow([userId, json, new Date().toISOString()]);
    return { saved: true };
  });
}
