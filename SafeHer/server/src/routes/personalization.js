import { Router } from 'express';
import { db } from '../supabase.js';

// Phase 5 — Saved routes & personalization.
//
// This whole router runs behind the `authenticate` middleware (mounted in
// index.js), so `req.user.sub` is always the logged-in owner. Every db call
// below is scoped to that id, so a user can only ever read or change their OWN
// saved routes, favourites, searches, addresses, journey history and prefs.
const router = Router();

// Translate a db result's status code into a client-facing HTTP error.
function fail(res, status) {
  switch (status) {
    case 'unavailable': return res.status(503).json({ success: false, error: 'Could not confirm this change. Try again.' });
    case 'not_found': return res.status(404).json({ success: false, error: 'Not found.' });
    case 'bad_endpoints': return res.status(400).json({ success: false, error: 'Valid origin and destination coordinates are required.' });
    case 'bad_place': return res.status(400).json({ success: false, error: 'A valid place with coordinates is required.' });
    case 'bad_kind': return res.status(400).json({ success: false, error: 'Place must be "home" or "work".' });
    case 'empty': return res.status(400).json({ success: false, error: 'Search text is required.' });
    default: return res.status(400).json({ success: false, error: 'Invalid request.' });
  }
}

// One-shot snapshot of everything, so the UI can hydrate in a single call.
router.get('/', (req, res) => {
  res.json({ success: true, personalization: db.getPersonalization(req.user.sub) });
});

// --- Saved routes -----------------------------------------------------------
router.get('/routes', (req, res) => {
  res.json({ success: true, routes: db.getSavedRoutes(req.user.sub) });
});
router.post('/routes', async (req, res) => {
  const { label, origin, destination, mode, requestId } = req.body || {};
  const result = await db.addSavedRoute(req.user.sub, { label, origin, destination, mode, requestId });
  if (!result.ok) return fail(res, result.status);
  res.status(201).json({ success: true, route: result.route });
});
router.delete('/routes/:id', async (req, res) => {
  const result = await db.deleteSavedRoute(req.user.sub, req.params.id);
  if (!result.ok) return fail(res, result.status);
  res.json({ success: true });
});

// --- Favourite destinations -------------------------------------------------
router.get('/favorites', (req, res) => {
  res.json({ success: true, favorites: db.getFavoritePlaces(req.user.sub) });
});
router.post('/favorites', async (req, res) => {
  const result = await db.addFavoritePlace(req.user.sub, req.body || {});
  if (!result.ok) return fail(res, result.status);
  res.status(201).json({ success: true, place: result.place });
});
router.delete('/favorites/:id', async (req, res) => {
  const result = await db.deleteFavoritePlace(req.user.sub, req.params.id);
  if (!result.ok) return fail(res, result.status);
  res.json({ success: true });
});

// --- Recent searches --------------------------------------------------------
router.get('/searches', (req, res) => {
  res.json({ success: true, searches: db.getRecentSearches(req.user.sub) });
});
router.post('/searches', async (req, res) => {
  const { query, lat, lng } = req.body || {};
  const result = await db.addRecentSearch(req.user.sub, { query, lat, lng });
  if (!result.ok) return fail(res, result.status);
  res.status(201).json({ success: true, skipped: !!result.skipped, searches: db.getRecentSearches(req.user.sub) });
});
router.delete('/searches', async (req, res) => {
  const result = await db.clearRecentSearches(req.user.sub);
  if (!result.ok) return fail(res, result.status);
  res.json({ success: true });
});

// --- Home / Work addresses --------------------------------------------------
router.get('/places', (req, res) => {
  res.json({ success: true, places: db.getPlaces(req.user.sub) });
});
router.put('/places/:kind', async (req, res) => {
  const result = await db.setPlace(req.user.sub, req.params.kind, req.body || {});
  if (!result.ok) return fail(res, result.status);
  res.json({ success: true, place: result.place });
});
router.delete('/places/:kind', async (req, res) => {
  const result = await db.deletePlace(req.user.sub, req.params.kind);
  if (!result.ok) return fail(res, result.status);
  res.json({ success: true });
});

// --- Journey history --------------------------------------------------------
router.get('/journeys', (req, res) => {
  res.json({ success: true, journeys: db.getJourneyHistory(req.user.sub) });
});
router.post('/journeys', async (req, res) => {
  const result = await db.addJourneyHistory(req.user.sub, req.body || {});
  if (!result.ok) return fail(res, result.status);
  // skipped:true means the user has journey-history saving turned off.
  res.status(result.skipped ? 200 : 201).json({ success: true, skipped: !!result.skipped, journey: result.journey || null });
});
router.delete('/journeys/:id', async (req, res) => {
  const result = await db.deleteJourneyEntry(req.user.sub, req.params.id);
  if (!result.ok) return fail(res, result.status);
  res.json({ success: true });
});
router.delete('/journeys', async (req, res) => {
  const result = await db.clearJourneyHistory(req.user.sub);
  if (!result.ok) return fail(res, result.status);
  res.json({ success: true });
});

// --- Preferences ------------------------------------------------------------
router.get('/preferences', (req, res) => {
  res.json({ success: true, preferences: db.getPreferences(req.user.sub) });
});
router.put('/preferences/notifications', async (req, res) => {
  const result = await db.updateNotificationPrefs(req.user.sub, req.body || {});
  if (!result.ok) return fail(res, result.status);
  res.json({ success: true, preferences: result.preferences });
});
router.put('/preferences/emergency-contacts', async (req, res) => {
  const result = await db.updateEmergencyContactPrefs(req.user.sub, req.body || {});
  if (!result.ok) return fail(res, result.status);
  res.json({ success: true, preferences: result.preferences });
});
router.put('/preferences/privacy', async (req, res) => {
  const result = await db.updatePrivacyPrefs(req.user.sub, req.body || {});
  if (!result.ok) return fail(res, result.status);
  res.json({ success: true, preferences: result.preferences });
});

export default router;
