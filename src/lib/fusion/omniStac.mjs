import {qualifySource} from './omniSource.mjs';
// Discovery metadata only. Asset downloads require separate review.
export async function discoverStac({source,review,endpoint,bbox,datetime,fetcher=globalThis.fetch,signal}={}){
 if(qualifySource(source,review).status!=='ELIGIBLE_FOR_TEST_INGESTION')return {status:'BLOCKED',items:[]};
 if(!Array.isArray(bbox)||bbox.length!==4||!bbox.every(Number.isFinite)||bbox[0]<-180||bbox[2]>180||bbox[1]<-90||bbox[3]>90||bbox[0]>=bbox[2]||bbox[1]>=bbox[3]||typeof datetime!=='string'||!datetime)return {status:'INVALID_QUERY',items:[]};
 try{
 const url=new URL(endpoint);
 if(url.protocol!=='https:'||url.username||url.password||review.approvedEndpoint!==url.href)return {status:'BLOCKED',items:[]};
 const response=await fetcher(url.href,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({bbox,datetime,limit:25}),redirect:'error',signal});
 if(!response.ok)return {status:'UNAVAILABLE',items:[]};
 const data=await response.json();
 if(data?.type!=='FeatureCollection'||!Array.isArray(data.features))return {status:'INVALID_RESPONSE',items:[]};
 const items=data.features.slice(0,25).filter(f=>f?.type==='Feature'&&typeof f.id==='string').map(f=>({id:f.id,collection:typeof f.collection==='string'?f.collection:null,datetime:f.properties?.datetime??null,bbox:Array.isArray(f.bbox)?f.bbox:null,sourceId:source.id,evidenceClass:'SOURCE_METADATA',geometryVerified:false}));
 return {status:'DISCOVERED_METADATA',items,operationalReady:false};
 }catch{return {status:'UNAVAILABLE',items:[]};}
}
