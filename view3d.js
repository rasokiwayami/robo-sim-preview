// 3Dの表示。コートは ABU Robocon 2027 Appendix V1.1 の Figure 3.1〜3.10 の寸法どおり（単位 mm）。
// 機体だけは形が分からないので、600×600×400 の箱で描く（仮）。
// 位置は index.html と同じ ROSLIB の /sim/view と /msg/route から受け取る（公開版では記録の再生）。
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';

const M = 0.001;                                   // mm → m
const P = (x, y, z = 0) => new THREE.Vector3(x * M, z * M, -y * M);   // コートの (x, y, 高さ) → three の座標

// ---- 高さ（mm）。機体を載せる面 ----
function heightAt(x, y) {
  const inR = (x0, y0, x1, y1) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  if (inR(4000, 4000, 7000, 7000)) return 900;                       // L2
  if (inR(2500, 2500, 8500, 8500)) return 600;                       // L1
  for (const [x0, x1] of [[1500, 2500], [8500, 9500]]) {
    if (x < x0 || x > x1) continue;
    if (y >= 4700 && y <= 8200) return 600 * (8200 - y) / 3500;      // スロープ（受け渡し側が600、奥が0）
    if (y >= 3700 && y < 4700) return 600;                           // 受け渡し
    if (y >= 3400 && y < 3700) return 450;                           // 階段
    if (y >= 3100 && y < 3400) return 300;
    if (y >= 2800 && y < 3100) return 150;
  }
  return 0;
}

// ---- 部品 ----
const scene = new THREE.Scene();
scene.background = new THREE.Color('#f5f3ee');
const mat = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .85, metalness: 0 }, o));
function box(x0, y0, x1, y1, z0, z1, m) {          // 底面の範囲と高さの範囲で箱を置く
  const g = new THREE.BoxGeometry((x1 - x0) * M, (z1 - z0) * M, (y1 - y0) * M);
  const b = new THREE.Mesh(g, m);
  b.position.copy(P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  b.castShadow = b.receiveShadow = true;
  scene.add(b); return b;
}
const plate = (x0, y0, x1, y1, z, m) => box(x0, y0, x1, y1, z, z + 6, m);   // 床に描いた色の区画（厚さ6mmで描く）
function cyl(x, y, z0, h, d, m) {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(d / 2 * M, d / 2 * M, h * M, 32), m);
  c.position.copy(P(x, y, z0 + h / 2)); c.castShadow = true; scene.add(c); return c;
}
function ball(x, y, z, d, m) { const s = new THREE.Mesh(new THREE.SphereGeometry(d / 2 * M, 32, 16), m); s.position.copy(P(x, y, z + d / 2)); s.castShadow = true; scene.add(s); }
function ramp(x0, x1, m) {                          // y=4700 で高さ600、y=8200 で0 のくさび
  const s = new THREE.Shape(); s.moveTo(4700 * M, 0); s.lineTo(8200 * M, 0); s.lineTo(4700 * M, 600 * M); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: (x1 - x0) * M, bevelEnabled: false });
  const w = new THREE.Mesh(g, m);                   // Shape の (u, v) = (y, 高さ)、押し出しの向き = x
  w.rotation.y = Math.PI / 2;                       // y軸まわりに90°回すと、u（y）は three の -Z、押し出しの向きは +X になる
  w.position.set(x0 * M, 0, 0);
  w.castShadow = w.receiveShadow = true; scene.add(w); return w;
}
function label(text, x, y, z, size = 1) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), f = 44;
  g.font = `600 ${f}px -apple-system, "Hiragino Sans", sans-serif`;
  const w = Math.ceil(g.measureText(text).width) + 36; c.width = w; c.height = f + 26;
  g.font = `600 ${f}px -apple-system, "Hiragino Sans", sans-serif`;
  g.fillStyle = 'rgba(22,26,34,.82)'; g.beginPath(); g.roundRect(0, 0, w, c.height, c.height / 2); g.fill();
  g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 18, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }));
  const k = 0.0042 * size; s.scale.set(w * k, c.height * k, 1); s.position.copy(P(x, y, z)); s.renderOrder = 10;
  scene.add(s); return s;
}

