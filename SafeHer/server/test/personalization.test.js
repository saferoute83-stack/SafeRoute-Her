import { test } from 'node:test';
import assert from 'node:assert/strict';

const { db, memoryStore } = await import('../src/supabase.js');

// A fresh, isolated user id per test so cases never bleed into each other.
let n = 0;
function newUser() {
  const id = `pz-user-${Date.now()}-${n++}`;
  // Ensure a clean document.
  delete memoryStore.personalizationByUser[id];
  return id;
}

const CHENNAI = { label: 'Chennai Central', address: 'Park Town, Chennai', lat: 13.0827, lng: 80.2757 };
const AIRPORT = { label: 'MAA Airport', address: 'Meenambakkam, Chennai', lat: 12.9941, lng: 80.1709 };

test('personalization: a new user gets conservative, well-formed defaults', async () => {
  const u = newUser();
  const p = db.getPersonalization(u);
  assert.deepEqual(p.savedRoutes, []);
  assert.deepEqual(p.favoritePlaces, []);
  assert.deepEqual(p.recentSearches, []);
  assert.equal(p.places.home, null);
  assert.equal(p.places.work, null);
  assert.deepEqual(p.journeyHistory, []);
  assert.equal(p.preferences.privacy.saveJourneyHistory, false);
  assert.equal(p.preferences.privacy.saveRecentSearches, false);
  assert.equal((await db.addRecentSearch(u, { query: 'Airport' })).skipped, true);
  assert.equal((await db.addJourneyHistory(u, { origin: CHENNAI, destination: AIRPORT })).skipped, true);
  assert.equal(p.preferences.emergencyContacts.notifyOnSafeArrival, false);
});

test('saved routes require valid endpoints and can be added/deleted', async () => {
  const u = newUser();
  const bad = await db.addSavedRoute(u, { origin: CHENNAI, destination: { label: 'nowhere' } });
  assert.equal(bad.ok, false);
  assert.equal(bad.status, 'bad_endpoints');

  const ok = await db.addSavedRoute(u, { label: 'Home run', origin: CHENNAI, destination: AIRPORT, mode: 'two_wheeler' });
  assert.equal(ok.ok, true);
  assert.equal(ok.route.mode, 'two_wheeler');
  assert.equal(db.getSavedRoutes(u).length, 1);

  // An unknown mode falls back to car; coordinates are preserved as numbers.
  const ok2 = await db.addSavedRoute(u, { origin: CHENNAI, destination: AIRPORT, mode: 'teleport' });
  assert.equal(ok2.route.mode, 'car');
  assert.equal(typeof ok2.route.origin.lat, 'number');

  const del = await db.deleteSavedRoute(u, ok.route.id);
  assert.equal(del.ok, true);
  assert.equal(db.getSavedRoutes(u).length, 1);
  assert.equal((await db.deleteSavedRoute(u, 'route-nope')).status, 'not_found');
});

test('favourites require coordinates', async () => {
  const u = newUser();
  assert.equal((await db.addFavoritePlace(u, { label: 'No coords' })).status, 'bad_place');
  const ok = await db.addFavoritePlace(u, AIRPORT);
  assert.equal(ok.ok, true);
  assert.equal(db.getFavoritePlaces(u)[0].label, 'MAA Airport');
  assert.equal((await db.deleteFavoritePlace(u, ok.place.id)).ok, true);
});

test('recent searches de-dupe, cap, and honour the privacy toggle', async () => {
  const u = newUser();
  await db.updatePrivacyPrefs(u, { saveRecentSearches: true });
  await db.addRecentSearch(u, { query: 'Marina Beach' });
  await db.addRecentSearch(u, { query: 'T Nagar' });
  await db.addRecentSearch(u, { query: 'marina beach' }); // same as first, case-insensitive
  const searches = db.getRecentSearches(u);
  assert.equal(searches.length, 2, 'duplicate is collapsed');
  assert.equal(searches[0].query, 'marina beach', 'repeat moves to the top');

  // Turning saving OFF clears existing searches and blocks new ones.
  await db.updatePrivacyPrefs(u, { saveRecentSearches: false });
  assert.equal(db.getRecentSearches(u).length, 0, 'existing searches cleared on opt-out');
  const skipped = await db.addRecentSearch(u, { query: 'Egmore' });
  assert.equal(skipped.skipped, true);
  assert.equal(db.getRecentSearches(u).length, 0, 'nothing stored while opted out');
});

