import React from 'react';
import { isSmsAvailable } from '../services/nativeSms';

export function MessagingInfo() {
  return <p>
    {isSmsAvailable() && 'Choosing “Text all contacts now” sends SMS directly from this device. Carrier charges may apply. '}
    WhatsApp opens a draft. Press Send for each contact. Check the messaging app for delivery.
  </p>;
}

export function PrivacyInfo() {
  return (
    <div className="space-y-4 text-left text-sm leading-relaxed text-slate-600">
      <section>
        <h3 className="mb-1 font-bold text-slate-900">Your account</h3>
        <p>SafeHer uses your account details to sign you in and keeps your profile and trusted contact details on the server. Your browser stores your session and appearance settings. You can delete your account from Profile → Account security. Messages sent to contacts and operational logs are separate from your account.</p>
      </section>
      <section>
        <h3 className="mb-1 font-bold text-slate-900">Maps and search</h3>
        <p>Allow location access for nearby places or set a starting point manually. When a search area is available, SafeHer checks its local map index first. If this gives no timely match, Photon can receive the typed text and approximate area. OpenStreetMap and map providers process the areas you view. Geocoding and routing providers receive locations you select. A support score reflects mapped facilities and cannot guarantee safety. You can change location access in your browser or device settings.</p>
        <p className="mt-2">Saving a route stores both endpoints and your travel mode. You can manage saved places, recent searches and completed trips in My routes &amp; places. Search and trip history are optional. Turning either off clears the corresponding history.</p>
      </section>
      <section>
        <h3 className="mb-1 font-bold text-slate-900">Live location</h3>
        <p>Anyone with a tracking link can view shared locations. Links expire after two hours and can end sooner on arrival. Keep SafeHer open for updates. Before closing the app or signing out, tap Stop Sharing and wait for confirmation.</p>
      </section>
      <section>
        <h3 className="mb-1 font-bold text-slate-900">Emergency messages</h3>
        <MessagingInfo />
        <p className="mt-2">Activating SOS can save your location and the time of the event. Practice links are marked as practice. SafeHer cannot dispatch emergency services.</p>
      </section>
    </div>
  );
}
