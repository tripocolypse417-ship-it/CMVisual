/**
 * Research-only operator state model. No transport, flight controller,
 * real aircraft endpoint, autopilot integration or command dispatch.
 * Simulated actions never enter the measured evidence stream.
 */
const valid = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(v);
const states = new Set(['IDLE','INSPECTING','HOLDING','RETURN_REQUESTED','ABORTED']);
const actions = new Set(['REQUEST_INSPECTION','HOLD','REQUEST_RETURN','ABORT']);
const fail = reason => ({ok:false,reason,liveDispatch:false,evidenceClass:'SIMULATED'});
export function proposeDfrOperatorAction({session,asset,action} = {}) {
  if (session?.mode !== 'SIMULATION' || asset?.mode !== 'SIMULATION') return fail('SIMULATION_ONLY');
  if (!valid(session.incidentId) || !valid(session.operatorId) ||
      session.incidentId !== asset.incidentId || !valid(asset.assetId) ||
      !Array.isArray(session.assetIds) || !session.assetIds.includes(asset.assetId))
    return fail('ASSET_SCOPE_REQUIRED');
  if (!['AERIAL','GROUND'].includes(asset.kind) || !states.has(asset.state) || !actions.has(action?.kind))
    return fail('UNSUPPORTED_INPUT');
  if (!valid(action.id) || action.operatorConfirmed !== true) return fail('OPERATOR_CONFIRMATION_REQUIRED');
  if (!Number.isInteger(asset.revision) || asset.revision < 0 ||
      action.expectedRevision !== asset.revision) return fail('STALE_STATE');
  if (asset.state === 'ABORTED') return fail('SESSION_ABORTED');
  if (action.kind === 'REQUEST_INSPECTION' &&
      (asset.linkStatus !== 'AVAILABLE' || asset.environmentStatus !== 'SIMULATED_TEST_SCENE' ||
       asset.readiness !== 'READY')) return fail('SIMULATED_READINESS_REQUIRED');
  const next = {REQUEST_INSPECTION:'INSPECTING',HOLD:'HOLDING',
    REQUEST_RETURN:'RETURN_REQUESTED',ABORT:'ABORTED'}[action.kind];
  return {ok:true,evidenceClass:'SIMULATED',liveDispatch:false,
    incidentId:session.incidentId,assetId:asset.assetId,operatorId:session.operatorId,
    actionId:action.id,previousState:asset.state,nextState:next,
    nextRevision:asset.revision+1,requiresIndependentHumanDecision:true};
}
/** Advisory triage: never declare a real scene clear or authorize entry. */
export function assessDfrReconnaissance({robotFeasibility,coverage,urgentHumanNeed} = {}) {
  const robotOption = robotFeasibility === 'AVAILABLE' ? 'CONSIDER_AUTHORIZED_ROBOT_RECON' :
    'ROBOT_FEASIBILITY_UNKNOWN_OR_UNAVAILABLE';
  return {robotOption,coverage:coverage==='COMPLETE_AS_REPORTED'?'REPORTED_ONLY':'INCOMPLETE_OR_UNKNOWN',
    escalation:urgentHumanNeed===true?'URGENT_INCIDENT_COMMAND_REVIEW':'INCIDENT_COMMAND_REVIEW',
    humanEntryAuthorization:false,sceneClearance:false,automaticDispatch:false};
}
