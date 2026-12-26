import React,{useState} from 'react';
import {saveReadinessSnapshot,loadLatestReadinessSnapshot,clearReadinessSnapshots} from '../lib/readinessLocalStore.js';
import {sanitizeReadinessSnapshot} from '../lib/readinessPrivacy.js';
const status=(name,state,detail)=>({name,state,detail});
async function checkCamera(){
 if(!navigator.mediaDevices?.getUserMedia)return status('Camera','unavailable','Camera API not exposed');
 let stream;
 try{stream=await navigator.mediaDevices.getUserMedia({video:true,audio:false});return status('Camera','available','Camera opened successfully; stream immediately stopped');}
 catch(e){return status('Camera','blocked',e?.name||'Permission or hardware failure');}
 finally{stream?.getTracks().forEach(track=>track.stop());}
}
function checkLocation(){
 if(!navigator.geolocation)return Promise.resolve(status('Location','unavailable','Location API not exposed'));
 return new Promise(resolve=>navigator.geolocation.getCurrentPosition(
  p=>resolve(status('Location','available',Number.isFinite(p.coords.accuracy)?'Fix received; reported accuracy '+Math.round(p.coords.accuracy)+' m (not spatial ground truth)':'Fix received')),
  e=>resolve(status('Location','blocked','Location error code '+e.code)),
  {enableHighAccuracy:true,timeout:10000,maximumAge:0}
 ));
}
function checkMotion(){
 if(!window.DeviceMotionEvent)return Promise.resolve(status('Motion','unavailable','Motion API not exposed'));
 return new Promise(async resolve=>{
  let finished=false;
  const finish=(state,detail)=>{if(finished)return;finished=true;window.removeEventListener('devicemotion',onMotion);clearTimeout(timer);resolve(status('Motion',state,detail));};
  const onMotion=e=>{if(e.accelerationIncludingGravity||e.rotationRate)finish('available','Motion sample arrived; this is not a distance measurement');};
  const timer=setTimeout(()=>finish('blocked','No motion sample arrived within 3 seconds'),3000);
  try{
   if(typeof window.DeviceMotionEvent.requestPermission==='function'){
    const granted=await window.DeviceMotionEvent.requestPermission();
    if(granted!=='granted'){finish('blocked','Motion permission denied');return;}
   }
   if(!finished)window.addEventListener('devicemotion',onMotion);
  }catch(e){finish('blocked',e?.name||'Motion permission error');}
 });
}
export default function OneClickReadiness(){
 const [result,setResult]=useState(null),[running,setRunning]=useState(false),[storageStatus,setStorageStatus]=useState('not checked');
 async function start(){
  if(running)return;
  setRunning(true);setResult(null);
  try{
   // Permission prompts are platform-controlled. No camera frames, coordinates or audio are retained.
   const checks=[status('Secure context',window.isSecureContext?'available':'blocked','Required for protected sensor APIs'),
    status('Offline storage API',window.indexedDB?'available':'unavailable','API presence only; durable writes not verified')];
   checks.push(await checkCamera());
   checks.push(await checkLocation());
   checks.push(await checkMotion());
   checks.push(status('Native spatial pose','not_verified','Requires verified native AR/pose bridge'));
   checks.push(status('Wireless/medical sensing','not_verified','No compatible live sensor integration verified'));
   checks.push(status('Independent physical validation','not_verified','Independent reference measurement required'));
   const snapshot={schema:'waveradar.readiness.v2',capturedAt:new Date().toISOString(),checks,operationallyReady:false,independentlyValidated:false,notes:'Local capability and permission checks only. No raw media or coordinates retained. No clinical diagnosis or victim lock.'};
   setResult(snapshot);
   try{await saveReadinessSnapshot(snapshot);setStorageStatus('Saved locally');}catch(e){setStorageStatus('Local save failed: '+(e?.message||'unknown'));}
  }catch(e){setResult({schema:'waveradar.readiness.v2',capturedAt:new Date().toISOString(),checks:[status('Check runner','blocked',e?.message||'Unknown error')],operationallyReady:false,independentlyValidated:false});}
  finally{setRunning(false);}
 }
 function exportSnapshot(){
  if(!result)return;
  let safe;
  try{safe=sanitizeReadinessSnapshot(result);}catch{setStorageStatus('Export blocked: invalid or expired diagnostic');return;}
  const url=URL.createObjectURL(new Blob([JSON.stringify(safe,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='waveradar-readiness.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <main style={{minHeight:'100vh',background:'#020617',color:'#e2e8f0',padding:20,fontFamily:'system-ui'}}>
  <div style={{maxWidth:560,margin:'auto'}}><h1>WaveRadar · One-Click Readiness</h1>
  <p>One tap checks camera, location and motion access. Android may ask for permissions. No photos, audio or precise coordinates are saved.</p>
  <button disabled={running} onClick={start} style={{background:'#0d9488',color:'white',padding:'16px 22px',border:0,borderRadius:12,fontSize:18,width:'100%',opacity:running?.6:1}}>{running?'Checking sensors…':'Start WaveRadar Check'}</button>
  <button onClick={async()=>{try{const latest=await loadLatestReadinessSnapshot();if(latest){setResult(latest);setStorageStatus('Loaded local record');}else setStorageStatus('No local record found');}catch(e){setStorageStatus('Local read failed: '+(e?.message||'unknown'));}}} style={{marginTop:12,padding:10,borderRadius:8}}>Review saved check</button>
  <button onClick={async()=>{if(!window.confirm('Delete all local WaveRadar diagnostic snapshots on this device? This cannot be undone.'))return;try{await clearReadinessSnapshots();setResult(null);setStorageStatus('Local diagnostics deleted');}catch(e){setStorageStatus('Deletion failed: '+(e?.message||'unknown'));}}} style={{marginTop:12,padding:10,borderRadius:8}}>Delete local diagnostics</button>
  {result&&<section aria-live="polite"><h2>Readiness: NOT VERIFIED</h2>{result.checks.map(c=><p key={c.name} style={{borderBottom:'1px solid #334155',paddingBottom:8}}>{c.state==='available'?'✓':'○'} {c.name} — {c.state}<small style={{display:'block',color:'#94a3b8'}}>{c.detail}</small></p>)}
  <p>Offline record: {storageStatus}</p>
  <button onClick={exportSnapshot} style={{padding:12,borderRadius:8}}>Export diagnostic snapshot</button>
  <p>Sensor access does not establish accuracy. Calibration, live fusion, independent physical ground truth and clinical validation remain separate requirements.</p></section>}</div></main>;
}