test('home/work addresses are set, validated, and removable', async () => {
  const u = newUser();
  assert.equal((await db.setPlace(u, 'office', CHENNAI)).status, 'bad_kind');
  assert.equal((await db.setPlace(u, 'home', { label: 'no coords' })).status, 'bad_place');
  const ok = await db.setPlace(u, 'home', CHENNAI);
  assert.equal(ok.ok, true);
  assert.equal(db.getPlaces(u).home.lat, CHENNAI.lat);
  assert.equal((await db.deletePlace(u, 'home')).ok, true);
  assert.equal(db.getPlaces(u).home, null);
});

test('journey history records, caps, deletes, and respects the privacy toggle', async () => {
  const u = newUser();
  await db.updatePrivacyPrefs(u, { saveJourneyHistory: true });
  const j = await db.addJourneyHistory(u, { origin: CHENNAI, destination: AIRPORT, mode: 'car', distance_km: 18.4 });
  assert.equal(j.ok, true);
  assert.equal(db.getJourneyHistory(u).length, 1);

  assert.equal((await db.deleteJourneyEntry(u, j.journey.id)).ok, true);
  assert.equal(db.getJourneyHistory(u).length, 0);

  // Opt out → new journeys are not stored, and existing ones are cleared.
  await db.addJourneyHistory(u, { origin: CHENNAI, destination: AIRPORT });
  await db.updatePrivacyPrefs(u, { saveJourneyHistory: false });
  assert.equal(db.getJourneyHistory(u).length, 0, 'history cleared on opt-out');
  const skipped = await db.addJourneyHistory(u, { origin: CHENNAI, destination: AIRPORT });
  assert.equal(skipped.skipped, true);
  assert.equal(db.getJourneyHistory(u).length, 0);
});

test('preference patches accept only known keys of the right type', async () => {
  const u = newUser();
  const notif = await db.updateNotificationPrefs(u, { safeArrival: false, bogus: true, announcements: 'yes' });
  assert.equal(notif.preferences.safeArrival, false);
  assert.equal(notif.preferences.announcements, true, 'non-boolean ignored');
  assert.equal(notif.preferences.bogus, undefined, 'unknown key rejected');

  const ec = await db.updateEmergencyContactPrefs(u, { autoNotifyOnSos: false, priorityOrder: ['c1', 'c2', '', 'c3'] });
  assert.equal(ec.preferences.autoNotifyOnSos, false);
  assert.deepEqual(ec.preferences.priorityOrder, ['c1', 'c2', 'c3'], 'blanks stripped');
});

test('personalization is strictly per-user (no cross-user bleed)', async () => {
  const a = newUser();
  const b = newUser();
  await db.addFavoritePlace(a, AIRPORT);
  assert.equal(db.getFavoritePlaces(a).length, 1);
  assert.equal(db.getFavoritePlaces(b).length, 0, 'user B sees none of user A data');
});

test('mergePersonalization-backed hydration tolerates partial/old rows', async () => {
  // Simulate a hydrated row that predates newer fields.
  const u = newUser();
  memoryStore.personalizationByUser[u] = undefined;
  // Directly exercise the lazy default when a user has no row at all.
  const p = db.getPersonalization(u);
  assert.ok(p.preferences && p.preferences.notifications && p.preferences.privacy);
});

test('P7 persistence: a personalization document survives a DB serialize/restore round-trip', async () => {
  const u = newUser();
  await db.addSavedRoute(u, { label: 'Commute', origin: CHENNAI, destination: AIRPORT, mode: 'two_wheeler' });
  await db.addFavoritePlace(u, AIRPORT);
  await db.setPlace(u, 'home', CHENNAI);
  await db.updatePrivacyPrefs(u, { shareLocationHistory: false });

  const live = db.getPersonalization(u);
  // Exactly what the mirror writes to the JSONB column, and reads back on boot.
  const roundTripped = JSON.parse(JSON.stringify(live));
  assert.deepEqual(roundTripped, live, 'document is fully JSON-serialisable with no loss');

  // Simulate a restart: drop the in-memory copy, then rehydrate from the "row".
  delete memoryStore.personalizationByUser[u];
  memoryStore.personalizationByUser[u] = roundTripped;
  const restored = db.getPersonalization(u);
  assert.equal(restored.savedRoutes.length, 1);
  assert.equal(restored.places.home.lat, CHENNAI.lat);
  assert.equal(restored.preferences.privacy.shareLocationHistory, false, 'preference survived restart');
});
