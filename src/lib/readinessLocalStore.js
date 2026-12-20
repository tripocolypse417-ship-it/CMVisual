import {sanitizeReadinessSnapshot,isReadinessSnapshotExpired} from './readinessPrivacy.js';
// Local-only diagnostic snapshot store. Never stores raw camera, audio or GPS coordinates.
const DB_NAME='waveradar-readiness-local', STORE='snapshots';
export function saveReadinessSnapshot(snapshot){
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined'){reject(new Error('indexeddb_unavailable'));return;}
  const request=indexedDB.open(DB_NAME,1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'capturedAt'});};
  request.onerror=()=>reject(request.error||new Error('database_open_failed'));
  request.onsuccess=()=>{
   const db=request.result;
   try{
    const tx=db.transaction(STORE,'readwrite');
    tx.objectStore(STORE).put(sanitizeReadinessSnapshot(snapshot));
    tx.oncomplete=()=>{db.close();resolve(true);};
    tx.onerror=()=>{db.close();reject(tx.error||new Error('snapshot_write_failed'));};
    tx.onabort=()=>{db.close();reject(tx.error||new Error('snapshot_write_aborted'));};
   }catch(e){db.close();reject(e);}
  };
 });
}
export function loadLatestReadinessSnapshot(){
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined'){reject(new Error('indexeddb_unavailable'));return;}
  const request=indexedDB.open(DB_NAME,1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'capturedAt'});};
  request.onerror=()=>reject(request.error||new Error('database_open_failed'));
  request.onsuccess=()=>{
   const db=request.result;
   const tx=db.transaction(STORE,'readonly');
   const cursor=tx.objectStore(STORE).openCursor(null,'prev');
   cursor.onsuccess=()=>{const row=cursor.result;if(!row){resolve(null);return;}if(isReadinessSnapshotExpired(row.value)){row.continue();return;}try{resolve(sanitizeReadinessSnapshot(row.value));}catch{resolve(null);}};
   cursor.onerror=()=>reject(cursor.error||new Error('snapshot_read_failed'));
   tx.oncomplete=()=>db.close();
   tx.onerror=()=>{db.close();reject(tx.error||new Error('snapshot_read_failed'));};
  };
 });
}

/** Explicit local diagnostic erasure; never touches incident evidence or remote records. */
export function clearReadinessSnapshots(){
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined'){reject(new Error('indexeddb_unavailable'));return;}
  const request=indexedDB.open(DB_NAME,1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'capturedAt'});};
  request.onerror=()=>reject(request.error||new Error('database_open_failed'));
  request.onsuccess=()=>{
   const db=request.result;
   try{
    const tx=db.transaction(STORE,'readwrite');
    tx.objectStore(STORE).clear();
    tx.oncomplete=()=>{db.close();resolve(true);};
    tx.onerror=()=>{db.close();reject(tx.error||new Error('snapshot_clear_failed'));};
    tx.onabort=()=>{db.close();reject(tx.error||new Error('snapshot_clear_aborted'));};
   }catch(e){db.close();reject(e);}
  };
 });
}
