/**
 * GGI Youth Sports — Google Apps Script backend (Code.gs)
 * ============================================================
 * SETUP INSTRUCTIONS
 * 1. Go to script.google.com → New project.
 * 2. Paste this ENTIRE file into Code.gs and save.
 * 3. Run the `setup` function once from the editor (authorize when prompted).
 *    - This creates the "EventSync Database" Google Sheet and all tabs.
 *    - The first user to register in the app automatically becomes admin.
 * 4. Deploy → New deployment → type: Web app
 *      Execute as: Me        Who has access: Anyone
 * 5. Copy the Web App URL (https://script.google.com/macros/s/.../exec)
 *    into the frontend .env.local as NEXT_PUBLIC_GAS_WEB_APP_URL.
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
  DIRECT_MESSAGES: "DirectMessages"
};

const HEADERS = {
  [SHEETS.USERS]: ["id", "fullName", "password", "role", "createdAt", "towns", "lastSeen"],
  [SHEETS.EVENTS]: ["id", "title", "date", "location", "description", "capacity", "createdBy", "createdAt", "town"],
  [SHEETS.REGISTRATIONS]: ["id", "eventId", "userId", "timestamp"],
  [SHEETS.SESSIONS]: ["token", "userId", "expiresAt"],
  [SHEETS.SETTINGS]: ["key", "value"],
  [SHEETS.MESSAGES]: ["id", "userId", "fullName", "text", "timestamp", "town"],
  [SHEETS.DIRECT_MESSAGES]: ["id", "fromUserId", "toUserId", "text", "timestamp"]
};

const DEFAULT_SETTINGS = [
  ["admin_passcode", "1234"] // Change this in the app: Admin → Security (strongly recommended)
];

/* ============================================================
   Editor menu — makes first-run setup and diagnostics easy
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
  const message = problems.length === 0
    ? "All good — every sheet and header checks out."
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
   Database bootstrap
   ============================================================ */

function getDb() {
  let ss;
  try {
    ss = SpreadsheetApp.getActiveSpreadsheet();
  } catch (e) {} // Ignore if not container bound

  if (!ss) {
    const props = PropertiesService.getScriptProperties();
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

  for (const name of Object.keys(HEADERS)) {
    const expected = HEADERS[name];
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
      sheet.appendRow(expected);
      sheet.setFrozenRows(1);
      continue;
    }
    // Repair headers if the sheet exists but is empty or has fewer columns
    const lastCol = sheet.getLastColumn();
    if (lastCol < expected.length) {
      sheet.getRange(1, lastCol + 1, 1, expected.length - lastCol).setValues([expected.slice(lastCol)]);
      sheet.setFrozenRows(1);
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
  const ss = getDb();
  const sheet = ss.getSheetByName(SHEETS.USERS);
  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (data[i][1] && data[i][1].toLowerCase() === fullName.toLowerCase()) {
      throw new Error("Username already taken.");
    }
  }

  const userId = generateId();
  const role = data.length === 1 ? "admin" : "user";
  const townsStr = JSON.stringify(town ? [town] : []);

  sheet.appendRow([userId, fullName, password, role, new Date().toISOString(), townsStr]);
  return generateSession(userId, fullName, role, townsStr);
}

function handleLogin(fullName, password) {
  const ss = getDb();
  const sheet = ss.getSheetByName(SHEETS.USERS);
  const data = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (
      data[i][1] &&
      data[i][1].toLowerCase() === fullName.toLowerCase() &&
      String(data[i][2]) === String(password)
    ) {
      const townsStr = data[i][5] || '[]';
      let parsed = [];
      try { parsed = JSON.parse(townsStr); } catch (e) {}
      if (!Array.isArray(parsed)) parsed = [];
      return generateSession(data[i][0], fullName, data[i][3], JSON.stringify(parsed));
    }
  }
  throw new Error("Invalid username or password");
}

function generateSession(userId, fullName, role, townsStr) {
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
}

function updateAdminPasscode(newPasscode, userId) {
  if (getUserRole(userId) !== "admin")
    throw new Error("Only admins can change the passcode");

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
}

function updateUserRole(targetUserId, newRole, userId) {
  if (getUserRole(userId) !== "admin")
    throw new Error("Only admins can change roles");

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
  const ss = getDb();
  if (getUserRole(userId) !== "admin")
    throw new Error("Only admins can create events");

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
}

function deleteEvent(eventId, userId) {
  const ss = getDb();
  if (getUserRole(userId) !== "admin")
    throw new Error("Only admins can delete events");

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
}

function registerForEvent(eventId, userId) {
  // Locked so concurrent taps can't oversubscribe past capacity.
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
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
  } finally {
    lock.releaseLock();
  }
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
    members.push({ id: data[i][0], fullName: data[i][1], role: data[i][3], towns: townsObj, lastSeen: data[i][6] });
  }
  return members;
}

function updateProfile(userId, fullName) {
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
}

/**
 * Permanently deletes a member: user record, sessions, registrations,
 * and every message they sent or received.
 */
function deleteAccount(userId) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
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

    SpreadsheetApp.flush();
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

function updateHeartbeat(userId) {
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
}

function getUserRole(userId) {
  const data = getDb().getSheetByName(SHEETS.USERS).getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === userId) return data[i][3];
  }
  return "user";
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
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);

  try {
    const ss = getDb();
    let sheet = ss.getSheetByName(SHEETS.MESSAGES);
    if (!sheet) {
      sheet = ss.insertSheet(SHEETS.MESSAGES);
      sheet.appendRow(HEADERS[SHEETS.MESSAGES]);
      sheet.setFrozenRows(1);
    }

    const newId = generateId();
    sheet.appendRow([newId, userId, fullName, text, new Date().toISOString(), town]);
    SpreadsheetApp.flush();
    return { id: newId };
  } finally {
    lock.releaseLock();
  }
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
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);

  try {
    const ss = getDb();
    let sheet = ss.getSheetByName(SHEETS.DIRECT_MESSAGES);
    if (!sheet) {
      sheet = ss.insertSheet(SHEETS.DIRECT_MESSAGES);
      sheet.appendRow(HEADERS[SHEETS.DIRECT_MESSAGES]);
      sheet.setFrozenRows(1);
    }

    const newId = generateId();
    sheet.appendRow([newId, userId, targetUserId, text, new Date().toISOString()]);
    SpreadsheetApp.flush();
    return { id: newId };
  } finally {
    lock.releaseLock();
  }
}

function generateId() {
  return Math.random().toString(36).substr(2, 9);
}
