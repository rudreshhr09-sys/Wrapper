import * as THREE from 'three';

// --- CONFIG ---
const cols = 120;
const rows = 80;
const WIDTH = window.innerWidth * 0.12; 
const HEIGHT = window.innerHeight * 0.12;
const SPACING_X = WIDTH / cols;
const SPACING_Y = HEIGHT / rows;
const TEAR_DISTANCE = Math.max(SPACING_X, SPACING_Y) * 2.5; 
const STIFFNESS = 1.0;
const GRAVITY = 0.15;
const FRICTION = 0.92;

// --- SCENE SETUP ---
const container = document.getElementById('webgl-container');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);

// Perfectly calculate camera Z distance to exactly fit the PlaneGeometry to the screen edges
camera.position.z = HEIGHT / (2 * Math.tan((45 * Math.PI) / 360));

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// Lights
const ambient = new THREE.AmbientLight(0xffffff, 0.8);
scene.add(ambient);
const dirLight = new THREE.DirectionalLight(0xffffff, 2.0);
dirLight.position.set(0, 50, 100);
dirLight.castShadow = true;
dirLight.shadow.bias = -0.001;
dirLight.shadow.camera.left = -WIDTH;
dirLight.shadow.camera.right = WIDTH;
dirLight.shadow.camera.top = HEIGHT;
dirLight.shadow.camera.bottom = -HEIGHT;
dirLight.shadow.camera.near = 0.1;
dirLight.shadow.camera.far = 500;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
scene.add(dirLight);

// --- GENERATE TEXTURE ---
const texCanvas = document.createElement('canvas');
const dpr = 2; // high resolution texture
texCanvas.width = window.innerWidth * dpr;
texCanvas.height = window.innerHeight * dpr;
const tctx = texCanvas.getContext('2d');
const W = texCanvas.width;
const H = texCanvas.height;

// Beautiful off-white paper
tctx.fillStyle = '#f5f5f7';
tctx.fillRect(0, 0, W, H);

// Subtle premium border
tctx.strokeStyle = '#d0d0d5';
tctx.lineWidth = 2;
tctx.strokeRect(W * 0.03, H * 0.05, W * 0.94, H * 0.9);

// Draw crosshairs at corners for an industrial/editorial look
const crosshair = (x, y) => {
  tctx.beginPath();
  tctx.moveTo(x - 25, y); tctx.lineTo(x + 25, y);
  tctx.moveTo(x, y - 25); tctx.lineTo(x, y + 25);
  tctx.stroke();
};
tctx.strokeStyle = '#111111';
tctx.lineWidth = 3;
crosshair(W * 0.05, H * 0.08);
crosshair(W * 0.95, H * 0.08);
crosshair(W * 0.05, H * 0.92);
crosshair(W * 0.95, H * 0.92);

// Premium Bold Typography
tctx.fillStyle = '#111111';
tctx.font = `bold ${W * 0.08}px "Space Grotesk", sans-serif`;
tctx.fillText('BREAK THE', W * 0.05, H * 0.25);
tctx.fillText('SURFACE', W * 0.05, H * 0.36);

// Vibrant Accent Text
tctx.fillStyle = '#ff4a1c';
tctx.font = `600 ${W * 0.02}px "Space Grotesk", sans-serif`;
tctx.fillText('/// INTERACTION PROTOCOLS:', W * 0.05, H * 0.44);

// Instructional Text
tctx.fillStyle = '#333333';
tctx.font = `500 ${W * 0.016}px "Space Grotesk", sans-serif`;
tctx.fillText('01. CLICK & DRAG TO SLASH THROUGH THE CANVAS', W * 0.05, H * 0.48);
tctx.fillText('02. DOUBLE CLICK TO SHATTER THE ENTIRE MESH', W * 0.05, H * 0.52);

// Editorial Metadata
tctx.fillStyle = '#555555';
tctx.font = `400 ${W * 0.015}px "Space Grotesk", sans-serif`;
tctx.fillText('REF. // 004-92A', W * 0.05, H * 0.85);
tctx.fillText('COORDINATES: 40.7128° N, 74.0060° W', W * 0.05, H * 0.88);
tctx.fillText('STATUS: ENCRYPTED. TEAR TO UNVEIL.', W * 0.05, H * 0.91);

