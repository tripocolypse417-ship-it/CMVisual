// Display roles are presentation subscriptions, not evidence or access grants.
const roles = ['overview','regional-map','incident-geometry','victim-tracks','search-coverage','medical-handoff','prediction','rescue-routes','structural','environment','helmet-feeds','drone-feeds','wireless-evidence','fusion-conflicts','resources','dispatch','mutual-aid','reasoning','verification','replay'];
export const WIS_DISPLAY_LAYOUT = Object.freeze([
  Object.freeze({id:'table',role:'incident-geometry',widthFt:10,depthFt:5}),
  ...roles.map((role,index)=>Object.freeze({id:'monitor-'+String(index+1).padStart(2,'0'),role}))
]);
export function projectDisplayState(snapshot, displayId) {
  const display = WIS_DISPLAY_LAYOUT.find(item=>item.id===displayId);
  if (!display) throw new RangeError('unknown display');
  if (!snapshot || !Number.isSafeInteger(snapshot.revision) || snapshot.revision<0 || typeof snapshot.incidentId!=='string' || !snapshot.incidentId.trim() || !['live','replay','training'].includes(snapshot.mode)) throw new TypeError('invalid snapshot');
  if (snapshot.selectedTargetId!==null && (typeof snapshot.selectedTargetId!=='string' || !snapshot.selectedTargetId.trim())) throw new TypeError('invalid target');
  return Object.freeze({displayId,role:display.role,incidentId:snapshot.incidentId,mode:snapshot.mode,revision:snapshot.revision,selectedTargetId:snapshot.selectedTargetId,evidenceStatus:'UNAVAILABLE'});
}
