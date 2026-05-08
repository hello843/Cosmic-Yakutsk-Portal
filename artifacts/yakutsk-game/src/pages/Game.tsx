import { Canvas, useFrame } from "@react-three/fiber";
import { KeyboardControls, OrthographicCamera, useKeyboardControls, useTexture } from "@react-three/drei";
import { useState, useRef, useMemo, useCallback } from "react";
import * as THREE from "three";

enum Controls {
  left = 'left',
  right = 'right',
  jump = 'jump',
}

const keyMap = [
  { name: Controls.left, keys: ['ArrowLeft', 'KeyA'] },
  { name: Controls.right, keys: ['ArrowRight', 'KeyD'] },
  { name: Controls.jump, keys: ['Space', 'ArrowUp', 'KeyW'] },
];

// --- Types ---
type Rect = { x: number, y: number, w: number, h: number };

// --- Level Data ---
const WORLD_1_COLOR = "#0a0f1a";
const WORLD_2_COLOR = "#0a1a0f";
const WORLD_3_COLOR = "#000000";

const generatePlatforms = (world: number) => {
  const platforms: Rect[] = [];
  // Floor
  if (world === 1 || world === 2) {
    for (let i = 0; i < 50; i += 10) {
      if (Math.random() > 0.2 || i === 0 || i === 40) {
        platforms.push({ x: i, y: -4, w: Math.random() * 4 + 4, h: 2 });
      }
    }
  } else {
    // World 3 floating platforms
    for (let i = 0; i < 60; i += 5) {
      platforms.push({ x: i, y: (Math.random() - 0.5) * 10 - 2, w: Math.random() * 2 + 2, h: 0.5 });
    }
  }
  return platforms;
};

const levels = [
  {
    world: 1,
    bgColor: WORLD_1_COLOR,
    platforms: [
      { x: 0, y: -4, w: 10, h: 2 },
      { x: 12, y: -2, w: 4, h: 1 },
      { x: 18, y: -4, w: 8, h: 2 },
      { x: 28, y: 0, w: 4, h: 1 },
      { x: 34, y: -4, w: 10, h: 2 },
      { x: 46, y: -2, w: 4, h: 1 },
      { x: 52, y: -4, w: 12, h: 2 },
    ],
    enemies: [
      { x: 18, y: -2.5, minX: 16, maxX: 20, dir: 1, dead: false },
      { x: 36, y: -2.5, minX: 34, maxX: 38, dir: 1, dead: false },
      { x: 54, y: -2.5, minX: 52, maxX: 56, dir: 1, dead: false },
    ],
    stars: [
      { x: 12, y: 0, collected: false },
      { x: 28, y: 2, collected: false },
      { x: 46, y: 0, collected: false },
    ],
    goal: { x: 60, y: -2, w: 2, h: 4 },
  },
  {
    world: 2,
    bgColor: WORLD_2_COLOR,
    platforms: [
      { x: 0, y: -4, w: 8, h: 2 },
      { x: 10, y: -2, w: 3, h: 0.5 },
      { x: 15, y: 0, w: 3, h: 0.5 },
      { x: 20, y: -4, w: 10, h: 2 },
      { x: 32, y: 1, w: 4, h: 0.5 },
      { x: 38, y: -1, w: 4, h: 0.5 },
      { x: 44, y: -4, w: 15, h: 2 },
    ],
    enemies: [
      { x: 22, y: -2.5, minX: 20, maxX: 24, dir: 1, dead: false },
      { x: 46, y: -2.5, minX: 44, maxX: 50, dir: -1, dead: false },
    ],
    stars: [
      { x: 15, y: 2, collected: false },
      { x: 32, y: 3, collected: false },
      { x: 48, y: -1, collected: false },
    ],
    goal: { x: 55, y: -2, w: 2, h: 4 },
  },
  {
    world: 3,
    bgColor: WORLD_3_COLOR,
    platforms: [
      { x: 0, y: -4, w: 6, h: 1 },
      { x: 8, y: -2, w: 2, h: 1 },
      { x: 14, y: 1, w: 2, h: 1 },
      { x: 20, y: 4, w: 2, h: 1 },
      { x: 28, y: 2, w: 2, h: 1 },
      { x: 36, y: 5, w: 2, h: 1 },
      { x: 44, y: 2, w: 2, h: 1 },
      { x: 50, y: 0, w: 4, h: 1 },
      { x: 58, y: -2, w: 4, h: 1 },
    ],
    enemies: [],
    stars: [
      { x: 14, y: 3, collected: false },
      { x: 36, y: 7, collected: false },
      { x: 44, y: 4, collected: false },
    ],
    goal: { x: 65, y: 0, w: 4, h: 4 },
  }
];

