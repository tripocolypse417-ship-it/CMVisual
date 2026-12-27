import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

function parseExplicitHeight(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim().toLowerCase();
  const match = text.match(/^([0-9]+(?:\.[0-9]+)?)/);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 500) return null;
  return /\b(ft|feet|foot)\b/.test(text) ? amount * 0.3048 : amount;
}

function getRings(feature) {
  const geometry = feature?.geometry;
  if (geometry?.type === 'Polygon') return geometry.coordinates?.slice(0, 1) || [];
  if (geometry?.type === 'MultiPolygon') return geometry.coordinates?.map(polygon => polygon[0]).filter(Boolean) || [];
  return [];
}

export default function LebanonBuilding3D({ buildings }) {
  const mountRef = useRef(null);
  const [status, setStatus] = useState('Preparing mapped footprints…');
  const features = Array.isArray(buildings?.features) ? buildings.features : [];

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;
    if (!features.length) {
      setStatus('No building footprints are loaded. Return to the map, zoom to building scale, and refresh.');
      return undefined;
    }

    let renderer;
    let animationFrame = 0;
    let resizeObserver;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06111b);
    scene.fog = new THREE.Fog(0x06111b, 500, 5000);

    const width = Math.max(1, mount.clientWidth);
    const height = Math.max(1, mount.clientHeight);
    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 10000);
    const rendererRef = { current: null };

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      mount.appendChild(renderer.domElement);
      rendererRef.current = renderer;
    } catch (error) {
      setStatus('3D rendering is unavailable on this device: ' + (error?.message || 'WebGL unavailable'));
      return undefined;
    }

    scene.add(new THREE.HemisphereLight(0xc6e5ff, 0x14202b, 1.4));
    const sunlight = new THREE.DirectionalLight(0xffffff, 1.1);
    sunlight.position.set(250, 400, 150);
    scene.add(sunlight);

    const allCoords = [];
    features.forEach(feature => getRings(feature).forEach(ring => ring.forEach(coord => {
      if (Array.isArray(coord) && Number.isFinite(coord[0]) && Number.isFinite(coord[1])) allCoords.push(coord);
    })));
    if (!allCoords.length) {
      setStatus('Loaded records do not contain supported polygon geometry.');
      return () => renderer.dispose();
    }

    const centerLon = allCoords.reduce((sum, point) => sum + point[0], 0) / allCoords.length;
    const centerLat = allCoords.reduce((sum, point) => sum + point[1], 0) / allCoords.length;
    const metersPerDegreeLon = 111320 * Math.cos(centerLat * Math.PI / 180);
    const metersPerDegreeLat = 110540;
    const project = coord => ({
      x: (coord[0] - centerLon) * metersPerDegreeLon,
      z: -(coord[1] - centerLat) * metersPerDegreeLat,
    });
    const projected = allCoords.map(project);
    const extent = Math.max(
      ...projected.map(point => Math.abs(point.x)),
      ...projected.map(point => Math.abs(point.z)),
      30
    );

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(extent * 2.8, extent * 2.8),
      new THREE.MeshStandardMaterial({ color: 0x0b1c29, roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.1;
    scene.add(ground);
    const grid = new THREE.GridHelper(extent * 2.8, Math.max(10, Math.min(80, Math.round(extent / 12))), 0x286078, 0x173345);
    grid.position.y = 0;
    scene.add(grid);

    let knownHeightCount = 0;
    let footprintOnlyCount = 0;
    const disposable = [];

    features.forEach(feature => {
      const props = feature.properties || {};
      const explicitHeight = parseExplicitHeight(props.height);
      const rings = getRings(feature);
      rings.forEach(ring => {
        if (!Array.isArray(ring) || ring.length < 4) return;
        const points = ring.map(project);
        const shape = new THREE.Shape();
        shape.moveTo(points[0].x, points[0].z);
        points.slice(1).forEach(point => shape.lineTo(point.x, point.z));
        shape.closePath();

        if (explicitHeight !== null) {
          const geometry = new THREE.ExtrudeGeometry(shape, { depth: explicitHeight, bevelEnabled: false, curveSegments: 1 });
          geometry.rotateX(-Math.PI / 2);
          const material = new THREE.MeshStandardMaterial({ color: 0x2c9d82, roughness: 0.78, metalness: 0.05 });
          const mesh = new THREE.Mesh(geometry, material);
          mesh.position.y = 0;
          scene.add(mesh);
          disposable.push(geometry, material);
          knownHeightCount += 1;
        } else {
          const linePoints = points.map(point => new THREE.Vector3(point.x, 0.25, -point.z));
          const geometry = new THREE.BufferGeometry().setFromPoints(linePoints);
          const material = new THREE.LineBasicMaterial({ color: 0xf2c66d, transparent: true, opacity: 0.95 });
          scene.add(new THREE.LineLoop(geometry, material));
          disposable.push(geometry, material);
          footprintOnlyCount += 1;
        }
      });
    });

    const target = new THREE.Vector3(0, Math.max(1, extent * 0.015), 0);
    let theta = 0.75;
    let phi = 0.72;
    let radius = Math.max(100, extent * 2.4);
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const updateCamera = () => {
      camera.position.set(
        target.x + radius * Math.sin(phi) * Math.sin(theta),
        target.y + radius * Math.cos(phi),
        target.z + radius * Math.sin(phi) * Math.cos(theta)
      );
      camera.lookAt(target);
    };
    updateCamera();

    const onPointerDown = event => {
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      renderer.domElement.setPointerCapture?.(event.pointerId);
    };
    const onPointerMove = event => {
      if (!dragging) return;
      theta -= (event.clientX - lastX) * 0.006;
      phi = Math.max(0.12, Math.min(1.48, phi + (event.clientY - lastY) * 0.005));
      lastX = event.clientX;
      lastY = event.clientY;
      updateCamera();
    };
    const onPointerUp = () => { dragging = false; };
    const onWheel = event => {
      radius = Math.max(25, Math.min(extent * 8 + 100, radius * (event.deltaY > 0 ? 1.1 : 0.9)));
      updateCamera();
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

    resizeObserver = new ResizeObserver(() => {
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(mount);

    const animate = () => {
      animationFrame = requestAnimationFrame(animate);
      renderer.render(scene, camera);
    };
    animate();
    setStatus('Rendered ' + features.length + ' mapped feature records. Explicit heights: ' + knownHeightCount + '; footprint-only / height unknown: ' + footprintOnlyCount + '.');

    return () => {
      cancelAnimationFrame(animationFrame);
      resizeObserver?.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      scene.traverse(object => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach(material => material.dispose());
        }
      });
      disposable.forEach(item => item.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, [features]);

  return (
    <div className="relative h-full min-h-[440px] w-full bg-slate-950">
      <div ref={mountRef} className="absolute inset-0 touch-none"/>
      <div className="pointer-events-none absolute bottom-3 left-3 max-w-[85%] rounded-lg border border-white/10 bg-slate-950/85 px-3 py-2 text-[10px] leading-relaxed text-slate-300">{status}</div>
      <div className="pointer-events-none absolute right-3 top-3 rounded-lg border border-amber-300/20 bg-slate-950/85 px-3 py-2 text-[10px] text-amber-200">Mapped footprints only · unknown heights are outlines</div>
    </div>
  );
}
