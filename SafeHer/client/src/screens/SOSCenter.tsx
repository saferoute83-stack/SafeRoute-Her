import {shareFix, MAX_FIX_AGE, MAX_SHARE_CAPTURE_AGE} from '../services/gps';
import React, { useEffect, useRef, useState } from 'react';
import { Ambulance, MapPin, PhoneCall, Share2, Siren, UsersRound } from 'lucide-react';
import { useCheckInReminders } from '../hooks/useCheckInReminders';
import { SOSDistressModal, type EmergencyAction } from '../components/SOSDistressModal';
import { TrustedContact, Facility, ScreenType } from '../types';
import { api } from '../services/api';
import { DeliveryStatus, type DeliveryState } from '../components/DeliveryStatus';
import { EditContactModal } from '../components/EditContactModal';
import { isSmsAvailable, sendSmsDirect } from '../services/nativeSms';

interface SOSCenterProps {
  contacts: TrustedContact[];
  defaultReminders?: boolean;
  facilities: Facility[];
  facilitiesDegraded: boolean;
  visible: boolean;
  modalOpen: boolean;
  onCloseModal: () => void;
  onNavigate: (screen: ScreenType) => void;
  contactStatus: 'loading' | 'ready' | 'error';
  currentAddress: string;
  destination?: { name: string; lat: number; lng: number } | null;
  onOpenSosModal: () => void;
  onOpenAddContactModal: () => void;
  onRefreshContacts: () => void;
  showToast: (msg: string) => void;
}

type Share = Awaited<ReturnType<typeof api.startShare>> & { startedAt: number; recipients: TrustedContact[] };
const MAX_CONTACTS = 5;

// ---- small helpers -------------------------------------------------------

// Normalise a phone number for WhatsApp's wa.me deep link (digits only; a bare
// 10-digit Indian mobile gets the +91 country code).
function waPhone(raw: string): string {
  let d = (raw || '').replace(/\D/g, '');
  if (d.length === 10) d = '91' + d;
  if (d.length === 11 && d.startsWith('0')) d = '91' + d.slice(1);
  return d;
}

// A number is usable for a wa.me deep link only if it has a plausible length
// (country code + national number). Too short → we can't open a WhatsApp chat.
function hasValidWaPhone(raw: string): boolean {
  const d = waPhone(raw);
  return d.length >= 11 && d.length <= 15;
}

// A status applies only to the original recipient of this sharing attempt.
function contactKey(contact: TrustedContact) {
  return contact.id + '/' + waPhone(contact.phone);
}

function buildWhatsAppUrl(phone: string, trackingUrl: string, emergency = false): string {
  if (emergency && !trackingUrl) {
    const help = 'SOS — I need help. Please call me now. If you cannot reach me, contact emergency services. In India, dial 112.';
    return `https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(help)}`;
  }
  const msg = emergency
    ? `🚨 SOS — I need help. This is an emergency alert from me, sent through SafeHer Route.\n\n` +
      `My live location (the map updates as I move):\n${trackingUrl}\n\n` +
      `Please check on me right away and try to call me. If you can't reach me, contact local emergency services — in India, dial 112.`
    : `Hi, I'm sharing my live location with you through SafeHer Route for safety.\n\n` +
      `Track me live here:\n${trackingUrl}\n\n` +
      `The map updates automatically while I'm travelling. Please keep an eye on me until I reach safely. 💚`;
  return `https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(msg)}`;
}

// E.164 number for a direct SMS (keeps GSM-friendly '+<country><number>').
function smsNumber(raw: string): string {
  return '+' + waPhone(raw);
}

// Plain-text SMS body for the auto-send SOS alert. Kept ASCII (no emoji) so it
// stays GSM-7 encoded — shorter, cheaper and readable on any phone.
function buildSmsBody(trackingUrl: string): string {
  return (
    `SOS - I need help. This is an emergency alert sent via SafeHer Route. ` +
    `My live location (updates as I move): ${trackingUrl} ` +
    `Please call me now. If you can't reach me, contact local emergency services - in India, dial 112.`
  );
}

// Get a single GPS fix, with friendly errors for the two common failures
// (permission denied, GPS unavailable). Resolves { lat, lng, accuracy }.
function getGpsOnce(): Promise<NonNullable<ReturnType<typeof shareFix>>> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      return reject(new Error('Location is not supported on this device/browser.'));
    }
    navigator.geolocation.getCurrentPosition(
      pos => {
        const fix = shareFix(pos);
        if (!fix) {
          reject(new Error('A fresh, accurate location is unavailable. Try again or message without location.'));
        } else resolve(fix);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error('Location permission denied. Please allow location access and try again.'));
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          reject(new Error('Could not get your location. Please turn on GPS / location services.'));
        } else {
          reject(new Error('Timed out getting your location. Please try again.'));
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    );
  });
}

function isPolice(f: Facility) { return /police/i.test(f.category || ''); }
function isHospital(f: Facility) { return /hospital/i.test(f.category || ''); }

