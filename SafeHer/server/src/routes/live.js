import { Router } from 'express';
import { db } from '../supabase.js';
import { authenticate } from '../auth-middleware.js';

// Compatibility for older clients. Both APIs use the same expiring owner-bound
// records. Public recipients never see owner IDs, contact IDs, or movement history.
function legacyView(id, view) {
  return { id, user_name: view.ownerName, is_active: view.status === 'active',
    current_lat: view.current?.lat, current_lng: view.current?.lng,
    current_address: view.current?.address, battery_percent: view.current?.battery,
    destination_name: view.destination?.name, updated_at: view.updatedAt };
}

export function createLiveRouter(io) {
  const router = Router();
  const read = (id, res, code = 200) => {
    const view = db.getPublicShareView(id);
    if (view.status !== 'active') return res.status(view.status === 'ended' ? 410 : 404)
      .json({success:false,error:'Sharing link unavailable.'});
    res.status(code).json({success:true,session:legacyView(id,view)});
  };
  const unavailable = res => res.status(503).json({success:false,error:'Sharing change could not be confirmed.'});
  const update = async (req,res,id,created) => {
    const {current_lat:lat,current_lng:lng,current_address:address,battery_percent:battery} = req.body || {};
    const result = db.updateShareLocation(id,req.user.sub,{lat,lng,address,battery});
    if (!result.ok) {
      if (created) db.stopShareSession(id,req.user.sub);
      const code = {bad_fix:400,ended:410,forbidden:403}[result.status] || 404;
      return res.status(code).json({success:false,error:'Invalid location or unavailable session.'});
    }
    if (!await db.confirmShareWrite(result.session)) return unavailable(res);
    const view = db.getPublicShareView(id);
    if (view.status === 'active') {
      io?.to('session_' + id).emit('location_update',legacyView(id,view));
    }
    read(id,res,created ? 201 : 200);
  };
  router.get('/:id', (req,res) => read(req.params.id,res));
  router.post('/',authenticate,async (req,res) => {
    const session = db.createShareSession(req.user.sub,{ownerName:req.user.name});
    if (!await db.confirmShareWrite(session)) {
      db.stopShareSession(session.token,req.user.sub);
      return unavailable(res);
    }
    if (req.body?.current_lat != null || req.body?.current_lng != null)
      return update(req,res,session.token,true);
    read(session.token,res,201);
  });
  router.put('/:id',authenticate,(req,res) => update(req,res,req.params.id,false));
  router.delete('/:id',authenticate,async (req,res) => {
    const result = db.stopShareSession(req.params.id,req.user.sub);
    if (!result.ok) return res.status(result.status === 'forbidden' ? 403 : 404).json({success:false});
    if (!await db.confirmShareWrite(result.session)) return unavailable(res);
    io?.to('session_' + req.params.id).emit('sharing_stopped',{sessionId:req.params.id});
    res.json({success:true,confirmed:true});
  });
  return router;
}
