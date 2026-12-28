import React from 'react';

// A missing chunk after a release must not unmount live sharing or navigation
// controls. Leave refreshing to the user, especially during an active trip.
export class ScreenBoundary extends React.Component<React.PropsWithChildren, {failed:boolean}> {
  state = {failed:false};
  static getDerivedStateFromError() { return {failed:true}; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <section role="alert" className="mx-auto max-w-sm p-6 text-slate-800">
      <h2 className="font-bold">This screen couldn’t load</h2>
      <p className="my-3">Check your connection. Stop any active sharing before reloading, as reloading stops updates and leaves the link active.</p>
      <a href="tel:112" className="mb-3 inline-flex min-h-11 items-center font-bold text-red-800 underline">Call 112 in India</a>
      <button type="button" className="primary-action" onClick={()=>window.location.reload()}>Reload SafeHer Route</button>
    </section>;
  }
}
