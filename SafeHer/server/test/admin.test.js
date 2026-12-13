// Unit tests for admin roles, announcements and the notification fan-out.
// Run with:  node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { db, memoryStore } from '../src/supabase.js';
import { isAdminRole, isSuperAdminRole, ADMIN_ROLES } from '../src/auth-middleware.js';

// ---------------------------------------------------------------------------
// Role helpers
// ---------------------------------------------------------------------------
test('roles: admin and super_admin are admin-level; user is not', () => {
  assert.equal(isAdminRole('user'), false);
  assert.equal(isAdminRole('admin'), true);
  assert.equal(isAdminRole('super_admin'), true);
  assert.equal(isSuperAdminRole('admin'), false);
  assert.equal(isSuperAdminRole('super_admin'), true);
  assert.deepEqual([...ADMIN_ROLES].sort(), ['admin', 'super_admin']);
});

// ---------------------------------------------------------------------------
// Role management guards (super-admin-only is enforced at the route; here we
// test the data-layer guards that prevent privilege escalation).
// ---------------------------------------------------------------------------
test('roles: a user can be promoted to admin and demoted back', async () => {
  const u = { id: 'role-u1', full_name: 'Test U', email: 'rt1@example.com', role: 'user', status: 'Active' };
  memoryStore.users.unshift(u);

  let r = await db.updateUserRole('role-u1', 'admin', { id: 'super-x' });
  assert.equal(r.ok, true);
  assert.equal(r.user.role, 'admin');

  r = await db.updateUserRole('role-u1', 'user', { id: 'super-x' });
  assert.equal(r.ok, true);
  assert.equal(r.user.role, 'user');
});

test('roles: super_admin target, invalid role, and self-change are rejected', async () => {
  const sup = { id: 'role-sup', full_name: 'Sup', email: 'sup@example.com', role: 'super_admin', status: 'Active' };
  const adm = { id: 'role-adm', full_name: 'Adm', email: 'adm@example.com', role: 'admin', status: 'Active' };
  memoryStore.users.unshift(sup, adm);

  // Cannot grant/alter super_admin via the API.
  let r = await db.updateUserRole('role-sup', 'admin', { id: 'role-other' });
  assert.equal(r.ok, false);
  assert.equal(r.status, 'forbidden');

  // 'super_admin' is not an assignable role.
  r = await db.updateUserRole('role-adm', 'super_admin', { id: 'role-other' });
  assert.equal(r.ok, false);
  assert.equal(r.status, 'bad_role');

  // Cannot change your own role.
  r = await db.updateUserRole('role-adm', 'user', { id: 'role-adm' });
  assert.equal(r.ok, false);
  assert.equal(r.status, 'forbidden');

  // Unknown user.
  r = await db.updateUserRole('role-nope', 'admin', { id: 'x' });
  assert.equal(r.status, 'not_found');
});

// ---------------------------------------------------------------------------
// Announcements: drafting never notifies; publishing fans out to every user.
// ---------------------------------------------------------------------------
test('announcements: draft notifies nobody; publish notifies every user once', async () => {
  // Fresh notification state for a known set of users.
  const ids = ['ann-user-a', 'ann-user-b', 'ann-user-c'];
  memoryStore.users = ids.map((id, i) => ({
    id, full_name: `User ${i}`, email: `${id}@example.com`, role: i === 0 ? 'admin' : 'user', status: 'Active'
  }));
  memoryStore.notificationsByUser = {};
  memoryStore.announcements = [];

  // Draft → no notifications anywhere.
  const draft = await db.createAnnouncement(
    { title: 'Safety notice', body: 'Avoid the underpass tonight.', severity: 'warning' },
    { id: 'ann-user-a', name: 'User 0' }
  );
  assert.equal(draft.ok, true);
  assert.equal(draft.announcement.status, 'draft');
  for (const id of ids) {
    const n = await db.getNotifications(id);
    assert.equal(n.notifications.length, 0, `${id} must have no notifications from a draft`);
  }

  // Publish → exactly one notification per user, with the announcement content.
  const pub = await db.publishAnnouncement(draft.announcement.id);
  assert.equal(pub.ok, true);
  assert.equal(pub.announcement.status, 'published');
  assert.equal(pub.notified, ids.length);
  for (const id of ids) {
    const n = await db.getNotifications(id);
    assert.equal(n.notifications.length, 1);
    assert.equal(n.unread, 1);
    assert.equal(n.notifications[0].title, 'Safety notice');
    assert.equal(n.notifications[0].severity, 'warning');
  }

  // Re-publishing is idempotent — no duplicate notifications.
  const again = await db.publishAnnouncement(draft.announcement.id);
  assert.equal(again.status, 'already_published');
  assert.equal(again.notified, 0);
  const after = await db.getNotifications('ann-user-b');
  assert.equal(after.notifications.length, 1);
});

test('announcements: require a title and body', async () => {
  const r = await db.createAnnouncement({ title: '', body: 'x' }, {});
  assert.equal(r.ok, false);
  assert.equal(r.status, 'bad_input');
});

test('notifications: mark one and mark all as read', async () => {
  memoryStore.users = [{ id: 'ntf-u', full_name: 'N', email: 'n@example.com', role: 'user', status: 'Active' }];
  memoryStore.notificationsByUser = {};
  memoryStore.announcements = [];

  const a1 = await db.createAnnouncement({ title: 'A1', body: 'one' }, {});
  await db.publishAnnouncement(a1.announcement.id);
  const a2 = await db.createAnnouncement({ title: 'A2', body: 'two' }, {});
  await db.publishAnnouncement(a2.announcement.id);

  let n = await db.getNotifications('ntf-u');
  assert.equal(n.notifications.length, 2);
  assert.equal(n.unread, 2);

  await db.markNotificationRead('ntf-u', n.notifications[0].id);
  n = await db.getNotifications('ntf-u');
  assert.equal(n.unread, 1);

  await db.markAllNotificationsRead('ntf-u');
  n = await db.getNotifications('ntf-u');
  assert.equal(n.unread, 0);
});

test('announcements: user-facing feed returns only published ones', async () => {
  memoryStore.users = [{ id: 'feed-u', full_name: 'F', email: 'f@example.com', role: 'user', status: 'Active' }];
  memoryStore.notificationsByUser = {};
  memoryStore.announcements = [];

  const draft = await db.createAnnouncement({ title: 'Draft only', body: 'hidden' }, {});
  const pub = await db.createAnnouncement({ title: 'Live one', body: 'shown' }, {});
  await db.publishAnnouncement(pub.announcement.id);

  const published = await db.listPublishedAnnouncements();
  assert.equal(published.length, 1);
  assert.equal(published[0].title, 'Live one');
  assert.ok(!published.some(a => a.id === draft.announcement.id));
});