// 色は公式の図の色を薄くしたもの（図の色は目安と付録に書いてある）
const C = {
  redGround: mat('#f7e4e0'), blueGround: mat('#e1eef4'),
  redL1: mat('#ffd9c7'), blueL1: mat('#cdeceb'), L2: mat('#d6d3cc'),
  redRamp: mat('#efa59a'), blueRamp: mat('#8fc4dc'), redStair: mat('#f2b3aa'), blueStair: mat('#a9d3e6'),
  transferR: mat('#fdb045'), transferB: mat('#5ab0f0'), fence: mat('#c8913f'), spot: mat('#2b7a46'),
  red: mat('#e3262a'), blue: mat('#2f43f5'), gray: mat('#d0cdc6'), pillar: mat('#c8913f'), mustika: mat('#ffd21f', { roughness: .35, metalness: .2 }),
};

// 地面（赤側と青側）
box(0, 0, 5500, 11000, -20, 0, C.redGround);
box(5500, 0, 11000, 11000, -20, 0, C.blueGround);
// 外周の柵（高さ100、厚さ50。コートの外側に立つ）
box(-50, -50, 11050, 0, 0, 100, C.fence); box(-50, 11000, 11050, 11050, 0, 100, C.fence);
box(-50, 0, 0, 11000, 0, 100, C.fence); box(11000, 0, 11050, 11000, 0, 100, C.fence);
// 中央の仕切り（地面。高さ50、厚さ30）。地面の共有区画とムスティカの柱の所は開いている
for (const [y0, y1] of [[0, 650], [1850, 2500], [8500, 9250], [10250, 11000]]) box(5485, y0, 5515, y1, 0, 50, C.fence);
// L1（6000角、高さ600）と L2（3000角、L1の上に300）
box(2500, 2500, 5500, 8500, 0, 600, C.redL1); box(5500, 2500, 8500, 8500, 0, 600, C.blueL1);
box(4000, 4000, 7000, 7000, 600, 900, C.L2);
// L1の縁の柵（L1の上、外周に沿って高さ50、厚さ30）。受け渡しの所（x=2500, 8500 の y 3700〜4700）だけ開いている
box(2500, 2500, 8500, 2530, 600, 650, C.fence); box(2500, 8470, 8500, 8500, 600, 650, C.fence);
for (const [x0, x1] of [[2500, 2530], [8470, 8500]]) { box(x0, 2530, x1, 3700, 600, 650, C.fence); box(x0, 4700, x1, 8470, 600, 650, C.fence); }
// L1の上の中央の仕切り（L1の共有区画とL2の所は開いている）
for (const [y0, y1] of [[3250, 4000], [7000, 7750]]) box(5485, y0, 5515, y1, 600, 650, C.fence);
// スロープ、受け渡し、階段（赤と青で対称）
ramp(1500, 2500, C.redRamp); ramp(8500, 9500, C.blueRamp);
box(1500, 3700, 2500, 4700, 0, 600, C.redL1); plate(1500, 3700, 2500, 4700, 600, C.transferR);
box(8500, 3700, 9500, 4700, 0, 600, C.blueL1); plate(8500, 3700, 9500, 4700, 600, C.transferB);
for (const [x0, x1, m] of [[1500, 2500, C.redStair], [8500, 9500, C.blueStair]])
  [[2800, 150], [3100, 300], [3400, 450]].forEach(([y0, h]) => box(x0, y0, x1, y0 + 300, 0, h, m));