// Massive, subtle background watermark
tctx.fillStyle = 'rgba(17, 17, 17, 0.03)';
tctx.font = `bold ${W * 0.4}px "Space Grotesk", sans-serif`;
tctx.fillText('01', W * 0.4, H * 0.75);

const texture = new THREE.CanvasTexture(texCanvas);
texture.anisotropy = renderer.capabilities.getMaxAnisotropy();

// --- GEOMETRY & PHYSICS ---
const geometry = new THREE.PlaneGeometry(WIDTH, HEIGHT, cols, rows);
const material = new THREE.MeshStandardMaterial({
  map: texture,
  side: THREE.DoubleSide,
  roughness: 0.5,
  metalness: 0.1,
  color: 0xffffff,
});
const plane = new THREE.Mesh(geometry, material);
plane.castShadow = true;
plane.receiveShadow = false; // Disable self-shadowing to prevent acne
scene.add(plane);

// Add a back wall to receive shadows
const bgGeo = new THREE.PlaneGeometry(WIDTH * 2, HEIGHT * 2);
const bgMat = new THREE.ShadowMaterial({ opacity: 0.4 });
const bgMesh = new THREE.Mesh(bgGeo, bgMat);
bgMesh.position.z = -15;
bgMesh.receiveShadow = true;
scene.add(bgMesh);

// Physics classes
class Point {
  constructor(x, y, z, index) {
    this.pos = new THREE.Vector3(x, y, z);
    this.prev = new THREE.Vector3(x, y, z);
    
    // Pin the top edge and top corners
    this.pinned = (y === HEIGHT/2); 
    this.index = index;
  }
  update() {
    if (this.pinned) return;
    const vel = this.pos.clone().sub(this.prev).multiplyScalar(FRICTION);
    this.prev.copy(this.pos);
    this.pos.add(vel);
    this.pos.y -= GRAVITY;
    this.pos.z -= GRAVITY * 0.1; // Fall slightly backward to cast shadows
  }
}

class Link {
  constructor(p1, p2) {
    this.p1 = p1;
    this.p2 = p2;
    this.dist = p1.pos.distanceTo(p2.pos);
    this.broken = false;
  }
  resolve() {
    if (this.broken) return;
    const diff = this.p1.pos.clone().sub(this.p2.pos);
    const d = diff.length();
    
    // We removed the auto-tear distance check here so the cloth's own weight 
    // doesn't instantly snap the top row of springs and drop the page!
    
    if (d === 0) return;
    const correction = diff.multiplyScalar((1 - this.dist / d) * 0.5 * STIFFNESS);
    if (!this.p1.pinned) this.p1.pos.sub(correction);
    if (!this.p2.pinned) this.p2.pos.add(correction);
  }
}

const points = [];
const links = [];
const grid = [];

// Initialize points based on PlaneGeometry vertices
const posAttr = geometry.attributes.position;
let idx = 0;
for (let y = 0; y <= rows; y++) {
  let row = [];
  for (let x = 0; x <= cols; x++) {
    const px = posAttr.getX(idx);
    const py = posAttr.getY(idx);
    const pz = posAttr.getZ(idx);
    
    const p = new Point(px, py, pz, idx);
    // Securely pin the entire perimeter to avoid sagging and tapering
    if (y === 0 || y === rows || x === 0 || x === cols) p.pinned = true;
    
    row.push(p);
    points.push(p);
    idx++;
  }
  grid.push(row);
}

const hLinks = []; 
const vLinks = []; 

for (let y = 0; y <= rows; y++) {
  hLinks[y] = [];
  vLinks[y] = [];
  for (let x = 0; x <= cols; x++) {
    if (x < cols) {
      const l = new Link(grid[y][x], grid[y][x+1]);
      links.push(l);
      hLinks[y][x] = l;
    }
    if (y < rows) {
      const l = new Link(grid[y][x], grid[y+1][x]);
      links.push(l);
      vLinks[y][x] = l;
    }
  }
}

