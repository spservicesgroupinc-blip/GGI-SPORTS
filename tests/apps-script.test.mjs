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
    deleteRows: (start, count) => rows.splice(start - 1, count),
    getRange(r, c, height = 1, width = 1) {
      function setValues(values) {
        values.forEach((row, y) => {
          const cells = rows[r - 1 + y] ??= [];
          row.forEach((value, x) => { cells[c - 1 + x] = value; });
        });
      }
      return {
        createTextFinder: id => ({
          matchEntireCell() { return this; }, matchCase() { return this; }, useRegularExpression() { return this; },
          findNext() {
            const i = rows.slice(r - 1, r - 1 + height).findIndex(row => row[c - 1] === id);
            return i < 0 ? null : { getRow: () => r + i };
          },
        }),
        getValues: () => Array.from({ length: height }, (_, y) =>
          Array.from({ length: width }, (_, x) => rows[r - 1 + y]?.[c - 1 + x] ?? '')),
        setValues, setValue: value => setValues([[value]]),
        setNumberFormat: format => { if (format === '@') formats.add(c); },
      };
    },
  };
}

function backend(drive) {
  const tabs = {};
  const cache = new Map([['SCHEMA_REACTIONS_V1', '1']]);
  const props = new Map([['TEXT_FORMATS_V3', '1']]);
  if (drive) props.set('AVATAR_FOLDER_ID', 'club');
  const db = {
    getSheetByName: name => tabs[name],
    insertSheet: name => (tabs[name] = sheet()),
  };
  const api = {
    DriveApp: drive,
    Logger: { log() {} },
    SpreadsheetApp: { openById: () => db, flush() {} },
    CacheService: { getScriptCache: () => ({
      get: key => cache.get(key), put: (key, value) => cache.set(key, value), remove: key => cache.delete(key),
    }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: key => props.get(key), setProperty: (key, value) => props.set(key, value),
      setProperties: values => Object.entries(values).forEach(([k,v]) => props.set(k,v)),
      getKeys: () => [...props.keys()], deleteProperty: key => props.delete(key),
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
  return { tabs, get: api.doGet, post, diagnose: api.diagnose, expire: () => cache.clear() };
}

test('first GET initializes a blank database and reports the mascot action', () => {
  const { tabs, get } = backend();
  const status = get();
  assert.equal(status.database, 'ready');
  assert.ok(status.features.includes('setPresetAvatar'));
  assert.ok(status.features.includes('avatarsSheet'));
  assert.ok(status.features.includes('dribbleRush'));
  assert.ok(status.features.includes('parentInterest'));
  assert.equal(Object.keys(tabs).length, 11);
  assert.deepEqual(tabs.ParentInterest.rows[0], ['submittedAt','parentName','email','town','status','notes']);
  assert.equal(tabs.Users.rows[0].length, 7);
  assert.deepEqual(tabs.Avatars.rows[0], ['userId', 'avatarUrl', 'updatedAt']);
  assert.equal(tabs.Messages.rows[0][6], 'reactions');
  assert.equal(tabs.DirectMessages.rows[0][5], 'reactions');
  assert.ok(tabs.Avatars.formats.has(1) && tabs.Avatars.formats.has(2));
});

test('public interest requests create a sheet on first POST and preserve follow-up work on retries', () => {
  const { post, tabs, get } = backend();
  const request = { action: 'parentInterest', parentName: ' Taylor ', email: ' T@example.org ', town: 'Auburn' };
  const saved = post(request);
  assert.deepEqual(saved, { success: true, data: { saved: true } });
  const rows = tabs.ParentInterest.rows;
  assert.deepEqual(rows[1].slice(1), ['Taylor', 't@example.org', 'Auburn', 'New', '']);
  rows[1][4] = 'Contacted';
  rows[1][5] = 'Sent dates';
  assert.deepEqual(post({ ...request, email: 't@example.org', parentName: 'Someone else' }), saved);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[1].slice(1), ['Taylor', 't@example.org', 'Auburn', 'Contacted', 'Sent dates']);
  assert.equal(tabs.Users.rows.length, 1);
  assert.equal(tabs.Registrations.rows.length, 1);
  assert.ok(!JSON.stringify(get()).includes('t@example.org'));
});

test('interest form rejects invalid input and protects spreadsheet cells', () => {
  const { post, tabs } = backend();
  const request = { action: 'parentInterest', parentName: '=1+1', email: 'test@example.org', town: 'Other' };
  for (const bad of [{ email: 'bad' }, { parentName: ' ' }, { parentName: 'x'.repeat(81) }, { town: '=1' }, { website: 'spam' }]) {
    assert.equal(post({ ...request, ...bad }).success, false);
  }
  assert.equal(tabs.ParentInterest.rows.length, 1);
  assert.ok(post(request).success);
  assert.equal(tabs.ParentInterest.rows[1][1], "'=1+1");
});

test('first POST and repeat login persist all six mascots without an image API', () => {
  const { post, expire, tabs } = backend();
  const account = { email: 'Sample Member', password: 'fixture', town: 'Fort Wayne' };
  const registration = post({ action: 'register', ...account });
  assert.equal(registration.success, true, registration.error);
  const token = registration.data.token;
  assert.equal(post({ action: 'setPresetAvatar', presetId: 'tiger' }).error, 'unauthorized');
  for (const presetId of ['tiger', 'fox', 'koala', 'bunny', 'panther', 'panda']) {
    const url = '/club/' + presetId + '.webp';
    const saved = post({ action: 'setPresetAvatar', token, presetId });
    assert.equal(saved.data.url, url);
    assert.equal(tabs.Avatars.rows.length, 2);
    assert.deepEqual(tabs.Avatars.rows[1].slice(0, 2), [registration.data.userId, url]);
    assert.ok(Date.parse(tabs.Avatars.rows[1][2]));
    assert.equal(tabs.Users.rows[1].length, 7);
    expire();
    assert.equal(post({ action: 'login', ...account }).data.avatarUrl, url);
  }
  assert.equal(post({ action: 'setPresetAvatar', token, presetId: 'unknown' }).success, false);
  assert.equal(post({ action: 'login', ...account }).data.avatarUrl, '/club/panda.webp');
});

test('upgrade copies legacy URLs once, respects existing choices, and never restores a reset', () => {
  const { get, post, tabs, expire } = backend();
  const photo = 'https://drive.google.com/thumbnail?id=fixture&sz=w512';
  tabs.Users = sheet([
    ['id', 'fullName', 'password', 'role', 'createdAt', 'towns', 'lastSeen', 'avatarUrl'],
    ['old', 'Sample', 'fixture', '', '', '[]', '', '/club/panda.webp'],
    ['photo', 'Photo', '', '', '', '', '', photo],
    ['new', 'Changed', '', '', '', '', '', '/club/fox.webp'],
    ['reset', 'Reset', '', '', '', '', '', '/club/bunny.webp'],
  ]);
  tabs.Avatars = sheet([
    ['userId', 'avatarUrl', 'updatedAt'], ['new', '/club/tiger.webp', 'existing'], ['reset', '', 'existing'],
  ]);
  assert.equal(get().database, 'ready');
  const account = { action: 'login', email: 'Sample', password: 'fixture' };
  const login = post(account);
  assert.equal(login.data.avatarUrl, '/club/panda.webp');
  const token = login.data.token;
  const members = post({ action: 'pollData', token }).data.members;
  assert.deepEqual(members.map(m => m.avatarUrl), ['/club/panda.webp', photo, '/club/tiger.webp', '']);
  assert.ok(post({ action: 'resetAvatar', token }).success);
  expire();
  assert.equal(post(account).data.avatarUrl, '');
  assert.equal(tabs.Users.rows[1][7], '/club/panda.webp');
  assert.equal(tabs.Avatars.rows.length, 5);
});

test('saves are bound to the session and deleting one account leaves other avatars intact', () => {
  const { post, tabs } = backend();
  const register = email => post({ action: 'register', email, password: 'fixture' }).data;
  const first = register('First Member');
  const second = register('Second Member');
  const save = (token, presetId) => post({ action: 'setPresetAvatar', token, userId: second.userId, presetId });
  assert.ok(save(second.token, 'fox').success);
  assert.ok(save(first.token, 'bunny').success);
  assert.deepEqual(post({ action: 'getMembers', token: first.token }).data.map(m => m.avatarUrl),
    ['/club/bunny.webp', '/club/fox.webp']);
  assert.ok(post({ action: 'deleteAccount', token: first.token }).success);
  assert.equal(tabs.Avatars.rows.length, 2);
  assert.deepEqual(tabs.Avatars.rows[1].slice(0, 2), [second.userId, '/club/fox.webp']);
});

test('avatar cleanup is limited to the member’s generated image inside the club folder', () => {
  let name, folder;
  const removed = [];
  const { post, tabs } = backend({
    getFileById: id => ({
      getName: () => name,
      getParents() {
        let available = true;
        return {
          hasNext: () => available,
          next() { available = false; return { getId: () => folder }; },
        };
      },
      setTrashed: flag => { if (flag) removed.push(id); },
    }),
  });
  const { token, userId } = post({ action: 'register', email: 'Member', password: 'fixture' }).data;
  tabs.Avatars.rows.push([userId, '', '']);
  const reset = () => {
    tabs.Avatars.rows[1][1] = 'https://drive.google.com/thumbnail?id=fixture&sz=w512';
    assert.ok(post({ action: 'resetAvatar', token }).success);
  };
  name = 'avatar-other-123.png';
  folder = 'club';
  reset();
  name = 'avatar-' + userId + '-123.png';
  folder = 'unrelated';
  reset();
  assert.deepEqual(removed, []);
  folder = 'club';
  reset();
  assert.deepEqual(removed, ['fixture']);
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
  assert.equal(tabs.Users.rows[0][6], 'lastSeen');
  assert.ok(tabs.DirectMessages.formats.has(6));
});

test('conflicting columns are preserved and a failed setup can retry', () => {
  const { get, tabs, diagnose } = backend();
  tabs.Users = sheet([['unexpected']]);
  assert.equal(get().success, false);
  assert.match(diagnose(), /Users: header column 1/);
  assert.match(diagnose(), /Missing sheet: Avatars/);
  assert.deepEqual(tabs.Users.rows, [['unexpected']]);
  tabs.Users.rows[0][0] = 'id';
  assert.equal(get().database, 'ready');
});

test('town reactions normalize labels, retain membership checks and survive bad entries', () => {
  const { post, tabs } = backend();
  const register = (email, town) => post({ action: 'register', email, town, password: 'fixture' }).data;
  const sender = register('Sender', 'Fort Wayne');
  const member = register('Member', 'FORT WAYNE');
  const other = register('Other', '');
  const send = { action: 'sendMessage', token: sender.token, town: 'Fort Wayne', text: 'Hi', clientId: 'ab'.repeat(16) };
  const messageId = post(send).data.id;
  assert.equal(post(send).data.id, messageId);
  assert.equal(tabs.Messages.rows.length, 2);
  const row = tabs.Messages.rows[1];
  assert.equal(row.length, 7);
  row[6] = '[null]';
  const react = { action: 'reactToMessage', messageId, emoji: '❤️', town: ' fort wayne ', token: member.token };
  assert.equal(post({ ...react, token: other.token }).success, false);
  assert.equal(post({ ...react, town: 'Elsewhere' }).success, false);
  assert.deepEqual(post(react).data.reactions, [{ userId: member.userId, emoji: '❤️' }]);
  assert.equal(post({ action: 'deleteAccount', token: member.token }).success, true);
  assert.equal(row[6], '');
  const direct = { ...send, action: 'sendDirectMessage', targetUserId: other.userId };
  assert.equal(post(direct).success, true);
  assert.equal(post(direct).success, true);
  assert.equal(tabs.DirectMessages.rows.length, 2);
  assert.equal(tabs.DirectMessages.rows[1].length, 6);
});

test('private shootouts require a mutual conversation and reveal both plans only after a reply', () => {
  const { post } = backend();
  const town = 'Fort Wayne';
  const join = (email, location=town) => post({ action:'register', email, password:'fixture', town:location }).data;
  const a=join('Player A'), b=join('Player B'), stranger=join('Player C'), away=join('Away','Other');
  const feed = p => post({ action:'pollData', town, token:p.token }).data.penaltyMatches;
  const dm = (from,to) => post({ action:'sendDirectMessage', token:from.token, targetUserId:to.userId, text:'Hi' });
  const moves = {kit:0, shots:[[0,1,2],[4,3,2],[2,1,0],[0,1,1],[5,2,2]], dives:[0,0,0,0,0]};
  const invite = { action:'penaltySubmit', town, token:a.token, targetUserId:b.userId, plan:moves, matchId:'ab'.repeat(16) };
  assert.equal(post(invite).success,false);
  dm(a,b);
  assert.equal(post(invite).success,false);
  dm(b,a); dm(a,away); dm(away,a);
  assert.equal(post({...invite, targetUserId:away.userId}).success,false);
  assert.equal(post({...invite, plan:{ ...moves, dives:[0] }}).success,false);
  assert.equal(post(invite).data[0].status,'sent');
  assert.equal(post(invite).data.length,1);
  assert.equal(post({...invite,matchId:'ef'.repeat(16)}).success,false);
  assert.deepEqual(feed(stranger),[]);
  assert.equal(feed(b)[0].status,'received');
  assert.equal(feed(b)[0].mine,undefined);
  assert.equal(feed(b)[0].theirs,undefined);
  const reply={...invite, reply:true, token:b.token,targetUserId:a.userId, plan:{ ...moves, dives:[0,1,2,0,2]}};
  assert.equal(post({...reply, token:stranger.token}).success,false);
  assert.equal(post({...invite,reply:true}).success,false);
  assert.deepEqual(post(reply).data[0].score,[3,0]);
  assert.deepEqual(post({...reply, plan:moves}).data[0].score,[3,0]);
  assert.deepEqual(feed(a)[0].score,[0,3]);
  assert.deepEqual(feed(b)[0].theirs,moves);
  const next={...invite,matchId:'12'.repeat(16)};
  assert.equal(post(next).success,true);
  assert.equal(post({...next,action:'penaltyCancel',token:b.token,targetUserId:a.userId}).success,true);
  assert.equal(feed(a).length,1);
  assert.equal(post({...reply,matchId:next.matchId}).success,false);
  assert.equal(post({action:'deleteAccount',token:a.token}).success,true);
  assert.deepEqual(feed(b),[]);
});


test('Rush recomputes distances and limits the daily board to current town members',()=>{
  const {post,tabs}=backend();
  const town='Fort Wayne';
  const day=new Date().toISOString().slice(0,10);
  const join=(email,town)=>post({action:'register',email,town,password:'fixture'}).data;
  const a=join('Runner A',town), b=join('Runner B',town), away=join('Away','Away');
  const payload={action:'rushSubmit',town,token:a.token,day,moves:[],distance:99999};
  const score=post(payload);
  assert.equal(score.success,true,score.error);
  assert.ok(score.data[0].distance>=11&&score.data[0].distance<=13);
  assert.equal(post({...payload,token:away.token}).success,false);
  assert.equal(post({...payload,action:'rushBoard',token:away.token}).success,false);
  assert.equal(post({...payload,day:'2025-01-01'}).success,false);
  for(const moves of [[[1,1],[1,1]],[[2,42]],[[35000,1]],'x']){
    assert.equal(post({...payload,moves}).success,false);
  }
  const improved=post({...payload,moves:[[1,1]]});
  assert.equal(improved.success,true,improved.error);
  assert.ok(improved.data[0].distance>score.data[0].distance);
  post(payload);
  assert.equal(tabs.DribbleRush.rows.length,2);
  assert.equal(post({...payload,action:'rushBoard',token:b.token}).data[0].distance,improved.data[0].distance);
  assert.equal(post({action:'deleteAccount',token:a.token}).success,true);
  assert.equal(tabs.DribbleRush.rows.length,1);
});
