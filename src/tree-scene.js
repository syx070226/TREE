/**
 * src/tree-scene.js
 * 终极高定版 · 奢华黑金祖母绿 3D 梦幻流光圣诞树场景源码：
 * - 真实 3D 深度遮挡云杉树芯 (10,000 颗) + 蓬松丝绒祖母绿外层松针 (22,000 颗)，告别前后穿透杂乱感
 * - 11,000 颗高密度液态黄金双螺旋流光星河丝带 + 9,500 颗 24K 鎏金钻石星尘
 * - 96 颗全树高均匀错落悬挂的珠宝级烤漆琉璃圣诞球 (卡地亚红宝石/24K纯金/祖母绿/琥珀金 + 独立鎏金雕花球帽)
 * - 260 颗暖琥珀童话串灯 + 树下丝绒礼盒簇 + 温馨明亮手绘节日拍立得相框
 */
window.XmasTreeModules = window.XmasTreeModules || [];
(function registerSceneModule(factory) {
  window.XmasTreeModules.push(factory);
  factory((window.XmasTree = window.XmasTree || {}));
})(function initSceneModule(App) {
  "use strict";

  const TREE_BOTTOM = -5.85;
  const TREE_TOP = 6.05;
  const TREE_HEIGHT = TREE_TOP - TREE_BOTTOM;
  const TREE_BASE_RADIUS = 4.9;
  const TIER_COUNT = 9.0;

  function linearColor(hex) {
    return new THREE.Color(hex).convertSRGBToLinear();
  }

  function createGlowSpriteTexture() {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");
    const grad = ctx.createRadialGradient(64, 64, 1, 64, 64, 62);
    grad.addColorStop(0.0, "rgba(255, 248, 220, 1.0)");
    grad.addColorStop(0.2, "rgba(255, 212, 118, 0.85)");
    grad.addColorStop(0.5, "rgba(230, 152, 38, 0.24)");
    grad.addColorStop(1.0, "rgba(230, 152, 38, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function mergeSimpleGeometries(geoms) {
    let totalVerts = 0;
    const nonIndexed = geoms.map((g) => (g.index ? g.toNonIndexed() : g));
    for (const g of nonIndexed) {
      totalVerts += g.attributes.position.count;
    }
    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    let offset = 0;
    for (const g of nonIndexed) {
      const pos = g.attributes.position.array;
      const norm = g.attributes.normal.array;
      positions.set(pos, offset);
      normals.set(norm, offset);
      offset += pos.length;
      g.dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    return merged;
  }

  function createBaubleCrownCapGeometry(sphereRadius) {
    const capCyl = new THREE.CylinderGeometry(
      sphereRadius * 0.24,
      sphereRadius * 0.33,
      sphereRadius * 0.25,
      14
    );
    capCyl.translate(0, sphereRadius * 0.98, 0);

    const collar = new THREE.TorusGeometry(sphereRadius * 0.32, sphereRadius * 0.045, 8, 16);
    collar.rotateX(Math.PI / 2);
    collar.translate(0, sphereRadius * 0.87, 0);

    const loop = new THREE.TorusGeometry(sphereRadius * 0.15, sphereRadius * 0.03, 8, 16);
    loop.translate(0, sphereRadius * 1.2, 0);

    const merged = mergeSimpleGeometries([capCyl, collar, loop]);
    capCyl.dispose();
    collar.dispose();
    loop.dispose();
    return merged;
  }

  function sampleLayeredSprucePosition(hNorm, radialFill, angle) {
    const tierScaled = hNorm * TIER_COUNT;
    const tierIdx = Math.floor(tierScaled);
    const tierFrac = tierScaled - tierIdx;

    const tierFlare = 0.74 + 0.31 * Math.pow(1.0 - tierFrac, 0.76);
    const branchLobe = 1.0 + 0.065 * Math.cos(angle * 7.0 + tierIdx * 1.7);
    const coneEnvelope = Math.pow(1.0 - hNorm * 0.96, 0.86) * TREE_BASE_RADIUS;

    const r = coneEnvelope * tierFlare * branchLobe * radialFill;
    const droopY = -0.22 * Math.pow(radialFill, 1.8) * (1.0 - hNorm * 0.6);
    const y = TREE_BOTTOM + hNorm * TREE_HEIGHT + droopY;

    return new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
  }

  function sampleGalaxyScatterPosition(minR = 7.0, maxR = 21.0) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * 2.0 * Math.PI;
    const phi = Math.acos(2.0 * v - 1.0);
    const r = minR + Math.pow(Math.random(), 0.68) * (maxR - minR);
    return new THREE.Vector3(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi) * 0.68 + 0.3,
      r * Math.sin(phi) * Math.sin(theta)
    );
  }

  /* ===========================================================================
   * 温暖明亮手绘节日插画默认拍立得卡片
   * =========================================================================== */
  function drawIllustratedHolidayCard(typeIdx) {
    const c = document.createElement("canvas");
    c.width = 400;
    c.height = 400;
    const ctx = c.getContext("2d");

    // 温暖明亮的节日底色 (告别死黑背景，呈现童话绘本暖光质感)
    const palettes = [
      ["#245c3c", "#0e2919", "#ffd875"], // 翡翠暖松金树
      ["#7a1c2a", "#330910", "#ffe08a"], // 皇家红丝绒金礼
      ["#234670", "#0e1d33", "#ffde88"], // 暮蓝雪夜暖屋
      ["#6b4518", "#2b1a07", "#ffe699"], // 琥珀流金冬夜
      ["#2b4c6e", "#112033", "#ffd97d"], // 星月童话雪坡
      ["#5e223e", "#260b18", "#ffe094"]  // 浆果暖烛花环
    ];
    const [bgTop, bgBot, accent] = palettes[typeIdx % palettes.length];

    const grad = ctx.createRadialGradient(200, 155, 25, 200, 210, 285);
    grad.addColorStop(0, bgTop);
    grad.addColorStop(1, bgBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 400, 400);

    // 中心温暖烛光晕染
    const warmAura = ctx.createRadialGradient(200, 200, 10, 200, 200, 165);
    warmAura.addColorStop(0, "rgba(255, 210, 115, 0.25)");
    warmAura.addColorStop(1, "rgba(255, 210, 115, 0.0)");
    ctx.fillStyle = warmAura;
    ctx.fillRect(0, 0, 400, 400);

    for (let i = 0; i < 42; i++) {
      const x = ((i * 97 + typeIdx * 31) % 360) + 20;
      const y = ((i * 61 + typeIdx * 47) % 310) + 20;
      const r = (i % 3) * 1.2 + 1.2;
      ctx.fillStyle = i % 2 === 0 ? "rgba(255, 232, 158, 0.85)" : "rgba(255, 255, 255, 0.55)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 柔和奶油白雪坡
    ctx.fillStyle = "rgba(250, 244, 230, 0.28)";
    ctx.beginPath();
    ctx.ellipse(200, 382, 230, 72, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    if (typeIdx % 3 === 0) {
      const layers = [
        [200, 82, 68, 88],
        [200, 136, 98, 98],
        [200, 196, 128, 108]
      ];
      layers.forEach(([cx, topY, halfW, h], idx) => {
        const tg = ctx.createLinearGradient(cx, topY, cx, topY + h);
        tg.addColorStop(0, idx === 0 ? "#34a367" : "#268551");
        tg.addColorStop(1, "#124d2c");
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.moveTo(cx, topY);
        ctx.lineTo(cx - halfW, topY + h);
        ctx.lineTo(cx + halfW, topY + h);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 220, 128, 0.72)";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      });
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(200, 76, 15, 0, Math.PI * 2);
      ctx.fill();
      [[175, 175], [222, 195], [160, 255], [238, 265], [198, 232]].forEach(([bx, by], k) => {
        ctx.fillStyle = k % 2 === 0 ? "#ff4d5a" : "#ffd970";
        ctx.beginPath();
        ctx.arc(bx, by, 8.5, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (typeIdx % 3 === 1) {
      ctx.fillStyle = "#c92032";
      ctx.fillRect(122, 162, 156, 140);
      ctx.fillStyle = "#e32b3e";
      ctx.fillRect(114, 138, 172, 32);
      ctx.fillStyle = "#f2c864";
      ctx.fillRect(185, 138, 30, 164);
      ctx.fillRect(122, 218, 156, 26);
      ctx.strokeStyle = "#ffe08a";
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.ellipse(170, 124, 28, 17, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(230, 124, 28, 17, 0.35, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#754628";
      ctx.fillRect(126, 182, 148, 120);
      ctx.fillStyle = "#f7f2e6";
      ctx.beginPath();
      ctx.moveTo(200, 110);
      ctx.lineTo(102, 190);
      ctx.lineTo(298, 190);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffda75";
      ctx.shadowColor = "#ffb703";
      ctx.shadowBlur = 22;
      ctx.fillRect(152, 212, 38, 40);
      ctx.fillRect(210, 212, 38, 40);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#5c361e";
      ctx.lineWidth = 3;
      ctx.strokeRect(152, 212, 38, 40);
      ctx.strokeRect(210, 212, 38, 40);
    }
    ctx.restore();

    ctx.strokeStyle = "rgba(255, 220, 132, 0.58)";
    ctx.lineWidth = 3;
    ctx.strokeRect(16, 16, 368, 368);

    return c.toDataURL("image/jpeg", 0.9);
  }

  function generateDefaultPolaroidItems() {
    const captions = [
      "Christmas Eve ✦",
      "Sweet Gift ✦",
      "Cozy Winter ✦",
      "Golden Wish ✦",
      "Joy & Peace ✦",
      "Warm Memories ✦"
    ];
    return captions.map((cap, i) => ({
      id: "demo_" + i,
      dataUrl: drawIllustratedHolidayCard(i),
      caption: cap,
      isDemo: true
    }));
  }

  function buildPolaroidFrontTexture(imgEl, captionText) {
    const W = 512;
    const H = 620;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d");

    ctx.fillStyle = "#f2ead8";
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "#cca248";
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, W - 16, H - 16);

    const pad = 28;
    const boxW = W - pad * 2;
    const boxH = W - pad * 2;
    ctx.fillStyle = "#161c26";
    ctx.fillRect(pad, pad, boxW, boxH);

    if (imgEl && imgEl.width > 0 && imgEl.height > 0) {
      const imgRatio = imgEl.width / imgEl.height;
      let sx = 0, sy = 0, sw = imgEl.width, sh = imgEl.height;
      if (imgRatio > 1) {
        sw = imgEl.height;
        sx = (imgEl.width - sw) * 0.5;
      } else {
        sh = imgEl.width;
        sy = (imgEl.height - sh) * 0.5;
      }
      ctx.drawImage(imgEl, sx, sy, sw, sh, pad, pad, boxW, boxH);
    }

    const text = (captionText || "Merry Christmas ✦").trim();
    ctx.fillStyle = "#362710";
    ctx.font = "600 26px 'Georgia', 'KaiTi', 'STKaiti', 'PingFang SC', serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text.slice(0, 22), W / 2, pad + boxH + (H - pad - boxH) * 0.52);

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  /* ===========================================================================
   * 主场景构建
   * =========================================================================== */
  function createDreamyTreeScene(container) {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    const scene = new THREE.Scene();
    scene.background = linearColor(0x02040a);
    scene.fog = new THREE.FogExp2(0x02040a, 0.012);

    const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 220);
    camera.position.set(0, 0.35, 24.8);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance"
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(pixelRatio);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new THREE.RoomEnvironment();
    scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const composer = new THREE.EffectComposer(renderer);
    composer.addPass(new THREE.RenderPass(scene, camera));
    const bloomPass = new THREE.UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      1.16, // strength: 饱满丝滑的黄金流光光晕
      0.62, // radius: 梦幻柔光扩散
      0.72  // threshold: 精准保护松针、红金球与拍立得原色
    );
    composer.addPass(bloomPass);

    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.enablePan = false;
    controls.minDistance = 10;
    controls.maxDistance = 42;
    controls.maxPolarAngle = Math.PI * 0.72;
    controls.minPolarAngle = Math.PI * 0.24;
    controls.target.set(0, 0.25, 0);

    scene.add(new THREE.AmbientLight(0xffe8ba, 0.3));
    const topPointLight = new THREE.PointLight(0xffc952, 2.2, 34);
    topPointLight.position.set(0, TREE_TOP + 1.0, 2.0);
    scene.add(topPointLight);

    const warmKeyLight = new THREE.DirectionalLight(0xffe0a3, 0.95);
    warmKeyLight.position.set(10, 14, 16);
    scene.add(warmKeyLight);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const glowSpriteTex = createGlowSpriteTexture();

    /* -------------------------------------------------------------------------
     * 1A. 10,000 颗真实深度遮挡云杉树芯层 (赋予树身浓密厚重的 3D 实体遮挡，挡住背面照片不穿帮！)
     * ------------------------------------------------------------------------- */
    const CORE_COUNT = 10000;
    const coreGeo = new THREE.BufferGeometry();
    const coreTreePos = new Float32Array(CORE_COUNT * 3);
    const coreScatterPos = new Float32Array(CORE_COUNT * 3);
    const coreColors = new Float32Array(CORE_COUNT * 3);
    const coreSizes = new Float32Array(CORE_COUNT);
    const corePhases = new Float32Array(CORE_COUNT);

    const cDeepPineCore = linearColor(0x06240f);
    const cMidPineCore = linearColor(0x0d3d1a);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < CORE_COUNT; i++) {
      const hNorm = Math.pow(Math.random(), 1.02) * 0.96;
      const radial = 0.15 + 0.62 * Math.sqrt(Math.random());
      const angle = Math.random() * Math.PI * 2.0;

      const tPos = sampleLayeredSprucePosition(hNorm, radial, angle);
      const sPos = sampleGalaxyScatterPosition(7.0, 22.0);

      coreTreePos[i * 3] = tPos.x;
      coreTreePos[i * 3 + 1] = tPos.y;
      coreTreePos[i * 3 + 2] = tPos.z;

      coreScatterPos[i * 3] = sPos.x;
      coreScatterPos[i * 3 + 1] = sPos.y;
      coreScatterPos[i * 3 + 2] = sPos.z;

      tmpCol.copy(cDeepPineCore).lerp(cMidPineCore, radial / 0.77);
      coreColors[i * 3] = tmpCol.r;
      coreColors[i * 3 + 1] = tmpCol.g;
      coreColors[i * 3 + 2] = tmpCol.b;

      coreSizes[i] = 0.34 + (1.0 - hNorm * 0.5) * 0.24;
      corePhases[i] = Math.random() * Math.PI * 2.0;
    }

    coreGeo.setAttribute("position", new THREE.BufferAttribute(coreTreePos, 3));
    coreGeo.setAttribute("aScatterPos", new THREE.BufferAttribute(coreScatterPos, 3));
    coreGeo.setAttribute("aColor", new THREE.BufferAttribute(coreColors, 3));
    coreGeo.setAttribute("aSize", new THREE.BufferAttribute(coreSizes, 1));
    coreGeo.setAttribute("aPhase", new THREE.BufferAttribute(corePhases, 1));

    const coreMat = App.Shaders.createSolidSpruceCoreMaterial(pixelRatio);
    worldGroup.add(new THREE.Points(coreGeo, coreMat));

    /* -------------------------------------------------------------------------
     * 1B. 22,000 颗蓬松丝绒森林祖母绿外层松针 (饱满灵动的针叶质感)
     * ------------------------------------------------------------------------- */
    const NEEDLE_COUNT = 22000;
    const needleGeo = new THREE.BufferGeometry();
    const nTreePos = new Float32Array(NEEDLE_COUNT * 3);
    const nScatterPos = new Float32Array(NEEDLE_COUNT * 3);
    const nColors = new Float32Array(NEEDLE_COUNT * 3);
    const nSizes = new Float32Array(NEEDLE_COUNT);
    const nPhases = new Float32Array(NEEDLE_COUNT);
    const nFlowCoords = new Float32Array(NEEDLE_COUNT);
    const nRadials = new Float32Array(NEEDLE_COUNT);

    const cDeepPine = linearColor(0x082e14);
    const cForestEmerald = linearColor(0x135926);
    const cWarmSpruceTip = linearColor(0x257d38);
    const cGoldenOliveTip = linearColor(0x637d26);

    for (let i = 0; i < NEEDLE_COUNT; i++) {
      const hNorm = Math.pow(Math.random(), 1.05) * 0.99;
      const radial = 0.45 + 0.55 * Math.pow(Math.random(), 0.55);
      const angle = Math.random() * Math.PI * 2.0;

      const tPos = sampleLayeredSprucePosition(hNorm, radial, angle);
      tPos.x += (Math.random() - 0.5) * 0.16;
      tPos.y += (Math.random() - 0.5) * 0.14;
      tPos.z += (Math.random() - 0.5) * 0.16;

      const sPos = sampleGalaxyScatterPosition(6.5, 21.5);

      nTreePos[i * 3] = tPos.x;
      nTreePos[i * 3 + 1] = tPos.y;
      nTreePos[i * 3 + 2] = tPos.z;

      nScatterPos[i * 3] = sPos.x;
      nScatterPos[i * 3 + 1] = sPos.y;
      nScatterPos[i * 3 + 2] = sPos.z;

      const outerT = (radial - 0.45) / 0.55;
      tmpCol.copy(cDeepPine).lerp(cForestEmerald, Math.min(1.0, outerT * 1.4));
      if (outerT > 0.5) {
        tmpCol.lerp(cWarmSpruceTip, (outerT - 0.5) * 1.8);
      }
      if (Math.random() < 0.28 * outerT) {
        tmpCol.lerp(cGoldenOliveTip, 0.55);
      }

      nColors[i * 3] = tmpCol.r;
      nColors[i * 3 + 1] = tmpCol.g;
      nColors[i * 3 + 2] = tmpCol.b;

      nSizes[i] = 0.24 + Math.random() * 0.24;
      nPhases[i] = Math.random() * Math.PI * 2.0;
      nFlowCoords[i] = hNorm * 3.0 - angle / (Math.PI * 2.0);
      nRadials[i] = radial;
    }

    needleGeo.setAttribute("position", new THREE.BufferAttribute(nTreePos, 3));
    needleGeo.setAttribute("aScatterPos", new THREE.BufferAttribute(nScatterPos, 3));
    needleGeo.setAttribute("aColor", new THREE.BufferAttribute(nColors, 3));
    needleGeo.setAttribute("aSize", new THREE.BufferAttribute(nSizes, 1));
    needleGeo.setAttribute("aPhase", new THREE.BufferAttribute(nPhases, 1));
    needleGeo.setAttribute("aFlowCoord", new THREE.BufferAttribute(nFlowCoords, 1));
    needleGeo.setAttribute("aRadial", new THREE.BufferAttribute(nRadials, 1));

    const needleMat = App.Shaders.createEmeraldNeedleMaterial(pixelRatio);
    worldGroup.add(new THREE.Points(needleGeo, needleMat));

    /* -------------------------------------------------------------------------
     * 1C. 9,500 颗璀璨 24K 鎏金闪烁星尘
     * ------------------------------------------------------------------------- */
    const SPARKLE_COUNT = 9500;
    const sparkleGeo = new THREE.BufferGeometry();
    const sTreePos = new Float32Array(SPARKLE_COUNT * 3);
    const sScatterPos = new Float32Array(SPARKLE_COUNT * 3);
    const sColors = new Float32Array(SPARKLE_COUNT * 3);
    const sSizes = new Float32Array(SPARKLE_COUNT);
    const sPhases = new Float32Array(SPARKLE_COUNT);
    const sFlowCoords = new Float32Array(SPARKLE_COUNT);

    const sparklePalette = [
      new THREE.Color(1.08, 0.70, 0.15),
      new THREE.Color(1.18, 0.90, 0.40),
      new THREE.Color(1.06, 0.48, 0.09),
      new THREE.Color(0.95, 0.12, 0.14)
    ];

    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const hNorm = Math.pow(Math.random(), 0.98) * 0.992;
      const radial = 0.65 + 0.37 * Math.pow(Math.random(), 0.45);
      const angle = Math.random() * Math.PI * 2.0;

      const tPos = sampleLayeredSprucePosition(hNorm, radial, angle);
      const sPos = sampleGalaxyScatterPosition(6.0, 22.0);

      sTreePos[i * 3] = tPos.x;
      sTreePos[i * 3 + 1] = tPos.y;
      sTreePos[i * 3 + 2] = tPos.z;

      sScatterPos[i * 3] = sPos.x;
      sScatterPos[i * 3 + 1] = sPos.y;
      sScatterPos[i * 3 + 2] = sPos.z;

      const rPick = Math.random();
      const col =
        rPick < 0.54
          ? sparklePalette[0]
          : rPick < 0.82
            ? sparklePalette[1]
            : rPick < 0.94
              ? sparklePalette[2]
              : sparklePalette[3];
      sColors[i * 3] = col.r;
      sColors[i * 3 + 1] = col.g;
      sColors[i * 3 + 2] = col.b;

      sSizes[i] = 0.10 + Math.pow(Math.random(), 2.2) * 0.21;
      sPhases[i] = Math.random() * Math.PI * 2.0;
      sFlowCoords[i] = hNorm * 3.0 - angle / (Math.PI * 2.0);
    }

    sparkleGeo.setAttribute("position", new THREE.BufferAttribute(sTreePos, 3));
    sparkleGeo.setAttribute("aScatterPos", new THREE.BufferAttribute(sScatterPos, 3));
    sparkleGeo.setAttribute("aColor", new THREE.BufferAttribute(sColors, 3));
    sparkleGeo.setAttribute("aSize", new THREE.BufferAttribute(sSizes, 1));
    sparkleGeo.setAttribute("aPhase", new THREE.BufferAttribute(sPhases, 1));
    sparkleGeo.setAttribute("aFlowCoord", new THREE.BufferAttribute(sFlowCoords, 1));

    const sparkleMat = App.Shaders.createGoldenSparkleMaterial(pixelRatio);
    worldGroup.add(new THREE.Points(sparkleGeo, sparkleMat));

    /* -------------------------------------------------------------------------
     * 2. 11,000 颗高密度液态黄金双螺旋流光星河丝带 (凝聚成璀璨丝滑的流金光河！)
     * ------------------------------------------------------------------------- */
    const STREAM_COUNT = 11000;
    const streamGeo = new THREE.BufferGeometry();
    const stDummyPos = new Float32Array(STREAM_COUNT * 3);
    const stBaseT = new Float32Array(STREAM_COUNT);
    const stSpeed = new Float32Array(STREAM_COUNT);
    const stRibbonId = new Float32Array(STREAM_COUNT);
    const stSpread = new Float32Array(STREAM_COUNT * 3);
    const stScatter = new Float32Array(STREAM_COUNT * 3);
    const stColor = new Float32Array(STREAM_COUNT * 3);
    const stSize = new Float32Array(STREAM_COUNT);

    const streamLiquidGold = new THREE.Color(1.22, 0.80, 0.20);
    const streamChampagne = new THREE.Color(1.32, 1.04, 0.52);
    const streamAmber = new THREE.Color(1.12, 0.58, 0.12);

    for (let i = 0; i < STREAM_COUNT; i++) {
      stBaseT[i] = Math.random();
      stSpeed[i] = 0.036 + Math.random() * 0.04;
      const ribId = i % 3 === 0 ? 1.0 : 0.0;
      stRibbonId[i] = ribId;

      const g1 = (Math.random() + Math.random() + Math.random()) / 3.0 - 0.5;
      const g2 = (Math.random() + Math.random() + Math.random()) / 3.0 - 0.5;
      const g3 = (Math.random() + Math.random() + Math.random()) / 3.0 - 0.5;
      const bandWidth = ribId === 0.0 ? 0.38 : 0.30;
      stSpread[i * 3] = g1 * bandWidth;
      stSpread[i * 3 + 1] = g2 * bandWidth * 0.72;
      stSpread[i * 3 + 2] = g3 * bandWidth;

      const ringA = Math.random() * Math.PI * 2.0;
      const ringR = 8.0 + Math.random() * 12.5;
      stScatter[i * 3] = Math.cos(ringA) * ringR;
      stScatter[i * 3 + 1] = (Math.random() - 0.5) * 6.5 + Math.sin(ringA * 2.0) * 1.4;
      stScatter[i * 3 + 2] = Math.sin(ringA) * ringR;

      const col = i % 3 === 0 ? streamChampagne : i % 5 === 0 ? streamAmber : streamLiquidGold;
      stColor[i * 3] = col.r;
      stColor[i * 3 + 1] = col.g;
      stColor[i * 3 + 2] = col.b;

      stSize[i] = 0.11 + Math.pow(Math.random(), 2.0) * 0.21;
    }

    streamGeo.setAttribute("position", new THREE.BufferAttribute(stDummyPos, 3));
    streamGeo.setAttribute("aBaseT", new THREE.BufferAttribute(stBaseT, 1));
    streamGeo.setAttribute("aSpeed", new THREE.BufferAttribute(stSpeed, 1));
    streamGeo.setAttribute("aRibbonId", new THREE.BufferAttribute(stRibbonId, 1));
    streamGeo.setAttribute("aSpread", new THREE.BufferAttribute(stSpread, 3));
    streamGeo.setAttribute("aScatterPos", new THREE.BufferAttribute(stScatter, 3));
    streamGeo.setAttribute("aColor", new THREE.BufferAttribute(stColor, 3));
    streamGeo.setAttribute("aSize", new THREE.BufferAttribute(stSize, 1));

    const streamMat = App.Shaders.createStardustRibbonStreamMaterial(
      pixelRatio,
      TREE_BOTTOM,
      TREE_HEIGHT,
      TREE_BASE_RADIUS
    );
    worldGroup.add(new THREE.Points(streamGeo, streamMat));

    /* -------------------------------------------------------------------------
     * 3. 96 颗全树高均匀错落分布的珠宝级烤漆圣诞球 + 鎏金雕花球帽
     * ------------------------------------------------------------------------- */
    const BAUBLE_RADIUS = 0.185;
    const baubleSphereGeo = new THREE.SphereGeometry(BAUBLE_RADIUS, 28, 22);
    const baubleCapGeo = createBaubleCrownCapGeometry(BAUBLE_RADIUS);

    const jewelBaubleMat = App.Shaders.createLuxuryJewelBaubleMaterial();
    const goldCapMat = new THREE.MeshStandardMaterial({
      color: linearColor(0xd4a638),
      metalness: 0.88,
      roughness: 0.22,
      envMapIntensity: 0.45
    });

    const jewelPalette = [
      linearColor(0xc20e20), // 卡地亚深红宝石
      linearColor(0xdea020), // 24K 奢华纯金
      linearColor(0xa60b19), // 勃艮第红丝绒
      linearColor(0xebc052), // 璀璨香槟金
      linearColor(0x0e6330), // 皇家深祖母绿
      linearColor(0xc9702c)  // 暖琥珀古铜金
    ];

    const baublePlacements = [];
    const goldenAngle = 2.3999632;
    const TARGET_BAUBLES = 96;

    for (let i = 0; i < TARGET_BAUBLES; i++) {
      const u = (i + 0.5) / TARGET_BAUBLES;
      const hNorm = 0.05 + (1.0 - Math.sqrt(1.0 - u * 0.95)) * 0.88;
      const angle = i * goldenAngle;
      const radial = 0.94 + (i % 3) * 0.028;
      const pos = sampleLayeredSprucePosition(hNorm, radial, angle);
      pos.y -= 0.06;

      const scale = (0.82 + (i % 4) * 0.11) * (1.06 - hNorm * 0.35);
      baublePlacements.push({
        treePos: pos,
        scatterPos: sampleGalaxyScatterPosition(7.2, 20.0),
        curPos: pos.clone(),
        treeScale: scale,
        scatterScale: scale * 1.18,
        curScale: scale,
        phase: Math.random() * Math.PI * 2.0,
        lerpRate: 2.4 + Math.random() * 1.6,
        swayAngle: (Math.random() - 0.5) * 0.13,
        color: jewelPalette[i % jewelPalette.length]
      });
    }

    const BAUBLE_COUNT = baublePlacements.length;
    const baubleSphereMesh = new THREE.InstancedMesh(baubleSphereGeo, jewelBaubleMat, BAUBLE_COUNT);
    const baubleCapMesh = new THREE.InstancedMesh(baubleCapGeo, goldCapMat, BAUBLE_COUNT);
    baubleSphereMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    baubleCapMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const dummyObj = new THREE.Object3D();
    for (let i = 0; i < BAUBLE_COUNT; i++) {
      const b = baublePlacements[i];
      dummyObj.position.copy(b.curPos);
      dummyObj.rotation.set(0, i * 0.7, b.swayAngle);
      dummyObj.scale.setScalar(b.curScale);
      dummyObj.updateMatrix();
      baubleSphereMesh.setMatrixAt(i, dummyObj.matrix);
      baubleCapMesh.setMatrixAt(i, dummyObj.matrix);
      baubleSphereMesh.setColorAt(i, b.color);
    }
    if (baubleSphereMesh.instanceColor) baubleSphereMesh.instanceColor.needsUpdate = true;
    worldGroup.add(baubleSphereMesh);
    worldGroup.add(baubleCapMesh);

    /* -------------------------------------------------------------------------
     * 4. 260 颗璀璨暖琥珀童话串灯
     * ------------------------------------------------------------------------- */
    const FAIRY_COUNT = 260;
    const fairyGeo = new THREE.SphereGeometry(0.058, 10, 10);
    const fairyMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.45, 1.0, 0.34)
    });
    const fairyMesh = new THREE.InstancedMesh(fairyGeo, fairyMat, FAIRY_COUNT);
    fairyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const fairyItems = [];

    for (let i = 0; i < FAIRY_COUNT; i++) {
      const hNorm = 0.03 + (i / FAIRY_COUNT) * 0.94;
      const angle = hNorm * Math.PI * 2.0 * 3.8 + (i % 2) * Math.PI + Math.sin(i) * 0.32;
      const tPos = sampleLayeredSprucePosition(hNorm, 0.98, angle);
      fairyItems.push({
        treePos: tPos,
        scatterPos: sampleGalaxyScatterPosition(6.8, 21.0),
        curPos: tPos.clone(),
        phase: Math.random() * Math.PI * 2.0
      });
      dummyObj.position.copy(tPos);
      dummyObj.rotation.set(0, 0, 0);
      dummyObj.scale.setScalar(1.0);
      dummyObj.updateMatrix();
      fairyMesh.setMatrixAt(i, dummyObj.matrix);
    }
    worldGroup.add(fairyMesh);

    /* -------------------------------------------------------------------------
     * 5. 树干与树下高饱和奢华丝绒礼盒簇
     * ------------------------------------------------------------------------- */
    const baseDecorGroup = new THREE.Group();
    const trunkMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.46, 1.1, 16),
      new THREE.MeshStandardMaterial({
        color: linearColor(0x2e190b),
        roughness: 0.88,
        metalness: 0.05,
        envMapIntensity: 0.15
      })
    );
    trunkMesh.position.set(0, TREE_BOTTOM - 0.25, 0);
    baseDecorGroup.add(trunkMesh);

    const giftConfigs = [
      { pos: [-1.35, TREE_BOTTOM - 0.38, 1.25], size: [0.78, 0.64, 0.78], boxCol: 0x990f1c, ribCol: 0xd9a636, rotY: 0.35 },
      { pos: [1.45, TREE_BOTTOM - 0.44, 1.10], size: [0.68, 0.54, 0.68], boxCol: 0x0d4526, ribCol: 0xe3b648, rotY: -0.42 },
      { pos: [0.22, TREE_BOTTOM - 0.48, 1.72], size: [0.58, 0.45, 0.54], boxCol: 0xb88422, ribCol: 0x8f0d19, rotY: 0.18 },
      { pos: [-0.82, TREE_BOTTOM - 0.48, -1.45], size: [0.70, 0.52, 0.70], boxCol: 0x850e1a, ribCol: 0xe3b648, rotY: 0.8 },
      { pos: [1.18, TREE_BOTTOM - 0.46, -1.28], size: [0.64, 0.50, 0.64], boxCol: 0x102f45, ribCol: 0xe3b648, rotY: -0.6 }
    ];

    giftConfigs.forEach((cfg) => {
      const [gx, gy, gz] = cfg.size;
      const gGroup = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(gx, gy, gz),
        new THREE.MeshStandardMaterial({
          color: linearColor(cfg.boxCol),
          roughness: 0.42,
          metalness: 0.2,
          envMapIntensity: 0.25
        })
      );
      gGroup.add(box);
      const ribMat = new THREE.MeshStandardMaterial({
        color: linearColor(cfg.ribCol),
        roughness: 0.22,
        metalness: 0.85,
        envMapIntensity: 0.55
      });
      gGroup.add(new THREE.Mesh(new THREE.BoxGeometry(gx * 1.02, gy * 1.02, gz * 0.16), ribMat));
      gGroup.add(new THREE.Mesh(new THREE.BoxGeometry(gx * 0.16, gy * 1.02, gz * 1.02), ribMat));
      gGroup.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      gGroup.rotation.y = cfg.rotY;
      baseDecorGroup.add(gGroup);
    });
    worldGroup.add(baseDecorGroup);

    /* -------------------------------------------------------------------------
     * 6. 树顶雕塑级立体八芒伯利恒金星
     * ------------------------------------------------------------------------- */
    function createEightRayStarGeometry(majorR, minorR, innerR) {
      const shape = new THREE.Shape();
      const pts = 16;
      for (let i = 0; i < pts; i++) {
        const r = i % 4 === 0 ? majorR : i % 2 === 0 ? minorR : innerR;
        const a = (i / pts) * Math.PI * 2.0 - Math.PI / 2.0;
        const x = Math.cos(a) * r;
        const y = -Math.sin(a) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.11,
        bevelEnabled: true,
        bevelSegments: 3,
        steps: 1,
        bevelSize: 0.05,
        bevelThickness: 0.07
      });
      geo.center();
      return geo;
    }

    const crownStarGroup = new THREE.Group();
    const starMat = new THREE.MeshStandardMaterial({
      color: linearColor(0xffd666),
      metalness: 0.88,
      roughness: 0.15,
      emissive: new THREE.Color(1.25, 0.86, 0.24),
      emissiveIntensity: 0.95
    });
    const starGeo = createEightRayStarGeometry(0.82, 0.48, 0.21);
    const mainStarMesh = new THREE.Group();
    const starPlaneA = new THREE.Mesh(starGeo, starMat);
    const starPlaneB = new THREE.Mesh(starGeo, starMat);
    starPlaneB.rotation.y = Math.PI / 2;
    mainStarMesh.add(starPlaneA, starPlaneB);
    crownStarGroup.add(mainStarMesh);

    const starHaloSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowSpriteTex,
        color: new THREE.Color(1.22, 0.88, 0.30),
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    starHaloSprite.scale.set(3.2, 3.2, 1.0);
    crownStarGroup.add(starHaloSprite);

    const starStreakSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowSpriteTex,
        color: new THREE.Color(1.3, 1.02, 0.48),
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    starStreakSprite.scale.set(6.2, 0.42, 1.0);
    crownStarGroup.add(starStreakSprite);

    const crownTreePos = new THREE.Vector3(0, TREE_TOP + 0.68, 0);
    const crownScatterPos = new THREE.Vector3(0, 0.8, 0);
    crownStarGroup.position.copy(crownTreePos);
    worldGroup.add(crownStarGroup);

    /* -------------------------------------------------------------------------
     * 7. 树底流金涟漪星环
     * ------------------------------------------------------------------------- */
    const groundHaloGeo = new THREE.PlaneGeometry(14.0, 14.0);
    groundHaloGeo.rotateX(-Math.PI / 2);
    const groundHaloMat = App.Shaders.createGroundHaloMaterial();
    const groundHaloMesh = new THREE.Mesh(groundHaloGeo, groundHaloMat);
    groundHaloMesh.position.set(0, TREE_BOTTOM - 0.72, 0);
    worldGroup.add(groundHaloMesh);

    /* -------------------------------------------------------------------------
     * 8. 静谧冬夜飘雪与缓升流金萤火
     * ------------------------------------------------------------------------- */
    const SNOW_COUNT = 720;
    const snowGeo = new THREE.BufferGeometry();
    const snowPositions = new Float32Array(SNOW_COUNT * 3);
    const snowSpeeds = new Float32Array(SNOW_COUNT);
    const snowColors = new Float32Array(SNOW_COUNT * 3);
    for (let i = 0; i < SNOW_COUNT; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 58;
      snowPositions[i * 3 + 1] = (Math.random() - 0.5) * 38;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 46;
      const isGoldMote = i % 3 === 0;
      snowSpeeds[i] = isGoldMote ? -(0.28 + Math.random() * 0.48) : 0.55 + Math.random() * 1.1;
      if (isGoldMote) {
        snowColors[i * 3] = 1.05;
        snowColors[i * 3 + 1] = 0.75;
        snowColors[i * 3 + 2] = 0.24;
      } else {
        snowColors[i * 3] = 0.75;
        snowColors[i * 3 + 1] = 0.82;
        snowColors[i * 3 + 2] = 0.95;
      }
    }
    snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPositions, 3));
    snowGeo.setAttribute("color", new THREE.BufferAttribute(snowColors, 3));
    const snowMat = new THREE.PointsMaterial({
      size: 0.21,
      map: glowSpriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    scene.add(new THREE.Points(snowGeo, snowMat));

    /* -------------------------------------------------------------------------
     * 9. 双面高清展示的鎏金框拍立得挂饰
     * ------------------------------------------------------------------------- */
    const polaroidGroup = new THREE.Group();
    worldGroup.add(polaroidGroup);

    const goldRimMat = new THREE.MeshStandardMaterial({
      color: linearColor(0xd4a63a),
      metalness: 0.88,
      roughness: 0.22,
      envMapIntensity: 0.45
    });

    const cardFrameGeo = new THREE.BoxGeometry(1.06, 1.28, 0.038);
    const cardFaceGeo = new THREE.PlaneGeometry(0.99, 1.21);

    let polaroidOrnaments = [];
    let activeDisplayPhotos = [];
    let focusedOrnamentIdx = 0;
    let currentMode = "TREE";
    let morphProgress = 0.0;

    function clearPolaroidOrnaments() {
      for (const item of polaroidOrnaments) {
        if (item.frontMat && item.frontMat.map) item.frontMat.map.dispose();
        if (item.frontMat) item.frontMat.dispose();
        polaroidGroup.remove(item.meshGroup);
      }
      polaroidOrnaments = [];
    }

    function loadImageElement(src) {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      });
    }

    async function rebuildPolaroidOrnaments(userPhotos) {
      const sourceList =
        userPhotos && userPhotos.length > 0 ? userPhotos : generateDefaultPolaroidItems();
      activeDisplayPhotos = sourceList;

      const loadedImgs = await Promise.all(sourceList.map((p) => loadImageElement(p.dataUrl)));
      clearPolaroidOrnaments();

      const minCardsOnTree = 9;
      const totalCards =
        sourceList.length >= minCardsOnTree
          ? Math.min(sourceList.length, 40)
          : Math.min(10, sourceList.length * Math.ceil(minCardsOnTree / sourceList.length));

      const dummyLook = new THREE.Object3D();

      for (let i = 0; i < totalCards; i++) {
        const srcIdx = i % sourceList.length;
        const photoItem = sourceList[srcIdx];
        const imgEl = loadedImgs[srcIdx];

        const frontTex = buildPolaroidFrontTexture(imgEl, photoItem.caption);
        // 温润明亮且严格低于 0.72 Bloom 阈值，画面鲜活清晰！
        const frontMat = new THREE.MeshBasicMaterial({
          map: frontTex,
          color: new THREE.Color(0.55, 0.53, 0.50)
        });

        const cardHolder = new THREE.Group();
        cardHolder.add(new THREE.Mesh(cardFrameGeo, goldRimMat));

        const frontMesh = new THREE.Mesh(cardFaceGeo, frontMat);
        frontMesh.position.z = 0.022;
        frontMesh.userData.ornamentIndex = i;
        cardHolder.add(frontMesh);

        const backMesh = new THREE.Mesh(cardFaceGeo, frontMat);
        backMesh.rotation.y = Math.PI;
        backMesh.position.z = -0.022;
        backMesh.userData.ornamentIndex = i;
        cardHolder.add(backMesh);

        const t = (i + 0.5) / totalCards;
        const hNorm = 0.12 + t * 0.58;
        const angle = i * goldenAngle + 0.6;
        const treePos = sampleLayeredSprucePosition(hNorm, 1.04, angle);

        dummyLook.position.copy(treePos);
        dummyLook.lookAt(treePos.x * 2.0, treePos.y + 0.52, treePos.z * 2.0);
        dummyLook.rotateZ(((i % 3) - 1) * 0.07);
        const treeQuat = dummyLook.quaternion.clone();

        const sAngle = (i / totalCards) * Math.PI * 2.0 + (i % 3) * 0.35;
        const sRadius = 7.5 + (i % 4) * 2.4;
        const sY = (i / Math.max(1, totalCards - 1) - 0.5) * 9.2 + 0.4;
        const scatterPos = new THREE.Vector3(
          Math.cos(sAngle) * sRadius,
          sY,
          Math.sin(sAngle) * sRadius
        );
        dummyLook.position.copy(scatterPos);
        dummyLook.lookAt(0, sY * 0.4, 25);
        const scatterQuat = dummyLook.quaternion.clone();

        cardHolder.position.copy(treePos);
        cardHolder.quaternion.copy(treeQuat);

        polaroidGroup.add(cardHolder);
        polaroidOrnaments.push({
          meshGroup: cardHolder,
          frontMesh,
          backMesh,
          frontMat,
          photoSourceIndex: srcIdx,
          treePos,
          treeQuat,
          scatterPos,
          scatterQuat,
          treeScale: 0.9,
          scatterScale: 1.45,
          phase: Math.random() * Math.PI * 2.0
        });
      }

      if (focusedOrnamentIdx >= polaroidOrnaments.length) {
        focusedOrnamentIdx = 0;
      }
    }

    function selectClosestOrnamentToCamera() {
      let bestIdx = 0;
      let bestDist = Infinity;
      const worldPos = new THREE.Vector3();
      for (let i = 0; i < polaroidOrnaments.length; i++) {
        polaroidOrnaments[i].meshGroup.getWorldPosition(worldPos);
        const d = worldPos.distanceTo(camera.position);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      return bestIdx;
    }

    /* -------------------------------------------------------------------------
     * 10. 动画循环
     * ------------------------------------------------------------------------- */
    const clock = new THREE.Clock();
    const tmpVec3 = new THREE.Vector3();
    const focusWorldTarget = new THREE.Vector3();
    const focusLocalTarget = new THREE.Vector3();
    const invWorldQuat = new THREE.Quaternion();
    const targetCardQuat = new THREE.Quaternion();

    function updateFrame(handControlState) {
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      const targetMorph = currentMode === "TREE" ? 0.0 : 1.0;
      morphProgress += (targetMorph - morphProgress) * Math.min(1.0, dt * 3.2);

      coreMat.uniforms.uTime.value = elapsed;
      coreMat.uniforms.uMorph.value = morphProgress;

      needleMat.uniforms.uTime.value = elapsed;
      needleMat.uniforms.uMorph.value = morphProgress;

      sparkleMat.uniforms.uTime.value = elapsed;
      sparkleMat.uniforms.uMorph.value = morphProgress;

      streamMat.uniforms.uTime.value = elapsed;
      streamMat.uniforms.uMorph.value = morphProgress;

      jewelBaubleMat.uniforms.uTime.value = elapsed;

      groundHaloMat.uniforms.uTime.value = elapsed;
      groundHaloMat.uniforms.uOpacity.value = Math.max(0.0, 1.0 - morphProgress * 1.3);

      const baseScale = Math.max(0.001, 1.0 - morphProgress * 1.25);
      baseDecorGroup.scale.setScalar(baseScale);
      baseDecorGroup.visible = baseScale > 0.01;

      if (currentMode === "FOCUS") {
        worldGroup.rotation.x += (0 - worldGroup.rotation.x) * Math.min(1.0, dt * 3.0);
      } else if (handControlState && handControlState.detected) {
        const targetRotYSpeed = handControlState.normX * 1.65;
        const targetTiltX = handControlState.normY * 0.25;
        worldGroup.rotation.y += targetRotYSpeed * dt;
        worldGroup.rotation.x += (targetTiltX - worldGroup.rotation.x) * Math.min(1.0, dt * 4.0);
      } else {
        const autoSpeed = currentMode === "TREE" ? 0.22 : 0.1;
        worldGroup.rotation.y += autoSpeed * dt;
        worldGroup.rotation.x += (0 - worldGroup.rotation.x) * Math.min(1.0, dt * 2.5);
      }
      worldGroup.updateMatrixWorld();

      for (let i = 0; i < BAUBLE_COUNT; i++) {
        const b = baublePlacements[i];
        const basePos = currentMode === "TREE" ? b.treePos : b.scatterPos;
        const floatAmp = 0.025 + morphProgress * 0.2;

        tmpVec3.set(
          basePos.x + Math.sin(elapsed * 1.15 + b.phase) * floatAmp,
          basePos.y + Math.cos(elapsed * 1.3 + b.phase) * floatAmp,
          basePos.z + Math.sin(elapsed * 0.95 + b.phase * 1.2) * floatAmp
        );

        const alpha = Math.min(1.0, dt * b.lerpRate);
        b.curPos.lerp(tmpVec3, alpha);
        const desiredScale = currentMode === "TREE" ? b.treeScale : b.scatterScale;
        b.curScale += (desiredScale - b.curScale) * alpha;

        const pendulumZ = b.swayAngle + Math.sin(elapsed * 1.6 + b.phase) * 0.045;
        dummyObj.position.copy(b.curPos);
        dummyObj.rotation.set(0, i * 0.7, pendulumZ);
        dummyObj.scale.setScalar(b.curScale);
        dummyObj.updateMatrix();
        baubleSphereMesh.setMatrixAt(i, dummyObj.matrix);
        baubleCapMesh.setMatrixAt(i, dummyObj.matrix);
      }
      baubleSphereMesh.instanceMatrix.needsUpdate = true;
      baubleCapMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < FAIRY_COUNT; i++) {
        const f = fairyItems[i];
        const basePos = currentMode === "TREE" ? f.treePos : f.scatterPos;
        const alpha = Math.min(1.0, dt * 2.8);
        f.curPos.lerp(basePos, alpha);
        const pulseScale = 0.72 + 0.38 * Math.sin(elapsed * 3.4 + f.phase);
        dummyObj.position.copy(f.curPos);
        dummyObj.rotation.set(0, 0, 0);
        dummyObj.scale.setScalar(pulseScale);
        dummyObj.updateMatrix();
        fairyMesh.setMatrixAt(i, dummyObj.matrix);
      }
      fairyMesh.instanceMatrix.needsUpdate = true;

      const starTarget = currentMode === "TREE" ? crownTreePos : crownScatterPos;
      crownStarGroup.position.lerp(starTarget, Math.min(1.0, dt * 3.0));
      mainStarMesh.rotation.y = elapsed * 0.75;
      const starScale = currentMode === "FOCUS" ? 0.45 : 1.0 + Math.sin(elapsed * 2.6) * 0.04;
      crownStarGroup.scale.lerp(tmpVec3.setScalar(starScale), Math.min(1.0, dt * 4.0));

      if (polaroidOrnaments.length > 0) {
        const camForward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
        focusWorldTarget.copy(camera.position).addScaledVector(camForward, 6.8);
        focusLocalTarget.copy(focusWorldTarget);
        worldGroup.worldToLocal(focusLocalTarget);

        worldGroup.getWorldQuaternion(invWorldQuat).invert();
        targetCardQuat.copy(invWorldQuat).multiply(camera.quaternion);

        for (let i = 0; i < polaroidOrnaments.length; i++) {
          const card = polaroidOrnaments[i];
          const isFocused = currentMode === "FOCUS" && i === focusedOrnamentIdx;
          const rate = Math.min(1.0, dt * (isFocused ? 5.2 : 3.2));

          if (isFocused) {
            card.meshGroup.position.lerp(focusLocalTarget, rate);
            card.meshGroup.quaternion.slerp(targetCardQuat, rate);
            const s = card.meshGroup.scale.x + (3.1 - card.meshGroup.scale.x) * rate;
            card.meshGroup.scale.setScalar(s);
          } else {
            const basePos = currentMode === "TREE" ? card.treePos : card.scatterPos;
            const sway = currentMode === "TREE" ? 0.03 : 0.2;
            tmpVec3.set(
              basePos.x + Math.sin(elapsed * 1.1 + card.phase) * sway,
              basePos.y + Math.cos(elapsed * 1.25 + card.phase) * sway,
              basePos.z + Math.sin(elapsed * 0.95 + card.phase) * sway
            );
            card.meshGroup.position.lerp(tmpVec3, rate);

            const baseQuat = currentMode === "TREE" ? card.treeQuat : card.scatterQuat;
            card.meshGroup.quaternion.slerp(baseQuat, rate);

            const targetS =
              currentMode === "TREE"
                ? card.treeScale
                : currentMode === "FOCUS"
                  ? 0.78
                  : card.scatterScale;
            const s = card.meshGroup.scale.x + (targetS - card.meshGroup.scale.x) * rate;
            card.meshGroup.scale.setScalar(s);
          }
        }
      }

      const snowAttr = snowGeo.getAttribute("position");
      for (let i = 0; i < SNOW_COUNT; i++) {
        const idx = i * 3;
        snowPositions[idx + 1] -= snowSpeeds[i] * dt;
        snowPositions[idx] += Math.sin(elapsed * 0.7 + i) * 0.008;
        if (snowPositions[idx + 1] < -19) snowPositions[idx + 1] = 19;
        if (snowPositions[idx + 1] > 19) snowPositions[idx + 1] = -19;
      }
      snowAttr.needsUpdate = true;

      controls.update();
      composer.render();
    }

    function handleResize() {
      const pr = Math.min(window.devicePixelRatio || 1, 2);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setPixelRatio(pr);
      composer.setSize(window.innerWidth, window.innerHeight);
      coreMat.uniforms.uPixelRatio.value = pr;
      needleMat.uniforms.uPixelRatio.value = pr;
      sparkleMat.uniforms.uPixelRatio.value = pr;
      streamMat.uniforms.uPixelRatio.value = pr;
    }

    return {
      renderer,
      camera,
      rebuildPolaroidOrnaments,
      selectClosestOrnamentToCamera,
      updateFrame,
      handleResize,
      getMode: () => currentMode,
      setMode: (m) => {
        currentMode = m;
      },
      getFocusedIdx: () => focusedOrnamentIdx,
      setFocusedIdx: (idx) => {
        focusedOrnamentIdx = idx;
      },
      getOrnaments: () => polaroidOrnaments,
      getActivePhotos: () => activeDisplayPhotos
    };
  }

  App.createDreamyTreeScene = createDreamyTreeScene;
});
