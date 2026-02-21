import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { BLOCK_TYPES, BlockType, MOVE_SPEED, JUMP_FORCE, GRAVITY } from '../constants';
import { useKeyboard } from '../hooks/useKeyboard';

interface Block {
  pos: [number, number, number];
  type: BlockType;
}

export const Game: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeBlock, setActiveBlock] = useState<BlockType>('dirt');
  const [isLocked, setIsLocked] = useState(false);
  const actions = useKeyboard();

  // Refs for Three.js objects to avoid re-renders
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<PointerLockControls | null>(null);
  const blocksRef = useRef<Map<string, THREE.Mesh>>(new Map());
  const velocity = useRef(new THREE.Vector3());
  const direction = useRef(new THREE.Vector3());

  useEffect(() => {
    if (!containerRef.current) return;

    // Scene setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb); // Sky blue
    sceneRef.current = scene;

    // Camera setup
    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 2, 5);
    cameraRef.current = camera;

    // Renderer setup
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    containerRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(10, 20, 10);
    scene.add(directionalLight);

    // Controls
    const controls = new PointerLockControls(camera, renderer.domElement);
    controlsRef.current = controls;

    controls.addEventListener('lock', () => setIsLocked(true));
    controls.addEventListener('unlock', () => setIsLocked(false));

    // Initial Floor
    const floorGeometry = new THREE.PlaneGeometry(100, 100);
    const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x404040 });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.5;
    scene.add(floor);

    // Grid Helper
    const grid = new THREE.GridHelper(100, 100, 0x000000, 0x000000);
    grid.position.y = -0.49;
    scene.add(grid);

    // Animation Loop
    let lastTime = performance.now();
    const animate = () => {
      requestAnimationFrame(animate);

      if (controls.isLocked) {
        const time = performance.now();
        const delta = (time - lastTime) / 1000;

        velocity.current.x -= velocity.current.x * 10.0 * delta;
        velocity.current.z -= velocity.current.z * 10.0 * delta;
        velocity.current.y -= 9.8 * 0.02 * delta; // Gravity

        direction.current.z = Number(actions.moveForward) - Number(actions.moveBackward);
        direction.current.x = Number(actions.moveRight) - Number(actions.moveLeft);
        direction.current.normalize();

        if (actions.moveForward || actions.moveBackward) velocity.current.z -= direction.current.z * 40.0 * delta;
        if (actions.moveLeft || actions.moveRight) velocity.current.x -= direction.current.x * 40.0 * delta;

        // Jump logic
        if (actions.jump && camera.position.y === 2) {
          velocity.current.y = JUMP_FORCE;
        }

        controls.moveRight(-velocity.current.x * delta);
        controls.moveForward(-velocity.current.z * delta);

        camera.position.y += velocity.current.y;

        if (camera.position.y < 2) {
          velocity.current.y = 0;
          camera.position.y = 2;
        }

        lastTime = time;
      }

      renderer.render(scene, camera);
    };
    animate();

    // Handle Resize
    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      if (containerRef.current) {
        containerRef.current.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Handle Block Placement/Removal
  useEffect(() => {
    const handleMouseDown = (event: MouseEvent) => {
      if (!controlsRef.current?.isLocked) return;

      const raycaster = new THREE.Raycaster();
      const center = new THREE.Vector2(0, 0);
      raycaster.setFromCamera(center, cameraRef.current!);

      const intersects = raycaster.intersectObjects(sceneRef.current!.children);

      if (intersects.length > 0) {
        const intersect = intersects[0];
        
        if (event.button === 0) { // Left Click - Place
          const pos = intersect.point.add(intersect.face!.normal.multiplyScalar(0.5));
          const gridPos: [number, number, number] = [
            Math.round(pos.x),
            Math.round(pos.y),
            Math.round(pos.z)
          ];
          addBlock(gridPos, activeBlock);
        } else if (event.button === 2) { // Right Click - Remove
          if (intersect.object instanceof THREE.Mesh && intersect.object.name === 'block') {
            removeBlock(intersect.object);
          }
        }
      }
    };

    window.addEventListener('mousedown', handleMouseDown);
    return () => window.removeEventListener('mousedown', handleMouseDown);
  }, [activeBlock]);

  // Update active block from keyboard
  useEffect(() => {
    if (actions.dirt) setActiveBlock('dirt');
    if (actions.grass) setActiveBlock('grass');
    if (actions.stone) setActiveBlock('stone');
    if (actions.wood) setActiveBlock('wood');
    if (actions.glass) setActiveBlock('glass');
  }, [actions]);

  const addBlock = (pos: [number, number, number], type: BlockType) => {
    const key = pos.join(',');
    if (blocksRef.current.has(key)) return;

    const config = BLOCK_TYPES[type];
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshStandardMaterial({ 
      color: config.color,
      transparent: !!config.opacity,
      opacity: config.opacity ?? 1
    });
    
    const block = new THREE.Mesh(geometry, material);
    block.position.set(...pos);
    block.name = 'block';
    (block as any).gridKey = key;
    
    sceneRef.current?.add(block);
    blocksRef.current.set(key, block);
  };

  const removeBlock = (block: THREE.Mesh) => {
    const key = (block as any).gridKey;
    sceneRef.current?.remove(block);
    blocksRef.current.delete(key);
    block.geometry.dispose();
    (block.material as THREE.Material).dispose();
  };

  return (
    <div className="relative w-full h-screen overflow-hidden">
      <div ref={containerRef} className="w-full h-full" />
      
      {/* UI Overlay */}
      <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-6">
        <div className="flex justify-between items-start">
          <div className="bg-black/50 backdrop-blur-md p-4 rounded-xl border border-white/10 text-white">
            <h1 className="text-xl font-bold mb-1">BlockHaven Creative</h1>
            <p className="text-xs opacity-70">Build your world</p>
          </div>
          
          <div className="bg-black/50 backdrop-blur-md p-4 rounded-xl border border-white/10 text-white text-right">
            <p className="text-xs font-mono">POS: {cameraRef.current ? `${Math.round(cameraRef.current.position.x)}, ${Math.round(cameraRef.current.position.y)}, ${Math.round(cameraRef.current.position.z)}` : '0, 0, 0'}</p>
          </div>
        </div>

        {!isLocked && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-auto bg-black/40 backdrop-blur-sm">
            <button 
              onClick={() => controlsRef.current?.lock()}
              className="bg-white text-black px-8 py-4 rounded-full font-bold text-lg hover:scale-105 transition-transform shadow-2xl"
            >
              Click to Play
            </button>
          </div>
        )}

        <div className="flex flex-col items-center gap-4">
          <div className="bg-black/50 backdrop-blur-md p-2 rounded-2xl border border-white/10 flex gap-2 pointer-events-auto">
            {Object.entries(BLOCK_TYPES).map(([key, config]) => (
              <button
                key={key}
                onClick={() => setActiveBlock(key as BlockType)}
                className={`w-12 h-12 rounded-lg flex items-center justify-center transition-all ${activeBlock === key ? 'ring-2 ring-white scale-110' : 'opacity-50 hover:opacity-100'}`}
                style={{ backgroundColor: config.color }}
                title={config.label}
              >
                <span className="text-[10px] font-bold text-white drop-shadow-md uppercase">{config.label[0]}</span>
              </button>
            ))}
          </div>
          
          <div className="bg-black/50 backdrop-blur-md px-4 py-2 rounded-full border border-white/10 text-white text-[10px] uppercase tracking-widest opacity-70">
            WASD: Move | Space: Jump | Click: Place | Right-Click: Remove | 1-5: Select Block
          </div>
        </div>
      </div>

      {/* Crosshair */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
        <div className="w-4 h-4 border-2 border-white/50 rounded-full" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-1 bg-white rounded-full" />
      </div>
    </div>
  );
};
