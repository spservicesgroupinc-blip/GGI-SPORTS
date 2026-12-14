import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../Code.gs', import.meta.url), 'utf8');

function sheet(rows = []) {
  const formats = new Set();
  let frozen = 0;
  return {
    rows, formats,
    getMaxColumns: () => 26,
    getMaxRows: () => 1000,
    getLastRow: () => rows.length,
    getFrozenRows: () => frozen,
    setFrozenRows: count => { frozen = count; },
    getDataRange: () => ({ getValues: () => rows.map(row => [...row]) }),
    appendRow: row => rows.push([...row]),
    getRange(r, c, height = 1, width = 1) {
      function setValues(values) {
        values.forEach((row, y) => {
          const cells = rows[r - 1 + y] ??= [];
          row.forEach((value, x) => { cells[c - 1 + x] = value; });
        });
      }
      return {
        getValues: () => Array.from({ length: height }, (_, y) =>
          Array.from({ length: width }, (_, x) => rows[r - 1 + y]?.[c - 1 + x] ?? '')),
        setValues, setValue: value => setValues([[value]]),
        setNumberFormat: format => { if (format === '@') formats.add(c); },
      };
    },
  };
}

function backend() {
  const tabs = {};
  const cache = new Map([['SCHEMA_REACTIONS_V1', '1']]);
  const props = new Map([['TEXT_FORMATS_V3', '1']]);
  const db = {
    getSheetByName: name => tabs[name],
    insertSheet: name => (tabs[name] = sheet()),
  };
  const api = {
    SpreadsheetApp: { openById: () => db, flush() {} },
    CacheService: { getScriptCache: () => ({
      get: key => cache.get(key), put: (key, value) => cache.set(key, value), remove: key => cache.delete(key),
    }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: key => props.get(key), setProperty: (key, value) => props.set(key, value),
    }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: body => ({ setMimeType: () => JSON.parse(body) }) },
    Utilities: {
      getUuid: randomUUID, DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 },
      computeDigest: (_, text) => [...createHash('sha256').update(text).digest()],
    },
  };
  runInNewContext(source, api);
  const post = body => api.doPost({ postData: { contents: JSON.stringify(body) } });
  return { tabs, get: api.doGet, post, expire: () => cache.clear() };
}

test('first GET initializes a blank database and reports the mascot action', () => {
  const { tabs, get } = backend();
  const status = get();
  assert.equal(status.database, 'ready');
  assert.ok(status.features.includes('setPresetAvatar'));
  assert.equal(Object.keys(tabs).length, 8);
  assert.equal(tabs.Users.rows[0][7], 'avatarUrl');
  assert.equal(tabs.Messages.rows[0][6], 'reactions');
  assert.equal(tabs.DirectMessages.rows[0][5], 'reactions');
  assert.ok(tabs.Users.formats.has(8));
});

test('first POST and repeat login persist all six mascots without an image API', () => {
  const { post, expire } = backend();
  const account = { email: 'Sample Member', password: 'fixture', town: 'Fort Wayne' };
  const registration = post({ action: 'register', ...account });
  assert.equal(registration.success, true, registration.error);
  const token = registration.data.token;
  assert.equal(post({ action: 'setPresetAvatar', presetId: 'tiger' }).error, 'unauthorized');
  for (const presetId of ['tiger', 'fox', 'koala', 'bunny', 'panther', 'panda']) {
    const url = '/club/' + presetId + '.webp';
    const saved = post({ action: 'setPresetAvatar', token, presetId });
    assert.equal(saved.data.url, url);
    expire();
    assert.equal(post({ action: 'login', ...account }).data.avatarUrl, url);
  }
  assert.equal(post({ action: 'setPresetAvatar', token, presetId: 'unknown' }).success, false);
  assert.equal(post({ action: 'login', ...account }).data.avatarUrl, '/club/panda.webp');
});

test('repairs missing labels and recreated sheets without changing existing rows', () => {
  const { get, tabs, expire } = backend();
  get();
  const member = ['sample', 'Existing Member', '', '', '', '', '', '/club/fox.webp'];
  tabs.Users.rows.push([...member]);
  tabs.Users.rows[0][3] = '';
  tabs.Users.rows[0].pop();
  delete tabs.DirectMessages;
  expire();
  assert.equal(get().database, 'ready');
  assert.deepEqual(tabs.Users.rows[1], member);
  assert.equal(tabs.Users.rows[0][3], 'role');
  assert.equal(tabs.Users.rows[0][7], 'avatarUrl');
  assert.ok(tabs.DirectMessages.formats.has(6));
});

test('conflicting columns are preserved and a failed setup can retry', () => {
  const { get, tabs } = backend();
  tabs.Users = sheet([['unexpected']]);
  assert.equal(get().success, false);
  assert.deepEqual(tabs.Users.rows, [['unexpected']]);
  tabs.Users.rows[0][0] = 'id';
  assert.equal(get().database, 'ready');
});
