// Candidate catalog only; no live access or license verification implied.
export const sourceCatalog=Object.freeze([
 ['usgs-3dep','geometry','https://www.usgs.gov/3d-elevation-program'],
 ['osm','geometry','https://www.openstreetmap.org/'],
 ['overture','geometry','https://overturemaps.org/'],
 ['earthdata','satellite','https://www.earthdata.nasa.gov/'],
 ['copernicus','satellite','https://dataspace.copernicus.eu/'],
 ['noaa','weather','https://www.noaa.gov/'],
 ['fema','hazard','https://www.fema.gov/flood-maps/national-flood-hazard-layer'],
 ['firms','thermal-context','https://firms.modaps.eosdis.nasa.gov/'],
 ['nist-fds','simulation','https://pages.nist.gov/fds-smv/'],
 ['physionet','research','https://physionet.org/'],
 ['zenodo','research','https://zenodo.org/'],
 ['opentopography','geometry','https://opentopography.org/'],
 ['openneuro','research','https://openneuro.org/'],
 ['openalex','literature','https://openalex.org/'],
 ...['bacnet','knx','matter','thread','modbus','bim-ifc','fire-panel','elevator','sprinkler','meter','dispatch','municipal-gis','permits','hvac','passive-rf','acoustic','vibration','fiber-das','magnetic','barometric','ultrasound','ambient-light','water-flow','android'].map(id=>[id,'partner-or-device',null])
].map(([id,kind,url])=>Object.freeze({id,kind,url,status:'CANDIDATE',live:false})));
export function qualifySource(source,review,now=Date.now()){
 const reasons=[];
 if(!sourceCatalog.some(s=>s.id===source?.id))reasons.push('UNKNOWN_SOURCE');
 if(review?.sourceId!==source?.id||review?.authorized!==true)reasons.push('AUTHORIZATION_UNVERIFIED');
 if(review?.licenseVerified!==true||!review?.licenseReference)reasons.push('LICENSE_UNVERIFIED');
 if(!Number.isFinite(review?.expiresAt)||review.expiresAt<=now)reasons.push('REVIEW_EXPIRED');
 if(review?.schemaVerified!==true)reasons.push('SCHEMA_UNVERIFIED');
 if(review?.noCost!==true)reasons.push('COST_UNVERIFIED');
 return {status:reasons.length?'BLOCKED':'ELIGIBLE_FOR_TEST_INGESTION',reasons,live:false,operationalReady:false};
}
