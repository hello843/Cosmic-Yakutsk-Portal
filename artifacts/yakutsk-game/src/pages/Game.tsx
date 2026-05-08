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
type Rect = { x: number; y: number; w: number; h: number };
type Platform = Rect & {
  baseY?: number;
  baseX?: number;
  osc?: boolean;
  oscAmp?: number;
  oscPeriod?: number;
  oscPhase?: number;
  moveX?: boolean;
  moveSpeed?: number;
  minX?: number;
  maxX?: number;
};
type Enemy = { x: number; y: number; minX: number; maxX: number; dir: number; dead: boolean };
type Pendulum = { x: number; y: number; length: number; amp: number; period: number; phase: number; tipX: number; tipY: number };
type Star = { x: number; y: number; collected: boolean };
type LevelDef = {
  world: number;
  name: string;
  bgColor: string;
  platColor: string;
  goalColor: string;
  doubleJump?: boolean;
  gravityMult?: number;
  waterLevel?: number;
  platforms: Platform[];
  enemies: Enemy[];
  pendulums?: Pendulum[];
  stars: Star[];
  goal: Rect;
};

// --- Level Data: 8 AP Physics 1 Units ---
const LEVELS: LevelDef[] = [
  // Unit 1: Kinematics — moving platforms (constant velocity)
  {
    world: 1, name: "UNIT 1 — KINEMATICS", bgColor: "#080d1c", platColor: "#2255cc", goalColor: "#00aaff",
    platforms: [
      { x: 0, y: -4, w: 8, h: 1 },
      { x: 11, y: -2, w: 3, h: 0.5, baseX: 11, moveX: true, moveSpeed: 1.8, minX: 8, maxX: 16 },
      { x: 18, y: -4, w: 6, h: 1 },
      { x: 27, y: 1, w: 3, h: 0.5, baseX: 27, moveX: true, moveSpeed: 2.4, minX: 24, maxX: 32 },
      { x: 36, y: -4, w: 6, h: 1 },
      { x: 44, y: -1, w: 3, h: 0.5, baseX: 44, moveX: true, moveSpeed: 1.5, minX: 42, maxX: 50 },
      { x: 52, y: -4, w: 10, h: 1 },
    ],
    enemies: [
      { x: 20, y: -3.5, minX: 18, maxX: 24, dir: 1, dead: false },
      { x: 54, y: -3.5, minX: 52, maxX: 62, dir: -1, dead: false },
    ],
    stars: [
      { x: 12, y: 0, collected: false },
      { x: 28, y: 3, collected: false },
      { x: 46, y: 1, collected: false },
    ],
    goal: { x: 61, y: -2, w: 2, h: 4 },
  },
  // Unit 2: Forces & Newton's Laws — heavy gravity
  {
    world: 2, name: "UNIT 2 — FORCES & NEWTON'S LAWS", bgColor: "#1a0e00", platColor: "#cc5518", goalColor: "#ff8800",
    gravityMult: 1.6,
    platforms: [
      { x: 0, y: -4, w: 6, h: 1 },
      { x: 8, y: -1, w: 4, h: 0.5 },
      { x: 14, y: 2, w: 3, h: 0.5 },
      { x: 20, y: -4, w: 6, h: 1 },
      { x: 28, y: 0, w: 4, h: 0.5 },
      { x: 34, y: -4, w: 6, h: 1 },
      { x: 42, y: -2, w: 3, h: 0.5 },
      { x: 48, y: -4, w: 10, h: 1 },
    ],
    enemies: [
      { x: 22, y: -3.5, minX: 20, maxX: 26, dir: 1, dead: false },
      { x: 36, y: -3.5, minX: 34, maxX: 40, dir: -1, dead: false },
      { x: 50, y: -3.5, minX: 48, maxX: 58, dir: 1, dead: false },
    ],
    stars: [
      { x: 9, y: 1, collected: false },
      { x: 29, y: 2, collected: false },
      { x: 44, y: 0, collected: false },
    ],
    goal: { x: 58, y: -2, w: 2, h: 4 },
  },
  // Unit 3: Circular Motion & Gravitation — low gravity, orbital moving platforms
  {
    world: 3, name: "UNIT 3 — CIRCULAR MOTION", bgColor: "#08001a", platColor: "#7733cc", goalColor: "#cc00ff",
    gravityMult: 0.55, doubleJump: true,
    platforms: [
      { x: 0, y: -4, w: 6, h: 1 },
      { x: 8, y: -1, w: 2, h: 0.5, baseX: 8, moveX: true, moveSpeed: 2.5, minX: 5, maxX: 13 },
      { x: 17, y: 3, w: 2, h: 0.5 },
      { x: 23, y: -1, w: 2, h: 0.5, baseX: 23, moveX: true, moveSpeed: 3.2, minX: 20, maxX: 30 },
      { x: 34, y: 5, w: 2, h: 0.5 },
      { x: 40, y: 0, w: 2, h: 0.5, baseX: 40, moveX: true, moveSpeed: 4.0, minX: 37, maxX: 47 },
      { x: 52, y: -4, w: 8, h: 1 },
    ],
    enemies: [
      { x: 18, y: 3.5, minX: 15, maxX: 21, dir: 1, dead: false },
      { x: 54, y: -3.5, minX: 52, maxX: 60, dir: -1, dead: false },
    ],
    stars: [
      { x: 10, y: 1, collected: false },
      { x: 25, y: 1, collected: false },
      { x: 42, y: 2, collected: false },
    ],
    goal: { x: 60, y: -2, w: 2, h: 4 },
  },
  // Unit 4: Energy — spring-bounce platforms (fast oscillating)
  {
    world: 4, name: "UNIT 4 — ENERGY", bgColor: "#0a1500", platColor: "#33aa22", goalColor: "#aaff00",
    platforms: [
      { x: 0, y: -4, w: 6, h: 1 },
      { x: 8, y: -3.7, w: 2, h: 0.5, baseY: -3.7, osc: true, oscAmp: 0.4, oscPeriod: 0.45, oscPhase: 0 },
      { x: 12, y: -1, w: 4, h: 0.5 },
      { x: 18, y: 2, w: 3, h: 0.5 },
      { x: 24, y: -4, w: 4, h: 1 },
      { x: 30, y: -3.7, w: 2, h: 0.5, baseY: -3.7, osc: true, oscAmp: 0.4, oscPeriod: 0.4, oscPhase: 1.2 },
      { x: 35, y: 0, w: 3, h: 0.5 },
      { x: 41, y: -4, w: 6, h: 1 },
      { x: 49, y: -1, w: 3, h: 0.5 },
      { x: 55, y: -4, w: 8, h: 1 },
    ],
    enemies: [
      { x: 14, y: -0.5, minX: 12, maxX: 16, dir: 1, dead: false },
      { x: 43, y: -3.5, minX: 41, maxX: 47, dir: -1, dead: false },
      { x: 57, y: -3.5, minX: 55, maxX: 63, dir: 1, dead: false },
    ],
    stars: [
      { x: 19, y: 4, collected: false },
      { x: 36, y: 2, collected: false },
      { x: 51, y: 1, collected: false },
    ],
    goal: { x: 63, y: -2, w: 2, h: 4 },
  },
  // Unit 5: Momentum & Impulse — fast bouncing enemies (high-momentum collisions)
  {
    world: 5, name: "UNIT 5 — MOMENTUM & IMPULSE", bgColor: "#1a0000", platColor: "#cc2222", goalColor: "#ff3300",
    platforms: [
      { x: 0, y: -4, w: 6, h: 1 },
      { x: 8, y: -2, w: 4, h: 0.5 },
      { x: 14, y: -4, w: 6, h: 1 },
      { x: 22, y: 0, w: 4, h: 0.5 },
      { x: 28, y: -4, w: 6, h: 1 },
      { x: 36, y: -2, w: 4, h: 0.5 },
      { x: 42, y: -4, w: 6, h: 1 },
      { x: 50, y: 0, w: 3, h: 0.5 },
      { x: 56, y: -4, w: 8, h: 1 },
    ],
    enemies: [
      { x: 16, y: -3.5, minX: 14, maxX: 20, dir: 1, dead: false },
      { x: 30, y: -3.5, minX: 28, maxX: 34, dir: -1, dead: false },
      { x: 44, y: -3.5, minX: 42, maxX: 48, dir: 1, dead: false },
      { x: 58, y: -3.5, minX: 56, maxX: 64, dir: -1, dead: false },
    ],
    stars: [
      { x: 10, y: 0, collected: false },
      { x: 24, y: 2, collected: false },
      { x: 52, y: 2, collected: false },
    ],
    goal: { x: 64, y: -2, w: 2, h: 4 },
  },
  // Unit 6: Simple Harmonic Motion — oscillating platforms
  {
    world: 6, name: "UNIT 6 — SIMPLE HARMONIC MOTION", bgColor: "#001a1a", platColor: "#1aaa99", goalColor: "#00ffcc",
    platforms: [
      { x: 0, y: -4, w: 6, h: 1 },
      { x: 8, y: -2, w: 3, h: 0.5, baseY: -2, osc: true, oscAmp: 2.5, oscPeriod: 2.0, oscPhase: 0 },
      { x: 14, y: 0, w: 3, h: 0.5, baseY: 0, osc: true, oscAmp: 2.0, oscPeriod: 1.6, oscPhase: 0.8 },
      { x: 20, y: -4, w: 4, h: 1 },
      { x: 27, y: -1, w: 3, h: 0.5, baseY: -1, osc: true, oscAmp: 3.0, oscPeriod: 1.8, oscPhase: 1.6 },
      { x: 33, y: 2, w: 3, h: 0.5, baseY: 2, osc: true, oscAmp: 2.0, oscPeriod: 2.2, oscPhase: 0.4 },
      { x: 39, y: -4, w: 4, h: 1 },
      { x: 45, y: -1, w: 3, h: 0.5, baseY: -1, osc: true, oscAmp: 2.5, oscPeriod: 1.4, oscPhase: 2.0 },
      { x: 51, y: -4, w: 8, h: 1 },
    ],
    enemies: [
      { x: 22, y: -3.5, minX: 20, maxX: 24, dir: 1, dead: false },
      { x: 41, y: -3.5, minX: 39, maxX: 43, dir: -1, dead: false },
      { x: 53, y: -3.5, minX: 51, maxX: 59, dir: 1, dead: false },
    ],
    stars: [
      { x: 9, y: 0, collected: false },
      { x: 28, y: 1, collected: false },
      { x: 46, y: 1, collected: false },
    ],
    goal: { x: 59, y: -2, w: 2, h: 4 },
  },
  // Unit 7: Torque & Rotation — pendulum hazards
  {
    world: 7, name: "UNIT 7 — TORQUE & ROTATION", bgColor: "#0f0f1a", platColor: "#5555cc", goalColor: "#ffaa00",
    platforms: [
      { x: 0, y: -4, w: 6, h: 1 },
      { x: 8, y: -1, w: 4, h: 0.5 },
      { x: 16, y: -4, w: 4, h: 1 },
      { x: 23, y: 0, w: 4, h: 0.5 },
      { x: 30, y: -4, w: 4, h: 1 },
      { x: 38, y: -1, w: 4, h: 0.5 },
      { x: 44, y: -4, w: 6, h: 1 },
      { x: 52, y: -4, w: 8, h: 1 },
    ],
    pendulums: [
      { x: 12, y: 6, length: 5, amp: 1.1, period: 2.5, phase: 0, tipX: 12, tipY: 1 },
      { x: 27, y: 8, length: 6, amp: 1.2, period: 3.0, phase: 1.0, tipX: 27, tipY: 2 },
      { x: 42, y: 7, length: 5, amp: 1.0, period: 2.2, phase: 2.0, tipX: 42, tipY: 2 },
    ],
    enemies: [
      { x: 18, y: -3.5, minX: 16, maxX: 20, dir: 1, dead: false },
      { x: 46, y: -3.5, minX: 44, maxX: 50, dir: -1, dead: false },
      { x: 54, y: -3.5, minX: 52, maxX: 60, dir: 1, dead: false },
    ],
    stars: [
      { x: 10, y: 1, collected: false },
      { x: 25, y: 2, collected: false },
      { x: 40, y: 1, collected: false },
    ],
    goal: { x: 60, y: -2, w: 2, h: 4 },
  },
  // Unit 8: Fluids — water plane, bobbing buoyant platforms
  {
    world: 8, name: "UNIT 8 — FLUIDS", bgColor: "#000a1a", platColor: "#1177cc", goalColor: "#00ccff",
    waterLevel: -1.5,
    platforms: [
      { x: 0, y: -4, w: 6, h: 1 },
      { x: 8, y: -2, w: 3, h: 0.5, baseY: -2, osc: true, oscAmp: 0.7, oscPeriod: 2.5, oscPhase: 0 },
      { x: 14, y: 0, w: 3, h: 0.5, baseY: 0, osc: true, oscAmp: 0.6, oscPeriod: 3.0, oscPhase: 1.1 },
      { x: 20, y: -3.5, w: 4, h: 1 },
      { x: 27, y: -1, w: 3, h: 0.5, baseY: -1, osc: true, oscAmp: 0.8, oscPeriod: 2.2, oscPhase: 0.5 },
      { x: 33, y: 1, w: 3, h: 0.5, baseY: 1, osc: true, oscAmp: 0.9, oscPeriod: 2.8, oscPhase: 1.8 },
      { x: 39, y: -3.5, w: 4, h: 1 },
      { x: 45, y: -1, w: 3, h: 0.5, baseY: -1, osc: true, oscAmp: 0.7, oscPeriod: 2.4, oscPhase: 0.9 },
      { x: 51, y: -4, w: 10, h: 1 },
    ],
    enemies: [
      { x: 22, y: -2.5, minX: 20, maxX: 24, dir: 1, dead: false },
      { x: 41, y: -2.5, minX: 39, maxX: 43, dir: -1, dead: false },
      { x: 53, y: -3.5, minX: 51, maxX: 59, dir: 1, dead: false },
    ],
    stars: [
      { x: 9, y: 0, collected: false },
      { x: 29, y: 1, collected: false },
      { x: 47, y: 1, collected: false },
    ],
    goal: { x: 61, y: -2, w: 2, h: 4 },
  },
];

