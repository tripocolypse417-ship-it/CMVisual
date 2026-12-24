export class EvidenceKernel {
 #last=-Infinity; #sequence=0; #good=0;
 ingest(r){
 if(!r||!Number.isFinite(r.t)||r.t<=this.#last)throw new Error('INVALID_OR_DUPLICATE_TIME');
 if(r.operationalPromotion!==false||r.independentlyValidated!==false)throw new Error('UNSUPPORTED_PROMOTION');
 const valid=Array.isArray(r.position)&&r.position.length===3&&r.position.every(Number.isFinite);
 this.#good=valid?(r.t-this.#last<=100?Math.min(3,this.#good+1):1):0;
 this.#last=r.t;
 return {sequence:++this.#sequence,t:r.t,position:this.#good>=3?[...r.position]:null,state:this.#good>=3?'RESEARCH_ONLY':'WITHHELD',integrity:'UNVERIFIED',navigationEnabled:false,operationalPromotion:false};
 }
}
export class SharedGateway {
 #kernel=new EvidenceKernel();
 ingest(row){
 const e=this.#kernel.ingest(row);
 const position=()=>e.position===null?null:[...e.position];
 return {evidence:e,wis:{position:position(),state:e.state},guardian:{position:position(),navigationEnabled:false},lab:{sequence:e.sequence,integrity:e.integrity,requestEvidence:true}};
 }
}
