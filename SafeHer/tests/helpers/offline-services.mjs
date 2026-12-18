// Explicit CI-only preloader. Exercise Express and the routing logic locally
// without sending load-test traffic, location data or emails to third parties.
if (process.env.NODE_ENV === 'production') throw new Error('Test fixtures require a non-production server.');
Object.assign(process.env, {
  NODE_ENV: 'test', SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', SUPABASE_ANON_KEY: '',
  SMTP_HOST: '', GOOGLE_CLIENT_ID: '', OSRM_URL: 'https://routing.invalid',
  OVERPASS_URLS: 'https://facilities.invalid', PHOTON_URL: ''
});
globalThis.fetch = async input => {
  const url = new URL(input.url || input);
  if (url.hostname === 'ipwho.is') {
    return Response.json({ success:true, latitude:13.0848, longitude:80.214, city:'Chennai', country:'India' });
  }
  if (url.hostname === 'facilities.invalid') return Response.json({elements:[]});
  if (url.hostname === 'routing.invalid') {
    const coordinates = url.pathname.split('/').pop().split(';').map(pair=>pair.split(',').map(Number));
    const steps = coordinates.map((location, i) => ({
      name:'Test Street', distance:i ? 0 : 1100, maneuver:{type:i ? 'arrive' : 'depart', location}
    }));
    return Response.json({code:'Ok',routes:[{
      duration:240,distance:1100,geometry:{type:'LineString',coordinates},legs:[{steps}]
    }]});
  }
  throw new Error('External request blocked during local tests');
};