const checkAABB = (r1: Rect, r2: Rect) =>
  r1.x - r1.w / 2 < r2.x + r2.w / 2 &&
  r1.x + r1.w / 2 > r2.x - r2.w / 2 &&
  r1.y - r1.h / 2 < r2.y + r2.h / 2 &&
  r1.y + r1.h / 2 > r2.y - r2.h / 2;

// --- Sprite ---
const TOTAL_FRAMES = 5;
const FRAME_W = 1 / TOTAL_FRAMES;
const IDLE_FRAMES = [0, 1];
const WALK_FRAMES = [2, 3];
const JUMP_FRAME = 4;

// --- Player ---
function Player({
  position, level, onDamage, onDeath, onNextWorld, onStarCollect,
}: {
  position: [number, number, number];
  level: LevelDef;
  onDamage: () => void;
  onDeath: () => void;
  onNextWorld: () => void;
  onStarCollect: () => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const spriteRef = useRef<THREE.Mesh>(null);
  const [, getState] = useKeyboardControls<Controls>();
  const velocity = useRef(new THREE.Vector3());
  const isOnGround = useRef(false);
  const jumpsLeft = useRef(level.doubleJump ? 2 : 1);
  const jumpWasPressed = useRef(false);
  const isDead = useRef(false);
  const coyoteTimer = useRef(0);
  const wasOnGround = useRef(false);
  const frameTimer = useRef(0);
  const currentFrame = useRef(0);
  const walkCycleIdx = useRef(0);
  const idleCycleIdx = useRef(0);
  const facingLeft = useRef(false);
  const standingPlatIdx = useRef(-1);
  const invincibleTimer = useRef(0);

  const spriteTexture = useTexture('/anthony_sprite.png');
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

    const gravMult = level.gravityMult ?? 1;
    const baseGravity = level.doubleJump ? -18 : -35;
    const gravity = baseGravity * gravMult;
    const jumpForce = level.doubleJump ? 14 : 22;
    const speed = 10;

    // ── 1. Apply carry from last frame's standing platform BEFORE collision ──
    const prevIdx = standingPlatIdx.current;
    standingPlatIdx.current = -1; // reset; collision loop will set it
    if (prevIdx >= 0 && level.platforms[prevIdx]) {
      const sp = level.platforms[prevIdx];
      groupRef.current.position.x += (sp as any).vx ?? 0;
      const pvy = (sp as any).vy ?? 0;
      if (pvy > 0) groupRef.current.position.y += pvy;
    }

    // ── 2. Tick invincibility ──
    if (invincibleTimer.current > 0) invincibleTimer.current -= dt;

    // ── 3. Horizontal input ──
    if (controls.left) { velocity.current.x = -speed; facingLeft.current = true; }
    else if (controls.right) { velocity.current.x = speed; facingLeft.current = false; }
    else velocity.current.x = 0;

    // ── 4. Coyote time + jump ──
    const COYOTE = 0.12;
    if (wasOnGround.current && !isOnGround.current) coyoteTimer.current = COYOTE;
    if (!isOnGround.current && coyoteTimer.current > 0) coyoteTimer.current -= dt;
    wasOnGround.current = isOnGround.current;
    const canJump = isOnGround.current || coyoteTimer.current > 0;

    if (controls.jump && !jumpWasPressed.current) {
      jumpWasPressed.current = true;
      if (canJump) {
        velocity.current.y = jumpForce;
        isOnGround.current = false;
        coyoteTimer.current = 0;
        jumpsLeft.current = (level.doubleJump ? 2 : 1) - 1;
      } else if (level.doubleJump && jumpsLeft.current > 0) {
        velocity.current.y = jumpForce;
        jumpsLeft.current--;
      }
    }
    if (!controls.jump) jumpWasPressed.current = false;

    // ── 5. Gravity + water buoyancy ──
    const py = groupRef.current.position.y;
    const inWater = level.waterLevel !== undefined && py < level.waterLevel;
    const fallMult = inWater ? 0.5 : (level.doubleJump ? 1.4 : 2.0);
    const effectiveGravity = velocity.current.y < 0 ? gravity * fallMult : gravity;
    velocity.current.y += effectiveGravity * dt;
    if (inWater && velocity.current.y < -2) velocity.current.y = -2;

    // ── 6. Platform collision (index-based so we can track standingPlatIdx) ──
    const nextX = groupRef.current.position.x + velocity.current.x * dt;
    const nextY = groupRef.current.position.y + velocity.current.y * dt;
    const nextRectX: Rect = { x: nextX, y: groupRef.current.position.y, w: 0.85, h: 0.85 };
    const nextRectY: Rect = { x: groupRef.current.position.x, y: nextY, w: 0.85, h: 0.85 };

    let collidedX = false;
    let collidedY = false;
    isOnGround.current = false;

    for (let pi = 0; pi < level.platforms.length; pi++) {
      const plat = level.platforms[pi];
      if (checkAABB(nextRectY, plat)) {
        if (velocity.current.y < 0) {
          groupRef.current.position.y = plat.y + plat.h / 2 + 0.45;
          isOnGround.current = true;
          standingPlatIdx.current = pi;
          jumpsLeft.current = level.doubleJump ? 2 : 1;
        } else if (velocity.current.y > 0) {
          groupRef.current.position.y = plat.y - plat.h / 2 - 0.45;
        }
        velocity.current.y = 0;
        collidedY = true;
      }
      if (checkAABB(nextRectX, plat)) {
        if (velocity.current.x > 0) groupRef.current.position.x = plat.x - plat.w / 2 - 0.45;
        else if (velocity.current.x < 0) groupRef.current.position.x = plat.x + plat.w / 2 + 0.45;
        velocity.current.x = 0;
        collidedX = true;
      }
    }

    if (!collidedX) groupRef.current.position.x += velocity.current.x * dt;
    if (!collidedY) groupRef.current.position.y += velocity.current.y * dt;

    const playerRect: Rect = { x: groupRef.current.position.x, y: groupRef.current.position.y, w: 0.85, h: 0.85 };

    // ── 7. Enemy collisions ──
    for (const enemy of level.enemies) {
      if (enemy.dead) continue;
      const er: Rect = { x: enemy.x, y: enemy.y, w: 0.9, h: 0.9 };
      if (checkAABB(playerRect, er)) {
        // True stomp: actively falling AND player center clearly above enemy center
        const stomping = velocity.current.y < -2 && groupRef.current.position.y > enemy.y + 0.3;
        if (stomping) {
          enemy.dead = true;
          velocity.current.y = jumpForce * 0.6;
        } else if (invincibleTimer.current <= 0) {
          onDamage();
          invincibleTimer.current = 1.5;
        }
      }
    }

    // ── 8. Pendulum collision ──
    if (level.pendulums) {
      for (const pend of level.pendulums) {
        const dx = groupRef.current.position.x - pend.tipX;
        const dy = groupRef.current.position.y - pend.tipY;
        if (Math.sqrt(dx * dx + dy * dy) < 0.75 && invincibleTimer.current <= 0) {
          onDamage();
          invincibleTimer.current = 1.5;
        }
      }
    }

    // Star collisions
    for (const star of level.stars) {
      if (star.collected) continue;
      const sr: Rect = { x: star.x, y: star.y, w: 1, h: 1 };
      if (checkAABB(playerRect, sr)) { star.collected = true; onStarCollect(); }
    }

    // Goal
    if (checkAABB(playerRect, level.goal)) { isDead.current = true; onNextWorld(); return; }

    // Fall off
    if (groupRef.current.position.y < -20) { isDead.current = true; onDeath(); return; }

    // Sprite animation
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
    texture.offset.x = currentFrame.current * FRAME_W;
    if (spriteRef.current) {
      spriteRef.current.scale.x = facingLeft.current ? -1 : 1;
      // Blink when invincible
      spriteRef.current.visible = invincibleTimer.current <= 0 || Math.floor(invincibleTimer.current * 10) % 2 === 0;
    }

    // Camera
    state.camera.position.x = THREE.MathUtils.lerp(state.camera.position.x, groupRef.current.position.x, 0.1);
    state.camera.position.y = THREE.MathUtils.lerp(state.camera.position.y, groupRef.current.position.y, 0.08);
    state.camera.updateProjectionMatrix();
  });

  return (
    <group ref={groupRef} position={position}>
      <mesh visible={false}><boxGeometry args={[0.9, 0.9, 0.9]} /></mesh>
      <mesh ref={spriteRef} position={[0, 0.2, 0]}>
        <planeGeometry args={[1.6, 2.0]} />
        <meshBasicMaterial map={texture} transparent alphaTest={0.05} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

// --- Background ---
// ─── Yakutsk background (world 1) ──────────────────────────────────────────
function YakutskBackground() {
  const snowRef = useRef<THREE.Group>(null);
  const animalRef = useRef<THREE.Group>(null);

  const rng = (seed: number) => ((seed * 127 + 31337) % 100) / 100;

  const buildings = useMemo(() => [
    { x: -4,  w: 9,  h: 13, color: "#1c2233" },
    { x: 8,   w: 13, h: 18, color: "#181e2e" },
    { x: 23,  w: 7,  h: 11, color: "#202438" },
    { x: 32,  w: 11, h: 17, color: "#1a1f30" },
    { x: 45,  w: 9,  h: 13, color: "#1c2233" },
    { x: 56,  w: 7,  h: 10, color: "#181e2e" },
    { x: 65,  w: 11, h: 15, color: "#202438" },
    { x: 78,  w: 9,  h: 12, color: "#1a1f30" },
  ], []);

  const windows = useMemo(() => {
    const ws: { x: number; y: number; lit: boolean }[] = [];
    buildings.forEach((b, bi) => {
      const cols = Math.max(2, Math.floor(b.w / 1.9));
      const rows = Math.floor(b.h / 2.5);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ws.push({
            x: b.x - b.w / 2 + 1.0 + c * (b.w - 1.5) / Math.max(cols - 1, 1),
            y: -6 + b.h - 1.2 - r * 2.4,
            lit: rng(bi * 50 + r * 7 + c) > 0.42,
          });
        }
      }
    });
    return ws;
  }, [buildings]);

  const snow = useMemo(() => Array.from({ length: 65 }, (_, i) => ({
    x: (i % 13) * 6.5 - 4 + Math.sin(i * 2.3) * 1.5,
    y: Math.floor(i / 13) * 4.5 - 3 + Math.cos(i * 1.7) * 1.2,
    s: 0.04 + (i % 4) * 0.025,
    speed: 0.7 + (i % 5) * 0.22,
    drift: ((i % 3) - 1) * 0.08,
  })), []);

  useFrame((_, dt) => {
    snowRef.current?.children.forEach((flake, i) => {
      flake.position.y -= snow[i].speed * dt;
      flake.position.x += snow[i].drift * dt;
      if (flake.position.y < -12) { flake.position.y = 17; flake.position.x = snow[i].x + Math.random() * 6 - 3; }
    });
    animalRef.current?.children.forEach(a => {
      a.position.x -= 1.8 * dt;
      if (a.position.x < -20) a.position.x = 88;
    });
  });

  return (
    <group>
      {/* Sky */}
      <mesh position={[37, 6, -9]}><planeGeometry args={[130, 38]} /><meshBasicMaterial color="#080c18" /></mesh>
      {/* Distant snow hills */}
      <mesh position={[37, -6.5, -8]}><planeGeometry args={[130, 5]} /><meshBasicMaterial color="#8fa8c4" /></mesh>
      <mesh position={[37, -8.5, -7.5]}><planeGeometry args={[130, 4]} /><meshBasicMaterial color="#a8c0d8" /></mesh>
      {/* Snow ground */}
      <mesh position={[37, -10, -6.5]}><planeGeometry args={[130, 6]} /><meshBasicMaterial color="#c4d8ec" /></mesh>

      {/* Buildings */}
      {buildings.map((b, i) => (
        <group key={i}>
          {/* Main slab */}
          <mesh position={[b.x, -6 + b.h / 2, -5]}>
            <boxGeometry args={[b.w, b.h, 0.6]} />
            <meshBasicMaterial color={b.color} />
          </mesh>
          {/* Rooftop cap */}
          <mesh position={[b.x, -6 + b.h + 0.2, -4.7]}>
            <boxGeometry args={[b.w + 0.4, 0.35, 0.5]} />
            <meshBasicMaterial color="#2e3650" />
          </mesh>
          {/* Soviet panelki horizontal mid-band */}
          <mesh position={[b.x, -6 + b.h * 0.52, -4.8]}>
            <boxGeometry args={[b.w + 0.1, 0.18, 0.2]} />
            <meshBasicMaterial color="#252a40" />
          </mesh>
          {/* Lower panel lines */}
          <mesh position={[b.x, -6 + b.h * 0.28, -4.8]}>
            <boxGeometry args={[b.w + 0.1, 0.12, 0.2]} />
            <meshBasicMaterial color="#252a40" />
          </mesh>
          {/* Vertical pilaster lines (2) */}
          <mesh position={[b.x - b.w * 0.28, -6 + b.h / 2, -4.78]}>
            <boxGeometry args={[0.15, b.h, 0.15]} />
            <meshBasicMaterial color="#252a40" />
          </mesh>
          <mesh position={[b.x + b.w * 0.28, -6 + b.h / 2, -4.78]}>
            <boxGeometry args={[0.15, b.h, 0.15]} />
            <meshBasicMaterial color="#252a40" />
          </mesh>
        </group>
      ))}

      {/* Windows */}
      {windows.map((w, i) => (
        <mesh key={i} position={[w.x, w.y, -4.62]}>
          <boxGeometry args={[0.52, 0.38, 0.08]} />
          <meshBasicMaterial color={w.lit ? "#b8982a" : "#0a0e1a"} />
        </mesh>
      ))}

      {/* Snow particles */}
      <group ref={snowRef}>
        {snow.map((flake, i) => (
          <mesh key={i} position={[flake.x, flake.y, -1.5]}>
            <boxGeometry args={[flake.s, flake.s, flake.s]} />
            <meshBasicMaterial color="#ddeeff" />
          </mesh>
        ))}
      </group>

      {/* Animals (reindeer + horse walking in the distance) */}
      <group ref={animalRef}>
        {/* Reindeer 1 */}
        <group position={[22, -7.2, -3]}>
          <mesh position={[0, 0.28, 0]}><boxGeometry args={[1.05, 0.44, 0.32]} /><meshBasicMaterial color="#3e2a14" /></mesh>
          <mesh position={[0.44, 0.44, 0]}><boxGeometry args={[0.24, 0.42, 0.24]} /><meshBasicMaterial color="#3e2a14" /></mesh>
          <mesh position={[0.58, 0.7, 0]}><boxGeometry args={[0.38, 0.28, 0.24]} /><meshBasicMaterial color="#3e2a14" /></mesh>
          <mesh position={[0.52, 0.98, 0]}><boxGeometry args={[0.07, 0.32, 0.07]} /><meshBasicMaterial color="#271508" /></mesh>
          <mesh position={[0.42, 1.11, 0]}><boxGeometry args={[0.22, 0.07, 0.07]} /><meshBasicMaterial color="#271508" /></mesh>
          <mesh position={[0.64, 0.97, 0.08]}><boxGeometry args={[0.07, 0.28, 0.07]} /><meshBasicMaterial color="#271508" /></mesh>
          <mesh position={[0.74, 1.08, 0.08]}><boxGeometry args={[0.18, 0.07, 0.07]} /><meshBasicMaterial color="#271508" /></mesh>
          <mesh position={[-0.32, -0.12, 0]}><boxGeometry args={[0.1, 0.38, 0.1]} /><meshBasicMaterial color="#2c1a0a" /></mesh>
          <mesh position={[-0.1,  -0.12, 0]}><boxGeometry args={[0.1, 0.38, 0.1]} /><meshBasicMaterial color="#2c1a0a" /></mesh>
          <mesh position={[0.12, -0.12, 0]}><boxGeometry args={[0.1, 0.38, 0.1]} /><meshBasicMaterial color="#2c1a0a" /></mesh>
          <mesh position={[0.32, -0.12, 0]}><boxGeometry args={[0.1, 0.38, 0.1]} /><meshBasicMaterial color="#2c1a0a" /></mesh>
          <mesh position={[-0.55, 0.18, 0]}><boxGeometry args={[0.14, 0.2, 0.14]} /><meshBasicMaterial color="#ddeeff" /></mesh>
        </group>
        {/* Reindeer 2 (smaller, farther) */}
        <group position={[58, -7.8, -4.2]} scale={[0.65, 0.65, 0.65]}>
          <mesh position={[0, 0.28, 0]}><boxGeometry args={[1.05, 0.44, 0.32]} /><meshBasicMaterial color="#3a2510" /></mesh>
          <mesh position={[0.44, 0.44, 0]}><boxGeometry args={[0.24, 0.42, 0.24]} /><meshBasicMaterial color="#3a2510" /></mesh>
          <mesh position={[0.58, 0.7, 0]}><boxGeometry args={[0.38, 0.28, 0.24]} /><meshBasicMaterial color="#3a2510" /></mesh>
          <mesh position={[0.5, 0.95, 0]}><boxGeometry args={[0.07, 0.3, 0.07]} /><meshBasicMaterial color="#1e1008" /></mesh>
          <mesh position={[-0.3, -0.12, 0]}><boxGeometry args={[0.1, 0.38, 0.1]} /><meshBasicMaterial color="#281408" /></mesh>
          <mesh position={[0.1,  -0.12, 0]}><boxGeometry args={[0.1, 0.38, 0.1]} /><meshBasicMaterial color="#281408" /></mesh>
          <mesh position={[0.32, -0.12, 0]}><boxGeometry args={[0.1, 0.38, 0.1]} /><meshBasicMaterial color="#281408" /></mesh>
        </group>
        {/* Dark horse */}
        <group position={[78, -7.0, -3.5]} scale={[0.9, 0.9, 0.9]}>
          <mesh position={[0, 0.22, 0]}><boxGeometry args={[1.15, 0.52, 0.38]} /><meshBasicMaterial color="#161210" /></mesh>
          <mesh position={[0.48, 0.56, 0]}><boxGeometry args={[0.28, 0.52, 0.28]} /><meshBasicMaterial color="#161210" /></mesh>
          <mesh position={[0.62, 0.84, 0]}><boxGeometry args={[0.36, 0.28, 0.26]} /><meshBasicMaterial color="#161210" /></mesh>
          <mesh position={[0.46, 0.84, 0]}><boxGeometry args={[0.1, 0.38, 0.08]} /><meshBasicMaterial color="#0c0a08" /></mesh>
          <mesh position={[-0.35, -0.2, 0]}><boxGeometry args={[0.11, 0.44, 0.11]} /><meshBasicMaterial color="#100e0a" /></mesh>
          <mesh position={[-0.12, -0.2, 0]}><boxGeometry args={[0.11, 0.44, 0.11]} /><meshBasicMaterial color="#100e0a" /></mesh>
          <mesh position={[0.12,  -0.2, 0]}><boxGeometry args={[0.11, 0.44, 0.11]} /><meshBasicMaterial color="#100e0a" /></mesh>
          <mesh position={[0.36,  -0.2, 0]}><boxGeometry args={[0.11, 0.44, 0.11]} /><meshBasicMaterial color="#100e0a" /></mesh>
          <mesh position={[-0.6, 0.28, 0]}><boxGeometry args={[0.08, 0.55, 0.06]} /><meshBasicMaterial color="#0c0a08" /></mesh>
        </group>
      </group>
    </group>
  );
}