const checkAABB = (r1: Rect, r2: Rect) => {
  return (
    r1.x - r1.w / 2 < r2.x + r2.w / 2 &&
    r1.x + r1.w / 2 > r2.x - r2.w / 2 &&
    r1.y - r1.h / 2 < r2.y + r2.h / 2 &&
    r1.y + r1.h / 2 > r2.y - r2.h / 2
  );
};

// Sprite sheet constants — 5 frames in a horizontal strip
const TOTAL_FRAMES = 5;
const FRAME_W = 1 / TOTAL_FRAMES;
// Frame indices
const IDLE_FRAMES = [0, 1];
const WALK_FRAMES = [2, 3];
const JUMP_FRAME = 4;

function Player({ 
  position, 
  level, 
  onDeath, 
  onNextWorld, 
  onStarCollect 
}: { 
  position: [number, number, number], 
  level: any, 
  onDeath: () => void, 
  onNextWorld: () => void,
  onStarCollect: () => void
}) {
  const groupRef = useRef<THREE.Group>(null);
  const spriteRef = useRef<THREE.Mesh>(null);
  const [, getState] = useKeyboardControls<Controls>();
  const velocity = useRef(new THREE.Vector3());
  const isOnGround = useRef(false);
  const jumpsLeft = useRef(level.world === 3 ? 2 : 1);
  const jumpWasPressed = useRef(false);
  const isDead = useRef(false);
  const coyoteTimer = useRef(0);
  const wasOnGround = useRef(false);
  const frameTimer = useRef(0);
  const currentFrame = useRef(0);
  const walkCycleIdx = useRef(0);
  const idleCycleIdx = useRef(0);
  const facingLeft = useRef(false);

  // Load the sprite sheet — this must be called unconditionally at the top level
  const spriteTexture = useTexture('/anthony_sprite.png');
  // Clone so we can mutate repeat/offset without affecting the original
  const texture = useMemo(() => {
    const t = spriteTexture.clone();
    t.needsUpdate = true;
    t.repeat.set(FRAME_W, 1);
    t.offset.set(0, 0);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    return t;
  }, [spriteTexture]);

  useFrame((state, delta) => {
    if (!groupRef.current || isDead.current) return;
    
    const controls = getState();
    const dt = Math.min(delta, 0.05);
    
    const speed = 10;
    const gravity = level.world === 3 ? -15 : -35;
    const jumpForce = level.world === 3 ? 10 : 16;
    
    // Horizontal movement
    if (controls.left) { velocity.current.x = -speed; facingLeft.current = true; }
    else if (controls.right) { velocity.current.x = speed; facingLeft.current = false; }
    else velocity.current.x = 0;

    // Coyote time: grace window to jump after walking off a ledge
    const COYOTE_DURATION = 0.12;
    if (wasOnGround.current && !isOnGround.current) {
      coyoteTimer.current = COYOTE_DURATION;
    }
    if (!isOnGround.current && coyoteTimer.current > 0) {
      coyoteTimer.current -= dt;
    }
    wasOnGround.current = isOnGround.current;

    const canJump = isOnGround.current || coyoteTimer.current > 0;

    // Jump — only trigger on the frame the key is first pressed
    if (controls.jump && !jumpWasPressed.current) {
      jumpWasPressed.current = true;
      if (canJump) {
        velocity.current.y = jumpForce;
        isOnGround.current = false;
        coyoteTimer.current = 0;
        jumpsLeft.current = (level.world === 3 ? 2 : 1) - 1;
      } else if (level.world === 3 && jumpsLeft.current > 0) {
        velocity.current.y = jumpForce;
        jumpsLeft.current--;
      }
    }
    if (!controls.jump) jumpWasPressed.current = false;

    // Variable gravity: fall faster than you rise for snappy Mario-feel arc
    const fallMultiplier = level.world === 3 ? 1.4 : 2.0;
    const effectiveGravity = velocity.current.y < 0 ? gravity * fallMultiplier : gravity;
    velocity.current.y += effectiveGravity * dt;

    // Predicted next position
    const nextX = groupRef.current.position.x + velocity.current.x * dt;
    const nextY = groupRef.current.position.y + velocity.current.y * dt;
    
    const nextPlayerRectX = { x: nextX, y: groupRef.current.position.y, w: 0.9, h: 0.9 };
    const nextPlayerRectY = { x: groupRef.current.position.x, y: nextY, w: 0.9, h: 0.9 };

    let collidedX = false;
    let collidedY = false;

    isOnGround.current = false;

    // Platform collisions
    for (const plat of level.platforms) {
      if (checkAABB(nextPlayerRectY, plat)) {
        if (velocity.current.y < 0) {
          groupRef.current.position.y = plat.y + plat.h / 2 + 0.5;
          isOnGround.current = true;
          jumpsLeft.current = level.world === 3 ? 2 : 1;
        } else if (velocity.current.y > 0) {
          groupRef.current.position.y = plat.y - plat.h / 2 - 0.5;
        }
        velocity.current.y = 0;
        collidedY = true;
      }
      if (checkAABB(nextPlayerRectX, plat)) {
        if (velocity.current.x > 0) {
          groupRef.current.position.x = plat.x - plat.w / 2 - 0.5;
        } else if (velocity.current.x < 0) {
          groupRef.current.position.x = plat.x + plat.w / 2 + 0.5;
        }
        velocity.current.x = 0;
        collidedX = true;
      }
    }

    if (!collidedX) groupRef.current.position.x += velocity.current.x * dt;
    if (!collidedY) groupRef.current.position.y += velocity.current.y * dt;

    const playerRect = { x: groupRef.current.position.x, y: groupRef.current.position.y, w: 0.9, h: 0.9 };

    // Enemy collisions
    for (let i = 0; i < level.enemies.length; i++) {
      const enemy = level.enemies[i];
      if (enemy.dead) continue;
      const enemyRect = { x: enemy.x, y: enemy.y, w: 0.9, h: 0.9 };
      if (checkAABB(playerRect, enemyRect)) {
        const stompingFromAbove = groupRef.current.position.y - 0.45 >= enemy.y && velocity.current.y <= 0;
        if (stompingFromAbove) {
          enemy.dead = true;
          velocity.current.y = jumpForce * 0.7;
        } else {
          isDead.current = true;
          onDeath();
          return;
        }
      }
    }

    // Star collisions
    for (let i = 0; i < level.stars.length; i++) {
      const star = level.stars[i];
      if (star.collected) continue;
      const starRect = { x: star.x, y: star.y, w: 1, h: 1 };
      if (checkAABB(playerRect, starRect)) {
        star.collected = true;
        onStarCollect();
      }
    }

    // Goal collision
    if (checkAABB(playerRect, level.goal)) {
      isDead.current = true;
      onNextWorld();
      return;
    }

    // Fall off screen
    if (groupRef.current.position.y < -20) {
      isDead.current = true;
      onDeath();
      return;
    }

    // --- Sprite animation ---
    frameTimer.current += dt;
    const FRAME_SPEED = isOnGround.current ? 0.13 : 0.2;
    if (frameTimer.current >= FRAME_SPEED) {
      frameTimer.current = 0;
      if (!isOnGround.current) {
        currentFrame.current = JUMP_FRAME;
      } else if (Math.abs(velocity.current.x) > 0.5) {
        walkCycleIdx.current = (walkCycleIdx.current + 1) % WALK_FRAMES.length;
        currentFrame.current = WALK_FRAMES[walkCycleIdx.current];
      } else {
        idleCycleIdx.current = (idleCycleIdx.current + 1) % IDLE_FRAMES.length;
        currentFrame.current = IDLE_FRAMES[idleCycleIdx.current];
      }
    }

    // Apply frame offset and direction flip
    texture.offset.x = currentFrame.current * FRAME_W;
    if (spriteRef.current) {
      spriteRef.current.scale.x = facingLeft.current ? -1 : 1;
    }

    // Camera follow
    state.camera.position.x = THREE.MathUtils.lerp(state.camera.position.x, groupRef.current.position.x, 0.1);
    state.camera.position.y = THREE.MathUtils.lerp(state.camera.position.y, groupRef.current.position.y, 0.08);
    state.camera.updateProjectionMatrix();
  });

  return (
    <group ref={groupRef} position={position}>
      {/* Invisible collision box */}
      <mesh visible={false}>
        <boxGeometry args={[0.9, 0.9, 0.9]} />
      </mesh>
      {/* Animated sprite plane */}
      <mesh ref={spriteRef} position={[0, 0.2, 0]}>
        <planeGeometry args={[1.6, 2.0]} />
        <meshBasicMaterial
          map={texture}
          transparent
          alphaTest={0.05}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

function Background({ world }: { world: number }) {
  const buildings = useMemo(() => {
    return Array.from({ length: 20 }).map((_, i) => ({
      x: (i - 5) * 15 + Math.random() * 5,
      y: Math.random() * 5,
      w: Math.random() * 4 + 4,
      h: Math.random() * 10 + 10,
    }));
  }, [world]);

  const snow = useMemo(() => {
    return Array.from({ length: 200 }).map(() => ({
      x: Math.random() * 100 - 10,
      y: Math.random() * 20 - 5,
      z: Math.random() * -5 - 2,
    }));
  }, [world]);

  const ref = useRef<THREE.Group>(null);

  useFrame((state, dt) => {
    if (world === 1 && ref.current) {
      ref.current.children.forEach((flake: any) => {
        flake.position.y -= dt * 2;
        if (flake.position.y < -10) flake.position.y = 10;
      });
    }
  });

  if (world === 1) {
    return (
      <group>
        <group position={[0, 0, -10]}>
          {buildings.map((b, i) => (
            <mesh key={i} position={[b.x, b.y - b.h/2, 0]}>
              <boxGeometry args={[b.w, b.h, 1]} />
              <meshBasicMaterial color="#111" />
            </mesh>
          ))}
        </group>
        <group ref={ref}>
          {snow.map((s, i) => (
            <mesh key={i} position={[s.x, s.y, s.z]}>
              <boxGeometry args={[0.1, 0.1, 0.1]} />
              <meshBasicMaterial color="#fff" />
            </mesh>
          ))}
        </group>
      </group>
    );
  }

  if (world === 3) {
    return (
      <group position={[30, 5, -20]}>
        <mesh>
          <sphereGeometry args={[20, 32, 32]} />
          <meshBasicMaterial color="#000" />
        </mesh>
        <mesh>
          <torusGeometry args={[25, 2, 16, 100]} />
          <meshBasicMaterial color="#ff5500" wireframe />
        </mesh>
        <mesh rotation={[Math.PI/2, 0, 0]}>
          <torusGeometry args={[25, 2, 16, 100]} />
          <meshBasicMaterial color="#aa00ff" wireframe />
        </mesh>
      </group>
    );
  }

  return null; // World 2 background
}

function Enemies({ level }: { level: any }) {
  const groupRef = useRef<THREE.Group>(null);
  
  useFrame((state, dt) => {
    if (!groupRef.current) return;
    level.enemies.forEach((enemy: any, i: number) => {
      const child = groupRef.current!.children[i];
      if (!child) return;
      if (enemy.dead) {
        child.visible = false;
        return;
      }
      // Restore visibility and position in case this enemy was previously dead
      child.visible = true;
      enemy.x += enemy.dir * 2 * dt;
      if (enemy.x > enemy.maxX) enemy.dir = -1;
      if (enemy.x < enemy.minX) enemy.dir = 1;
      child.position.x = enemy.x;
      child.position.y = enemy.y;
    });
  });

  return (
    <group ref={groupRef}>
      {level.enemies.map((e: any, i: number) => (
        <mesh key={i} position={[e.x, e.y, 0]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color={level.world === 1 ? "#aa0000" : "#ffffff"} />
        </mesh>
      ))}
    </group>
  );
}

function Stars({ level }: { level: any }) {
  const groupRef = useRef<THREE.Group>(null);
  
  useFrame((state, dt) => {
    if (!groupRef.current) return;
    level.stars.forEach((star: any, i: number) => {
      const child = groupRef.current!.children[i];
      if (!child) return;
      if (star.collected) {
        child.visible = false;
        return;
      }
      child.visible = true;
      child.rotation.y += dt;
    });
  });

  return (
    <group ref={groupRef}>
      {level.stars.map((s: any, i: number) => (
        <group key={i} position={[s.x, s.y, 0]}>
          <mesh>
            <boxGeometry args={[0.5, 0.5, 0.1]} />
            <meshStandardMaterial color="#ff0000" emissive="#550000" />
          </mesh>
          <mesh rotation={[0, 0, Math.PI/4]}>
            <boxGeometry args={[0.5, 0.5, 0.1]} />
            <meshStandardMaterial color="#ff0000" emissive="#550000" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Level({ level, resetKey }: { level: any, resetKey: number }) {
  const platColor = level.world === 1 ? "#444" : level.world === 2 ? "#243" : "#555";
  const goalColor = level.world === 1 ? "#666" : level.world === 2 ? "#00ff00" : "#ffffff";
  
  const goalRef = useRef<THREE.Mesh>(null);
  
  useFrame((state, dt) => {
    if (goalRef.current && level.world > 1) {
      goalRef.current.rotation.y += dt;
      goalRef.current.rotation.x += dt * 0.5;
    }
  });

  return (
    <group>
      <Background world={level.world} />
      {level.platforms.map((p: Rect, i: number) => (
        <mesh key={`p-${i}`} position={[p.x, p.y, 0]}>
          <boxGeometry args={[p.w, p.h, 1]} />
          <meshStandardMaterial color={platColor} />
        </mesh>
      ))}
      <Enemies level={level} />
      <Stars level={level} />
      
      <mesh ref={goalRef} position={[level.goal.x, level.goal.y, 0]}>
        {level.world === 1 ? (
          <boxGeometry args={[level.goal.w, level.goal.h, 1]} />
        ) : (
          <sphereGeometry args={[2, 16, 16]} />
        )}
        <meshStandardMaterial 
          color={goalColor} 
          emissive={level.world > 1 ? goalColor : "#000"} 
          emissiveIntensity={level.world === 3 ? 2 : 0.5} 
          wireframe={level.world === 3}
        />
      </mesh>
    </group>
  );
}

const worldNames = ["YAKUTSK STREETS", "CLASSIFIED FACILITY", "INSIDE TON 618"];

export default function Game() {
  const [worldIndex, setWorldIndex] = useState(0);
  const [stars, setStars] = useState(0);
  const [flash, setFlash] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [fade, setFade] = useState(false);
  const [gameOver, setGameOver] = useState(false);

  // Safety clamp so levels[worldIndex] is never undefined
  const safeIndex = Math.min(worldIndex, levels.length - 1);
  const level = useMemo(() => {
    return JSON.parse(JSON.stringify(levels[safeIndex]));
  }, [safeIndex, resetKey]);

  const handleDeath = useCallback(() => {
    setFlash(true);
    setTimeout(() => setFlash(false), 300);
    setResetKey(k => k + 1);
  }, []);

  const handleNextWorld = useCallback(() => {
    setWorldIndex(w => {
      if (w < 2) {
        setFade(true);
        setTimeout(() => {
          setWorldIndex(prev => prev + 1);
          setResetKey(k => k + 1);
          setFade(false);
        }, 800);
        return w; // hold until timeout fires
      } else {
        setGameOver(true);
        return w;
      }
    });
  }, []);

  const handleStarCollect = useCallback(() => {
    setStars(s => s + 1);
  }, []);

  // Always render KeyboardControls so hooks are stable — overlay gameOver on top
  return (
    <KeyboardControls map={keyMap}>
      {gameOver ? (
        <div className="absolute inset-0 bg-black flex flex-col items-center justify-center z-50">
          <h1 className="text-5xl font-bold text-white mb-6 text-center px-4">THE SINGULARITY HAS CONSUMED YOU</h1>
          <p className="text-2xl text-gray-400 font-mono mb-8">STARS COLLECTED: {stars}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-8 py-4 bg-red-600 text-white font-bold text-xl uppercase tracking-widest hover:bg-red-700"
          >
            RESTART PROTOCOL
          </button>
        </div>
      ) : (
        <>
          <div className="absolute inset-0 pointer-events-none z-10 p-6 flex justify-between items-start">
            <div className="text-red-500 font-mono font-bold text-2xl drop-shadow-md">
              <div className="text-white tracking-widest mb-2">{worldNames[safeIndex]}</div>
              STARS: {stars}
            </div>
            <div className="text-gray-400 font-mono text-sm text-right bg-black/70 p-4 border border-gray-700">
              WASD / ARROWS — MOVE<br />
              SPACE — JUMP<br />
              STOMP ENEMIES FROM ABOVE<br />
              {safeIndex === 2 && <span className="text-purple-400">DOUBLE JUMP UNLOCKED</span>}
            </div>
          </div>

          {flash && <div className="absolute inset-0 bg-red-600 z-20 pointer-events-none opacity-60" />}
          {fade && <div className="absolute inset-0 bg-black z-30 pointer-events-none opacity-100" />}

          <Canvas>
            <color attach="background" args={[level.bgColor]} />
            <ambientLight intensity={level.world === 3 ? 0.1 : 0.4} />
            <directionalLight position={[10, 20, 10]} intensity={1} color={level.world === 2 ? "#aaffaa" : "#ffffff"} />
            <OrthographicCamera makeDefault position={[0, 0, 15]} zoom={40} />

            <Player
              key={resetKey}
              position={[0, 0, 0]}
              level={level}
              onDeath={handleDeath}
              onNextWorld={handleNextWorld}
              onStarCollect={handleStarCollect}
            />
            <Level level={level} resetKey={resetKey} />
          </Canvas>
        </>
      )}
    </KeyboardControls>
  );
}