// --- INTERACTION ---
const raycaster = new THREE.Raycaster();
const mouseVec = new THREE.Vector2(-1000, -1000);
const prevMouseVec = new THREE.Vector2(-1000, -1000);
let isDragging = false;
let totalDragDist = 0;
let mouse3D = new THREE.Vector3();
let prevMouse3D = new THREE.Vector3();
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

// Curtain collapse state
let curtainFalling = false;
let curtainStartTime = 0;

function getMouse3D(vec2) {
  raycaster.setFromCamera(vec2, camera);
  const target = new THREE.Vector3();
  raycaster.ray.intersectPlane(dragPlane, target);
  return target;
}

window.addEventListener('mousedown', (e) => {
  isDragging = true;
  totalDragDist = 0;
  mouseVec.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouseVec.y = -(e.clientY / window.innerHeight) * 2 + 1;
  prevMouseVec.copy(mouseVec);
});

window.addEventListener('mouseup', () => { isDragging = false; });

// Curtain collapse on double click — staged cinematic peel
window.addEventListener('dblclick', () => {
  if (curtainFalling) return; // only trigger once
  curtainFalling = true;
  curtainStartTime = performance.now();
  // Don't unpin anything yet — updatePhysics handles the progressive release
});

window.addEventListener('mousemove', (e) => {
  if (isDragging) {
    const newX = (e.clientX / window.innerWidth) * 2 - 1;
    const newY = -(e.clientY / window.innerHeight) * 2 + 1;
    totalDragDist += Math.abs(newX - mouseVec.x) + Math.abs(newY - mouseVec.y);
    mouseVec.x = newX;
    mouseVec.y = newY;
  }
});
window.addEventListener('touchstart', (e) => {
  isDragging = true;
  mouseVec.x = (e.touches[0].clientX / window.innerWidth) * 2 - 1;
  mouseVec.y = -(e.touches[0].clientY / window.innerHeight) * 2 + 1;
  prevMouseVec.copy(mouseVec);
}, { passive: true });
window.addEventListener('touchend', () => { isDragging = false; });
window.addEventListener('touchmove', (e) => {
  mouseVec.x = (e.touches[0].clientX / window.innerWidth) * 2 - 1;
  mouseVec.y = -(e.touches[0].clientY / window.innerHeight) * 2 + 1;
}, { passive: true });

// --- RENDER LOOP ---
function updateGeometry() {
  const positions = geometry.attributes.position.array;
  for (let i = 0; i < points.length; i++) {
    positions[i*3] = points[i].pos.x;
    positions[i*3+1] = points[i].pos.y;
    positions[i*3+2] = points[i].pos.z;
  }
  geometry.attributes.position.needsUpdate = true;
  geometry.computeVertexNormals();

  const indices = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const top = hLinks[y][x];
      const bottom = hLinks[y+1][x];
      const left = vLinks[y][x];
      const right = vLinks[y][x+1];
      
      // Face is intact only if all perimeter links are unbroken
      if (!top.broken && !bottom.broken && !left.broken && !right.broken) {
        const a = y * (cols + 1) + x;
        const b = y * (cols + 1) + x + 1;
        const c = (y + 1) * (cols + 1) + x;
        const d = (y + 1) * (cols + 1) + x + 1;
        
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }
  }
  geometry.setIndex(indices);
}

