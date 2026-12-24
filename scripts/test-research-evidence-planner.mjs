import assert from 'node:assert/strict';
import { recommendEvidence } from '../src/lib/fusion/researchEvidencePlanner.js';
const candidate=(id,direction,extra={})=>({id,direction,authorized:true,independenceEstablished:true,cost:1,...extra});
const cases=[
 {name:'missing dimension',basis:[[1,0,0],[0,1,0]],candidates:[candidate('redundant',[1,0,0]),candidate('novel',[0,0,1])],budget:1,expected:'novel'},
 {name:'authorization',basis:[],candidates:[candidate('blocked',[0,0,1],{authorized:false})],budget:1,expected:null},
 {name:'independence',basis:[],candidates:[candidate('blocked',[0,0,1],{independenceEstablished:false})],budget:1,expected:null},
 {name:'budget',basis:[],candidates:[candidate('expensive',[0,0,1])],budget:0,expected:null},
 {name:'full rank',basis:[[1,0,0],[0,1,0],[0,0,1]],candidates:[candidate('extra',[0,0,1])],budget:1,expected:null},
 {name:'cost efficiency',basis:[],candidates:[candidate('expensive',[0,0,1],{cost:2}),candidate('cheap',[1,0,0])],budget:2,expected:'cheap'}
];
const results=cases.map(({name,expected,...input})=>{const result=recommendEvidence(input);assert.equal(result.recommendation?.id??null,expected);assert.equal(result.action,'RECOMMEND_ONLY');return {name,passed:true}});
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,results},null,2));