// ─── Generic thematic backgrounds for worlds 2-8 ───────────────────────────
function GenericBackground({ world }: { world: number }) {
  const particleRef = useRef<THREE.Group>(null);
  const timeRef = useRef(0);

  const particles = useMemo(() => Array.from({ length: 55 }, (_, i) => ({
    x: (i % 11) * 7.5 - 4 + Math.sin(i * 2.1) * 2,
    y: Math.floor(i / 11) * 5 - 8 + Math.cos(i * 1.9) * 1.5,
    s: 0.05 + (i % 6) * 0.04,
    speed: 0.3 + (i % 4) * 0.25,
    phase: i * 0.7,
  })), []);

  const skyColor: Record<number, string> = {
    2: "#0f0800", 3: "#030008", 4: "#050f00",
    5: "#0f0000", 6: "#000f0f", 7: "#060610", 8: "#00060f",
  };
  const dotColor: Record<number, string> = {
    2: "#663300", 3: "#330066", 4: "#224400",
    5: "#550000", 6: "#005555", 7: "#222255", 8: "#003366",
  };
  const accentColor: Record<number, string> = {
    2: "#ff6600", 3: "#cc00ff", 4: "#88ff00",
    5: "#ff2200", 6: "#00ffcc", 7: "#ffaa00", 8: "#00ccff",
  };

  useFrame((state, dt) => {
    timeRef.current += dt;
    if (!particleRef.current) return;
    if (world === 8) {
      particleRef.current.children.forEach((c, i) => {
        c.position.y += particles[i].speed * dt * 0.6;
        if (c.position.y > 12) c.position.y = -10;
      });
    } else if (world === 3) {
      particleRef.current.children.forEach((c, i) => {
        const angle = timeRef.current * particles[i].speed * 0.3 + particles[i].phase;
        const r = 1.5 + (i % 4);
        c.position.x = particles[i].x + Math.cos(angle) * r;
        c.position.y = particles[i].y + Math.sin(angle) * r;
      });
    }
  });

  const sky = skyColor[world] ?? "#080808";
  const dot = dotColor[world] ?? "#333";
  const accent = accentColor[world] ?? "#444";

  return (
    <group>
      <mesh position={[37, 4, -9]}><planeGeometry args={[130, 30]} /><meshBasicMaterial color={sky} /></mesh>
      {/* Horizon glow */}
      <mesh position={[37, -5, -8]}><planeGeometry args={[130, 4]} /><meshBasicMaterial color={dot} /></mesh>
      {/* Background particles */}
      <group ref={particleRef}>
        {particles.map((p, i) => (
          <mesh key={i} position={[p.x + 30, p.y, -7]}>
            <boxGeometry args={[p.s, p.s, p.s]} />
            <meshBasicMaterial color={i % 8 === 0 ? accent : dot} />
          </mesh>
        ))}
      </group>
      {/* World-specific accent shapes */}
      {world === 2 && Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position={[i * 12 + 2, -4.5, -6]}>
          <boxGeometry args={[1.5, 12 + i * 2, 0.5]} />
          <meshBasicMaterial color="#2a1800" />
        </mesh>
      ))}
      {world === 5 && Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} position={[i * 9 + 1, -3, -6]}>
          <sphereGeometry args={[0.6 + (i % 3) * 0.3, 6, 6]} />
          <meshBasicMaterial color="#330000" />
        </mesh>
      ))}
      {world === 7 && Array.from({ length: 5 }, (_, i) => (
        <mesh key={i} position={[i * 14 + 3, -2, -6]}>
          <cylinderGeometry args={[0.3, 0.5, 14, 6]} />
          <meshBasicMaterial color="#1a1a30" />
        </mesh>
      ))}
    </group>
  );
}

