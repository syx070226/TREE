/**
 * src/tree-scene.js
 * 电影级高定版 · 极光星夜雪原 & 冷夜暖树轻雪霜枝 3D 流光圣诞树场景系统：
 * - 梦幻 360° 极光星穹穹顶 (闪烁三层星辰 + 冷银微盈新月与三层冰晕 + 3 层 FBM 薄纱极光带)
 * - 360° 远景月光积雪山脉 & 240 棵雾中积雪云杉林 + 微起伏钻石晶闪雪原与 24K 暖金树光倒影池
 * - 三层景深 GPU 3D 结晶飞雪 (远景细雪 + 中景自转六瓣冰晶雪花 + 前景大光圈虚化雪斑 + 缓升流金萤火 + 鼠标微风视差)
 * - 圣诞树「冷夜暖树 · 轻雪霜枝」改造 (松枝挂雪覆霜、冰晶银闪星尘、圣诞球冷月光 Rim Light、积雪丝绒礼盒与雪堆衔接)
 * - 零接缝实时 WebGL 四幕电影级开机演出 (漫天飞雪 → 双螺旋流光漩涡聚树 → 星冠点亮金波扫掠 → 爱意告白 → 无缝移交交互)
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
  const SNOWFIELD_BASE_Y = TREE_BOTTOM - 0.72;

  function linearColor(hex) {
    return new THREE.Color(hex).convertSRGBToLinear();
  }

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function smoothstep(e0, e1, x) {
    const t = clamp01((x - e0) / (e1 - e0 || 1e-6));
    return t * t * (3.0 - 2.0 * t);
  }

  function smootherstep(e0, e1, x) {
    const t = clamp01((x - e0) / (e1 - e0 || 1e-6));
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  }

  function easeOutBack(t) {
    const c1 = 1.45;
    const c3 = c1 + 1.0;
    const p = clamp01(t) - 1.0;
    return 1.0 + c3 * p * p * p + c1 * p * p;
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

  // 程序化高清六瓣冰晶雪花纹理 (供中景 3D 结晶飞雪自转采样)
  function createSnowflakeCrystalTexture() {
    const S = 256;
    const c = document.createElement("canvas");
    c.width = S;
    c.height = S;
    const ctx = c.getContext("2d");
    const cx = S * 0.5;
    const cy = S * 0.5;

    ctx.clearRect(0, 0, S, S);

    // 中心柔光冰核晕染
    const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, S * 0.46);
    halo.addColorStop(0.0, "rgba(255, 255, 255, 0.88)");
    halo.addColorStop(0.24, "rgba(225, 240, 255, 0.36)");
    halo.addColorStop(0.62, "rgba(190, 220, 255, 0.10)");
    halo.addColorStop(1.0, "rgba(180, 215, 255, 0.0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, S, S);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(220, 240, 255, 0.85)";
    ctx.shadowBlur = 8;

    const armLen = S * 0.39;
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);

      // 主晶轴
      ctx.strokeStyle = "rgba(255, 255, 255, 0.96)";
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -armLen);
      ctx.stroke();

      // 三对精致树枝状六角分叉侧翼
      const branches = [
        [0.34, 0.21, 3.2],
        [0.58, 0.25, 2.8],
        [0.80, 0.14, 2.2]
      ];
      for (const [posFrac, lenFrac, lw] of branches) {
        const y0 = -armLen * posFrac;
        const bLen = armLen * lenFrac;
        const dx = Math.sin(Math.PI / 3) * bLen;
        const dy = Math.cos(Math.PI / 3) * bLen;
        ctx.lineWidth = lw;
        ctx.strokeStyle = "rgba(244, 250, 255, 0.92)";
        ctx.beginPath();
        ctx.moveTo(-dx, y0 - dy);
        ctx.lineTo(0, y0);
        ctx.lineTo(dx, y0 - dy);
        ctx.stroke();
      }

      // 晶尖菱形星芒小瓣
      ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
      ctx.beginPath();
      ctx.moveTo(0, -armLen - 6);
      ctx.lineTo(4.5, -armLen + 4);
      ctx.lineTo(0, -armLen + 11);
      ctx.lineTo(-4.5, -armLen + 4);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    // 中央六角冰晶核心环
    ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    const hexR = S * 0.085;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const hx = Math.sin(a) * hexR;
      const hy = -Math.cos(a) * hexR;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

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
      8
    );
    capCyl.translate(0, sphereRadius * 0.98, 0);

    const collar = new THREE.TorusGeometry(sphereRadius * 0.32, sphereRadius * 0.045, 5, 10);
    collar.rotateX(Math.PI / 2);
    collar.translate(0, sphereRadius * 0.87, 0);

    const loop = new THREE.TorusGeometry(sphereRadius * 0.15, sphereRadius * 0.03, 5, 10);
    loop.translate(0, sphereRadius * 1.2, 0);

    const merged = mergeSimpleGeometries([capCyl, collar, loop]);
    capCyl.dispose();
    collar.dispose();
    loop.dispose();
    return merged;
  }

  // 礼盒顶部圆润柔和薄积雪盖面几何体
  function createRoundedGiftSnowCapGeometry(gx, gz) {
    const geo = new THREE.BoxGeometry(gx * 1.045, 0.085, gz * 1.045, 4, 1, 4);
    const pos = geo.attributes.position;
    const halfX = (gx * 1.045) * 0.5;
    const halfZ = (gz * 1.045) * 0.5;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const nx = x / halfX;
      const nz = z / halfZ;
      const dome = Math.max(0, 1.0 - nx * nx * 0.82) * Math.max(0, 1.0 - nz * nz * 0.82);
      const edgeDrape = Math.sin(nx * 3.1) * Math.cos(nz * 2.7) * 0.012;
      if (y > 0) {
        pos.setY(i, y + dome * 0.058 + edgeDrape);
      } else {
        pos.setY(i, y + (1.0 - dome) * 0.015 + edgeDrape * 0.5);
      }
      // 柔和圆角收缩
      const rCorner = Math.hypot(nx, nz);
      if (rCorner > 1.05) {
        const shrink = 1.0 - (rCorner - 1.05) * 0.18;
        pos.setX(i, x * shrink);
        pos.setZ(i, z * shrink);
      }
    }
    geo.computeVertexNormals();
    return geo;
  }

  // 参数化弯曲极光幕布曲面网格
  function createAuroraCurtainGeometry(opts) {
    const segU = opts.segU || 56;
    const segV = opts.segV || 8;
    const startAngle = opts.startAngle;
    const endAngle = opts.endAngle;
    const baseRadius = opts.baseRadius || 106;
    const bottomY = opts.bottomY || 14;
    const height = opts.height || 42;
    const waveAmp = opts.waveAmp || 13;
    const waveFreq = opts.waveFreq || 2.4;
    const phase = opts.phase || 0;

    const vertCount = (segU + 1) * (segV + 1);
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices = [];

    let ptr = 0;
    let uvPtr = 0;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const theta = startAngle + (endAngle - startAngle) * u;
        const sCurve =
          Math.sin(u * Math.PI * waveFreq + phase) * waveAmp +
          Math.cos(u * Math.PI * (waveFreq * 1.85) - phase * 0.7) * (waveAmp * 0.42);
        // 沿地磁倾角微微向天顶内倾，强化立体透视纵深
        const tiltInward = v * 14.0;
        const r = baseRadius + sCurve - tiltInward;
        const archLift = Math.sin(u * Math.PI) * 5.5;
        const y = bottomY + archLift + v * height;

        positions[ptr++] = Math.sin(theta) * r;
        positions[ptr++] = y;
        positions[ptr++] = -Math.cos(theta) * r;

        uvs[uvPtr++] = u;
        uvs[uvPtr++] = v;
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  // 雪原地形起伏高度场 (中心区域平缓对称托举圣诞树与旋转礼盒，外围自然延伸为微起伏雪丘)
  function evalSnowfieldElevation(x, z) {
    const r = Math.hypot(x, z);
    const centralCrown = 0.13 * Math.exp(-(r * r) / 10.5);
    const hillMask = smoothstep(3.4, 13.0, r);
    const hills =
      Math.sin(x * 0.105 + 0.4) * Math.cos(z * 0.095 - 0.3) * 0.68 +
      Math.sin(x * 0.21 - z * 0.17 + 1.2) * 0.28 +
      Math.cos(r * 0.15 - 0.8) * 0.26;
    return SNOWFIELD_BASE_Y + centralCrown + hillMask * hills;
  }

  function createSnowfieldGeometry(maxRadius, radialSegs, angularSegs) {
    const vertCount = 1 + radialSegs * (angularSegs + 1);
    const positions = new Float32Array(vertCount * 3);
    const indices = [];

    // 中心顶点
    positions[0] = 0;
    positions[1] = evalSnowfieldElevation(0, 0);
    positions[2] = 0;

    let ptr = 3;
    for (let ir = 1; ir <= radialSegs; ir++) {
      const t = ir / radialSegs;
      const r = Math.pow(t, 1.32) * maxRadius;
      for (let ia = 0; ia <= angularSegs; ia++) {
        const a = (ia / angularSegs) * Math.PI * 2.0;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        positions[ptr++] = x;
        positions[ptr++] = evalSnowfieldElevation(x, z);
        positions[ptr++] = z;
      }
    }

    // 内圈扇形三角网
    const ringStride = angularSegs + 1;
    for (let ia = 0; ia < angularSegs; ia++) {
      indices.push(0, 1 + ia + 1, 1 + ia);
    }

    // 外围环形网格
    for (let ir = 1; ir < radialSegs; ir++) {
      const rowA = 1 + (ir - 1) * ringStride;
      const rowB = 1 + ir * ringStride;
      for (let ia = 0; ia < angularSegs; ia++) {
        const a = rowA + ia;
        const b = a + 1;
        const c = rowB + ia;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // 360° 远景连绵雪山环形几何体
  function createAlpineMountainGeometry() {
    const segA = 140;
    const segY = 7;
    const baseR = 88.0;
    const baseY = SNOWFIELD_BASE_Y - 2.6;

    const vertCount = (segY + 1) * (segA + 1);
    const positions = new Float32Array(vertCount * 3);
    const ridgeHeights = new Float32Array(vertCount);
    const indices = [];

    function ridgeProfile(theta) {
      // 多频率尖峰山脊组合
      const p1 = Math.pow(Math.abs(Math.sin(theta * 3.0 + 0.55)), 0.75) * 7.2;
      const p2 = Math.pow(Math.abs(Math.cos(theta * 5.0 - 1.1)), 0.85) * 4.6;
      const p3 = Math.pow(Math.abs(Math.sin(theta * 9.0 + 2.3)), 1.1) * 2.5;
      const p4 = Math.abs(Math.cos(theta * 15.0 + 0.7)) * 1.15;
      // 正后方 (theta ≈ 0, 即 -Z 方向圣诞树正后方) 留出柔和山谷豁口，衬托树冠八芒星与极光！
      const frontBackSaddle = 0.56 + 0.44 * Math.pow(Math.sin(theta), 2.0);
      return (3.6 + (p1 + p2 + p3 + p4) * frontBackSaddle);
    }

    let ptr = 0;
    let hPtr = 0;
    for (let iy = 0; iy <= segY; iy++) {
      const v = iy / segY;
      for (let ia = 0; ia <= segA; ia++) {
        const u = ia / segA;
        const theta = u * Math.PI * 2.0;
        const peakH = ridgeProfile(theta);

        // 山坡径向微起伏形成立体山脊棱线法线
        const spur = Math.sin(theta * 14.0 + v * 2.2) * (1.0 - v * 0.5) * 3.4;
        const slopeIn = v * 4.8;
        const r = baseR - (1.0 - v) * 6.5 + slopeIn + spur;
        const y = baseY + v * peakH;

        positions[ptr++] = Math.sin(theta) * r;
        positions[ptr++] = y;
        positions[ptr++] = -Math.cos(theta) * r;
        ridgeHeights[hPtr++] = v;
      }
    }

    for (let iy = 0; iy < segY; iy++) {
      for (let ia = 0; ia < segA; ia++) {
        const a = iy * (segA + 1) + ia;
        const b = a + 1;
        const c = a + (segA + 1);
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aRidgeHeight", new THREE.BufferAttribute(ridgeHeights, 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // 远景雾中低模三层积雪云杉单棵几何体 (归一化高度 0..1)
  function createLowPolyDistantPineGeometry() {
    const c1 = new THREE.ConeGeometry(0.32, 0.48, 7);
    c1.translate(0, 0.30, 0);
    const c2 = new THREE.ConeGeometry(0.25, 0.44, 7);
    c2.translate(0, 0.56, 0);
    const c3 = new THREE.ConeGeometry(0.17, 0.38, 7);
    c3.translate(0, 0.81, 0);
    const merged = mergeSimpleGeometries([c1, c2, c3]);
    c1.dispose();
    c2.dispose();
    c3.dispose();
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
   * 温暖明亮手绘节日插画默认拍立得卡片 + 离线内嵌欧美花体英文题词绘制
   * =========================================================================== */
  function drawIllustratedHolidayCard(typeIdx) {
    const c = document.createElement("canvas");
    c.width = 400;
    c.height = 400;
    const ctx = c.getContext("2d");

    const palettes = [
      ["#245c3c", "#0e2919", "#ffd875"],
      ["#7a1c2a", "#330910", "#ffe08a"],
      ["#234670", "#0e1d33", "#ffde88"],
      ["#6b4518", "#2b1a07", "#ffe699"],
      ["#2b4c6e", "#112033", "#ffd97d"],
      ["#5e223e", "#260b18", "#ffe094"]
    ];
    const [bgTop, bgBot, accent] = palettes[typeIdx % palettes.length];

    const grad = ctx.createRadialGradient(200, 155, 25, 200, 210, 285);
    grad.addColorStop(0, bgTop);
    grad.addColorStop(1, bgBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 400, 400);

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
      "Snowfall & Starlight ✦",
      "A Quiet Winter Wish ✦",
      "Under the Aurora ✦",
      "My Warmest Light ✦",
      "Gentle Winter Magic ✦",
      "Sweetest Memory ✦"
    ];
    return captions.map((cap, i) => ({
      id: "demo_" + i,
      dataUrl: drawIllustratedHolidayCard(i),
      caption: cap,
      isDemo: true
    }));
  }

  function buildPolaroidFrontTexture(imgEl, captionText) {
    const W = 384;
    const H = 465;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d");

    ctx.fillStyle = "#f4ece0";
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "#cca248";
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, W - 12, H - 12);

    const pad = 21;
    const boxW = W - pad * 2;
    const boxH = W - pad * 2;
    ctx.fillStyle = "#161c26";
    ctx.fillRect(pad, pad, boxW, boxH);

    if (imgEl && imgEl.width > 0 && imgEl.height > 0) {
      const imgRatio = imgEl.width / imgEl.height;
      let sx = 0;
      let sy = 0;
      let sw = imgEl.width;
      let sh = imgEl.height;
      if (imgRatio > 1) {
        sw = imgEl.height;
        sx = (imgEl.width - sw) * 0.5;
      } else {
        sh = imgEl.width;
        sy = (imgEl.height - sh) * 0.5;
      }
      ctx.drawImage(imgEl, sx, sy, sw, sh, pad, pad, boxW, boxH);
    }

    const rawText = (captionText || "Warm Winter Memory ✦").trim();
    const displayStr = rawText.slice(0, 34);
    const hasCJK = /[\u4e00-\u9fff]/.test(displayStr);
    const maxTextWidth = W - 48;

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    if (hasCJK) {
      let fontSize = 20;
      ctx.font =
        "italic 500 " +
        fontSize +
        "px 'Cormorant Garamond', 'KaiTi', 'STKaiti', 'PingFang SC', 'Georgia', serif";
      while (fontSize > 14 && ctx.measureText(displayStr).width > maxTextWidth) {
        fontSize -= 1;
        ctx.font =
          "italic 500 " +
          fontSize +
          "px 'Cormorant Garamond', 'KaiTi', 'STKaiti', 'PingFang SC', 'Georgia', serif";
      }
    } else {
      let fontSize = 28;
      const fontStack =
        "'Great Vibes', 'Cormorant Garamond', 'Snell Roundhand', 'Brush Script MT', 'Georgia', cursive";
      ctx.font = "400 " + fontSize + "px " + fontStack;
      while (fontSize > 17 && ctx.measureText(displayStr).width > maxTextWidth) {
        fontSize -= 1;
        ctx.font = "400 " + fontSize + "px " + fontStack;
      }
    }

    const captionY = pad + boxH + (H - pad - boxH) * 0.54;
    ctx.fillStyle = "rgba(212, 166, 58, 0.20)";
    ctx.fillText(displayStr, W / 2 + 0.6, captionY + 0.8);
    ctx.fillStyle = "#3a2710";
    ctx.fillText(displayStr, W / 2, captionY);

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 2;
    tex.needsUpdate = true;
    return tex;
  }

  /* ===========================================================================
   * 轻薄本 60Hz 自适应画质分级配置 (0=极速保60Hz .. 4=独显极致)
   * =========================================================================== */
  const PERF_LEVELS = [
    { dprCap: 0.85, particleRatio: 0.34, sizeBoost: 1.34, bloomEnabled: false, bloomScale: 0.25, auroraCount: 2, exposure: 1.06 },
    { dprCap: 0.92, particleRatio: 0.42, sizeBoost: 1.26, bloomEnabled: true,  bloomScale: 0.30, auroraCount: 2, exposure: 1.03 },
    { dprCap: 1.08, particleRatio: 0.56, sizeBoost: 1.18, bloomEnabled: true,  bloomScale: 0.38, auroraCount: 2, exposure: 1.02 },
    { dprCap: 1.28, particleRatio: 0.76, sizeBoost: 1.08, bloomEnabled: true,  bloomScale: 0.45, auroraCount: 3, exposure: 1.02 },
    { dprCap: 1.60, particleRatio: 1.00, sizeBoost: 1.00, bloomEnabled: true,  bloomScale: 0.50, auroraCount: 3, exposure: 1.02 }
  ];

  // 轻量级 ACES 色调映射 + sRGB 伽马输出通道 (关闭 Bloom 极速档时替代 11 次全屏模糊，保证天空/极光/雪原色调 100% 一致不发黑)
  class ToneMapOutputPass extends THREE.Pass {
    constructor() {
      super();
      this.needsSwap = false;
      this.basicMat = new THREE.MeshBasicMaterial({
        depthTest: false,
        depthWrite: false
      });
      this.fsQuad = new THREE.FullScreenQuad(this.basicMat);
    }
    render(renderer, writeBuffer, readBuffer) {
      const oldAutoClear = renderer.autoClear;
      renderer.autoClear = false;
      this.basicMat.map = readBuffer.texture;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      renderer.clear();
      this.fsQuad.render(renderer);
      renderer.autoClear = oldAutoClear;
    }
    dispose() {
      this.basicMat.dispose();
      this.fsQuad.dispose();
    }
  }

  function detectInitialPerfLevel(gl) {
    let gpuStr = "";
    try {
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      if (dbg) {
        gpuStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "").toLowerCase();
      }
    } catch (e) {
      // ignore
    }

    // 软件渲染器或老旧核显 -> 直接从节能保 60Hz 档起步
    if (/swiftshader|llvmpipe|software|warp|mesa|intel.*hd\s*(graphics\s*)?[456]\d\d/.test(gpuStr)) {
      return 1;
    }

    // 明确检测到中高端独立显卡 -> 从高画质档起步 (仍保留 60Hz 自适应兜底)
    const isStrongDiscrete =
      /rtx\s*[2345]\d\d\d|gtx\s*(16|20)\d\d|radeon\s*rx\s*[6789]\d\d\d|geforce\s*rtx|apple\s*m[234]\s*(pro|max|ultra)/.test(
        gpuStr
      );
    if (isStrongDiscrete) {
      return 3;
    }

    // 默认按轻薄本/核显优化（如 Intel Iris Xe / UHD / AMD Vega / 680M / MacBook Air 等），首帧即丝滑 60Hz
    const cores = navigator.hardwareConcurrency || 4;
    const highResScreen = window.innerWidth * window.innerHeight > 1920 * 1080 * 1.15;
    if (cores <= 4 && highResScreen) {
      return 1;
    }
    return 2;
  }

  /* ===========================================================================
   * 主场景构建
   * =========================================================================== */
  function createDreamyTreeScene(container) {
    const scene = new THREE.Scene();
    const fogColorLinear = linearColor(0x081426);
    scene.background = null;
    scene.fog = new THREE.FogExp2(fogColorLinear, 0.0068);

    const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 300);
    camera.position.set(0, 2.1, 27.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      stencil: false,
      powerPreference: "high-performance"
    });
    renderer.setClearColor(linearColor(0x030814), 1.0);
    renderer.setSize(window.innerWidth, window.innerHeight);

    let qualityMode = "auto"; // "auto" | "smooth" | "high"
    const detectedLevel = detectInitialPerfLevel(renderer.getContext());
    let currentPerfLevel = detectedLevel;
    let currentBloomScale = PERF_LEVELS[currentPerfLevel].bloomScale;
    let bloomEnabled = PERF_LEVELS[currentPerfLevel].bloomEnabled;

    function computeEffectivePixelRatio(levelIdx) {
      const cap = PERF_LEVELS[levelIdx].dprCap;
      const rawDpr = window.devicePixelRatio || 1;
      // 高分屏轻薄本额外控制总像素预算，防止 2.8K/4K 屏拖垮核显
      let pr = Math.min(rawDpr, cap);
      const maxPixels = levelIdx >= 4 ? 2600000 : levelIdx === 3 ? 2050000 : levelIdx === 2 ? 1550000 : 1150000;
      const estPixels = window.innerWidth * window.innerHeight * pr * pr;
      if (estPixels > maxPixels) {
        pr = Math.max(0.75, Math.sqrt(maxPixels / Math.max(1, window.innerWidth * window.innerHeight)));
      }
      return Math.round(pr * 100) / 100;
    }

    let pixelRatio = computeEffectivePixelRatio(currentPerfLevel);
    renderer.setPixelRatio(pixelRatio);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = PERF_LEVELS[currentPerfLevel].exposure;
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new THREE.RoomEnvironment();
    scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const composer = new THREE.EffectComposer(renderer);
    composer.addPass(new THREE.RenderPass(scene, camera));
    const bloomPass = new THREE.UnrealBloomPass(
      new THREE.Vector2(
        Math.max(128, Math.round(window.innerWidth * pixelRatio * currentBloomScale)),
        Math.max(128, Math.round(window.innerHeight * pixelRatio * currentBloomScale))
      ),
      1.14,
      0.64,
      0.72
    );
    // 半分辨率辉光代理：将 UnrealBloomPass 的 11 次全屏模糊固定按 currentBloomScale 缩放，省下 ~75% 核显带宽且光晕更柔和
    const origBloomSetSize = bloomPass.setSize.bind(bloomPass);
    bloomPass.setSize = function scaledBloomSetSize(w, h) {
      const bw = Math.max(128, Math.round(w * currentBloomScale));
      const bh = Math.max(128, Math.round(h * currentBloomScale));
      origBloomSetSize(bw, bh);
    };
    bloomPass.enabled = bloomEnabled;
    composer.addPass(bloomPass);

    // 极速档专用色调映射输出通道：与 UnrealBloomPass 保持完全一致的 Linear->ACES->sRGB 色彩管线
    const toneMapOutputPass = new ToneMapOutputPass();
    toneMapOutputPass.enabled = !bloomEnabled;
    composer.addPass(toneMapOutputPass);

    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.enablePan = false;
    controls.minDistance = 10;
    controls.maxDistance = 42;
    controls.maxPolarAngle = Math.PI * 0.72;
    controls.minPolarAngle = Math.PI * 0.24;
    controls.target.set(0, 0.25, 0);
    controls.enabled = false; // 初始处于雪夜启幕态，演出完成后平滑解锁

    let isOrbitInteracting = false;
    controls.addEventListener("start", () => {
      isOrbitInteracting = true;
    });
    controls.addEventListener("end", () => {
      isOrbitInteracting = false;
    });
    window.addEventListener("blur", () => {
      isOrbitInteracting = false;
    });

    // 右后上方黄金对角冷银月亮方向
    const moonDirection = new THREE.Vector3(0.37, 0.245, -0.896).normalize();

    // 冷暖双色电影级灯光系统
    scene.add(new THREE.AmbientLight(0xdbe8ff, 0.24));
    const topPointLight = new THREE.PointLight(0xffc952, 0.0, 36);
    topPointLight.position.set(0, TREE_TOP + 1.0, 2.0);
    scene.add(topPointLight);

    const warmKeyLight = new THREE.DirectionalLight(0xffe0a3, 0.88);
    warmKeyLight.position.set(10, 14, 16);
    scene.add(warmKeyLight);

    // 清冷月光边缘轮廓方向光 (Moonlight Rim Light)
    const moonRimLight = new THREE.DirectionalLight(0x8ec5ff, 0.42);
    moonRimLight.position.set(14, 16, -22);
    scene.add(moonRimLight);

    /* -------------------------------------------------------------------------
     * 0. 梦幻「极光星夜雪原」360° 立体背景世界 (envWorldGroup)
     * ------------------------------------------------------------------------- */
    const envWorldGroup = new THREE.Group();
    scene.add(envWorldGroup);

    // 0A. 深靛蓝丝绒星穹穹顶 + 冷月冰晕
    const skyDomeGeo = new THREE.SphereGeometry(145, 32, 20);
    const skyDomeMat = App.Shaders.createStarrySkyDomeMaterial(moonDirection);
    skyDomeMat.depthTest = false;
    const skyDomeMesh = new THREE.Mesh(skyDomeGeo, skyDomeMat);
    skyDomeMesh.renderOrder = -30;
    skyDomeMesh.frustumCulled = false;
    scene.add(skyDomeMesh);

    // 0B. 3 层交错弧形薄纱极光幕布 (轻薄本丝滑档自动精简为 2 层主幕布)
    const auroraGroup = new THREE.Group();
    const auroraMaterials = [];
    const auroraMeshes = [];
    const auroraConfigs = [
      {
        startAngle: -1.35,
        endAngle: 0.95,
        baseRadius: 108,
        bottomY: 13.5,
        height: 43,
        waveAmp: 13.5,
        waveFreq: 2.3,
        phase: 0.3,
        seed: 1.1
      },
      {
        startAngle: -0.95,
        endAngle: 1.45,
        baseRadius: 96,
        bottomY: 17.5,
        height: 46,
        waveAmp: 11.5,
        waveFreq: 2.8,
        phase: 1.9,
        seed: 3.7
      },
      {
        startAngle: 1.15,
        endAngle: 4.95,
        baseRadius: 112,
        bottomY: 15.0,
        height: 41,
        waveAmp: 14.0,
        waveFreq: 3.1,
        phase: 3.4,
        seed: 6.4
      }
    ];
    auroraConfigs.forEach((cfg, idx) => {
      const aGeo = createAuroraCurtainGeometry(cfg);
      const aMat = App.Shaders.createAuroraRibbonMaterial(cfg.seed);
      aMat.depthTest = false;
      const aMesh = new THREE.Mesh(aGeo, aMat);
      aMesh.renderOrder = -26 + idx;
      aMesh.frustumCulled = false;
      auroraGroup.add(aMesh);
      auroraMaterials.push(aMat);
      auroraMeshes.push(aMesh);
    });
    envWorldGroup.add(auroraGroup);

    // 0C. 360° 远景月光积雪山脉环形带
    const alpineGeo = createAlpineMountainGeometry();
    const alpineMat = App.Shaders.createAlpineMountainMaterial(moonDirection, fogColorLinear);
    const alpineMesh = new THREE.Mesh(alpineGeo, alpineMat);
    alpineMesh.renderOrder = -20;
    envWorldGroup.add(alpineMesh);

    // 0D. 360° 中远层雾中积雪云杉林剪影 (160 棵丰满错落环绕)
    const PINE_COUNT = 160;
    const pineGeo = createLowPolyDistantPineGeometry();
    const pineMat = App.Shaders.createDistantPineMaterial(moonDirection, fogColorLinear);
    const mistyPineMesh = new THREE.InstancedMesh(pineGeo, pineMat, PINE_COUNT);
    mistyPineMesh.renderOrder = -15;

    const pineDummy = new THREE.Object3D();
    for (let i = 0; i < PINE_COUNT; i++) {
      const ringBand = i % 3;
      const baseTheta = (i / PINE_COUNT) * Math.PI * 2.0 + (Math.sin(i * 12.7) * 0.025);
      const r = 46.5 + ringBand * 7.8 + ((i * 37) % 11) * 0.55;
      const px = Math.sin(baseTheta) * r;
      const pz = -Math.cos(baseTheta) * r;
      const py = evalSnowfieldElevation(px, pz) - 0.35;

      // 正后方视线微压低树高，避免遮挡远山豁口与极光底缘
      const centerFrameScale = 0.78 + 0.22 * Math.pow(Math.sin(baseTheta), 2.0);
      const hScale = (3.5 + ((i * 53) % 17) * 0.25 + ringBand * 0.65) * centerFrameScale;
      const wScale = hScale * (0.82 + ((i * 19) % 7) * 0.05);

      pineDummy.position.set(px, py, pz);
      pineDummy.rotation.set(
        ((i % 5) - 2) * 0.012,
        (i * 1.37) % (Math.PI * 2),
        ((i % 7) - 3) * 0.012
      );
      pineDummy.scale.set(wScale, hScale, wScale);
      pineDummy.updateMatrix();
      mistyPineMesh.setMatrixAt(i, pineDummy.matrix);
    }
    mistyPineMesh.instanceMatrix.needsUpdate = true;
    envWorldGroup.add(mistyPineMesh);

    // 0E. 树下微起伏星霜雪原地面 (含暖金树光倒影池与微米级钻石雪晶闪)
    const snowfieldGeo = createSnowfieldGeometry(69.5, 40, 72);
    const snowfieldMat = App.Shaders.createSnowfieldTerrainMaterial(moonDirection, fogColorLinear);
    const snowfieldMesh = new THREE.Mesh(snowfieldGeo, snowfieldMat);
    snowfieldMesh.renderOrder = -10;
    envWorldGroup.add(snowfieldMesh);

    /* -------------------------------------------------------------------------
     * 圣诞树主体世界组 (worldGroup)
     * ------------------------------------------------------------------------- */
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const glowSpriteTex = createGlowSpriteTexture();
    const snowflakeCrystalTex = createSnowflakeCrystalTexture();

    // 生成初始漫天飞雪种子属性 (x, y, z, randomPhase01)
    function fillIntroSeedPair(arr, idx) {
      const a = Math.random() * Math.PI * 2.0;
      const rad = 2.0 + Math.sqrt(Math.random()) * 20.0;
      arr[idx * 4] = Math.cos(a) * rad;
      arr[idx * 4 + 1] = -5.5 + Math.random() * 27.0;
      arr[idx * 4 + 2] = Math.sin(a) * rad * 0.88;
      arr[idx * 4 + 3] = Math.random();
    }

    /* -------------------------------------------------------------------------
     * 1A. 真实深度遮挡云杉树芯层 (最大 7,500 颗，支持 setDrawRange 60Hz 动态调节)
     * ------------------------------------------------------------------------- */
    const CORE_COUNT = 7500;
    const coreGeo = new THREE.BufferGeometry();
    const coreTreePos = new Float32Array(CORE_COUNT * 3);
    const coreScatterPos = new Float32Array(CORE_COUNT * 3);
    const coreColors = new Float32Array(CORE_COUNT * 3);
    const coreSizes = new Float32Array(CORE_COUNT);
    const corePhases = new Float32Array(CORE_COUNT);
    const coreIntroSeeds = new Float32Array(CORE_COUNT * 4);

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

      coreSizes[i] = 0.38 + (1.0 - hNorm * 0.5) * 0.26;
      corePhases[i] = Math.random() * Math.PI * 2.0;
      fillIntroSeedPair(coreIntroSeeds, i);
    }

    coreGeo.setAttribute("position", new THREE.BufferAttribute(coreTreePos, 3));
    coreGeo.setAttribute("aScatterPos", new THREE.BufferAttribute(coreScatterPos, 3));
    coreGeo.setAttribute("aColor", new THREE.BufferAttribute(coreColors, 3));
    coreGeo.setAttribute("aSize", new THREE.BufferAttribute(coreSizes, 1));
    coreGeo.setAttribute("aPhase", new THREE.BufferAttribute(corePhases, 1));
    coreGeo.setAttribute("aIntroSeed", new THREE.BufferAttribute(coreIntroSeeds, 4));

    const coreMat = App.Shaders.createSolidSpruceCoreMaterial(pixelRatio);
    const corePoints = new THREE.Points(coreGeo, coreMat);
    corePoints.renderOrder = 1;
    corePoints.frustumCulled = false;
    worldGroup.add(corePoints);

    /* -------------------------------------------------------------------------
     * 1B. 轻雪覆霜祖母绿外层松针 (最大 16,500 颗，支持 setDrawRange 动态调节)
     * ------------------------------------------------------------------------- */
    const NEEDLE_COUNT = 16500;
    const needleGeo = new THREE.BufferGeometry();
    const nTreePos = new Float32Array(NEEDLE_COUNT * 3);
    const nScatterPos = new Float32Array(NEEDLE_COUNT * 3);
    const nColors = new Float32Array(NEEDLE_COUNT * 3);
    const nSizes = new Float32Array(NEEDLE_COUNT);
    const nPhases = new Float32Array(NEEDLE_COUNT);
    const nFlowCoords = new Float32Array(NEEDLE_COUNT);
    const nRadials = new Float32Array(NEEDLE_COUNT);
    const nFrosts = new Float32Array(NEEDLE_COUNT);
    const nIntroSeeds = new Float32Array(NEEDLE_COUNT * 4);

    const cDeepPine = linearColor(0x082e14);
    const cForestEmerald = linearColor(0x135926);
    const cWarmSpruceTip = linearColor(0x257d38);
    const cGoldenOliveTip = linearColor(0x637d26);

    for (let i = 0; i < NEEDLE_COUNT; i++) {
      const hNorm = Math.pow(Math.random(), 1.05) * 0.99;
      const radial = 0.45 + 0.55 * Math.pow(Math.random(), 0.55);
      const angle = Math.random() * Math.PI * 2.0;

      const tierScaled = hNorm * TIER_COUNT;
      const tierIdx = Math.floor(tierScaled);
      const tierFrac = tierScaled - tierIdx;

      const tPos = sampleLayeredSprucePosition(hNorm, radial, angle);
      const yJitter = (Math.random() - 0.5) * 0.14;
      tPos.x += (Math.random() - 0.5) * 0.16;
      tPos.y += yJitter;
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
      if (Math.random() < 0.26 * outerT) {
        tmpCol.lerp(cGoldenOliveTip, 0.52);
      }

      nColors[i * 3] = tmpCol.r;
      nColors[i * 3 + 1] = tmpCol.g;
      nColors[i * 3 + 2] = tmpCol.b;

      nSizes[i] = 0.26 + Math.random() * 0.26;
      nPhases[i] = Math.random() * Math.PI * 2.0;
      nFlowCoords[i] = hNorm * 3.0 - angle / (Math.PI * 2.0);
      nRadials[i] = radial;

      // 树梢挂雪覆霜权重：越靠外层枝尖、越处于每层松枝朝上迎雪面与叶瓣簇顶，积雪感越自然丰盈
      const tipWeight = Math.pow(clamp01((radial - 0.54) / 0.46), 1.35);
      const boughTopSurface = smoothstep(0.05, 0.65, 1.0 - tierFrac) * 0.65 + (yJitter > 0 ? 0.35 : 0.05);
      const lobeClump = 0.55 + 0.45 * Math.cos(angle * 7.0 + tierIdx * 1.7);
      nFrosts[i] = clamp01(tipWeight * (0.45 + 0.55 * boughTopSurface) * (0.58 + 0.48 * lobeClump));

      fillIntroSeedPair(nIntroSeeds, i);
    }

    needleGeo.setAttribute("position", new THREE.BufferAttribute(nTreePos, 3));
    needleGeo.setAttribute("aScatterPos", new THREE.BufferAttribute(nScatterPos, 3));
    needleGeo.setAttribute("aColor", new THREE.BufferAttribute(nColors, 3));
    needleGeo.setAttribute("aSize", new THREE.BufferAttribute(nSizes, 1));
    needleGeo.setAttribute("aPhase", new THREE.BufferAttribute(nPhases, 1));
    needleGeo.setAttribute("aFlowCoord", new THREE.BufferAttribute(nFlowCoords, 1));
    needleGeo.setAttribute("aRadial", new THREE.BufferAttribute(nRadials, 1));
    needleGeo.setAttribute("aFrost", new THREE.BufferAttribute(nFrosts, 1));
    needleGeo.setAttribute("aIntroSeed", new THREE.BufferAttribute(nIntroSeeds, 4));

    const needleMat = App.Shaders.createEmeraldNeedleMaterial(pixelRatio);
    const needlePoints = new THREE.Points(needleGeo, needleMat);
    needlePoints.renderOrder = 2;
    needlePoints.frustumCulled = false;
    worldGroup.add(needlePoints);

    /* -------------------------------------------------------------------------
     * 1C. 璀璨 24K 鎏金 + 外缘冰晶银闪星尘 (最大 7,000 颗，支持动态调节)
     * ------------------------------------------------------------------------- */
    const SPARKLE_COUNT = 7000;
    const sparkleGeo = new THREE.BufferGeometry();
    const sTreePos = new Float32Array(SPARKLE_COUNT * 3);
    const sScatterPos = new Float32Array(SPARKLE_COUNT * 3);
    const sColors = new Float32Array(SPARKLE_COUNT * 3);
    const sSizes = new Float32Array(SPARKLE_COUNT);
    const sPhases = new Float32Array(SPARKLE_COUNT);
    const sFlowCoords = new Float32Array(SPARKLE_COUNT);
    const sIntroSeeds = new Float32Array(SPARKLE_COUNT * 4);

    const sparklePalette = [
      new THREE.Color(1.08, 0.70, 0.15), // 24K 暖金
      new THREE.Color(1.18, 0.90, 0.40), // 璀璨香槟金
      new THREE.Color(1.06, 0.48, 0.09), // 暖琥珀金
      new THREE.Color(0.95, 0.12, 0.14), // 红宝石星闪
      new THREE.Color(0.86, 0.98, 1.18), // 清澈冰晶银白
      new THREE.Color(1.04, 1.02, 0.94)  // 香槟冰银星闪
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

      // 约 17% 外缘星尘微调为冰晶银白/香槟银闪，呼应满天飞雪
      const isOuterEdge = radial > 0.80;
      const rPick = Math.random();
      let col;
      if (isOuterEdge && rPick < 0.25) {
        col = rPick < 0.15 ? sparklePalette[4] : sparklePalette[5];
      } else if (rPick < 0.52) {
        col = sparklePalette[0];
      } else if (rPick < 0.80) {
        col = sparklePalette[1];
      } else if (rPick < 0.93) {
        col = sparklePalette[2];
      } else {
        col = sparklePalette[3];
      }

      sColors[i * 3] = col.r;
      sColors[i * 3 + 1] = col.g;
      sColors[i * 3 + 2] = col.b;

      sSizes[i] = 0.11 + Math.pow(Math.random(), 2.2) * 0.22;
      sPhases[i] = Math.random() * Math.PI * 2.0;
      sFlowCoords[i] = hNorm * 3.0 - angle / (Math.PI * 2.0);
      fillIntroSeedPair(sIntroSeeds, i);
    }

    sparkleGeo.setAttribute("position", new THREE.BufferAttribute(sTreePos, 3));
    sparkleGeo.setAttribute("aScatterPos", new THREE.BufferAttribute(sScatterPos, 3));
    sparkleGeo.setAttribute("aColor", new THREE.BufferAttribute(sColors, 3));
    sparkleGeo.setAttribute("aSize", new THREE.BufferAttribute(sSizes, 1));
    sparkleGeo.setAttribute("aPhase", new THREE.BufferAttribute(sPhases, 1));
    sparkleGeo.setAttribute("aFlowCoord", new THREE.BufferAttribute(sFlowCoords, 1));
    sparkleGeo.setAttribute("aIntroSeed", new THREE.BufferAttribute(sIntroSeeds, 4));

    const sparkleMat = App.Shaders.createGoldenSparkleMaterial(pixelRatio);
    const sparklePoints = new THREE.Points(sparkleGeo, sparkleMat);
    sparklePoints.renderOrder = 3;
    sparklePoints.frustumCulled = false;
    worldGroup.add(sparklePoints);

    /* -------------------------------------------------------------------------
     * 2. 液态黄金双螺旋流光星河丝带 (最大 8,000 颗，支持动态调节)
     * ------------------------------------------------------------------------- */
    const STREAM_COUNT = 8000;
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

      stSize[i] = 0.12 + Math.pow(Math.random(), 2.0) * 0.22;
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
    const streamPoints = new THREE.Points(streamGeo, streamMat);
    streamPoints.renderOrder = 4;
    streamPoints.frustumCulled = false;
    worldGroup.add(streamPoints);

    /* -------------------------------------------------------------------------
     * 3. 96 颗珠宝级烤漆琉璃圣诞球 (暖金主光 + 清冷月光边缘 Rim Light)
     * ------------------------------------------------------------------------- */
    const BAUBLE_RADIUS = 0.185;
    const baubleSphereGeo = new THREE.SphereGeometry(BAUBLE_RADIUS, 14, 10);
    const baubleCapGeo = createBaubleCrownCapGeometry(BAUBLE_RADIUS);

    const jewelBaubleMat = App.Shaders.createLuxuryJewelBaubleMaterial(moonDirection);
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
        hNorm,
        treePos: pos,
        scatterPos: sampleGalaxyScatterPosition(7.2, 20.0),
        curPos: pos.clone(),
        treeScale: scale,
        scatterScale: scale * 1.18,
        curScale: 0.0,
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
      dummyObj.scale.setScalar(0.0);
      dummyObj.updateMatrix();
      baubleSphereMesh.setMatrixAt(i, dummyObj.matrix);
      baubleCapMesh.setMatrixAt(i, dummyObj.matrix);
      baubleSphereMesh.setColorAt(i, b.color);
    }
    if (baubleSphereMesh.instanceColor) baubleSphereMesh.instanceColor.needsUpdate = true;
    worldGroup.add(baubleSphereMesh);
    worldGroup.add(baubleCapMesh);

    /* -------------------------------------------------------------------------
     * 4. 200 颗璀璨暖琥珀童话串灯 (低模高效 InstancedMesh)
     * ------------------------------------------------------------------------- */
    const FAIRY_COUNT = 200;
    const fairyGeo = new THREE.SphereGeometry(0.062, 6, 5);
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
        hNorm,
        treePos: tPos,
        scatterPos: sampleGalaxyScatterPosition(6.8, 21.0),
        curPos: tPos.clone(),
        phase: Math.random() * Math.PI * 2.0
      });
      dummyObj.position.copy(tPos);
      dummyObj.rotation.set(0, 0, 0);
      dummyObj.scale.setScalar(0.0);
      dummyObj.updateMatrix();
      fairyMesh.setMatrixAt(i, dummyObj.matrix);
    }
    worldGroup.add(fairyMesh);

    /* -------------------------------------------------------------------------
     * 5. 树干、根部积雪堆与树下覆雪丝绒礼盒簇 (消除生硬插地违和感)
     * ------------------------------------------------------------------------- */
    const baseDecorGroup = new THREE.Group();
    const trunkMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.48, 1.15, 16),
      new THREE.MeshStandardMaterial({
        color: linearColor(0x2e190b),
        roughness: 0.88,
        metalness: 0.05,
        envMapIntensity: 0.15
      })
    );
    trunkMesh.position.set(0, TREE_BOTTOM - 0.24, 0);
    baseDecorGroup.add(trunkMesh);

    // 柔和哑光微闪积雪材质 (严格低于 0.72 Bloom 阈值，同时接纳暖树灯与冷月光)
    const softSnowDriftMat = new THREE.MeshStandardMaterial({
      color: linearColor(0x90a8ca),
      roughness: 0.76,
      metalness: 0.04,
      envMapIntensity: 0.18
    });

    // 树根积雪隆起软垫
    const rootSnowMound = new THREE.Mesh(new THREE.SphereGeometry(1.12, 14, 8), softSnowDriftMat);
    rootSnowMound.scale.set(1.0, 0.17, 1.0);
    rootSnowMound.position.set(0, SNOWFIELD_BASE_Y + 0.11, 0);
    baseDecorGroup.add(rootSnowMound);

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

      // 礼盒顶部圆润薄积雪盖面
      const snowCapGeo = createRoundedGiftSnowCapGeometry(gx, gz);
      const snowCapMesh = new THREE.Mesh(snowCapGeo, softSnowDriftMat);
      snowCapMesh.position.y = gy * 0.5 + 0.018;
      gGroup.add(snowCapMesh);

      // 积雪上露出的精致鎏金蝴蝶结环
      const bowLoopA = new THREE.Mesh(new THREE.TorusGeometry(gx * 0.13, 0.022, 6, 12), ribMat);
      bowLoopA.position.set(-gx * 0.08, gy * 0.5 + 0.085, 0);
      bowLoopA.rotation.set(0.25, 0.2, 0.45);
      const bowLoopB = new THREE.Mesh(new THREE.TorusGeometry(gx * 0.13, 0.022, 6, 12), ribMat);
      bowLoopB.position.set(gx * 0.08, gy * 0.5 + 0.085, 0);
      bowLoopB.rotation.set(0.25, -0.2, -0.45);
      gGroup.add(bowLoopA, bowLoopB);

      // 礼盒底部衔接雪地的柔和微隆雪圈
      const footDrift = new THREE.Mesh(new THREE.SphereGeometry(Math.max(gx, gz) * 0.72, 10, 6), softSnowDriftMat);
      footDrift.scale.set(1.0, 0.18, 1.0);
      footDrift.position.set(0, -gy * 0.5 + 0.03, 0);
      gGroup.add(footDrift);

      gGroup.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      gGroup.rotation.y = cfg.rotY;
      baseDecorGroup.add(gGroup);
    });
    baseDecorGroup.visible = false;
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

    const starHaloMat = new THREE.SpriteMaterial({
      map: glowSpriteTex,
      color: new THREE.Color(1.22, 0.88, 0.30),
      transparent: true,
      opacity: 0.60,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const starHaloSprite = new THREE.Sprite(starHaloMat);
    starHaloSprite.scale.set(3.2, 3.2, 1.0);
    crownStarGroup.add(starHaloSprite);

    const starStreakMat = new THREE.SpriteMaterial({
      map: glowSpriteTex,
      color: new THREE.Color(1.3, 1.02, 0.48),
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const starStreakSprite = new THREE.Sprite(starStreakMat);
    starStreakSprite.scale.set(6.2, 0.42, 1.0);
    crownStarGroup.add(starStreakSprite);

    const crownTreePos = new THREE.Vector3(0, TREE_TOP + 0.68, 0);
    const crownScatterPos = new THREE.Vector3(0, 0.8, 0);
    crownStarGroup.position.copy(crownTreePos);
    crownStarGroup.scale.setScalar(0.0001);
    crownStarGroup.visible = false;
    worldGroup.add(crownStarGroup);

    /* -------------------------------------------------------------------------
     * 7. 树底中央流金涟漪与开场唤醒暖金光种
     * ------------------------------------------------------------------------- */
    const groundHaloGeo = new THREE.PlaneGeometry(14.0, 14.0);
    groundHaloGeo.rotateX(-Math.PI / 2);
    const groundHaloMat = App.Shaders.createGroundHaloMaterial();
    const groundHaloMesh = new THREE.Mesh(groundHaloGeo, groundHaloMat);
    groundHaloMesh.position.set(0, SNOWFIELD_BASE_Y + 0.16, 0);
    groundHaloMesh.renderOrder = -5;
    worldGroup.add(groundHaloMesh);

    /* -------------------------------------------------------------------------
     * 8. 多层景深 3D 结晶飞雪与流金萤火 GPU 粒子系统 (2,800 颗，乱序交织支持动态缩放)
     * ------------------------------------------------------------------------- */
    const FAR_SNOW_COUNT = 1250;
    const MID_CRYSTAL_COUNT = 1150;
    const FG_BOKEH_COUNT = 250;
    const GOLD_MOTE_COUNT = 150;
    const TOTAL_SNOW_PARTICLES =
      FAR_SNOW_COUNT + MID_CRYSTAL_COUNT + FG_BOKEH_COUNT + GOLD_MOTE_COUNT;

    const multiSnowGeo = new THREE.BufferGeometry();
    const msPos = new Float32Array(TOTAL_SNOW_PARTICLES * 3);
    const msBoxSpan = new Float32Array(TOTAL_SNOW_PARTICLES * 3);
    const msParams = new Float32Array(TOTAL_SNOW_PARTICLES * 4);
    const msLayerType = new Float32Array(TOTAL_SNOW_PARTICLES);
    const msColors = new Float32Array(TOTAL_SNOW_PARTICLES * 3);

    let sIdx = 0;
    function pushSnowParticle(layerType, spanX, spanY, spanZ, speed, size, rCol, gCol, bCol, radialLimit) {
      if (radialLimit) {
        const a = Math.random() * Math.PI * 2;
        const rad = 1.2 + Math.sqrt(Math.random()) * radialLimit;
        msPos[sIdx * 3] = Math.cos(a) * rad;
        msPos[sIdx * 3 + 1] = (Math.random() - 0.5) * spanY;
        msPos[sIdx * 3 + 2] = Math.sin(a) * rad;
      } else {
        msPos[sIdx * 3] = (Math.random() - 0.5) * spanX;
        msPos[sIdx * 3 + 1] = (Math.random() - 0.5) * spanY;
        msPos[sIdx * 3 + 2] = (Math.random() - 0.5) * spanZ;
      }
      msBoxSpan[sIdx * 3] = spanX;
      msBoxSpan[sIdx * 3 + 1] = spanY;
      msBoxSpan[sIdx * 3 + 2] = spanZ;

      msParams[sIdx * 4] = speed;
      msParams[sIdx * 4 + 1] = size;
      msParams[sIdx * 4 + 2] = Math.random() * Math.PI * 2.0;
      msParams[sIdx * 4 + 3] = Math.random(); // densitySeed 0..1

      msLayerType[sIdx] = layerType;
      msColors[sIdx * 3] = rCol;
      msColors[sIdx * 3 + 1] = gCol;
      msColors[sIdx * 3 + 2] = bCol;
      sIdx++;
    }

    // 层 0：远景绵密细雪
    for (let i = 0; i < FAR_SNOW_COUNT; i++) {
      pushSnowParticle(
        0.0,
        82.0,
        46.0,
        78.0,
        0.65 + Math.random() * 0.75,
        0.14 + Math.random() * 0.14,
        0.46,
        0.55,
        0.68,
        0
      );
    }
    // 层 1：中景自转六瓣结晶雪花
    for (let i = 0; i < MID_CRYSTAL_COUNT; i++) {
      const warmKiss = i % 9 === 0;
      pushSnowParticle(
        1.0,
        46.0,
        34.0,
        46.0,
        1.05 + Math.random() * 1.15,
        0.27 + Math.random() * 0.28,
        warmKiss ? 0.62 : 0.54,
        warmKiss ? 0.58 : 0.63,
        warmKiss ? 0.52 : 0.75,
        0
      );
    }
    // 层 2：前景电影大光圈虚化雪斑
    for (let i = 0; i < FG_BOKEH_COUNT; i++) {
      const warmBokeh = i % 6 === 0;
      pushSnowParticle(
        2.0,
        32.0,
        28.0,
        32.0,
        1.45 + Math.random() * 1.25,
        0.56 + Math.random() * 0.48,
        warmBokeh ? 0.54 : 0.44,
        warmBokeh ? 0.46 : 0.52,
        warmBokeh ? 0.30 : 0.64,
        0
      );
    }
    // 层 3：树周缓升流金萤火微尘
    for (let i = 0; i < GOLD_MOTE_COUNT; i++) {
      pushSnowParticle(
        3.0,
        24.0,
        24.0,
        24.0,
        -(0.32 + Math.random() * 0.52),
        0.17 + Math.random() * 0.16,
        0.96,
        0.70,
        0.24,
        10.5
      );
    }

    // Fisher-Yates 原地乱序，使 setDrawRange 动态增减粒子时四层景深比例始终保持均匀
    for (let i = TOTAL_SNOW_PARTICLES - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      if (i === j) continue;
      for (let k = 0; k < 3; k++) {
        let tmp = msPos[i * 3 + k]; msPos[i * 3 + k] = msPos[j * 3 + k]; msPos[j * 3 + k] = tmp;
        tmp = msBoxSpan[i * 3 + k]; msBoxSpan[i * 3 + k] = msBoxSpan[j * 3 + k]; msBoxSpan[j * 3 + k] = tmp;
        tmp = msColors[i * 3 + k]; msColors[i * 3 + k] = msColors[j * 3 + k]; msColors[j * 3 + k] = tmp;
      }
      for (let k = 0; k < 4; k++) {
        const tmp = msParams[i * 4 + k]; msParams[i * 4 + k] = msParams[j * 4 + k]; msParams[j * 4 + k] = tmp;
      }
      const tmpL = msLayerType[i]; msLayerType[i] = msLayerType[j]; msLayerType[j] = tmpL;
    }

    multiSnowGeo.setAttribute("position", new THREE.BufferAttribute(msPos, 3));
    multiSnowGeo.setAttribute("aBoxSpan", new THREE.BufferAttribute(msBoxSpan, 3));
    multiSnowGeo.setAttribute("aParams", new THREE.BufferAttribute(msParams, 4));
    multiSnowGeo.setAttribute("aLayerType", new THREE.BufferAttribute(msLayerType, 1));
    multiSnowGeo.setAttribute("aColor", new THREE.BufferAttribute(msColors, 3));

    const multiSnowMat = App.Shaders.createMultiLayerSnowMaterial(pixelRatio, snowflakeCrystalTex);
    const multiSnowPoints = new THREE.Points(multiSnowGeo, multiSnowMat);
    multiSnowPoints.renderOrder = 8;
    multiSnowPoints.frustumCulled = false;
    scene.add(multiSnowPoints);

    // 统一画质等级应用函数 (零重建、秒级平滑切换)
    function applyPerfLevel(levelIdx) {
      const clamped = Math.max(0, Math.min(PERF_LEVELS.length - 1, levelIdx));
      currentPerfLevel = clamped;
      const cfg = PERF_LEVELS[clamped];

      currentBloomScale = cfg.bloomScale;
      bloomEnabled = cfg.bloomEnabled;
      bloomPass.enabled = bloomEnabled;
      toneMapOutputPass.enabled = !bloomEnabled;
      renderer.toneMappingExposure = cfg.exposure;

      const nextPr = computeEffectivePixelRatio(clamped);
      if (Math.abs(nextPr - pixelRatio) > 0.015) {
        pixelRatio = nextPr;
        renderer.setPixelRatio(pixelRatio);
        composer.setPixelRatio(pixelRatio);
        coreMat.uniforms.uPixelRatio.value = pixelRatio;
        needleMat.uniforms.uPixelRatio.value = pixelRatio;
        sparkleMat.uniforms.uPixelRatio.value = pixelRatio;
        streamMat.uniforms.uPixelRatio.value = pixelRatio;
        multiSnowMat.uniforms.uPixelRatio.value = pixelRatio;
      } else {
        // 即使像素比未变，也按新 bloomScale 调整辉光内部缓冲尺寸
        bloomPass.setSize(window.innerWidth * pixelRatio, window.innerHeight * pixelRatio);
      }

      // 动态粒子绘制范围 + 粒径补偿，视觉浓密度几乎一致但显著降低 Overdraw
      const ratio = cfg.particleRatio;
      coreGeo.setDrawRange(0, Math.round(CORE_COUNT * ratio));
      needleGeo.setDrawRange(0, Math.round(NEEDLE_COUNT * ratio));
      sparkleGeo.setDrawRange(0, Math.round(SPARKLE_COUNT * ratio));
      streamGeo.setDrawRange(0, Math.round(STREAM_COUNT * ratio));
      multiSnowGeo.setDrawRange(0, Math.round(TOTAL_SNOW_PARTICLES * Math.max(0.45, ratio)));

      const sb = cfg.sizeBoost;
      coreMat.uniforms.uSizeBoost.value = sb;
      needleMat.uniforms.uSizeBoost.value = sb;
      sparkleMat.uniforms.uSizeBoost.value = sb;
      streamMat.uniforms.uSizeBoost.value = sb;
      multiSnowMat.uniforms.uSizeBoost.value = Math.min(1.18, 0.92 + sb * 0.14);

      for (let i = 0; i < auroraMeshes.length; i++) {
        auroraMeshes[i].visible = i < cfg.auroraCount;
      }

      if (document.body) {
        document.body.classList.toggle("perf-lite", clamped <= 2);
      }
    }
    applyPerfLevel(currentPerfLevel);

    // 鼠标微风视差监听
    const pointerTargetWind = new THREE.Vector2(0, 0);
    const currentWind = new THREE.Vector2(0, 0);
    window.addEventListener(
      "pointermove",
      (e) => {
        const nx = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2.0;
        const ny = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2.0;
        pointerTargetWind.set(nx * 0.95, ny * 0.45);
      },
      { passive: true }
    );

    /* -------------------------------------------------------------------------
     * 9. 双面高清鎏金框拍立得挂饰 (支持离线花体字渲染)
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
    let polaroidSharedMats = [];
    let activeDisplayPhotos = [];
    let focusedOrnamentIdx = 0;
    let currentMode = "TREE";
    let morphProgress = 0.0;

    function clearPolaroidOrnaments() {
      for (const item of polaroidOrnaments) {
        polaroidGroup.remove(item.meshGroup);
      }
      for (const mat of polaroidSharedMats) {
        if (mat && mat.map) mat.map.dispose();
        if (mat) mat.dispose();
      }
      polaroidSharedMats = [];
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
      // 确保离线内嵌花体与衬线字体解码就绪后再绘制拍立得 Canvas 题词
      if (document.fonts && document.fonts.load) {
        try {
          await Promise.all([
            document.fonts.load("400 36px 'Great Vibes'"),
            document.fonts.load("italic 400 26px 'Cormorant Garamond'"),
            document.fonts.ready
          ]);
        } catch (e) {
          // ignore font check failure
        }
      }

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

      // 按唯一照片索引复用 CanvasTexture 与材质，显著节省显存与纹理切换
      const sharedMatBySrc = sourceList.map((photoItem, idx) => {
        const frontTex = buildPolaroidFrontTexture(loadedImgs[idx], photoItem.caption);
        const mat = new THREE.MeshBasicMaterial({
          map: frontTex,
          color: new THREE.Color(0.55, 0.53, 0.50)
        });
        polaroidSharedMats.push(mat);
        return mat;
      });

      const dummyLook = new THREE.Object3D();

      for (let i = 0; i < totalCards; i++) {
        const srcIdx = i % sourceList.length;
        const frontMat = sharedMatBySrc[srcIdx];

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
        const initVisible = introState === "INTERACTIVE";
        cardHolder.scale.setScalar(initVisible ? 0.9 : 0.0001);
        cardHolder.visible = initVisible;

        polaroidGroup.add(cardHolder);
        polaroidOrnaments.push({
          hNorm,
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
     * 10. 氛围参数平滑过渡 & 四幕电影级开机演出状态机
     * ------------------------------------------------------------------------- */
    const INTRO_DURATION = 10.35;
    let introState = "IDLE_CURTAIN"; // "IDLE_CURTAIN" | "PLAYING_INTRO" | "INTERACTIVE"
    let introElapsed = 0.0;
    let loveQuoteShownFired = false;
    let loveQuoteHiddenFired = false;
    let introCallbacks = {};

    // 氛围目标与当前平滑值
    const atmoTargets = {
      aurora: 1.0,
      snowActiveRatio: 0.78,
      snowSizeScale: 1.0,
      frost: 0.52
    };
    const atmoCurrent = {
      aurora: 1.0,
      snowActiveRatio: 0.78,
      snowSizeScale: 1.0,
      frost: 0.52
    };

    function setAtmosphere(cfg) {
      if (!cfg || typeof cfg !== "object") return;
      if (cfg.aurora === "vivid") atmoTargets.aurora = 1.65;
      else if (cfg.aurora === "off") atmoTargets.aurora = 0.0;
      else atmoTargets.aurora = 1.0;

      if (cfg.snow === "light") {
        atmoTargets.snowActiveRatio = 0.44;
        atmoTargets.snowSizeScale = 0.84;
      } else if (cfg.snow === "heavy") {
        atmoTargets.snowActiveRatio = 1.0;
        atmoTargets.snowSizeScale = 1.20;
      } else {
        atmoTargets.snowActiveRatio = 0.78;
        atmoTargets.snowSizeScale = 1.0;
      }

      if (cfg.frost === "heavy") atmoTargets.frost = 0.95;
      else if (cfg.frost === "classic") atmoTargets.frost = 0.0;
      else atmoTargets.frost = 0.52;
    }

    // 丝滑连续的四幕镜头轨迹函数 (t: 0..INTRO_DURATION -> 落位 (0, 0.35, 24.8), target (0, 0.25, 0))
    const introCamPos = new THREE.Vector3();
    const introCamTarget = new THREE.Vector3();

    function evaluateIntroCamera(t, outPos, outTarget) {
      const sAll = smootherstep(0.0, INTRO_DURATION, t);
      const arcPhase = smootherstep(0.45, 7.35, t);
      const azimuth = 0.52 * Math.sin(arcPhase * Math.PI);

      // 镜头从远景仰望星穹推进至雪原光种，再环绕拉升将整棵成型圣诞树尽收眼底
      const pushDip = Math.sin(smootherstep(0.2, 6.6, t) * Math.PI) * 4.4;
      const radius = 27.2 + (24.8 - 27.2) * sAll - pushDip;

      const dipBell = Math.exp(-Math.pow((t - 2.45) / 1.55, 2.0));
      const crestBell = Math.exp(-Math.pow((t - 6.55) / 1.85, 2.0));
      const camY = 2.1 * (1.0 - smootherstep(0.0, 3.6, t)) - 1.15 * dipBell + 0.22 * crestBell + 0.35 * smootherstep(2.8, 9.6, t);

      outPos.set(Math.sin(azimuth) * radius, camY, Math.cos(azimuth) * radius);

      const targetSkyLift = 4.1 * (1.0 - smootherstep(0.0, 2.5, t));
      const targetSeedDip = -2.25 * Math.exp(-Math.pow((t - 2.35) / 1.32, 2.0));
      const targetTreeCenter = 0.25 * smootherstep(2.6, 7.0, t);
      outTarget.set(0, targetSkyLift + targetSeedDip + targetTreeCenter, 0);
    }

    function startIntro(callbacks) {
      introCallbacks = callbacks || introCallbacks || {};
      currentMode = "TREE";
      morphProgress = 0.0;
      introElapsed = 0.0;
      loveQuoteShownFired = false;
      loveQuoteHiddenFired = false;
      introState = "PLAYING_INTRO";
      controls.enabled = false;
      worldGroup.rotation.set(0, 0, 0);
    }

    function replayIntro(callbacks) {
      startIntro(callbacks || introCallbacks);
    }

    function skipIntro() {
      const cbs = introCallbacks || {};
      introState = "INTERACTIVE";
      introElapsed = INTRO_DURATION;
      currentMode = "TREE";
      morphProgress = 0.0;

      // 所有着色器进度与灯光瞬间干净归位
      coreMat.uniforms.uSnowToTree.value = 1.0;
      needleMat.uniforms.uSnowToTree.value = 1.0;
      needleMat.uniforms.uCrownWave.value = 2.0;
      sparkleMat.uniforms.uSnowToTree.value = 1.0;
      sparkleMat.uniforms.uCrownWave.value = 2.0;
      streamMat.uniforms.uRibbonDraw.value = 1.0;
      streamMat.uniforms.uStarPulse.value = 0.0;
      snowfieldMat.uniforms.uWarmPoolIntensity.value = 1.0;
      snowfieldMat.uniforms.uSeedGlow.value = 0.0;
      snowfieldMat.uniforms.uStarPulse.value = 0.0;
      snowfieldMat.uniforms.uCrownWave.value = 2.0;
      groundHaloMat.uniforms.uSeedGlow.value = 0.0;
      groundHaloMat.uniforms.uOpacity.value = 1.0;

      topPointLight.intensity = 2.2;
      baseDecorGroup.visible = true;
      baseDecorGroup.scale.setScalar(1.0);
      crownStarGroup.visible = true;
      crownStarGroup.position.copy(crownTreePos);
      crownStarGroup.scale.setScalar(1.0);

      for (let i = 0; i < BAUBLE_COUNT; i++) {
        const b = baublePlacements[i];
        b.curPos.copy(b.treePos);
        b.curScale = b.treeScale;
      }
      for (let i = 0; i < FAIRY_COUNT; i++) {
        fairyItems[i].curPos.copy(fairyItems[i].treePos);
      }
      for (let i = 0; i < polaroidOrnaments.length; i++) {
        const card = polaroidOrnaments[i];
        card.meshGroup.visible = true;
        card.meshGroup.position.copy(card.treePos);
        card.meshGroup.quaternion.copy(card.treeQuat);
        card.meshGroup.scale.setScalar(card.treeScale);
      }

      camera.position.set(0, 0.35, 24.8);
      controls.target.set(0, 0.25, 0);
      camera.lookAt(controls.target);
      controls.enabled = true;
      controls.update();

      if (cbs.onLoveQuoteHide) cbs.onLoveQuoteHide();
      if (cbs.onIntroComplete) cbs.onIntroComplete();
    }

    /* -------------------------------------------------------------------------
     * 11. 60FPS 主渲染与轻薄本实时帧率自适应循环
     * ------------------------------------------------------------------------- */
    const clock = new THREE.Clock();
    const tmpVec3 = new THREE.Vector3();
    const camForward = new THREE.Vector3();
    const focusWorldTarget = new THREE.Vector3();
    const focusLocalTarget = new THREE.Vector3();
    const invWorldQuat = new THREE.Quaternion();
    const targetCardQuat = new THREE.Quaternion();

    // 自适应 60Hz 监控状态
    let emaFrameMs = 16.6;
    let perfWarmupSec = 0.0;
    let slowAccumSec = 0.0;
    let fastAccumSec = 0.0;
    let perfCooldownSec = 0.0;
    let autoCeilingLevel = Math.min(3, detectedLevel + 1);
    let lastUpgradeElapsed = -999;

    function setQualityMode(mode) {
      if (mode === "smooth") {
        qualityMode = "smooth";
        autoCeilingLevel = Math.min(2, detectedLevel);
        applyPerfLevel(autoCeilingLevel);
      } else if (mode === "high") {
        qualityMode = "high";
        autoCeilingLevel = 4;
        applyPerfLevel(4);
      } else {
        qualityMode = "auto";
        autoCeilingLevel = Math.min(3, detectedLevel + 1);
        applyPerfLevel(detectedLevel);
      }
      emaFrameMs = 16.6;
      slowAccumSec = 0.0;
      fastAccumSec = 0.0;
      perfCooldownSec = 2.0;
    }

    function resetClock() {
      clock.getDelta();
      emaFrameMs = 16.6;
      slowAccumSec = 0.0;
      fastAccumSec = 0.0;
    }

    // 背景三模式平滑联动状态
    let terrainOpacity = 1.0;
    let scatterBoost = 0.0;
    let focusDim = 0.0;
    let focusClear = 0.0;

    function updateFrame(handControlState) {
      const rawDt = clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      const introDt = Math.min(rawDt, 0.25);
      const elapsed = clock.getElapsedTime();

      // 实时 60Hz 自适应引擎 (忽略 >80ms 瞬时交互卡顿；60Hz 锁帧屏也能平稳恢复不死锁)
      if (rawDt > 0.002 && rawDt < 0.08) {
        const frameMs = rawDt * 1000.0;
        emaFrameMs += (frameMs - emaFrameMs) * 0.07;
        perfWarmupSec += dt;
        if (perfCooldownSec > 0) {
          perfCooldownSec -= dt;
        } else if (perfWarmupSec > 2.2 && qualityMode !== "high") {
          // 1->0 (关闭 Bloom) 仅在持续低于 ~42 FPS 时作为最后保底触发；其余档位在 <50 FPS 时平滑降级
          const dropMs = currentPerfLevel === 1 ? 24.0 : 20.0;
          const dropHoldSec = currentPerfLevel === 1 ? 3.0 : 2.0;
          if (emaFrameMs > dropMs && currentPerfLevel > 0) {
            slowAccumSec += dt;
            fastAccumSec = 0.0;
            if (slowAccumSec > dropHoldSec) {
              const nextLevel = currentPerfLevel - 1;
              if (elapsed - lastUpgradeElapsed < 14.0) {
                // 若刚升档不久又掉帧，锁定上限避免反复震荡
                autoCeilingLevel = Math.min(autoCeilingLevel, nextLevel);
              }
              applyPerfLevel(nextLevel);
              slowAccumSec = 0.0;
              perfCooldownSec = 3.2;
            }
          } else if (qualityMode === "auto" && emaFrameMs < 17.4 && currentPerfLevel < autoCeilingLevel) {
            fastAccumSec += dt;
            slowAccumSec = 0.0;
            if (fastAccumSec > 6.0) {
              applyPerfLevel(currentPerfLevel + 1);
              lastUpgradeElapsed = elapsed;
              fastAccumSec = 0.0;
              perfCooldownSec = 6.0;
            }
          } else {
            slowAccumSec = Math.max(0.0, slowAccumSec - dt * 0.6);
            fastAccumSec = Math.max(0.0, fastAccumSec - dt * 0.5);
          }
        }
      }

      // 天空球始终居中跟随相机，确保无限星穹零视差裁剪
      skyDomeMesh.position.copy(camera.position);

      // 平滑插值氛围参数
      const atmoRate = Math.min(1.0, dt * 4.5);
      atmoCurrent.aurora += (atmoTargets.aurora - atmoCurrent.aurora) * atmoRate;
      atmoCurrent.snowActiveRatio += (atmoTargets.snowActiveRatio - atmoCurrent.snowActiveRatio) * atmoRate;
      atmoCurrent.snowSizeScale += (atmoTargets.snowSizeScale - atmoCurrent.snowSizeScale) * atmoRate;
      atmoCurrent.frost += (atmoTargets.frost - atmoCurrent.frost) * atmoRate;

      // 微风鼠标视差 + 自然雪夜呼吸微风
      const naturalBreezeX = Math.sin(elapsed * 0.26) * 0.28 + Math.cos(elapsed * 0.61) * 0.12;
      const naturalBreezeY = Math.cos(elapsed * 0.22) * 0.16;
      currentWind.x += (pointerTargetWind.x + naturalBreezeX - currentWind.x) * Math.min(1.0, dt * 2.2);
      currentWind.y += (pointerTargetWind.y + naturalBreezeY - currentWind.y) * Math.min(1.0, dt * 2.2);

      // 计算开机四幕进度量
      let snowToTree = 1.0;
      let ribbonDraw = 1.0;
      let warmPool = 1.0;
      let seedGlow = 0.0;
      let starPulse = 0.0;
      let crownWave = 2.0;

      if (introState === "IDLE_CURTAIN") {
        snowToTree = 0.0;
        ribbonDraw = 0.0;
        warmPool = 0.0;
        seedGlow = 0.0;
        starPulse = 0.0;
        crownWave = 2.0;

        // 启幕等待态：轻柔仰望极光星夜与飘雪微呼吸镜头
        camera.position.set(
          Math.sin(elapsed * 0.16) * 0.65,
          2.1 + Math.sin(elapsed * 0.24) * 0.14,
          27.2 + Math.cos(elapsed * 0.18) * 0.25
        );
        camera.lookAt(0, 4.1 + Math.sin(elapsed * 0.20) * 0.12, 0);
      } else if (introState === "PLAYING_INTRO") {
        introElapsed += introDt;
        const t = introElapsed;

        // 第一幕 (0.0~1.9s) 漫天飞雪 -> 第二幕 (1.9~6.2s) 雪漩聚树
        snowToTree = clamp01((t - 1.90) / 4.20);
        ribbonDraw = smootherstep(3.00, 6.22, t);
        warmPool = smootherstep(2.15, 6.05, t);

        // 第二幕开启瞬间雪地中央泛起暖金光种涟漪
        seedGlow = smoothstep(1.65, 2.35, t) * (1.0 - smoothstep(3.10, 4.85, t));

        // 第三幕 (6.2s~9.1s) 八芒金星点亮辉光脉动 + 自顶向下金色流光波 + 爱意告白浮现
        if (t >= 6.18) {
          starPulse = Math.exp(-Math.pow((t - 6.46) / 0.42, 2.0)) * 1.15;
          crownWave = (t - 6.20) * 0.92;
        }

        if (!loveQuoteShownFired && t >= 6.48) {
          loveQuoteShownFired = true;
          if (introCallbacks.onLoveQuoteShow) introCallbacks.onLoveQuoteShow();
        }
        if (!loveQuoteHiddenFired && t >= 9.35) {
          loveQuoteHiddenFired = true;
          if (introCallbacks.onLoveQuoteHide) introCallbacks.onLoveQuoteHide();
        }

        evaluateIntroCamera(t, introCamPos, introCamTarget);
        camera.position.copy(introCamPos);
        controls.target.copy(introCamTarget);
        camera.lookAt(introCamTarget);

        // 第四幕结束 (10.35s)：无缝移交 OrbitControls 主交互世界
        if (t >= INTRO_DURATION) {
          introState = "INTERACTIVE";
          camera.position.set(0, 0.35, 24.8);
          controls.target.set(0, 0.25, 0);
          camera.lookAt(controls.target);
          controls.enabled = true;
          controls.update();
          if (introCallbacks.onIntroComplete) introCallbacks.onIntroComplete();
        }
      }

      const isInteractive = introState === "INTERACTIVE";
      const targetMorph = isInteractive && currentMode !== "TREE" ? 1.0 : 0.0;
      morphProgress += (targetMorph - morphProgress) * Math.min(1.0, dt * 3.2);

      // 背景与三种交互模式 (TREE / SCATTER / FOCUS) 智能联动
      const isScatterLike = isInteractive && currentMode === "SCATTER";
      const isFocusMode = isInteractive && currentMode === "FOCUS";

      const targetTerrainOpacity = isInteractive ? Math.max(0.0, 1.0 - morphProgress * 1.18) : 1.0;
      const targetScatterBoost = isScatterLike ? 1.0 : isFocusMode ? 0.25 : 0.0;
      const targetFocusDim = isFocusMode ? 1.0 : 0.0;
      const targetFocusClear = isFocusMode ? 1.0 : 0.0;

      const envLerp = Math.min(1.0, dt * 2.8);
      terrainOpacity += (targetTerrainOpacity - terrainOpacity) * envLerp;
      scatterBoost += (targetScatterBoost - scatterBoost) * envLerp;
      focusDim += (targetFocusDim - focusDim) * envLerp;
      focusClear += (targetFocusClear - focusClear) * Math.min(1.0, dt * 4.2);

      // 更新天空穹顶、极光、远山、雪松、雪原与多层飞雪 Uniforms
      skyDomeMat.uniforms.uTime.value = elapsed;
      skyDomeMat.uniforms.uScatterBoost.value = scatterBoost;
      skyDomeMat.uniforms.uFocusDim.value = focusDim;

      const auroraVisible = atmoCurrent.aurora > 0.01;
      auroraGroup.visible = auroraVisible;
      if (auroraVisible) {
        for (let i = 0; i < auroraMaterials.length; i++) {
          if (!auroraMeshes[i].visible) continue;
          const aMat = auroraMaterials[i];
          aMat.uniforms.uTime.value = elapsed;
          aMat.uniforms.uAuroraIntensity.value = atmoCurrent.aurora;
          aMat.uniforms.uScatterBoost.value = scatterBoost;
          aMat.uniforms.uFocusDim.value = focusDim;
        }
      }

      alpineMat.uniforms.uTerrainOpacity.value = terrainOpacity;
      alpineMat.uniforms.uFocusDim.value = focusDim;
      alpineMesh.visible = terrainOpacity > 0.012;

      pineMat.uniforms.uTerrainOpacity.value = terrainOpacity;
      pineMat.uniforms.uFocusDim.value = focusDim;
      mistyPineMesh.visible = terrainOpacity > 0.012;

      snowfieldMat.uniforms.uTime.value = elapsed;
      snowfieldMat.uniforms.uTerrainOpacity.value = terrainOpacity;
      snowfieldMat.uniforms.uWarmPoolIntensity.value = warmPool * terrainOpacity;
      snowfieldMat.uniforms.uSeedGlow.value = seedGlow;
      snowfieldMat.uniforms.uStarPulse.value = starPulse;
      snowfieldMat.uniforms.uCrownWave.value = crownWave;
      snowfieldMat.uniforms.uFocusDim.value = focusDim;
      snowfieldMesh.visible = terrainOpacity > 0.012;

      // 开场第一幕飘雪略微丰盈，无缝衔接成树态
      const introSnowBoost = introState === "PLAYING_INTRO" && introElapsed < 4.5
        ? Math.sin(clamp01(introElapsed / 4.5) * Math.PI) * 0.16
        : 0.0;
      multiSnowMat.uniforms.uTime.value = elapsed;
      multiSnowMat.uniforms.uWind.value.copy(currentWind);
      multiSnowMat.uniforms.uSnowActiveRatio.value = clamp01(atmoCurrent.snowActiveRatio + introSnowBoost);
      multiSnowMat.uniforms.uSnowSizeScale.value = atmoCurrent.snowSizeScale;
      multiSnowMat.uniforms.uScatterMode.value = morphProgress;
      multiSnowMat.uniforms.uFocusClear.value = focusClear;

      // 更新圣诞树粒子系统 Uniforms
      coreMat.uniforms.uTime.value = elapsed;
      coreMat.uniforms.uMorph.value = morphProgress;
      coreMat.uniforms.uSnowToTree.value = snowToTree;
      coreMat.uniforms.uWind.value.copy(currentWind);

      needleMat.uniforms.uTime.value = elapsed;
      needleMat.uniforms.uMorph.value = morphProgress;
      needleMat.uniforms.uFrostAmount.value = atmoCurrent.frost;
      needleMat.uniforms.uSnowToTree.value = snowToTree;
      needleMat.uniforms.uCrownWave.value = crownWave;
      needleMat.uniforms.uWind.value.copy(currentWind);

      sparkleMat.uniforms.uTime.value = elapsed;
      sparkleMat.uniforms.uMorph.value = morphProgress;
      sparkleMat.uniforms.uSnowToTree.value = snowToTree;
      sparkleMat.uniforms.uCrownWave.value = crownWave;
      sparkleMat.uniforms.uWind.value.copy(currentWind);

      streamPoints.visible = ribbonDraw > 0.002;
      if (streamPoints.visible) {
        streamMat.uniforms.uTime.value = elapsed;
        streamMat.uniforms.uMorph.value = morphProgress;
        streamMat.uniforms.uRibbonDraw.value = ribbonDraw;
        streamMat.uniforms.uStarPulse.value = starPulse;
      }

      jewelBaubleMat.uniforms.uTime.value = elapsed;

      const groundHaloOpacity = Math.max(0.0, 1.0 - morphProgress * 1.3) * warmPool;
      groundHaloMesh.visible = groundHaloOpacity > 0.004 || seedGlow > 0.004;
      if (groundHaloMesh.visible) {
        groundHaloMat.uniforms.uTime.value = elapsed;
        groundHaloMat.uniforms.uOpacity.value = groundHaloOpacity;
        groundHaloMat.uniforms.uSeedGlow.value = seedGlow;
      }

      // 树顶暖金点光源随开场成树与星冠脉动平滑点亮
      topPointLight.intensity = 2.2 * warmPool + starPulse * 1.15;

      // 树干与积雪丝绒礼盒簇：开场第二幕柔和浮现 + 星河态平滑隐去
      const introBaseAppear =
        introState === "IDLE_CURTAIN"
          ? 0.0
          : introState === "PLAYING_INTRO"
            ? smootherstep(2.65, 4.55, introElapsed)
            : 1.0;
      const baseScale = Math.max(0.0001, (1.0 - morphProgress * 1.25) * introBaseAppear);
      baseDecorGroup.scale.setScalar(baseScale);
      baseDecorGroup.visible = baseScale > 0.012;

      // 圣诞树自转与手势旋转控制
      if (!isInteractive) {
        if (introState === "PLAYING_INTRO") {
          worldGroup.rotation.y += 0.16 * smoothstep(2.2, 6.5, introElapsed) * dt;
        }
        worldGroup.rotation.x = 0;
      } else if (currentMode === "FOCUS") {
        worldGroup.rotation.x += (0 - worldGroup.rotation.x) * Math.min(1.0, dt * 3.0);
      } else if (
        handControlState &&
        handControlState.detected &&
        !handControlState.suppressed &&
        !isOrbitInteracting
      ) {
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

      // 96 颗珠宝圣诞球：启幕静默态零开销跳过，开场与交互态平滑更新
      const showDecor = introState !== "IDLE_CURTAIN";
      baubleSphereMesh.visible = showDecor;
      baubleCapMesh.visible = showDecor;
      if (showDecor) {
        for (let i = 0; i < BAUBLE_COUNT; i++) {
          const b = baublePlacements[i];
          let introBloom = 1.0;
          if (introState === "PLAYING_INTRO") {
            const appearStart = 3.05 + b.hNorm * 2.45;
            const rawT = clamp01((introElapsed - appearStart) / 0.62);
            introBloom = rawT <= 0.001 ? 0.0 : easeOutBack(rawT);
          }

          const basePos = currentMode === "TREE" || !isInteractive ? b.treePos : b.scatterPos;
          const floatAmp = 0.025 + morphProgress * 0.2;

          tmpVec3.set(
            basePos.x + Math.sin(elapsed * 1.15 + b.phase) * floatAmp,
            basePos.y + Math.cos(elapsed * 1.3 + b.phase) * floatAmp,
            basePos.z + Math.sin(elapsed * 0.95 + b.phase * 1.2) * floatAmp
          );

          const alpha = Math.min(1.0, dt * b.lerpRate);
          if (isInteractive) {
            b.curPos.lerp(tmpVec3, alpha);
            const desiredScale = currentMode === "TREE" ? b.treeScale : b.scatterScale;
            b.curScale += (desiredScale - b.curScale) * alpha;
          } else {
            b.curPos.copy(tmpVec3);
            b.curScale = b.treeScale * introBloom;
          }

          const pendulumZ = b.swayAngle + Math.sin(elapsed * 1.6 + b.phase) * 0.045;
          dummyObj.position.copy(b.curPos);
          dummyObj.rotation.set(0, i * 0.7, pendulumZ);
          dummyObj.scale.setScalar(Math.max(0.0, b.curScale));
          dummyObj.updateMatrix();
          baubleSphereMesh.setMatrixAt(i, dummyObj.matrix);
          baubleCapMesh.setMatrixAt(i, dummyObj.matrix);
        }
        baubleSphereMesh.instanceMatrix.needsUpdate = true;
        baubleCapMesh.instanceMatrix.needsUpdate = true;
      }

      // 200 颗暖琥珀童话串灯：零 Object3D 矩阵直写 (消除每帧 200 次四元数合成)
      fairyMesh.visible = showDecor;
      if (showDecor) {
        const fArr = fairyMesh.instanceMatrix.array;
        const fairyLerp = Math.min(1.0, dt * 2.8);
        for (let i = 0; i < FAIRY_COUNT; i++) {
          const f = fairyItems[i];
          let introLight = 1.0;
          if (introState === "PLAYING_INTRO") {
            const appearStart = 2.95 + f.hNorm * 2.65;
            introLight = smoothstep(0.0, 1.0, (introElapsed - appearStart) / 0.48);
          }

          const basePos = currentMode === "TREE" || !isInteractive ? f.treePos : f.scatterPos;
          if (isInteractive) {
            f.curPos.lerp(basePos, fairyLerp);
          } else {
            f.curPos.copy(basePos);
          }

          const pulseScale = (0.72 + 0.38 * Math.sin(elapsed * 3.4 + f.phase)) * introLight;
          const o = i * 16;
          fArr[o] = pulseScale;
          fArr[o + 1] = 0;
          fArr[o + 2] = 0;
          fArr[o + 3] = 0;
          fArr[o + 4] = 0;
          fArr[o + 5] = pulseScale;
          fArr[o + 6] = 0;
          fArr[o + 7] = 0;
          fArr[o + 8] = 0;
          fArr[o + 9] = 0;
          fArr[o + 10] = pulseScale;
          fArr[o + 11] = 0;
          fArr[o + 12] = f.curPos.x;
          fArr[o + 13] = f.curPos.y;
          fArr[o + 14] = f.curPos.z;
          fArr[o + 15] = 1;
        }
        fairyMesh.instanceMatrix.needsUpdate = true;
      }

      // 树顶雕塑级八芒伯利恒金星：第三幕高潮点亮与辉光脉动
      if (introState === "IDLE_CURTAIN") {
        crownStarGroup.visible = false;
      } else if (introState === "PLAYING_INTRO") {
        if (introElapsed < 6.12) {
          crownStarGroup.visible = false;
        } else {
          crownStarGroup.visible = true;
          crownStarGroup.position.copy(crownTreePos);
          const bloomT = clamp01((introElapsed - 6.12) / 0.68);
          const s = easeOutBack(bloomT) * (1.0 + starPulse * 0.16);
          crownStarGroup.scale.setScalar(Math.max(0.001, s));
          mainStarMesh.rotation.y = elapsed * 0.75;
        }
      } else {
        crownStarGroup.visible = true;
        const starTarget = currentMode === "TREE" ? crownTreePos : crownScatterPos;
        crownStarGroup.position.lerp(starTarget, Math.min(1.0, dt * 3.0));
        mainStarMesh.rotation.y = elapsed * 0.75;
        const starScale = currentMode === "FOCUS" ? 0.45 : 1.0 + Math.sin(elapsed * 2.6) * 0.04;
        crownStarGroup.scale.lerp(tmpVec3.setScalar(starScale), Math.min(1.0, dt * 4.0));
      }

      // 星冠脉冲控制光晕呼吸，极速无 Bloom 档位自动补偿星晕亮度保持通透璀璨
      const noBloomBoost = bloomEnabled ? 1.0 : 1.28;
      starMat.emissiveIntensity = (0.95 + starPulse * 0.75) * noBloomBoost;
      starHaloMat.opacity = Math.min(0.95, (0.60 + starPulse * 0.32) * noBloomBoost);
      starHaloSprite.scale.setScalar((3.2 + starPulse * 1.45) * (bloomEnabled ? 1.0 : 1.18));
      starStreakMat.opacity = Math.min(0.92, (0.48 + starPulse * 0.36) * noBloomBoost);
      starStreakSprite.scale.set(6.2 + starPulse * 2.8, 0.42 + starPulse * 0.16, 1.0);

      // 拍立得照片卡片：开场第二幕后段柔和旋入枝间 + 交互态聚焦查看
      if (polaroidOrnaments.length > 0) {
        if (introState === "IDLE_CURTAIN") {
          for (let i = 0; i < polaroidOrnaments.length; i++) {
            polaroidOrnaments[i].meshGroup.visible = false;
          }
        } else if (introState === "PLAYING_INTRO") {
          for (let i = 0; i < polaroidOrnaments.length; i++) {
            const card = polaroidOrnaments[i];
            const cardStart = 3.75 + card.hNorm * 1.95;
            const p = clamp01((introElapsed - cardStart) / 0.78);
            if (p <= 0.002) {
              card.meshGroup.visible = false;
            } else {
              card.meshGroup.visible = true;
              const ep = smootherstep(0.0, 1.0, p);
              const swirlOut = (1.0 - ep) * 1.15;
              const ca = Math.cos(swirlOut);
              const sa = Math.sin(swirlOut);
              const rMul = 1.0 + (1.0 - ep) * 0.55;
              card.meshGroup.position.set(
                (card.treePos.x * ca - card.treePos.z * sa) * rMul,
                card.treePos.y - (1.0 - ep) * 0.65,
                (card.treePos.x * sa + card.treePos.z * ca) * rMul
              );
              card.meshGroup.quaternion.copy(card.treeQuat);
              card.meshGroup.scale.setScalar(card.treeScale * easeOutBack(p));
            }
          }
        } else {
          camForward.set(0, 0, -1).applyQuaternion(camera.quaternion);
          focusWorldTarget.copy(camera.position).addScaledVector(camForward, 6.8);
          focusLocalTarget.copy(focusWorldTarget);
          worldGroup.worldToLocal(focusLocalTarget);

          worldGroup.getWorldQuaternion(invWorldQuat).invert();
          targetCardQuat.copy(invWorldQuat).multiply(camera.quaternion);

          for (let i = 0; i < polaroidOrnaments.length; i++) {
            const card = polaroidOrnaments[i];
            card.meshGroup.visible = true;
            const isFocused = currentMode === "FOCUS" && i === focusedOrnamentIdx;
            const rate = Math.min(1.0, dt * (isFocused ? 5.2 : 3.2));

            if (isFocused) {
              card.meshGroup.position.lerp(focusLocalTarget, rate);
              card.meshGroup.quaternion.slerp(targetCardQuat, rate);
              const s = card.meshGroup.scale.x + (2.88 - card.meshGroup.scale.x) * rate;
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
      }

      if (controls.enabled) {
        controls.update();
      }
      // 统一经由 EffectComposer 输出（Bloom 开走 UnrealBloomPass，Bloom 关走 ToneMapOutputPass），确保线性色调映射与 sRGB 伽马始终一致
      composer.render();
    }

    function handleResize() {
      const pr = computeEffectivePixelRatio(currentPerfLevel);
      pixelRatio = pr;
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setPixelRatio(pr);
      composer.setPixelRatio(pr);
      composer.setSize(window.innerWidth, window.innerHeight);
      coreMat.uniforms.uPixelRatio.value = pr;
      needleMat.uniforms.uPixelRatio.value = pr;
      sparkleMat.uniforms.uPixelRatio.value = pr;
      streamMat.uniforms.uPixelRatio.value = pr;
      multiSnowMat.uniforms.uPixelRatio.value = pr;
    }

    return {
      renderer,
      camera,
      rebuildPolaroidOrnaments,
      selectClosestOrnamentToCamera,
      updateFrame,
      handleResize,
      resetClock,
      setAtmosphere,
      setQualityMode,
      getPerfInfo: () => ({
        qualityMode,
        perfLevel: currentPerfLevel,
        pixelRatio,
        bloomEnabled,
        fps: Math.round(1000 / Math.max(1, emaFrameMs))
      }),
      startIntro,
      skipIntro,
      replayIntro,
      getIntroState: () => introState,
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