export const SOSCenter: React.FC<SOSCenterProps> = ({
  contacts,
  defaultReminders,
  facilities,
  facilitiesDegraded,
  visible, modalOpen, onCloseModal, onNavigate, contactStatus,
  currentAddress,
  destination,
  onOpenSosModal,
  onOpenAddContactModal,
  onRefreshContacts,
  showToast
}) => {
  // Active sharing session (null when not sharing).
  const [share, setShare] = useState<Share | null>(null);
  const [notifyArrival, setNotifyArrival] = useState(false);
  const [arrivalPrompt, setArrivalPrompt] = useState(false);
  const [reminders, setReminders] = useState(false);
  useEffect(() => {
    if (defaultReminders !== undefined) setReminders(defaultReminders);
  }, [defaultReminders]);
  const checkIn = useCheckInReminders({ enabled: !!share && reminders, startMs: share?.startedAt });
  const drill = share?.drill === true;
  const cancelPush = useRef<() => void>(() => {});
  const lastDestination = String(destination?.lat) + ',' + destination?.lng;
  useEffect(() => { setNotifyArrival(false); }, [lastDestination]);
  const [starting, setStarting] = useState(false);
  const [otherShares, setOtherShares] = useState<Awaited<ReturnType<typeof api.openShares>>>([]);
  const [checkFailed, setCheckFailed] = useState(false);
  const [checkAttempt,recheck] = React.useReducer(n=>n+1,0);
  const [revoking,setRevoking] = useState(false);
  useEffect(() => {
    if (!visible) return;
    let discard = false;
    const check = () => {
      void api.openShares().then(list => {
        if (!discard) { setOtherShares(list); setCheckFailed(false); }
      }).catch(()=>{ if (!discard) setCheckFailed(true); });
    };
    check();
    window.addEventListener('online', check);
    return () => { discard = true; window.removeEventListener('online',check); };
  },[visible,checkAttempt]);
  async function revoke(token:string) {
    if (revoking) return;
    setRevoking(true);
    try {
      await api.stopShare(token);
      setOtherShares(list=>list.filter(s=>s.token !== token));
      showToast('Tracking link stopped.');
    } catch { showToast('Stop unconfirmed. Check your connection and retry.'); }
    finally { setRevoking(false); recheck(); }
  }
  const [editing, setEditing] = useState<TrustedContact | null>(null);
  // A link must be opened from a real click. Reserving blank popup windows
  // before GPS resolves can suspend the browser and lose the whole queue.
  const [queue, setQueue] = useState<{ list: TrustedContact[]; emergency: boolean; withoutLocation:boolean } | null>(null);
  const [receiptsFailed,setReceiptsFailed] = useState(false);
  const queuePanel = useRef<HTMLDivElement>(null);
  const [delivery, setDelivery] = useState<Record<string, DeliveryState>>({});

  function mark(contact: TrustedContact, state: DeliveryState) {
    setDelivery(previous => ({ ...previous, [contactKey(contact)]: state }));
  }

  function statusFor(contact: TrustedContact): DeliveryState {
    if (!hasValidWaPhone(contact.phone)) return 'invalid';
    if (queue?.list.some(item => contactKey(item) === contactKey(contact)) &&
        (!delivery[contactKey(contact)] || delivery[contactKey(contact)] === 'idle')) return 'queued';
    return delivery[contactKey(contact)] ?? 'idle';
  }

  const watchIdRef = useRef<number | null>(null);
  const arrivalHintShownRef = useRef<boolean>(false);
  const [stopping, setStopping] = useState(false);
  const [stopFailed, setStopFailed] = useState(false);
  const [paused, setPaused] = useState(false);
  const [updated, setUpdated] = useState<Date | null>(null);
  const preparing = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; stopWatching(); };
  }, []);

  function handleEmergency(action: EmergencyAction) {
    onCloseModal();
    onNavigate('sos');
    if (starting || stopping || stopFailed || drill) return;
    if (action === 'sms') {
      if (isSmsAvailable()) void alertAllBySms();
      else showToast('SMS unavailable. Choose WhatsApp or call 112.');
    } else {
      void shareWithAll(true, action === 'message');
    }
  }

  function stopWatching() {
    cancelPush.current();
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }
    watchIdRef.current = null;
  }

  // Serialize updates and keep only the freshest pending fix. Never resend a
  // position after Stop, a permission error, or a switch to another session.
  function startWatching(session: Share, firstTime:number) {
    if (!navigator.geolocation) return;
    stopWatching();
    let stopped = false;
    let sending = false;
    let lastPost = Date.now();
    let accepted = firstTime;
    let interrupted = false;
    let timer: number | undefined;
    let latest: GeolocationPosition | null = null;
    let controller: AbortController | undefined;
    const schedule = (wait: number) => {
      clearTimeout(timer);
      timer = window.setTimeout(push, wait);
    };
    async function push() {
      if (stopped || sending || !latest) return;
      const fix = latest;
      latest = null;
      const point = shareFix(fix);
      if (!point || point.timestamp <= accepted || !navigator.onLine) {
        if (!point || !navigator.onLine) setPaused(true);
        return;
      }
      sending = true;
      interrupted = false;
      lastPost = Date.now();
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 10000);
      try {
        const result = await api.updateShareLocation(session.token, point, controller.signal);
        if (stopped || !mounted.current) return;
        if (result.status === 'stop_unconfirmed') {
          stopWatching();
          setQueue(null);
          setStopFailed(true);
          return;
        }
        if (result.active === false) {
          const offer = result.arrived && session.notifyOnArrival === true && result.notifyOnArrival !== false &&
            !session.drill && !result.drill;
          finishSharing();
          setArrivalPrompt(!!offer);
          showToast(session.drill ? 'Practice ended.' : result.arrived ? 'You arrived. Live sharing stopped.' : 'Live location sharing ended.');
          return;
        }
        accepted = point.timestamp;
        setPaused(interrupted || !navigator.onLine || Date.now() - accepted >= MAX_FIX_AGE);
        setUpdated(new Date(accepted));
        if (result.arrivalStreak && !arrivalHintShownRef.current) showToast('Checking for arrival before sharing stops.');
        arrivalHintShownRef.current = Boolean(result.arrivalStreak);
      } catch {
        if (!stopped && !interrupted && !controller.signal.aborted && shareFix(fix)) latest ??= fix;
        if (!stopped) setPaused(true);
      } finally {
        clearTimeout(timeout);
        sending = false;
        if (!stopped && latest) schedule(4000);
      }
    }
    // A disconnected browser or a silent watch cannot report live sharing.
    const offline = () => {
      if (stopped) return;
      interrupted = true;
      latest = null;
      clearTimeout(timer);
      controller?.abort();
      setPaused(true);
    };
    const refresh = () => {
      if (stopped || sending || document.hidden || !navigator.onLine || Date.now()-accepted < 20000) return;
      navigator.geolocation.getCurrentPosition(receive, () => {
        if (!stopped && Date.now()-accepted >= MAX_FIX_AGE) setPaused(true);
      }, {enableHighAccuracy:true,timeout:9000,maximumAge:0});
    };
    function receive(pos:GeolocationPosition) {
      if (stopped || pos.timestamp <= (latest?.timestamp ?? accepted)) return;
      if (!shareFix(pos) || !navigator.onLine) {
        interrupted = true;
        latest = null;
        clearTimeout(timer);
        setPaused(true);
        return;
      }
      latest = pos;
      if (!sending) schedule(Math.max(0, 4000 - (Date.now() - lastPost)));
    }
    const check = window.setInterval(refresh, 20000);
    window.addEventListener('offline',offline);
    window.addEventListener('online',refresh);
    document.addEventListener('visibilitychange',refresh);
    cancelPush.current = () => {
      window.clearInterval(check);
      window.removeEventListener('offline',offline);
      window.removeEventListener('online',refresh);
      document.removeEventListener('visibilitychange',refresh);
      stopped = true;
      clearTimeout(timer);
      latest = null;
      controller?.abort();
    };
    watchIdRef.current = navigator.geolocation.watchPosition(
      receive,
      offline,
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
    );
  }

  async function startPractice() {
    if (share || busy || queue) return;
    setStarting(true);
    try { await ensureSession(true); }
    catch { showToast('Could not start practice. Check location access and try again.'); }
    finally { setStarting(false); }
  }

  // Publish a link only after the first position was accepted.
  async function ensureSession(practice = false) {
    if (share && practice !== share.drill) throw new Error('End practice before sharing.');
    setArrivalPrompt(false);
    if (share && share.expiresAt <= Date.now()) {
      finishSharing();
      throw new Error('Your previous link expired. Start sharing again.');
    }
    if (navigator.onLine === false) throw Error('Offline. Reconnect or message without location.');
    if (share && !paused && updated && Date.now()-updated.getTime()<MAX_FIX_AGE) return share;
    if (share) stopWatching();
    const fix = await getGpsOnce();
    if (!mounted.current) throw new Error('Session closed.');
    const consent = !practice && !!destination && notifyArrival;
    const session: Share = share ?? {
      ...await api.startShare({
        destination: destination ?? null, drill: practice, notifyOnArrival: consent,
        contactIds: practice ? [] : eligible.map(c => c.id)
      }),
      startedAt: Date.now(), recipients:practice ? [] : eligible
    };
    try {
      if (!mounted.current || !!session.drill !== practice) throw new Error();
      if (practice) { setDelivery({}); setQueue(null); }
      if (session.recipients.some(c => !session.receipts?.some(r =>
          r.contactId === String(c.id) && /^[a-f0-9]{48}$/.test(r.code)))) throw Error();
      if (Date.now()-fix.timestamp >= MAX_SHARE_CAPTURE_AGE || !navigator.onLine) throw Error();
      const result = await api.updateShareLocation(session.token, fix);
      if (result.status === 'stop_unconfirmed') {
        stopWatching();
        if (share) setStopFailed(true);
        throw new Error();
      }
      if (result.active === false || !mounted.current) {
        finishSharing();
        throw new Error();
      }
      if (Date.now()-fix.timestamp >= MAX_FIX_AGE) throw Error();
    } catch {
      if (!share) {
        try { await api.stopShare(session.token); }
        catch {
          if (mounted.current) { setShare(session); setStopFailed(true); }
        }
      }
      if (share) setPaused(true);
      throw new Error('Could not update your location. Try again or message without location.');
    }
    setShare(session);
    setPaused(false);
    setUpdated(new Date(fix.timestamp));
    startWatching(session, fix.timestamp);
    return session;
  }

  const contactUrl = (session:Share, c:TrustedContact) => {
    const code = session.receipts?.find(r=>r.contactId === String(c.id))?.code;
    return code ? session.trackingUrl + '#' + code : '';
  };

  // Only an explicit acknowledgement of the recipient-specific link counts.
  // Poll while the SOS screen is visible, including on return from WhatsApp.
  useEffect(()=>{
    setReceiptsFailed(false);
    if (!share?.receipts?.length || !visible || drill || stopping || stopFailed) return;
    const controller = new AbortController();
    let pending = false;
    const check = async () => {
      if (pending || document.hidden || !navigator.onLine) return;
      pending = true;
      try {
        const ids = await api.shareReceipts(share.token,controller.signal);
        if (controller.signal.aborted) return;
        setReceiptsFailed(false);
        for (const contact of share.recipients) {
          if (ids.includes(String(contact.id))) mark(contact,'acknowledged');
        }
      } catch { if (!controller.signal.aborted) setReceiptsFailed(true); }
      finally { pending = false; }
    };
    void check();
    const timer = setInterval(check,10000);
    document.addEventListener('visibilitychange',check);
    return () => {
      clearInterval(timer);
      controller.abort();
      document.removeEventListener('visibilitychange',check);
    };
  },[share, visible, drill, stopping, stopFailed]);

  useEffect(()=>{
    if (queue) queuePanel.current?.scrollIntoView({block:'center',behavior:'instant'});
  },[queue]);

  async function prepareMessages(list:TrustedContact[], emergency=false, withoutLocation=false) {
    if (busy || !ready || !list.length || preparing.current) return;
    if (!withoutLocation && share && list.some(c => !share.recipients.some(r=>contactKey(r)===contactKey(c)))) {
      showToast('Contacts changed. Stop the current link and start sharing again.');
      return;
    }
    preparing.current = true;
    setQueue(null);
    setStarting(true);
    const pending = list.filter(c=>!['sent','sms','pending','opened','acknowledged'].includes(statusFor(c)));
    for (const c of pending) mark(c,'preparing');
    try {
      if (!withoutLocation) await ensureSession();
      else {
        // This action needs no GPS, so WhatsApp can open in the current gesture.
        const win = pending.includes(list[0]) ? window.open('', '_blank') : null;
        if (win) {
          win.opener = null;
          win.location.href = buildWhatsAppUrl(list[0].phone, '', true);
          mark(list[0],'pending');
        }
      }
      setDelivery(previous => {
        const next = {...previous};
        for (const c of pending) if (next[contactKey(c)] === 'preparing') next[contactKey(c)] = 'idle';
        return next;
      });
      setQueue({list, emergency, withoutLocation});
    } catch (e) {
      for (const c of pending) mark(c,'failed');
      showToast(e instanceof Error && !(e instanceof TypeError) ? e.message : 'Could not connect. Try again or message without location.');
    } finally { preparing.current = false; setStarting(false); }
  }

  function shareWithContact(contact:TrustedContact) {
    if (!hasValidWaPhone(contact.phone)) return showToast('Check the phone number before sharing.');
    return prepareMessages([contact]);
  }

  function shareWithAll(emergency = false, withoutLocation = false) {
    const remaining = eligible.filter(c=>!['sent','pending','opened','sms','acknowledged'].includes(statusFor(c)));
    const recipients = emergency ? eligible : remaining;
    if (!recipients.length) {
      showToast(eligible.length ? 'Already prepared. Review each contact below before sending again.'
        : 'Add an active trusted contact with a valid phone number.');
      return;
    }
    return prepareMessages(recipients,emergency,withoutLocation);
  }

  // Packaged Android app only: send the SOS text to every reachable contact
  // directly from the SIM, no tap. A successful plugin callback means the
  // message was actually handed to the carrier, so we mark it 'sent' honestly.
  // If SMS fails, the user can choose a different channel explicitly.
  const sendingSms = useRef(false);
  async function alertAllBySms() {
    if (busy || sendingSms.current) return;
    const reachable = eligible.filter(c => !['sms','sent','acknowledged','pending'].includes(statusFor(c)));
    if (!reachable.length && eligible.length) {
      showToast('All contacts already have a message or a pending confirmation.');
      return;
    }
    if (reachable.length === 0) {
      showToast('None of your contacts have a valid mobile number yet. Edit a contact to add one.');
      return;
    }
    setQueue(null);
    sendingSms.current = true;
    setStarting(true);
    try {
      const s = await ensureSession();
      const body = buildSmsBody(s.trackingUrl);
      let sent = 0;
      let permissionDenied = false;
      for (const c of reachable) {
        if (!mounted.current) break;
        mark(c, 'preparing');
        try {
          await sendSmsDirect(smsNumber(c.phone), body);
          mark(c, 'sms');
          sent += 1;
        } catch (e: any) {
          mark(c, 'failed');
          if (/permission|denied/i.test(e?.message || '')) permissionDenied = true;
        }
      }
      if (sent > 0) {
        const skipped = reachable.length - sent;
        showToast(
          `🚨 SOS text sent automatically to ${sent} contact${sent > 1 ? 's' : ''}. Your live location is now sharing.` +
          (skipped > 0 ? ` (${skipped} unsent.)` : '')
        );
      } else {
        showToast(permissionDenied ? 'SMS permission denied. Choose WhatsApp or call 112.'
          : 'No SMS sent. Choose WhatsApp or call 112.');
      }
    } catch (e: any) {
      showToast(e.message || 'Could not start the SOS alert.');
    } finally {
      sendingSms.current = false;
      setStarting(false);
    }
  }

  function finishSharing() {
    stopWatching();
    setShare(null);
    setOtherShares(list=>list.filter(s=>s.token!==share?.token));
    setNotifyArrival(false);
    setQueue(null);
    setDelivery({});
    setPaused(false);
    setUpdated(null);
    setStopFailed(false);
    arrivalHintShownRef.current = false;
  }

  useEffect(() => {
    if (!share || !Number.isFinite(share.expiresAt)) return;
    const timer = window.setTimeout(() => {
      finishSharing();
      showToast('Your link expired. Live sharing has ended.');
    }, Math.max(0, share.expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [share]);

  useEffect(() => {
    if (!updated || !share || stopping || stopFailed) return;
    const expired = () => {
      if (Date.now()-updated.getTime() >= MAX_FIX_AGE) setPaused(true);
    };
    const timer = window.setTimeout(expired, Math.max(1, updated.getTime()+MAX_FIX_AGE-Date.now()+1));
    document.addEventListener('visibilitychange',expired);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange',expired); };
  },[updated,share,stopping,stopFailed]);

  async function handleStopSharing() {
    if (!share || stopping) return;
    // Stop transmitting locally on the first tap, even if the network is down.
    stopWatching();
    setQueue(null);
    setStopping(true);
    try {
      await api.stopShare(share.token);
      finishSharing();
      showToast(drill ? 'Practice ended.' : 'You stopped sharing your live location.');
    } catch {
      setStopFailed(true);
    } finally {
      setStopping(false);
    }
  }

  async function handleDelete(contact: TrustedContact) {
    if (window.confirm(`Remove ${contact.name} from your trusted contacts?`)) {
      try {
        await api.deleteContact(contact.id);
      } catch {
        showToast('Could not remove this contact. Please try again.');
        return;
      }
      onRefreshContacts();
      showToast(`${contact.name} removed.`);
    }
  }

  const atLimit = contacts.length >= MAX_CONTACTS;

  // Emergency Support facilities: police + hospitals only, nearest first.
  const support = facilities
    .filter((f) => isPolice(f) || isHospital(f))
    .sort((a, b) => (a.distance_km || 0) - (b.distance_km || 0));
  const mapsLink = (f: Facility) =>
    `https://www.google.com/maps/search/?api=1&query=${f.lat},${f.lng}`;

  const busy = starting || stopping || stopFailed || drill;
  const ready = contactStatus === 'ready';
  // Multiple contact records may point at one phone. Keep the user's priority order.
  const eligible = contacts.filter(c => c.is_active !== false && hasValidWaPhone(c.phone))
    .filter((c, index, list) => list.findIndex(item => waPhone(item.phone) === waPhone(c.phone)) === index);
  return <>
    {modalOpen && <SOSDistressModal contacts={eligible} contactsReady={ready}
      onShare={handleEmergency} onClose={onCloseModal}
      onContacts={() => { onCloseModal(); onNavigate('contacts'); }} busy={busy} />}
    {share && (
      <div className={'sharing-strip sticky top-[57px] lg:top-[81px] z-40 flex items-center justify-between gap-2 border-b px-3 py-2 sm:px-6 ' +
        (stopFailed && !stopping ? 'border-amber-200 bg-amber-50' : 'border-emerald-200 bg-emerald-50')}>
        <div role={stopFailed && !stopping ? 'alert' : 'status'} className="min-w-0 text-xs text-slate-800">
          <p className="font-bold">{stopping ? 'Confirming stop…' : stopFailed ? 'Stop unconfirmed. The link may still work.'
            : drill ? (paused ? 'Practice paused' : 'Practice only · No messages')
            : paused ? 'Location updates paused' : 'Live location sharing is on'}</p>
          {(stopping || stopFailed) && <p>This device has stopped sending your location.</p>}
          {updated && !stopping && !stopFailed && <p>Last update {updated.toLocaleTimeString()}</p>}
          {!visible && <button type="button" onClick={() => onNavigate('sos')} className="font-semibold underline">View SOS</button>}
        </div>
        {paused && !stopFailed && !stopping && <button type="button" disabled={starting}
          className="min-h-11 shrink-0 px-2 text-xs font-bold text-brand-800 underline"
          onClick={async()=>{
            setStarting(true);
            try { await ensureSession(drill); }
            catch { showToast('Updates paused. Check GPS and your connection.'); }
            finally { setStarting(false); }
          }}>Retry GPS</button>}
        <button type="button" disabled={stopping || starting} onClick={handleStopSharing}
          className="min-h-11 shrink-0 rounded-xl bg-red-600 px-3 text-xs font-bold text-white disabled:opacity-60">
          {stopping ? 'Stopping…' : stopFailed ? 'Retry stop' : drill ? 'End practice' : 'Stop Sharing'}
        </button>
      </div>
    )}
    {share && checkIn.due && !stopping && !stopFailed && (
      <div role="alert" className="flex flex-wrap items-center gap-3 border-b bg-amber-50 px-4 py-2 text-sm text-amber-900">
        <strong className="flex-1">Are you OK?</strong>
        <button type="button" onClick={checkIn.acknowledge} className="min-h-11 rounded-xl bg-emerald-700 px-4 font-semibold text-white">I’m OK</button>
        {!drill && <button type="button" onClick={onOpenSosModal} className="min-h-11 rounded-xl bg-red-700 px-4 font-semibold text-white">Open SOS</button>}
      </div>
    )}
    {arrivalPrompt && (
      <section aria-label="Arrival message" className="flex flex-wrap items-center gap-2 border-b bg-brand-50 p-3 text-sm text-slate-800">
        <p role="status" className="w-full">Sharing stopped. Choose who to tell you arrived, then press Send in WhatsApp.</p>
        {eligible.map(contact => (
          <a key={contact.id} href={'https://wa.me/' + waPhone(contact.phone) + '?text=' + encodeURIComponent('I arrived safely. Thank you for checking in.')}
            target="_blank" rel="noopener noreferrer" className="rounded-xl bg-emerald-700 px-3 py-3 font-semibold text-white">
            Message {contact.name}
          </a>
        ))}
        <button type="button" onClick={() => setArrivalPrompt(false)} className="min-h-11 px-2 underline">Dismiss</button>
      </section>
    )}
    {visible && <div className="mx-auto w-full max-w-6xl p-4 sm:p-6">
      <section className="sos-hero mb-4 flex flex-col items-center gap-8 rounded-2xl bg-[radial-gradient(ellipse_at_center,#ffe5e5,transparent_70%)] pb-3 text-center">
        <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">SOS Emergency</h1>
        <button
          type="button"
          onClick={onOpenSosModal}
          aria-label="Trigger Emergency SOS"
          aria-describedby="sos-action-hint"
          className="flex h-40 w-40 flex-col items-center justify-center rounded-full border-4 border-white bg-gradient-to-b from-[#f72727] to-[#cc0909] text-white shadow-sos transition hover:brightness-95 active:scale-95 animate-sos-pulse"
        >
          <Siren size={36} aria-hidden="true" />
          <strong className="mt-1 text-3xl">SOS</strong>
          <span className="text-xs font-semibold">Tap for help</span>
        </button>
        <p id="sos-action-hint" className="max-w-sm px-2 text-sm leading-relaxed text-slate-600">
          Emergency actions open after a 5-second countdown. You choose who to call or message.
        </p>
      </section>

      {checkFailed && <p className="mb-3 text-sm text-amber-800" role="status">Couldn’t check for earlier links. <button className="underline" onClick={recheck}>Check again</button></p>}
      {otherShares.filter(s=>s.token!==share?.token && s.expiresAt>Date.now()).map(s=>
        <div key={s.token} className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 p-3 text-sm text-slate-800">
          <p>Another {s.drill ? 'practice session' : 'tracking link'} started at {new Date(s.createdAt).toLocaleTimeString()}. It can still show the last location.</p>
          <button disabled={revoking} type="button" className="min-h-11 font-bold text-red-700 underline"
            onClick={()=>revoke(s.token)}>Stop earlier link</button>
        </div>)}
      <section aria-label="Journey options" className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-[12rem] flex-1">
            <h2 className="font-bold text-slate-950">Journey check-ins</h2>
            <label className="mt-2 flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={reminders} onChange={e => setReminders(e.target.checked)} />
              Remind me every 10 minutes while sharing
            </label>
            {destination && !share && <label className="mt-2 flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={notifyArrival} onChange={e => setNotifyArrival(e.target.checked)} />
              Offer a WhatsApp message when I arrive at {destination.name}
            </label>}
          </div>
          {!share && <button type="button" onClick={startPractice} disabled={busy || !!queue}
            className="min-h-11 rounded-xl border border-emerald-600 bg-brand-50 px-4 font-bold text-brand-800 disabled:opacity-50">Start practice</button>}
        </div>
        <p className="mt-2 text-xs text-slate-600">{share && !drill ? 'Check-ins are private. Missing one sends no alert.' :
          'Practice uses your real GPS and saves a temporary session on SafeHer. Nobody receives a message or tracking link.'}</p>
      </section>

      {queue && (share || queue.withoutLocation) && (
        <div ref={queuePanel} className="mb-5 scroll-mt-28 rounded-2xl border border-emerald-200 bg-white p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-brand-900">{queue.emergency ? 'Emergency messages' : 'Share live location'}</h2>
            <button type="button" className="min-h-11 font-semibold text-brand-800" onClick={()=>setQueue(null)}>Close list</button>
          </div>
          <p className="text-xs text-slate-700">
            WhatsApp needs one send per chat. Open each contact, press Send, then return here.
            {queue.withoutLocation ? ' No location included.' : ' Ask each person to confirm receipt on their link.'}
          </p>
          {queue.list.map(c=>{
            const valid = ready && eligible.some(other=>contactKey(other)===contactKey(c));
            const link = queue.withoutLocation ? '' : share ? contactUrl(share,c) : '';
            const state = statusFor(c);
            const done = !queue.emergency && queue.list.length > 1 && ['sent','sms','acknowledged'].includes(state);
            return <div key={contactKey(c)} className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
              <div className="min-w-0 flex-1 basis-32"><strong>{c.name}</strong>
                {valid ? <DeliveryStatus state={state} name={c.name} /> : <p>Contact changed. Start again.</p>}
              </div>
              {valid && !done && !busy && (queue.withoutLocation || (!paused && link)) && <>
                <a className="inline-flex min-h-11 items-center rounded-xl bg-brand-700 px-3 text-xs font-bold text-white"
                  href={buildWhatsAppUrl(c.phone,link,queue.emergency)} target="_blank" rel="noopener noreferrer"
                  onClick={e=>{
                    if (!queue.withoutLocation && (!navigator.onLine || !updated || Date.now()-updated.getTime()>=MAX_FIX_AGE)) {
                      e.preventDefault(); setPaused(true); return;
                    }
                    if (state !== 'acknowledged') mark(c,'pending');
                  }}>
                  {['pending','opened','sent','acknowledged'].includes(state) ? 'Reopen' : 'Open'} WhatsApp for {c.name}
                </a>
                {link && <button type="button" className="min-h-11 px-2 text-xs font-semibold text-brand-800 underline"
                  onClick={async()=>{
                    try { await navigator.clipboard.writeText(link); showToast('Link copied. Send it only to ' + c.name + '.'); }
                    catch { showToast('Clipboard access denied. Use the WhatsApp link.'); }
                  }}>Copy link</button>}
                {state==='pending' && <button type="button" onClick={()=>mark(c,'opened')}
                  className="min-h-11 px-2 text-xs font-semibold text-brand-800 underline">WhatsApp opened</button>}
                {['pending','opened'].includes(state) && <button type="button" onClick={()=>mark(c,'unsent')}
                  className="min-h-11 px-2 text-xs font-semibold text-red-700 underline">Couldn’t send</button>}
                {['pending','opened'].includes(state) && <button type="button" onClick={()=>mark(c,'sent')}
                  className="min-h-11 rounded-xl border px-3 text-xs font-semibold text-brand-800">I sent it to {c.name}</button>}
              </>}
            </div>;
          })}
        </div>
      )}
      {receiptsFailed && <p role="status" className="mb-3 text-sm text-amber-800">Receipt check unavailable. Retrying automatically.</p>}

      {/* Two boxes side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6 items-start">
        {/* ============ BOX A: Trusted Contacts ============ */}
        <section className="min-w-0 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-base font-bold text-slate-950 flex items-center gap-2">
              <UsersRound size={20} aria-hidden="true" className="text-brand-700" />
              Trusted Contacts
            </h2>
            <span className="text-xs font-semibold text-slate-500">{contacts.length}/{MAX_CONTACTS}</span>
          </div>
          <p className="text-xs text-slate-500 mb-4">Prepare a live link for each active trusted contact. You control who receives it.</p>

          {/* Add + Share with all */}
          <div className="grid grid-cols-2 gap-2 mb-4">
            <button
              type="button"
              onClick={onOpenAddContactModal}
              disabled={!ready || atLimit}
              className="min-h-11 py-2 px-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold transition"
              title={atLimit ? `Limit of ${MAX_CONTACTS} contacts reached` : 'Add a trusted contact'}
            >
              + Add Contact
            </button>
            <button
              type="button"
              onClick={() => shareWithAll(false)}
              aria-describedby="share-all-help"
              disabled={!ready || !eligible.length || busy}
              className="min-h-11 py-2 px-1 rounded-xl border border-emerald-600 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 text-xs sm:text-sm font-semibold transition flex items-center justify-center gap-1.5"
            >
              <Share2 size={15} aria-hidden="true" /> {starting ? 'Preparing…' : 'Share with All'}
            </button>
          </div>

          <p id="share-all-help" className="mb-3 text-xs text-slate-600">
            Share with All prepares a private link for each contact. Open each WhatsApp chat and tap Send.
          </p>

          {atLimit && (
            <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">
              You've reached the maximum of {MAX_CONTACTS} trusted contacts. Remove one to add another.
            </p>
          )}

          {contactStatus === 'error' ? (
            <p role="alert">Couldn’t load trusted contacts. <button type="button" className="underline" onClick={onRefreshContacts}>Retry</button></p>
          ) : !ready ? <p role="status">Loading contacts…</p> : contacts.length === 0 ? (
            <div className="text-sm text-slate-600 bg-slate-50 rounded-xl p-3 text-center">
              Add someone you trust to get started.
            </div>
          ) : (
            <div className="space-y-3">
              {contacts.map((c) => (
                <div key={c.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-sm shrink-0 border border-emerald-200">
                        {c.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                          <span className="truncate">{c.name}</span>
                        </div>
                        <div className="text-xs text-slate-500 font-mono truncate">{c.phone}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <a href={`tel:${c.phone}`} title="Call" className="p-2 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition">
                        <svg className="w-4 h-4 fill-current" viewBox="0 0 20 20"><path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z"></path></svg>
                      </a>
                      <button onClick={() => setEditing(c)} title="Edit" className="p-2 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 transition">
                        <svg className="w-4 h-4 fill-none stroke-current" strokeWidth="2" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                      </button>
                      <button onClick={() => handleDelete(c)} title="Delete" className="p-2 rounded-lg text-slate-400 hover:text-red-600 transition">
                        <svg className="w-4 h-4 fill-none stroke-current" strokeWidth="2" viewBox="0 0 24 24"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                      </button>
                    </div>
                  </div>
                  <DeliveryStatus name={c.name} state={statusFor(c)} />
                  <button
                    type="button"
                    onClick={() => shareWithContact(c)}
                    disabled={!ready || busy || c.is_active === false}
                    className="mt-3 w-full py-2.5 rounded-lg bg-brand-700 hover:bg-brand-800 disabled:opacity-60 text-white text-xs font-bold transition flex items-center justify-center gap-1.5"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M.057 24l1.687-6.163a11.867 11.867 0 01-1.587-5.945C.16 5.335 5.495 0 12.05 0a11.817 11.817 0 018.413 3.488 11.824 11.824 0 013.48 8.414c-.003 6.557-5.338 11.892-11.893 11.892a11.9 11.9 0 01-5.688-1.448L.057 24zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884a9.82 9.82 0 001.519 5.263l-.999 3.648 3.47-.903z"/></svg>
                    {['failed','unsent'].includes(statusFor(c)) ? 'Try again via WhatsApp' :
                      statusFor(c) === 'sent' ? 'Share Again via WhatsApp' : 'Share Location via WhatsApp'}
                  </button>

                  {/* Req #5: confirm the message was actually sent before we ever
                      show this contact as "Shared". Opening WhatsApp is not proof. */}
                  {['pending','opened'].includes(statusFor(c)) && (
                    <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5">
                      <p className="text-[11px] text-amber-800 mb-2">
                        Did you press <b>Send</b> in WhatsApp for {c.name}?
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => mark(c, 'sent')}
                          className="flex-1 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition"
                        >
                          Yes, I sent it
                        </button>
                        <button
                          type="button"
                          onClick={() => mark(c, 'idle')}
                          className="flex-1 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold transition"
                        >
                          Not yet
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <p className="mt-3 text-xs text-slate-600 leading-relaxed">
            Only a person with the link can confirm receipt. WhatsApp delivery ticks are visible in WhatsApp.
          </p>
        </section>

        {/* ============ BOX B: Emergency Support ============ */}
        <section className="min-w-0 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6">
          <h2 className="text-base font-bold text-slate-950 flex items-center gap-2 mb-1">
            <PhoneCall size={20} aria-hidden="true" className="text-brand-700" />
            Emergency Support
          </h2>
          <p className="flex items-center gap-1 text-xs text-slate-600 mb-4"><MapPin size={15} className="shrink-0 text-red-600" aria-hidden="true" /> {currentAddress ? `Near ${currentAddress}.` : 'Location not set.'}</p>

          {/* National hotlines */}
          <div className="grid grid-cols-2 gap-2 mb-5">
            <a href="tel:112" className="p-3 rounded-xl border border-red-200 bg-red-50/60 hover:bg-red-50 transition text-center">
              <div className="text-xs font-semibold text-red-700">Police</div>
              <div className="font-bold text-slate-900">Dial 112</div>
            </a>
            <a href="tel:108" className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50 transition text-center">
              <div className="flex justify-center gap-1 text-xs font-semibold text-emerald-700"><Ambulance size={16} /> Ambulance</div>
              <div className="font-bold text-slate-900">Dial 108</div>
            </a>
          </div>

          {support.length === 0 ? (
            <p role="status" className="rounded-xl bg-slate-50 p-3 text-center text-sm text-slate-600">
              {facilitiesDegraded
                ? 'Nearby facility data is unavailable. You can still use the emergency numbers above.'
                : 'No nearby police stations or hospitals to show yet. Check your location on the map.'}
            </p>
          ) : (
            <div className="space-y-3 max-h-[28rem] overflow-y-auto pr-1">
              {support.map((f) => (
                <div key={f.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${isPolice(f) ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                          {isPolice(f) ? 'Police' : 'Hospital'}
                        </span>
                        {typeof f.distance_km === 'number' && (
                          <span className="text-[11px] text-slate-500">{f.distance_km} km away</span>
                        )}
                      </div>
                      <div className="font-bold text-slate-900 text-sm mt-1 truncate">{f.name}</div>
                      <div className="text-xs text-slate-500 truncate">{f.address}</div>
                      {f.phone && <div className="text-xs text-slate-500 font-mono mt-0.5">{f.phone}</div>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mt-3">
                    {f.phone && (
                      <a
                        href={`tel:${f.phone}`}
                        className={`flex-1 py-2 rounded-lg text-white text-xs font-bold text-center transition ${isPolice(f) ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'}`}
                      >
                        {isPolice(f) ? '📞 Call Police' : '📞 Call Hospital'}
                      </a>
                    )}
                    <a
                      href={mapsLink(f)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-2 rounded-lg border border-emerald-600 text-emerald-800 hover:bg-emerald-50 text-xs font-bold text-center transition"
                    >
                      🗺 Open in Google Maps
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <EditContactModal
        contact={editing}
        onClose={() => setEditing(null)}
        onSuccess={() => { onRefreshContacts(); showToast('Contact updated.'); }}
      />
    </div>}
  </>;
};
