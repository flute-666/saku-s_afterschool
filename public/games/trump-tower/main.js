(function () {
  "use strict";

  const Layout = window.TrumpTowerLayout;
  const SoundFX = window.TrumpTowerAudio;
  const CardFactory = window.TrumpTowerCards;

  const STORAGE_KEY = "trump_tower_best_v1";
  const DEFAULT_CAM_YAW = 0.34;
  const DEFAULT_CAM_PITCH = 0.27;
  const HOVER_HEIGHT = 0.32;
  const SETTLE_DURATION = 0.11;

  // DOM elements
  const canvas = document.getElementById("game-canvas");
  const floorEl = document.getElementById("stat-floor");
  const scoreEl = document.getElementById("stat-score");
  const bestEl = document.getElementById("stat-best");
  const stabilityValEl = document.getElementById("stat-stability");
  const stabilityBarEl = document.getElementById("stability-bar");
  const toastEl = document.getElementById("feedback-toast");
  const dropBtn = document.getElementById("drop-btn");
  const muteBtn = document.getElementById("mute-btn");
  const resetCamBtn = document.getElementById("reset-cam-btn");
  const startOverlay = document.getElementById("start-overlay");
  const startBtn = document.getElementById("start-btn");
  const gameoverOverlay = document.getElementById("gameover-overlay");
  const retryBtn = document.getElementById("retry-btn");
  const finalFloorEl = document.getElementById("final-floor");
  const finalScoreEl = document.getElementById("final-score");

  const sfx = new SoundFX();

  // Best score storage
  let bestScore = 0;
  try {
    bestScore = parseInt(localStorage.getItem(STORAGE_KEY) || "0", 10) || 0;
  } catch (e) {
    bestScore = 0;
  }
  bestEl.textContent = String(bestScore);

  function saveBest(val) {
    if (val > bestScore) {
      bestScore = val;
      bestEl.textContent = String(bestScore);
      try {
        localStorage.setItem(STORAGE_KEY, String(bestScore));
      } catch (e) {}
    }
  }

  // Three.js Setup
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x071912, 0.015);

  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 200);
  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // Lights
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xfff7ed, 0.95);
  dirLight.position.set(6, 12, 8);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 45;
  const shadowExtent = 7;
  dirLight.shadow.camera.left = -shadowExtent;
  dirLight.shadow.camera.right = shadowExtent;
  dirLight.shadow.camera.top = shadowExtent;
  dirLight.shadow.camera.bottom = -shadowExtent;
  scene.add(dirLight);
  scene.add(dirLight.target);

  const rimLight = new THREE.DirectionalLight(0x6ee7b7, 0.35);
  rimLight.position.set(-7, 6, -6);
  scene.add(rimLight);

  // Casino Table
  const tableGeo = new THREE.CylinderGeometry(8.5, 8.8, 0.6, 48);
  const tableMat = new THREE.MeshStandardMaterial({
    color: 0x0f3d2b,
    roughness: 0.88,
    metalness: 0.05
  });
  const tableMesh = new THREE.Mesh(tableGeo, tableMat);
  tableMesh.position.y = -0.3;
  tableMesh.receiveShadow = true;
  scene.add(tableMesh);

  const rimGeo = new THREE.TorusGeometry(8.55, 0.16, 12, 64);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.5, metalness: 0.2 });
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.rotation.x = Math.PI / 2;
  scene.add(rimMesh);

  // Subtle base mat marker on the felt so tower alignment is grounded
  const basePadGeo = new THREE.PlaneGeometry(2.35, 0.96);
  const basePadMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.08,
    depthWrite: false
  });
  const basePadMesh = new THREE.Mesh(basePadGeo, basePadMat);
  basePadMesh.rotation.x = -Math.PI / 2;
  basePadMesh.position.y = 0.002;
  scene.add(basePadMesh);

  const baseBorderEdges = new THREE.EdgesGeometry(basePadGeo);
  const baseBorderMat = new THREE.LineBasicMaterial({
    color: 0x6ee7b7,
    transparent: true,
    opacity: 0.28
  });
  const baseBorder = new THREE.LineSegments(baseBorderEdges, baseBorderMat);
  baseBorder.rotation.x = -Math.PI / 2;
  baseBorder.position.y = 0.003;
  scene.add(baseBorder);

  // Cards & Ghost Guide
  const cardFactory = new CardFactory(Layout);
  const towerGroup = new THREE.Group();
  scene.add(towerGroup);

  const ghost = cardFactory.createGhostMesh();
  ghost.mesh.visible = false;
  towerGroup.add(ghost.mesh);

  // Game State
  let gameState = "idle"; // idle | playing | collapsing | gameover
  let floor = 1;
  let score = 0;
  let stability = 100;
  let perfectCombo = 0;
  let placedCards = [];
  let settlingCards = [];
  let fallingPieces = [];

  let currentPairIdx = 0;
  let currentSide = 0;
  let activeCard = null;
  let swingPhase = 0;
  let swingSpeed = Layout.getSwingSpeed(1);
  let cumulativeLean = 0;
  let collapseTimeoutId = null;

  // Camera Orbit State
  let camYaw = DEFAULT_CAM_YAW;
  let camPitch = DEFAULT_CAM_PITCH;
  let camDist = 5.6;
  let zoomOffset = 0;
  let camTargetY = 0.7;

  let activePointerId = null;
  let dragMoved = false;
  let lastPointerX = 0;
  let lastPointerY = 0;

  function applyTransform(mesh, t) {
    mesh.position.set(t.x, t.y, t.z);
    mesh.rotation.set(t.rotX, t.rotY, t.rotZ);
  }

  function updateCamera(immediate = false) {
    const activeFloor = gameState === "idle" ? 2 : floor;
    const targetY = Math.max(0.65, (activeFloor - 1) * Layout.FLOOR_STEP_Y + 0.55);
    const desiredDist = Math.max(3.6, Math.min(14, 5.4 + activeFloor * 0.16 + zoomOffset));

    if (immediate) {
      camTargetY = targetY;
      camDist = desiredDist;
    } else {
      camTargetY += (targetY - camTargetY) * 0.08;
      camDist += (desiredDist - camDist) * 0.08;
    }

    const x = Math.sin(camYaw) * Math.cos(camPitch) * camDist;
    const y = camTargetY + Math.sin(camPitch) * camDist;
    const z = Math.cos(camYaw) * Math.cos(camPitch) * camDist;

    camera.position.set(x, Math.max(0.55, y), z);
    camera.lookAt(0, camTargetY, 0);

    // Keep shadow frustum centered on the active region of the tower
    dirLight.position.set(6, camTargetY + 11, 8);
    dirLight.target.position.set(0, camTargetY, 0);
    dirLight.target.updateMatrixWorld();
  }

  function showToast(text, color) {
    toastEl.textContent = text;
    toastEl.style.color = color;
    toastEl.classList.add("show");
    clearTimeout(toastEl._timer);
    toastEl._timer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, 900);
  }

  function updateHUD() {
    floorEl.textContent = String(floor);
    scoreEl.textContent = String(score);
    const st = Math.max(0, Math.round(stability));
    stabilityValEl.textContent = `${st}%`;
    stabilityBarEl.style.width = `${st}%`;
    if (st > 60) {
      stabilityBarEl.style.backgroundColor = "#34d399";
    } else if (st > 30) {
      stabilityBarEl.style.backgroundColor = "#fbbf24";
    } else {
      stabilityBarEl.style.backgroundColor = "#f87171";
    }
  }

  function clearTower() {
    clearTimeout(collapseTimeoutId);
    collapseTimeoutId = null;

    placedCards.forEach((m) => {
      if (m.parent) m.parent.remove(m);
    });
    placedCards = [];
    settlingCards = [];
    fallingPieces = [];

    if (activeCard) {
      if (activeCard.parent) activeCard.parent.remove(activeCard);
      activeCard = null;
    }

    towerGroup.rotation.set(0, 0, 0);
    towerGroup.position.set(0, 0, 0);
    ghost.mesh.visible = false;
  }

  function buildPreviewTower() {
    clearTower();
    for (let f = 1; f <= 2; f++) {
      for (let p = 0; p < Layout.PAIRS_PER_FLOOR; p++) {
        for (let s = 0; s < 2; s++) {
          const card = cardFactory.createCardMesh(s === 1);
          applyTransform(card, Layout.getCardTransform(f, p, s));
          towerGroup.add(card);
          placedCards.push(card);
        }
      }
      const bridges = Layout.getBridgeTransforms(f);
      bridges.forEach((bt) => {
        const bridge = cardFactory.createCardMesh(true);
        applyTransform(bridge, bt);
        towerGroup.add(bridge);
        placedCards.push(bridge);
      });
    }
  }

  function spawnActiveCard() {
    if (activeCard && activeCard.parent) {
      activeCard.parent.remove(activeCard);
    }

    // Left slant (side 0) shows front on -X; right slant (side 1) shows front on +X
    activeCard = cardFactory.createCardMesh(currentSide === 1);
    towerGroup.add(activeCard);

    const target = Layout.getCardTransform(floor, currentPairIdx, currentSide);
    ghost.mesh.visible = true;
    applyTransform(ghost.mesh, target);

    swingPhase = Math.random() * Math.PI * 2;
    swingSpeed = Layout.getSwingSpeed(floor);
  }

  function addBridgeCards(completedFloor) {
    const bridges = Layout.getBridgeTransforms(completedFloor);
    bridges.forEach((bt) => {
      const bridge = cardFactory.createCardMesh(true);
      bridge.position.set(bt.x, bt.y + 0.24, bt.z);
      bridge.rotation.set(bt.rotX, bt.rotY, bt.rotZ);
      towerGroup.add(bridge);
      placedCards.push(bridge);
      settlingCards.push({
        mesh: bridge,
        startY: bridge.position.y,
        targetY: bt.y,
        elapsed: 0,
        duration: SETTLE_DURATION
      });
    });
  }

  function startGame() {
    sfx.ensure();
    clearTower();
    cardFactory.resetDeck();

    gameState = "playing";
    floor = 1;
    score = 0;
    stability = 100;
    perfectCombo = 0;
    currentPairIdx = 0;
    currentSide = 0;
    cumulativeLean = 0;

    camYaw = DEFAULT_CAM_YAW;
    camPitch = DEFAULT_CAM_PITCH;
    zoomOffset = 0;
    updateCamera(true);

    dropBtn.disabled = false;
    startOverlay.classList.add("hidden");
    gameoverOverlay.classList.add("hidden");
    updateHUD();
    spawnActiveCard();
  }

  function triggerCollapse() {
    gameState = "collapsing";
    dropBtn.disabled = true;
    ghost.mesh.visible = false;

    if (activeCard) {
      placedCards.push(activeCard);
      activeCard = null;
    }

    sfx.playCollapse();
    showToast("崩壊！", "#f87171");

    // Bake towerGroup transform into world space so collapse starts seamlessly
    towerGroup.updateMatrixWorld(true);
    placedCards.forEach((mesh) => scene.attach(mesh));
    towerGroup.rotation.set(0, 0, 0);
    towerGroup.position.set(0, 0, 0);
    settlingCards = [];

    fallingPieces = placedCards.map((mesh) => {
      const outwardX = mesh.position.x * 1.4;
      return {
        mesh: mesh,
        vx: outwardX + (Math.random() - 0.5) * 3.8,
        vy: Math.random() * 2.4,
        vz: (Math.random() - 0.5) * 4.5,
        rx: (Math.random() - 0.5) * 8,
        ry: (Math.random() - 0.5) * 8,
        rz: (Math.random() - 0.5) * 8
      };
    });

    collapseTimeoutId = setTimeout(() => {
      gameState = "gameover";
      saveBest(score);
      const completedFloors = floor - 1;
      finalFloorEl.textContent = `${completedFloors} 段`;
      finalScoreEl.textContent = String(score);
      gameoverOverlay.classList.remove("hidden");
    }, 1450);
  }

  function dropCurrentCard() {
    if (gameState !== "playing" || !activeCard) return;
    sfx.ensure();

    const target = Layout.getCardTransform(floor, currentPairIdx, currentSide);
    const dx = activeCard.position.x - target.x;
    const result = Layout.evaluateDrop(dx, floor, perfectCombo);
    perfectCombo = result.nextCombo;

    if (result.quality === "perfect") {
      const comboLabel = perfectCombo > 1 ? ` x${perfectCombo}` : "";
      showToast(`PERFECT!${comboLabel} +4% 安定`, "#34d399");
    } else if (result.quality === "good") {
      showToast("GOOD", "#cbd5e1");
    } else {
      showToast("グラついた！", "#fbbf24");
    }

    sfx.playCard(result.quality, perfectCombo);

    // Snap rotation cleanly to target teepee angle; animate vertical settle
    const finalX = result.snapToTarget ? target.x : target.x + result.clampedDx;
    activeCard.position.x = finalX;
    activeCard.position.z = target.z;
    activeCard.rotation.set(target.rotX, target.rotY, target.rotZ);

    settlingCards.push({
      mesh: activeCard,
      startY: activeCard.position.y,
      targetY: target.y,
      elapsed: 0,
      duration: SETTLE_DURATION
    });

    placedCards.push(activeCard);
    activeCard = null;

    score += result.points;
    stability = Math.min(100, stability + result.stabilityDelta);
    cumulativeLean = Math.max(-0.08, Math.min(0.08, cumulativeLean + result.clampedDx * 0.04));
    updateHUD();

    if (stability <= 0) {
      triggerCollapse();
      return;
    }

    if (currentSide === 0) {
      currentSide = 1;
    } else {
      currentSide = 0;
      currentPairIdx += 1;
      if (currentPairIdx >= Layout.PAIRS_PER_FLOOR) {
        addBridgeCards(floor);
        sfx.playFloorComplete();
        score += floor * 100;
        floor += 1;
        currentPairIdx = 0;
        updateHUD();
        showToast(`${floor - 1}段目 完成！`, "#34d399");
      }
    }

    spawnActiveCard();
  }

  // Event Listeners
  dropBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    dropBtn.blur();
    dropCurrentCard();
  });

  startBtn.addEventListener("click", () => {
    startBtn.blur();
    startGame();
  });

  retryBtn.addEventListener("click", () => {
    retryBtn.blur();
    startGame();
  });

  muteBtn.addEventListener("click", () => {
    muteBtn.blur();
    const muted = sfx.toggleMute();
    muteBtn.textContent = muted ? "🔇 消音中" : "🔊 効果音";
  });

  resetCamBtn.addEventListener("click", () => {
    resetCamBtn.blur();
    camYaw = DEFAULT_CAM_YAW;
    camPitch = DEFAULT_CAM_PITCH;
    zoomOffset = 0;
  });

  window.addEventListener("keydown", (e) => {
    if (e.code !== "Space" && e.code !== "Enter") return;
    if (e.repeat) return;

    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === "A" || tag === "BUTTON") return;

    if (gameState === "playing") {
      e.preventDefault();
      dropCurrentCard();
    } else if (gameState === "idle" || gameState === "gameover") {
      e.preventDefault();
      startGame();
    }
  });

  // Pointer Orbit + Tap-to-Drop on canvas
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (activePointerId !== null) return;
    activePointerId = e.pointerId;
    dragMoved = false;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    if (canvas.setPointerCapture) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (err) {}
    }
  });

  window.addEventListener("pointermove", (e) => {
    if (e.pointerId !== activePointerId) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragMoved = true;
    }
    camYaw -= dx * 0.007;
    camPitch = Math.max(0.08, Math.min(0.85, camPitch + dy * 0.005));
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
  });

  function handlePointerEnd(e) {
    if (e.pointerId !== activePointerId) return;
    if (!dragMoved && gameState === "playing") {
      dropCurrentCard();
    }
    activePointerId = null;
  }

  window.addEventListener("pointerup", handlePointerEnd);
  window.addEventListener("pointercancel", (e) => {
    if (e.pointerId === activePointerId) {
      activePointerId = null;
    }
  });

  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoomOffset = Math.max(-1.6, Math.min(5.0, zoomOffset + e.deltaY * 0.003));
    },
    { passive: false }
  );

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Animation Loop
  let lastTime = performance.now();

  function updateSettlingCards(dt) {
    for (let i = settlingCards.length - 1; i >= 0; i--) {
      const item = settlingCards[i];
      item.elapsed += dt;
      const t = Math.min(1, item.elapsed / item.duration);
      const eased = 1 - Math.pow(1 - t, 3);
      item.mesh.position.y = item.startY + (item.targetY - item.startY) * eased;
      if (t >= 1) {
        settlingCards.splice(i, 1);
      }
    }
  }

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    updateSettlingCards(dt);

    if (gameState === "playing" && activeCard) {
      swingPhase += dt * swingSpeed;
      const target = Layout.getCardTransform(floor, currentPairIdx, currentSide);
      activeCard.position.x = target.x + Math.sin(swingPhase) * Layout.SWING_AMPLITUDE;
      activeCard.position.y = target.y + HOVER_HEIGHT + Math.abs(Math.cos(swingPhase)) * 0.05;
      activeCard.position.z = target.z;
      activeCard.rotation.set(0, 0, target.rotZ + Math.sin(swingPhase) * 0.045);

      // Pulse ghost guide subtly
      ghost.material.opacity = 0.20 + 0.08 * (0.5 + 0.5 * Math.sin(now * 0.006));

      // Subtle tower sway grounded on the table
      const swayStrength = ((100 - stability) / 100) * 0.025;
      const towerTilt = cumulativeLean * 0.2 + Math.sin(now * 0.004) * swayStrength;
      towerGroup.rotation.z = towerTilt;
      towerGroup.position.y = Math.sin(Math.abs(towerTilt)) * 1.07;
    } else if (gameState === "collapsing") {
      fallingPieces.forEach((p) => {
        p.vy -= 15 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.x += p.rx * dt;
        p.mesh.rotation.y += p.ry * dt;
        p.mesh.rotation.z += p.rz * dt;
        if (p.mesh.position.y < 0.06) {
          p.mesh.position.y = 0.06;
          p.vy = -p.vy * 0.28;
          p.vx *= 0.8;
          p.vz *= 0.8;
          p.rx *= 0.75;
          p.ry *= 0.75;
          p.rz *= 0.75;
        }
      });
    } else if (gameState === "idle") {
      camYaw += dt * 0.18;
    }

    updateCamera(false);
    renderer.render(scene, camera);
  }

  buildPreviewTower();
  updateCamera(true);
  lastTime = performance.now();
  requestAnimationFrame(animate);
})();