// 建てる場所（500角）。L1の角、L1の共有区画（中央線上）、L2の角
for (const [x, y] of [[2500, 2500], [2500, 8000], [8000, 2500], [8000, 8000], [5250, 2500], [5250, 8000]]) plate(x, y, x + 500, y + 500, 606, C.spot);   // 共有区画の板の上に重ねる
for (const [x, y] of [[4000, 4000], [4000, 6500], [6500, 4000], [6500, 6500]]) plate(x, y, x + 500, y + 500, 900, C.spot);
plate(5000, 2500, 6000, 3250, 600, C.gray); plate(5000, 7750, 6000, 8500, 600, C.gray);           // L1の共有区画（750×1000）
plate(3300, 7800, 4000, 8500, 606, C.red); plate(7000, 7800, 7700, 8500, 606, C.blue);             // L1リトライ
plate(0, 10000, 2000, 11000, 0, C.red); plate(9000, 10000, 11000, 11000, 0, C.blue);               // ブロック置き場
plate(0, 0, 700, 700, 0, C.red); plate(800, 0, 1500, 700, 0, C.red);                                // スタート
plate(10300, 0, 11000, 700, 0, C.blue); plate(9500, 0, 10200, 700, 0, C.blue);
plate(4900, 650, 6100, 1850, 0, C.gray);                                                            // 地面の共有区画（スカイブロック）
for (let i = 1; i < 5; i++) { box(4900 + i * 240 - 5, 650, 4900 + i * 240 + 5, 1850, 6, 14, C.fence); box(4900, 650 + i * 240 - 5, 6100, 650 + i * 240 + 5, 6, 14, C.fence); }
plate(5000, 9250, 6000, 10250, 0, C.gray);                                                          // 地面の共有区画（ムスティカの柱）
cyl(5500, 9750, 0, 500, 270, C.pillar); ball(5500, 9750, 400, 210, C.mustika);                      // ムスティカの柱（高さ500）
cyl(5500, 5500, 900, 800, 270, C.pillar); ball(5500, 5500, 1600, 210, C.mustika);                    // 中央の柱（L2の上に800）

label('L1　高さ600', 3700, 6000, 700); label('L2　高さ900', 4800, 5500, 1050);
label('スロープ', 2000, 6800, 500); label('受け渡し', 900, 4200, 700); label('階段', 2000, 3050, 600);
label('ブロック置き場', 1000, 10500, 150, .9); label('スタート', 750, 350, 150, .9);

// ---- 機体（箱。形は仮） ----
const robot = new THREE.Group();
const body = new THREE.Mesh(new THREE.BoxGeometry(.6, .4, .6), mat('#1f5eff', { roughness: .5 }));
body.position.y = .2 + .03; body.castShadow = true; robot.add(body);
const nose = new THREE.Mesh(new THREE.BoxGeometry(.12, .02, .3), mat('#ffffff'));  // 前（+x）の目印
nose.position.set(.24, .441, 0); robot.add(nose);
for (const [dx, dz] of [[.27, .27], [.27, -.27], [-.27, .27], [-.27, -.27]]) {
  const w = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .03, 20), mat('#22262e'));
  w.position.set(dx, .03, dz); w.rotation.x = Math.PI / 2; w.rotation.y = Math.atan2(dz, dx) + Math.PI / 2; robot.add(w);
}
scene.add(robot);

// ---- 経路と走った跡 ----
const routeMat = mat('#f0a202', { roughness: .6 }), trailMat = mat('#6f9bff', { roughness: .6 });
function tube(pts, r, m) {                           // 線は WebGL では1pxにしかならないので、細い管で描く
  const path = new THREE.CurvePath();
  for (let i = 0; i < pts.length - 1; i++) if (pts[i].distanceToSquared(pts[i + 1]) > 1e-8) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
  if (!path.curves.length) return null;
  const t = new THREE.Mesh(new THREE.TubeGeometry(path, Math.max(2, path.curves.length * 2), r, 6, false), m); scene.add(t); return t;
}
let routeLine = null, trail = [], trailLine = null, trailDirty = false;
const lift = (x, y, d) => P(x, y, heightAt(x, y) + d);
function setRoute(pts) {
  if (routeLine) { scene.remove(routeLine); routeLine.geometry.dispose(); routeLine = null; }
  trail = []; trailDirty = true;                    // 新しい経路が来たら、走った跡も描き直す
  if (!pts || !pts.length) return;
  const v = []; for (let i = 0; i < pts.length; i++) {               // 段差の上下で線が浮かないよう、細かく分けて面に沿わせる
    const a = pts[i], b = pts[i + 1] || a, n = b === a ? 1 : Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 50);
    for (let k = 0; k < n; k++) v.push(lift(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n, 25));
  }
  routeLine = tube(v, .022, routeMat);
}
function pushTrail(x, y) {
  const last = trail[trail.length - 1];
  if (last && Math.hypot(last[0] - x, last[1] - y) > 800) trail = [];
  if (last && Math.hypot(last[0] - x, last[1] - y) < 30) return;
  trail.push([x, y]); if (trail.length > 3000) trail.shift();
  trailDirty = true;
}