// ─── Background dispatcher ──────────────────────────────────────────────────
function Background({ level }: { level: LevelDef }) {
  if (level.world === 1) return <YakutskBackground />;
  return <GenericBackground world={level.world} />;
}

// --- Enemies ---
function Enemies({ level }: { level: LevelDef }) {
  const groupRef = useRef<THREE.Group>(null);
  const enemySpeed = level.world === 5 ? 4 : 2; // Unit 5: fast momentum enemies

  useFrame((_, dt) => {
    if (!groupRef.current) return;
    level.enemies.forEach((enemy, i) => {
      const child = groupRef.current!.children[i];
      if (!child) return;
      if (enemy.dead) { child.visible = false; return; }
      child.visible = true;
      enemy.x += enemy.dir * enemySpeed * dt;
      if (enemy.x > enemy.maxX) enemy.dir = -1;
      if (enemy.x < enemy.minX) enemy.dir = 1;
      child.position.x = enemy.x;
      child.position.y = enemy.y;
    });
  });

  const color = level.world === 2 ? "#ff6600"
    : level.world === 3 ? "#9900ff"
    : level.world === 5 ? "#ff0000"
    : level.world === 7 ? "#ffaa00"
    : level.world === 8 ? "#0088cc"
    : "#cc2200";

  return (
    <group ref={groupRef}>
      {level.enemies.map((e, i) => (
        <mesh key={i} position={[e.x, e.y, 0]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.3} />
        </mesh>
      ))}
    </group>
  );
}

