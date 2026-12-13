// Research only. Periodicity is not a physiological diagnosis.
export function analyzePeriodicity(samples,{minHz=0.1,maxHz=0.7}={}){
 const unavailable=reason=>({status:'UNAVAILABLE',reason,researchOnly:true});
 if(!Array.isArray(samples)||samples.length<120||!Number.isFinite(minHz)||!Number.isFinite(maxHz)||minHz<=0||maxHz<=minHz||samples.length>20000)return unavailable('invalid-input');
 if(samples.some(s=>!Number.isFinite(s?.t)||!Number.isFinite(s?.value)||s.authorized!==true))return unavailable('invalid-or-unauthorized-sample');
 const duration=samples.at(-1).t-samples[0].t;
 if(duration<30||duration>300)return unavailable('window-duration');
 const dt=duration/(samples.length-1);
 if(1/dt<4*maxHz||samples.slice(1).some((s,i)=>Math.abs(s.t-samples[i].t-dt)>dt*0.1))return unavailable('sampling-quality');
 const mean=samples.reduce((a,s)=>a+s.value,0)/samples.length;
 const y=samples.map((s,i)=>(s.value-mean)*(0.5-0.5*Math.cos(2*Math.PI*i/(samples.length-1))));
 const energy=y.reduce((a,v)=>a+v*v,0);
 if(!Number.isFinite(energy)||energy<=1e-12)return unavailable('no-variation');
 const bins=[];
 for(let k=Math.ceil(minHz*duration);k<=Math.floor(maxHz*duration);k++){
  if(bins.length>=2000)return unavailable('search-budget');
  const f=k/duration;let re=0,im=0;
  for(let i=0;i<y.length;i++){const p=2*Math.PI*f*(samples[i].t-samples[0].t);re+=y[i]*Math.cos(p);im+=y[i]*Math.sin(p);}
  bins.push({f,power:re*re+im*im});
 }
 bins.sort((a,b)=>b.power-a.power);
 const best=bins[0], rival=bins.find(b=>Math.abs(b.f-best.f)>2/duration);
 if(!best||!Number.isFinite(best.power)||best.power<=0||!rival||best.power<3*rival.power)return unavailable('ambiguous-periodicity');
 return {status:'CANDIDATE',frequencyHz:best.f,cyclesPerMinute:60*best.f,resolutionHz:1/duration,evidenceClass:'DERIVED',researchOnly:true,physiologicalAttribution:'UNVERIFIED',diagnosis:'UNAVAILABLE'};
}
export function physiologicalAvailability(){
 return {bloodPressure:'UNAVAILABLE',oxygenSaturation:'UNAVAILABLE',neurological:'UNAVAILABLE',temperature:'UNAVAILABLE',clinicalDiagnosis:'UNAVAILABLE'};
}