// ---- 位置を受け取る ----
const ros = new ROSLIB.Ros({ url: 'ws://' + location.hostname + ':9090' });   // 公開版（記録の再生）では url は使わない
let pose = null;
new ROSLIB.Topic({ ros, name: '/sim/view' }).subscribe(m => {
  const v = m.data.split(',').map(Number); pose = { x: v[0], y: v[1], th: v[2] }; pushTrail(v[0], v[1]);
});
new ROSLIB.Topic({ ros, name: '/msg/route' }).subscribe(m => setRoute(m.route));
setInterval(() => {                                // 走った跡の管は、5回/秒だけ作り直す
  if (!trailDirty) return; trailDirty = false;
  if (trailLine) { scene.remove(trailLine); trailLine.geometry.dispose(); trailLine = null; }
  if (trail.length > 1) trailLine = tube(trail.map(([a, b]) => lift(a, b, 12)), .014, trailMat);
}, 200);
const up = new THREE.Vector3(0, 1, 0);
function placeRobot() {
  if (!pose) return;
  const { x, y, th } = pose, h = heightAt(x, y), d = 150;
  // 面の傾き（スロープの上だけ傾く）
  const n = new THREE.Vector3((heightAt(x - d, y) - heightAt(x + d, y)) / (2 * d), 1, -(heightAt(x, y - d) - heightAt(x, y + d)) / (2 * d));
  if (Math.abs(n.x) > .5 || Math.abs(n.z) > .5) n.set(0, 1, 0);     // 段差の縁では傾けない
  n.normalize();
  robot.position.copy(P(x, y, h));
  robot.quaternion.setFromUnitVectors(up, n).multiply(new THREE.Quaternion().setFromAxisAngle(up, th * Math.PI / 180));
}

// ---- 描画 ----
const cv2 = document.getElementById('cv'), wrap = cv2.parentElement;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.id = 'cv3'; renderer.domElement.style.borderRadius = '8px'; renderer.domElement.style.display = 'block';
wrap.insertBefore(renderer.domElement, cv2);
const camera = new THREE.PerspectiveCamera(38, 1, .05, 100);
camera.position.copy(P(-3400, -5200, 8600));
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(P(4200, 4600, 300)); controls.enableDamping = true; controls.maxPolarAngle = Math.PI * .49; controls.minDistance = 1.2; controls.maxDistance = 30;
controls.update();
scene.add(new THREE.HemisphereLight('#ffffff', '#d9d2c4', 1.6));
const sun = new THREE.DirectionalLight('#ffffff', 2.0); sun.position.set(-4, 12, 4); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = .02; Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
sun.target.position.copy(P(5500, 5500)); scene.add(sun, sun.target);

let on3d = true;
const btn = document.createElement('button');
btn.id = 'b_3d'; btn.style.cssText = 'padding:4px 10px;font-size:11.5px;border-radius:14px';
const legendBtn = document.getElementById('b_view'); legendBtn.parentElement.insertBefore(btn, legendBtn);
function apply() {
  btn.textContent = on3d ? '平面で見る' : '3Dで見る';
  renderer.domElement.style.display = on3d ? 'block' : 'none'; cv2.style.display = on3d ? 'none' : 'block';
  if (on3d) resize();
}
btn.onclick = () => { on3d = !on3d; apply(); };
const home = () => { camera.position.copy(P(-3400, -5200, 8600)); controls.target.copy(P(4200, 4600, 300)); };
follow = false; legendBtn.textContent = 'ロボットを追う';   // 3Dでは全体から始める
legendBtn.addEventListener('click', () => { if (!follow) home(); });   // 「全体を見る」で最初の視点へ戻す
function resize() {
  const w = parseFloat(cv2.style.width) || 800, h = parseFloat(cv2.style.height) || 800;
  renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', () => setTimeout(resize, 0));
apply(); setTimeout(resize, 50);

const tmp = new THREE.Vector3();
(function loop() {
  requestAnimationFrame(loop);
  placeRobot();
  if (on3d && typeof follow !== 'undefined' && follow && pose) {   // 「ロボットを追う」のときは、注視点を機体へ寄せる
    tmp.copy(robot.position); const dv = tmp.sub(controls.target).multiplyScalar(.06);
    controls.target.add(dv); camera.position.add(dv);
  }
  controls.update();
  if (on3d) renderer.render(scene, camera);
})();