// --- Stars ---
function Stars({ level }: { level: LevelDef }) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((_, dt) => {
    if (!groupRef.current) return;
    level.stars.forEach((star, i) => {
      const child = groupRef.current!.children[i];
      if (!child) return;
      if (star.collected) { child.visible = false; return; }
      child.visible = true;
      child.rotation.y += dt * 2;
    });
  });

  return (
    <group ref={groupRef}>
      {level.stars.map((s, i) => (
        <group key={i} position={[s.x, s.y, 0]}>
          <mesh>
            <boxGeometry args={[0.5, 0.5, 0.1]} />
            <meshStandardMaterial color="#ffdd00" emissive="#884400" emissiveIntensity={0.8} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 4]}>
            <boxGeometry args={[0.5, 0.5, 0.1]} />
            <meshStandardMaterial color="#ffdd00" emissive="#884400" emissiveIntensity={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// --- Level ---
function Level({ level }: { level: LevelDef }) {
  const platGroupRef = useRef<THREE.Group>(null);
  const pendBobRefs = useRef<THREE.Mesh[]>([]);
  const pendRodRefs = useRef<THREE.Mesh[]>([]);
  const goalRef = useRef<THREE.Mesh>(null);
  const timeRef = useRef(0);

  useFrame((_, dt) => {
    timeRef.current += dt;
    const t = timeRef.current;

    // Animate oscillating + moving platforms
    if (platGroupRef.current) {
      level.platforms.forEach((p, i) => {
        const mesh = platGroupRef.current!.children[i] as THREE.Mesh;
        if (!mesh) return;

        if (p.osc && p.baseY !== undefined) {
          const newY = p.baseY + (p.oscAmp ?? 2) * Math.sin((2 * Math.PI / (p.oscPeriod ?? 2)) * t + (p.oscPhase ?? 0));
          (p as any).vy = newY - p.y;
          p.y = newY;
          mesh.position.y = newY;
        } else {
          (p as any).vy = 0;
        }

        if (p.moveX && p.baseX !== undefined && p.minX !== undefined && p.maxX !== undefined) {
          const range = (p.maxX - p.minX) / 2;
          const center = (p.minX + p.maxX) / 2;
          const newX = center + range * Math.sin((p.moveSpeed ?? 2) * t + (p.oscPhase ?? 0));
          (p as any).vx = newX - p.x;
          p.x = newX;
          mesh.position.x = newX;
        } else {
          (p as any).vx = 0;
        }
      });
    }

    // Animate pendulums
    if (level.pendulums) {
      level.pendulums.forEach((pend, i) => {
        const angle = pend.amp * Math.sin((2 * Math.PI / pend.period) * t + pend.phase);
        pend.tipX = pend.x + pend.length * Math.sin(angle);
        pend.tipY = pend.y - pend.length * Math.cos(angle);

        const bob = pendBobRefs.current[i];
        if (bob) { bob.position.x = pend.tipX; bob.position.y = pend.tipY; }

        const rod = pendRodRefs.current[i];
        if (rod) {
          rod.position.x = (pend.x + pend.tipX) / 2;
          rod.position.y = (pend.y + pend.tipY) / 2;
          rod.rotation.z = -Math.atan2(pend.tipX - pend.x, -(pend.tipY - pend.y));
        }
      });
    }

    // Spin goal
    if (goalRef.current) {
      goalRef.current.rotation.y += dt;
      goalRef.current.rotation.x += dt * 0.4;
    }
  });

  return (
    <group>
      <Background level={level} />

      {/* Platforms */}
      <group ref={platGroupRef}>
        {level.platforms.map((p, i) => (
          <group key={`p-${i}`} position={[p.x, p.y, 0]}>
            {/* Main body */}
            <mesh>
              <boxGeometry args={[p.w, p.h, 1]} />
              <meshStandardMaterial color={level.platColor} />
            </mesh>
            {/* Bright top-edge strip so platforms stand out clearly */}
            <mesh position={[0, p.h / 2 + 0.07, 0]}>
              <boxGeometry args={[p.w, 0.14, 1.1]} />
              <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.6} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Pendulums (Unit 7) */}
      {level.pendulums?.map((pend, i) => (
        <group key={`pend-${i}`}>
          {/* Pivot point */}
          <mesh position={[pend.x, pend.y, 0]}>
            <boxGeometry args={[0.3, 0.3, 0.3]} />
            <meshStandardMaterial color={level.goalColor} />
          </mesh>
          {/* Rod */}
          <mesh ref={(el) => { if (el) pendRodRefs.current[i] = el; }}
            position={[pend.tipX, (pend.y + pend.tipY) / 2, 0]}>
            <boxGeometry args={[0.1, pend.length, 0.1]} />
            <meshStandardMaterial color="#888888" />
          </mesh>
          {/* Bob */}
          <mesh ref={(el) => { if (el) pendBobRefs.current[i] = el; }}
            position={[pend.tipX, pend.tipY, 0]}>
            <sphereGeometry args={[0.5, 10, 10]} />
            <meshStandardMaterial color={level.goalColor} emissive={level.goalColor} emissiveIntensity={0.6} />
          </mesh>
        </group>
      ))}

      {/* Water plane (Unit 8) */}
      {level.waterLevel !== undefined && (
        <mesh position={[35, level.waterLevel - 5, -0.5]}>
          <boxGeometry args={[100, 10, 0.5]} />
          <meshStandardMaterial color="#0044cc" transparent opacity={0.35} />
        </mesh>
      )}

      <Enemies level={level} />
      <Stars level={level} />

      {/* Goal */}
      <mesh ref={goalRef} position={[level.goal.x, level.goal.y, 0]}>
        <sphereGeometry args={[1.5, 16, 16]} />
        <meshStandardMaterial
          color={level.goalColor}
          emissive={level.goalColor}
          emissiveIntensity={1.0}
          wireframe
        />
      </mesh>
    </group>
  );
}

// --- HUD unit description ---
const UNIT_SUBTITLES: Record<number, string> = {
  1: "Dodge moving platforms — constant velocity in action",
  2: "Gravity is 1.6x stronger — Newton's 2nd Law",
  3: "Low gravity + double jump — orbital mechanics",
  4: "Spring launchers — energy conservation",
  5: "High-momentum enemies — elastic collisions",
  6: "Oscillating platforms — SHM in motion",
  7: "Dodge the pendulums — rotational dynamics",
  8: "Buoyant platforms and fluid resistance",
};

const worldNames = LEVELS.map(l => l.name);

const MAX_HEALTH = 3;

export default function Game() {
  const [worldIndex, setWorldIndex] = useState(0);
  const [stars, setStars] = useState(0);
  const [flash, setFlash] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [fade, setFade] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [health, setHealth] = useState(MAX_HEALTH);

  const safeIndex = Math.min(worldIndex, LEVELS.length - 1);
  const level = useMemo(() => JSON.parse(JSON.stringify(LEVELS[safeIndex])) as LevelDef, [safeIndex, resetKey]);

  const handleDeath = useCallback(() => {
    setFlash(true);
    setTimeout(() => setFlash(false), 300);
    setHealth(MAX_HEALTH);
    setResetKey(k => k + 1);
  }, []);

  const handleDamage = useCallback(() => {
    setHealth(h => {
      const next = h - 1;
      if (next <= 0) {
        setFlash(true);
        setTimeout(() => setFlash(false), 300);
        setHealth(MAX_HEALTH);
        setResetKey(k => k + 1);
        return MAX_HEALTH;
      }
      setFlash(true);
      setTimeout(() => setFlash(false), 180);
      return next;
    });
  }, []);

  const handleNextWorld = useCallback(() => {
    setWorldIndex(w => {
      if (w < LEVELS.length - 1) {
        setFade(true);
        setTimeout(() => {
          setWorldIndex(prev => prev + 1);
          setResetKey(k => k + 1);
          setFade(false);
        }, 800);
        return w;
      } else {
        setGameOver(true);
        return w;
      }
    });
  }, []);

  const handleStarCollect = useCallback(() => setStars(s => s + 1), []);

  return (
    <KeyboardControls map={keyMap}>
      {gameOver ? (
        <div className="absolute inset-0 bg-black flex flex-col items-center justify-center z-50 px-6">
          <h1 className="text-4xl font-bold text-white mb-4 text-center">AP PHYSICS 1 — COMPLETE</h1>
          <p className="text-xl text-yellow-400 font-mono mb-2">All 8 Units Survived</p>
          <p className="text-2xl text-gray-300 font-mono mb-8">STARS: {stars} / {LEVELS.reduce((a, l) => a + l.stars.length, 0)}</p>
          <button onClick={() => window.location.reload()}
            className="px-8 py-4 bg-red-600 text-white font-bold text-xl uppercase tracking-widest hover:bg-red-700">
            RESTART
          </button>
        </div>
      ) : (
        <>
          {/* HUD */}
          <div className="absolute inset-0 pointer-events-none z-10 p-4 flex justify-between items-start">
            <div className="bg-black/70 border border-gray-700 p-3 max-w-xs">
              <div className="text-yellow-400 font-mono font-bold text-sm tracking-widest mb-1">
                {worldNames[safeIndex]}
              </div>
              <div className="text-gray-400 font-mono text-xs mb-2">
                {UNIT_SUBTITLES[level.world]}
              </div>
              <div className="text-white font-mono text-sm mb-1">
                STARS: {stars} &nbsp;|&nbsp; LEVEL {safeIndex + 1}/8
              </div>
              <div className="flex gap-1">
                {Array.from({ length: MAX_HEALTH }, (_, i) => (
                  <span key={i} style={{ fontSize: '1.3rem', lineHeight: 1, color: i < health ? '#ef4444' : '#374151' }}>♥</span>
                ))}
              </div>
            </div>
            <div className="text-gray-400 font-mono text-xs text-right bg-black/70 p-3 border border-gray-700">
              WASD / ARROWS — MOVE<br />
              SPACE — JUMP<br />
              STOMP ENEMIES<br />
              {level.doubleJump && <span className="text-purple-400">DOUBLE JUMP ACTIVE</span>}
              {level.waterLevel !== undefined && <span className="text-blue-400"><br />WATER SLOWS FALLING</span>}
              {level.pendulums && <span className="text-yellow-400"><br />DODGE THE PENDULUMS</span>}
            </div>
          </div>

          {flash && <div className="absolute inset-0 bg-red-600 z-20 pointer-events-none opacity-60" />}
          {fade && <div className="absolute inset-0 bg-black z-30 pointer-events-none" />}

          <Canvas>
            <color attach="background" args={[level.bgColor]} />
            <ambientLight intensity={0.5} />
            <directionalLight position={[10, 20, 10]} intensity={1.2} color={level.goalColor} />
            <OrthographicCamera makeDefault position={[0, 0, 15]} zoom={40} />

            <Level level={level} />
            <Player
              key={resetKey}
              position={[0, 0, 0]}
              level={level}
              onDamage={handleDamage}
              onDeath={handleDeath}
              onNextWorld={handleNextWorld}
              onStarCollect={handleStarCollect}
            />
          </Canvas>
        </>
      )}
    </KeyboardControls>
  );
}
