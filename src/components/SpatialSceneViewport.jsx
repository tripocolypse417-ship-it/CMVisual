import React, {useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

export default function SpatialSceneViewport({scene}) {
  const host=useRef(null);
  const [error,setError]=useState(false);
  useEffect(()=>{
    if(!host.current || !scene) return;
    const el=host.current;
    let renderer;
    try { renderer=new THREE.WebGLRenderer({antialias:true}); } catch {setError(true);return;}
    setError(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
    el.appendChild(renderer.domElement);
    const world=new THREE.Scene();
    world.background=new THREE.Color(0x101820);
    const camera=new THREE.PerspectiveCamera(50,1,0.01,10000);
    const points=scene.geometry.slice(0,100000);
    const origin=new THREE.Vector3(...(points[0]?.position||[0,0,0]));
    const positions=new Float32Array(points.flatMap(p=>p.position.map((v,i)=>v-origin.getComponent(i))));
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
    geometry.computeBoundingSphere();
    const material=new THREE.PointsMaterial({color:scene.simulation?0xeab308:0x38bdf8,size:5,sizeAttenuation:false});
    world.add(new THREE.Points(geometry,material));
    const center=geometry.boundingSphere?.center||new THREE.Vector3();
    const radius=Math.max(1,geometry.boundingSphere?.radius||1);
    camera.position.copy(center).add(new THREE.Vector3(radius,radius,radius*2));
    camera.far=Math.max(10000,radius*10);camera.updateProjectionMatrix();
    const controls=new OrbitControls(camera,renderer.domElement);
    controls.target.copy(center);controls.update();
    const draw=()=>renderer.render(world,camera);
    controls.addEventListener('change',draw);
    const resize=()=>{const w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();draw();};
    const observer=new ResizeObserver(resize);observer.observe(el);resize();
    return ()=>{observer.disconnect();controls.dispose();geometry.dispose();material.dispose();renderer.dispose();renderer.domElement.remove();};
  },[scene]);
  return <section aria-label="Research spatial scene"><p>{scene?.simulation?'SIMULATED':'UNVERIFIED SPATIAL EVIDENCE'} — not for operational decisions</p><div ref={host} style={{height:360,width:'100%',touchAction:'none'}}/>{error&&<p>3D graphics unavailable on this device.</p>}<p>{Math.min(scene?.geometry?.length||0,100000)} displayed points; {scene?.unavailable?.length||0} excluded. Frame: {scene?.frame||'unknown'}</p></section>;
}