function updatePhysics() {
  points.forEach(p => p.update());

  // --- CINEMATIC CURTAIN COLLAPSE ---
  if (curtainFalling) {
    const elapsed = (performance.now() - curtainStartTime) * 0.001;

    // ── PHASE 1: Progressive pin release (top → bottom peel over 1.8s) ──
    // Rows release from top (y=0) to bottom (y=rows) like peeling tape
    const PEEL_DURATION = 3.5; // seconds to release all rows
    const releaseProgress = Math.min(elapsed / PEEL_DURATION, 1.0);
    const releasedRows = Math.floor(releaseProgress * (rows + 1));

    for (let y = 0; y <= Math.min(releasedRows, rows); y++) {
      for (let x = 0; x <= cols; x++) {
        const p = grid[y][x];
        if (p.pinned) {
          p.pinned = false;
          // Gentle seed impulse when this row releases — not a snap, a breath
          p.prev.y = p.pos.y + 0.15 + Math.random() * 0.1;
          p.prev.z = p.pos.z - (Math.random() - 0.3) * 0.25;
          p.prev.x = p.pos.x + (Math.random() - 0.5) * 0.08;
        }
      }
    }

    // ── PHASE 2: Slow-motion gravity + air resistance + flutter ──
    // Only apply forces to unpinned points that have been released
    const flutterAmp = Math.max(0, 1 - elapsed * 0.05); // ~20s decay — very long tail

    // Gravity ramps up slowly (ease-in) so the first moments are ultra-floaty
    const gravityEase = Math.min(1, elapsed * 0.12); // reaches full at ~8s
    const extraGravity = 0.02 * gravityEase;

    points.forEach(p => {
      if (p.pinned) return;

      // Slow, weighted gravity — featherlight
      p.pos.y -= extraGravity;

      // Air resistance — damp velocity so it doesn't accelerate too fast
      const vel = p.pos.clone().sub(p.prev);
      p.pos.sub(vel.multiplyScalar(0.04)); // 4% velocity damping per frame — floatier

      // Slow sweeping horizontal flutter — like a sheet catching air
      const xWave = Math.sin(elapsed * 3.5 + p.pos.y * 0.25 + p.pos.x * 0.1) * 0.18 * flutterAmp;
      p.pos.x += xWave;

      // Deep billowing Z ripple — slow, wide, cinematic
      const zRipple = Math.cos(elapsed * 2.5 + p.pos.x * 0.15 + p.pos.y * 0.12) * 0.22 * flutterAmp;
      p.pos.z += zRipple;

      // Secondary micro-crinkle — high-freq detail on top of the big wave
      const microCrinkle = Math.sin(elapsed * 8 + p.pos.x * 0.6 + p.pos.y * 0.4) * 0.04 * flutterAmp;
      p.pos.z += microCrinkle;
    });
  }

  if (isDragging && totalDragDist > 0.05) {
    mouse3D = getMouse3D(mouseVec);
    prevMouse3D = getMouse3D(prevMouseVec);
    
    // Narrow tear radius for a precise, clean slice
    const cutRadius = Math.max(SPACING_X, SPACING_Y) * 1.5;

    // 1. BREAK LINKS FIRST
    for (let i = 0; i < links.length; i++) {
      const l = links[i];
      if (l.broken) continue;
      const mid = l.p1.pos.clone().add(l.p2.pos).multiplyScalar(0.5);
      
      const mid2D = new THREE.Vector2(mid.x, mid.y);
      const m2D = new THREE.Vector2(mouse3D.x, mouse3D.y);
      const pm2D = new THREE.Vector2(prevMouse3D.x, prevMouse3D.y);
      
      const lineDist = pm2D.distanceTo(m2D);
      let distToLine = 0;
      if (lineDist === 0) {
        distToLine = mid2D.distanceTo(m2D);
      } else {
        const t = Math.max(0, Math.min(1, mid2D.clone().sub(pm2D).dot(m2D.clone().sub(pm2D)) / (lineDist * lineDist)));
        const proj = pm2D.clone().add(m2D.clone().sub(pm2D).multiplyScalar(t));
        distToLine = mid2D.distanceTo(proj);
      }
      
      if (distToLine < cutRadius) {
        l.broken = true;
      }
    }

    // 2. PUSH POINTS AWAY
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const dist2D = new THREE.Vector2(p.pos.x, p.pos.y).distanceTo(new THREE.Vector2(mouse3D.x, mouse3D.y));
      if (dist2D < cutRadius * 2.0) { // Keep the push radius slightly larger to curl the edges
        const dir = p.pos.clone().sub(mouse3D).normalize();
        dir.z += 1.5; // push FORWARD to look like peeled flaps
        dir.normalize();
        p.pos.add(dir.multiplyScalar(3.0)); // push them out of the way to reveal the hole
      }
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < links.length; j++) links[j].resolve();
  }
  
  prevMouseVec.copy(mouseVec);
}

function animate() {
  requestAnimationFrame(animate);
  updatePhysics();
  updateGeometry();
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
