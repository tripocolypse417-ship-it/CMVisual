// Metadata screening only. Does not verify rights, hashes or independent ground truth.
export function screenDataset(m) {
 const reasons=[];
 for(const key of ['id','version','source','license','attribution','referenceMethod','units','coordinateFrame']) if(typeof m?.[key]!=='string'||!m[key].trim()) reasons.push('MISSING_'+key);
 if(!/^[a-f0-9]{64}$/i.test(m?.sha256??'')) reasons.push('INVALID_SHA256');
 if(m?.rightsReviewed!==true) reasons.push('RIGHTS_REVIEW_REQUIRED');
 if(m?.authorizedScopeReviewed!==true) reasons.push('SCOPE_REVIEW_REQUIRED');
 if(m?.referenceIndependent!==true) reasons.push('REFERENCE_REVIEW_REQUIRED');
 return {status:reasons.length?'HOLD':'METADATA_SCREEN_PASSED',reasons,integrityVerified:false,physicalValidation:'NOT_ESTABLISHED'};
}
