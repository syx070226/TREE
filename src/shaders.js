/**
 * src/shaders.js
 * 电影级高定版 · 极光星夜雪原 & 轻雪霜枝流光圣诞树 GLSL 着色器系统：
 * 1. 深靛蓝丝绒星穹穹顶 + 三层闪烁星辰 + 朦胧冷银新月与大气三层冰晕 (Sky Dome)
 * 2. 多层流动薄纱极光幕布着色器 (FBM 丝绸褶皱 + 北欧翡翠青绿/冰蓝/薰衣草紫/香槟微金)
 * 3. 360° 远景月光积雪山脉 & 雾中雪松林剪影着色器 (空气透视纵深)
 * 4. 树下微起伏星霜雪原地面着色器 (冷月暗调 + 24K 暖琥珀树光倒影池 + 星轨涟漪 + 微米级钻石雪晶闪)
 * 5. 三层景深 3D 结晶飞雪与流金萤火 GPU 粒子系统 (微风视差 + 星河悬浮 + 看照片中心视锥避让)
 * 6. 全树 5.2 万粒子零接缝「漫天飞雪 → 双螺旋流光漩涡 → 覆霜祖母绿圣诞树」实时变形着色器
 * 7. 珠宝圣诞球冷月光边缘 Rim Light + 双螺旋液态黄金一笔划点亮丝带
 */
window.XmasTreeModules = window.XmasTreeModules || [];
(function registerShadersModule(factory) {
  window.XmasTreeModules.push(factory);
  factory((window.XmasTree = window.XmasTree || {}));
})(function initShadersModule(App) {
  "use strict";

  // 共享 GLSL 代码片段：漫天飞雪 → 双螺旋上升漩涡 → 圣诞树枝梢 零接缝变形
  const INTRO_VORTEX_GLSL = `
    vec3 computeSnowToTreePosition(
      vec3 treeTarget,
      vec4 introSeed,
      float hNorm,
      float snowToTree,
      float time,
      vec2 wind,
      out float outFormP
    ) {
      if (snowToTree >= 0.999) {
        outFormP = 1.0;
        return treeTarget;
      }

      // 初始漫天飘雪态：连续无接缝重力循环下落 + 微风摇曳
      float fallSpan = 28.0;
      float fallSpeed = 0.85 + introSeed.w * 0.82;
      float snowY = -6.8 + mod(introSeed.y - time * fallSpeed + 6.8, fallSpan);
      vec3 snowPos = vec3(
        introSeed.x + sin(time * 0.62 + introSeed.w * 6.2831853) * 0.88 + wind.x * 1.65,
        snowY,
        introSeed.z + cos(time * 0.54 + introSeed.w * 6.2831853) * 0.88 + wind.y * 0.65
      );

      if (snowToTree <= 0.0005) {
        outFormP = 0.0;
        return snowPos;
      }

      // 按高度 hNorm 自下而上错峰唤醒，卷入双螺旋流光漩涡
      float delay = hNorm * 0.50 + introSeed.w * 0.14;
      float p = clamp((snowToTree - delay) / 0.36, 0.0, 1.0);
      outFormP = p;

      if (p <= 0.0001) {
        return snowPos;
      }

      float easeP = p * p * (3.0 - 2.0 * p);
      float easeDeep = easeP * easeP * (3.0 - 2.0 * easeP);

      float armOffset = step(0.5, fract(introSeed.w * 17.31)) * 3.14159265;
      float targetAngle = length(treeTarget.xz) > 0.0001 ? atan(treeTarget.z, treeTarget.x) : 0.0;
      float spinTurns = (1.0 - easeP) * (5.4 + introSeed.w * 1.4);
      float curAngle = targetAngle + spinTurns + armOffset * (1.0 - easeP);

      float startR = length(snowPos.xz);
      float targetR = length(treeTarget.xz);
      float funnelSwirl = sin(easeP * 3.14159265) * (1.55 * (1.0 - hNorm * 0.45));
      float vortexR = mix(max(startR * 0.72, 3.8), targetR, pow(max(easeP, 0.0001), 0.74)) + funnelSwirl;

      float dipY = -sin(easeP * 3.14159265) * 1.05;
      float vortexY = mix(snowPos.y, treeTarget.y, easeDeep) + dipY;

      vec3 vortexPos = vec3(
        cos(curAngle) * vortexR,
        vortexY,
        sin(curAngle) * vortexR
      );

      vec3 blended = mix(snowPos, vortexPos, smoothstep(0.0, 0.28, p));
      return mix(blended, treeTarget, smoothstep(0.66, 1.0, p));
    }
  `;

  /* ===========================================================================
   * 0A. 深靛蓝丝绒星穹穹顶着色器 (Sky Dome + 3-Tier Stars + Cold Moon & 3-Layer Halo)
   * 严格控制线性空间亮度 < 0.72，避免天空触发 Bloom 泛白
   * =========================================================================== */
  function createStarrySkyDomeMaterial(moonDir) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMoonDir: { value: moonDir ? moonDir.clone().normalize() : new THREE.Vector3(0.37, 0.25, -0.895).normalize() },
        uScatterBoost: { value: 0.0 },
        uFocusDim: { value: 0.0 }
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uMoonDir;
        uniform float uScatterBoost;
        uniform float uFocusDim;

        varying vec3 vWorldDir;

        vec3 hash33(vec3 p) {
          p = fract(p * vec3(443.897, 441.423, 437.195));
          p += dot(p, p.yxz + 19.19);
          return fract((p.xxy + p.yxx) * p.zyx);
        }

        // 无极点畸变的 3D 球面网格星辰层
        vec3 starLayer(vec3 dir, float gridScale, float density, float sizeBase, float timeSpeed) {
          vec3 p = dir * gridScale;
          vec3 cell = floor(p);
          vec3 rnd = hash33(cell);
          if (rnd.x > density) return vec3(0.0);

          vec3 starCenter = cell + vec3(0.2 + 0.6 * rnd.y, 0.2 + 0.6 * rnd.z, 0.2 + 0.6 * fract(rnd.x * 13.7));
          vec3 diff = p - starCenter;
          float dist2 = dot(diff, diff);
          float radius = sizeBase * (0.65 + 0.6 * rnd.y);
          float r2 = radius * radius;
          if (dist2 >= r2) return vec3(0.0);
          float core = 1.0 - dist2 / r2;
          core = core * core * core;

          float twinkle = 0.62 + 0.38 * sin(uTime * timeSpeed * (0.7 + rnd.z) + rnd.x * 31.4);

          // 三种高定星辰色温：冰晶白、淡蓝宝石、微暖香槟金
          vec3 tint = mix(vec3(0.68, 0.82, 1.0), vec3(0.95, 0.96, 1.0), smoothstep(0.25, 0.65, rnd.y));
          tint = mix(tint, vec3(1.0, 0.88, 0.66), step(0.76, rnd.z) * 0.85);
          return tint * (core * twinkle);
        }

        void main() {
          vec3 dir = normalize(vWorldDir + vec3(0.0, 0.00001, 0.0));
          float h = clamp(dir.y, -0.35, 1.0);
          float upH = clamp(h, 0.0, 1.0);

          // 垂直丝绒夜空渐变：天顶午夜蓝黑 (#020612) -> 中空丝绒靛蓝 (#07142b) -> 地平线冰青紫蓝薄雾 (#122b48)
          vec3 cZenith  = vec3(0.0012, 0.0032, 0.0135);
          vec3 cMidSky  = vec3(0.0045, 0.0145, 0.0480);
          vec3 cHorizon = vec3(0.0165, 0.0460, 0.0980);
          vec3 cMistLav = vec3(0.0220, 0.0360, 0.0880);

          float sqrtUp = sqrt(max(upH, 0.0001));
          vec3 skyCol = mix(cHorizon, cMidSky, sqrtUp);
          skyCol = mix(skyCol, cZenith, upH * sqrtUp);

          // 地平线柔和冰青与淡紫蓝暮霭辉光带
          float horizonBand = exp(-abs(h - 0.02) * 8.5);
          float azSwirl = 0.5 + 0.5 * sin(dir.x * 2.4 - dir.z * 1.7);
          skyCol += mix(vec3(0.010, 0.030, 0.056), cMistLav, azSwirl) * (horizonBand * 0.65);

          // 地平线以下柔和沉入深海雾蓝
          float belowFade = smoothstep(-0.22, 0.02, h);
          skyCol = mix(vec3(0.0040, 0.0115, 0.0280), skyCol, belowFade);

          float starVis = smoothstep(0.01, 0.26, h);
          if (starVis > 0.004) {
            // 轻量级丝绒银河星云纹理 (仅星云带内求值，避免全屏 3D 噪声)
            float bandDist = abs(dir.x * 0.58 - dir.y * 0.62 + 0.18) * 3.1;
            if (bandDist < 2.2) {
              float milkyBand = exp(-bandDist * bandDist);
              float neb = 0.52 + 0.28 * sin(dir.x * 5.2 + dir.y * 6.4 - dir.z * 3.1)
                        + 0.20 * cos(dir.y * 10.5 - dir.x * 7.8 + dir.z * 8.2);
              skyCol += vec3(0.010, 0.020, 0.046) * (milkyBand * clamp(neb, 0.0, 1.0) * starVis * (1.0 + uScatterBoost * 0.35));
            }

            // 三层多尺度闪烁繁星 (地平线以下完全跳过)
            vec3 stars = starLayer(dir, 118.0, 0.32, 0.32, 1.4) * 0.24
                       + starLayer(dir, 64.0,  0.22, 0.30, 2.0) * 0.42
                       + starLayer(dir, 30.0,  0.11, 0.27, 2.7) * 0.64;
            skyCol += stars * starVis * (1.0 + uScatterBoost * 0.32);
          }

          // 右后方高位朦胧冷银新月 + 三层柔和大气冰晕 (快速弦长角近似替代 acos)
          vec3 mDir = normalize(uMoonDir);
          float cosTheta = clamp(dot(dir, mDir), -1.0, 1.0);
          float ang = sqrt(max(0.0, 2.0 - 2.0 * cosTheta));

          if (ang < 0.75) {
            // 三层大气冰晕 (内层银白光冕 + 中层冰青柔晕 + 外层 22° 冰晶微晕环)
            float haloInner = exp(-ang * 34.0) * 0.22;
            float haloMid   = exp(-ang * 9.5) * 0.085;
            float haloRing  = exp(-abs(ang - 0.125) * 34.0) * 0.036;
            skyCol += vec3(0.32, 0.44, 0.62) * haloInner
                    + vec3(0.14, 0.26, 0.44) * haloMid
                    + vec3(0.20, 0.30, 0.46) * haloRing;

            // 精致冷银微盈新月圆盘 (带淡淡地球反照暗面与柔和环形山肌理)
            float moonR = 0.0235;
            if (ang < moonR * 1.25) {
              vec3 upRef = vec3(0.0, 1.0, 0.0);
              vec3 mRight = normalize(cross(upRef, mDir));
              vec3 mUp = cross(mDir, mRight);
              vec2 mUv = vec2(dot(dir, mRight), dot(dir, mUp)) / moonR;
              float rLen = length(mUv);
              float discMask = smoothstep(1.03, 0.93, rLen);

              vec2 shadowUv = mUv - vec2(-0.46, -0.16);
              float crescent = smoothstep(0.76, 1.04, length(shadowUv));
              float limbGlow = smoothstep(0.45, 0.98, rLen) * crescent;
              float maria = 0.90 + 0.10 * sin(mUv.x * 7.5 + mUv.y * 5.2) * cos(mUv.y * 6.8 - mUv.x * 4.1);

              vec3 earthShine = vec3(0.035, 0.062, 0.105);
              vec3 litMoon = vec3(0.44, 0.53, 0.65) * maria + vec3(0.12, 0.15, 0.20) * limbGlow;
              vec3 moonSurf = mix(earthShine, litMoon, crescent);
              skyCol = mix(skyCol, moonSurf, discMask * 0.96);
            }
          }

          skyCol *= (1.0 + uScatterBoost * 0.18) * (1.0 - uFocusDim * 0.26);
          // 严格钳制在 Bloom 阈值以下，保证深邃纯净丝绒星夜
          skyCol = min(skyCol, vec3(0.68));

          gl_FragColor = vec4(skyCol, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      fog: false
    });
  }

  /* ===========================================================================
   * 0B. 流动薄纱极光幕布着色器 (Volumetric-Feel Aurora Borealis Ribbons)
   * =========================================================================== */
  function createAuroraRibbonMaterial(layerSeed) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uAuroraIntensity: { value: 1.0 },
        uScatterBoost: { value: 0.0 },
        uFocusDim: { value: 0.0 },
        uLayerSeed: { value: layerSeed || 0.0 }
      },
      vertexShader: `
        uniform float uTime;
        uniform float uLayerSeed;

        varying vec2 vUv;
        varying float vWave;

        void main() {
          vUv = uv;
          vec3 pos = position;

          // 缓慢丝绸般的空间飘荡起伏
          float sway1 = sin(uv.x * 12.56637 + uTime * 0.16 + uLayerSeed * 4.1) * 2.8;
          float sway2 = cos(uv.x * 25.13274 - uTime * 0.22 + uLayerSeed * 2.3) * 1.4;
          float topFlex = 0.35 + 0.65 * uv.y;
          vec2 radDir = normalize(pos.xz + vec2(0.0001, 0.0001));
          pos.xz += radDir * (sway1 + sway2) * topFlex;
          pos.y += sin(uv.x * 18.8495 - uTime * 0.14 + uLayerSeed) * 1.2 * (1.0 - uv.y * 0.4);

          vWave = sway1 * 0.15;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uAuroraIntensity;
        uniform float uScatterBoost;
        uniform float uFocusDim;
        uniform float uLayerSeed;

        varying vec2 vUv;
        varying float vWave;

        float hash21(vec2 p) {
          p = fract(p * vec2(234.34, 435.345));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbmAurora2(vec2 p) {
          float sum = 0.58 * vnoise(p);
          sum += 0.34 * vnoise(p * 2.03 + vec2(1.7, 9.2));
          return sum;
        }

        float fbmAurora3(vec2 p) {
          float sum = 0.52 * vnoise(p);
          p = p * 2.03 + vec2(1.7, 9.2);
          sum += 0.28 * vnoise(p);
          p = p * 2.03 + vec2(1.7, 9.2);
          sum += 0.16 * vnoise(p);
          return sum;
        }

        void main() {
          if (uAuroraIntensity <= 0.01) discard;

          float u = vUv.x;
          float v = vUv.y;

          // 底部与顶部柔和羽化淡隐 + 幕布两端无痕消隐
          float edgeX = smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.88, u);
          float vTop = max(1.0 - smoothstep(0.18, 1.0, v), 0.0001);
          float edgeY = smoothstep(0.0, 0.17, v) * vTop * sqrt(vTop);
          if (edgeX * edgeY <= 0.003) discard;

          float t = uTime * 0.085;
          // 轻量级高定丝绸褶皱扭曲场 + 极光窗帘垂直光柱条纹 (较 9-octave 提速 ~55%)
          float warp = fbmAurora2(vec2(u * 7.5 + t * 0.7 + uLayerSeed, v * 1.4 - t * 0.35));
          float curtainFolds = fbmAurora3(vec2(u * 25.0 + warp * 3.1 - t * 1.15, v * 2.1 - t * 0.6));
          float fineRays = 0.5 + 0.5 * sin(u * 92.0 + warp * 7.2 + t * 2.1) * cos(u * 41.0 - warp * 3.6 - uTime * 0.18);

          float pBase = max(curtainFolds * 0.74 + fineRays * 0.30, 0.0001);
          float pillar = pBase * pBase * (0.45 + 0.65 * pBase);
          // 底部极光激亮前沿波纹
          float bDist = max(v - 0.13 - warp * 0.08, 0.0) * 4.6;
          float bottomGlow = exp(-bDist * bDist) * smoothstep(0.01, 0.14, v);

          // 高定冷暖过渡色带：北欧翡翠青绿 -> 冰晶蓝 -> 静谧薰衣草紫 + 偶现香槟微金光缕
          vec3 cEmerald  = vec3(0.035, 0.360, 0.255);
          vec3 cIceCyan  = vec3(0.048, 0.245, 0.410);
          vec3 cLavender = vec3(0.145, 0.085, 0.315);
          vec3 cChampagne = vec3(0.310, 0.235, 0.105);

          vec3 col = mix(cEmerald, cIceCyan, smoothstep(0.14, 0.48, v + warp * 0.12));
          col = mix(col, cLavender, smoothstep(0.42, 0.86, v));

          float goldWisp = smoothstep(0.68, 0.92, warp) * smoothstep(0.36, 0.10, abs(v - 0.24));
          col = mix(col, cChampagne, goldWisp * 0.48);

          float density = (pillar * 0.82 + bottomGlow * 0.58) * edgeX * edgeY;
          float boost = uAuroraIntensity * (1.0 + uScatterBoost * 0.26) * (1.0 - uFocusDim * 0.28);

          // 严格控制线性输出亮度，如薄纱般轻盈通透绝不过曝
          vec3 outCol = min(col * (0.62 + bottomGlow * 0.42) * boost, vec3(0.46));
          float alpha = clamp(density * 0.56 * min(boost, 1.55), 0.0, 0.62);

          gl_FragColor = vec4(outCol * alpha, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false
    });
  }

  /* ===========================================================================
   * 0C. 360° 远景连绵雪山轮廓着色器 (Distant Alpine Peaks)
   * =========================================================================== */
  function createAlpineMountainMaterial(moonDir, fogColor) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMoonDir: { value: moonDir ? moonDir.clone().normalize() : new THREE.Vector3(0.37, 0.25, -0.895).normalize() },
        uFogColor: { value: fogColor || new THREE.Color(0.0045, 0.0135, 0.035) },
        uTerrainOpacity: { value: 1.0 },
        uFocusDim: { value: 0.0 }
      },
      vertexShader: `
        attribute float aRidgeHeight;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying float vHeightNorm;

        void main() {
          vHeightNorm = aRidgeHeight;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal + vec3(0.0, 0.0001, 0.0));
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uMoonDir;
        uniform vec3 uFogColor;
        uniform float uTerrainOpacity;
        uniform float uFocusDim;

        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying float vHeightNorm;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          if (uTerrainOpacity <= 0.01) discard;

          vec3 N = normalize(vWorldNormal + vec3(0.0, 0.0001, 0.0));
          vec3 mDir = normalize(uMoonDir);

          // 迎月光一侧山脊冰银积雪勾边与雪沟纹理
          float moonLit = clamp(dot(N, mDir) * 0.6 + 0.4, 0.0, 1.0);
          float snowVein = noise2(vWorldPos.xz * 0.16 + vec2(vWorldPos.y * 0.22));
          float snowLine = smoothstep(0.28, 0.82, vHeightNorm + snowVein * 0.28 - 0.12);

          vec3 darkRock = vec3(0.0048, 0.0125, 0.0310);
          vec3 moonSnow = vec3(0.052, 0.098, 0.172) * (0.45 + 0.75 * pow(max(moonLit, 0.0001), 1.6));
          vec3 col = mix(darkRock, moonSnow, snowLine * 0.85);

          // 山巅冰银月光轮廓微光
          float crestRim = smoothstep(0.76, 1.0, vHeightNorm) * (0.35 + 0.65 * moonLit);
          col += vec3(0.045, 0.082, 0.145) * crestRim;

          // 底部自然沉入冬夜深蓝雾海
          float mistMix = smoothstep(0.58, 0.0, vHeightNorm);
          col = mix(col, uFogColor, mistMix * 0.88);
          col *= (1.0 - uFocusDim * 0.25);

          float alpha = smoothstep(0.0, 0.14, vHeightNorm) * uTerrainOpacity;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false
    });
  }

  /* ===========================================================================
   * 0D. 中远层雾中积雪云杉林剪影着色器 (Instanced Misty Pine Horizon)
   * =========================================================================== */
  function createDistantPineMaterial(moonDir, fogColor) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMoonDir: { value: moonDir ? moonDir.clone().normalize() : new THREE.Vector3(0.37, 0.25, -0.895).normalize() },
        uFogColor: { value: fogColor || new THREE.Color(0.0045, 0.0135, 0.035) },
        uTerrainOpacity: { value: 1.0 },
        uFocusDim: { value: 0.0 }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying float vLocalY;

        void main() {
          vLocalY = clamp(position.y, 0.0, 1.0);
          #ifdef USE_INSTANCING
            vec4 instPos = instanceMatrix * vec4(position, 1.0);
            vec3 instNorm = mat3(instanceMatrix) * normal;
          #else
            vec4 instPos = vec4(position, 1.0);
            vec3 instNorm = normal;
          #endif
          vec4 wp = modelMatrix * instPos;
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * instNorm + vec3(0.0, 0.0001, 0.0));
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uMoonDir;
        uniform vec3 uFogColor;
        uniform float uTerrainOpacity;
        uniform float uFocusDim;

        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying float vLocalY;

        void main() {
          if (uTerrainOpacity <= 0.01) discard;

          vec3 N = normalize(vWorldNormal + vec3(0.0, 0.0001, 0.0));
          float moonFace = clamp(dot(N, normalize(uMoonDir)) * 0.5 + 0.5, 0.0, 1.0);

          // 深邃冷松剪影 + 树梢薄霜月光反光
          vec3 pineDark = vec3(0.0035, 0.0110, 0.0220);
          vec3 frostRim = vec3(0.028, 0.058, 0.102) * moonFace * smoothstep(0.25, 0.95, vLocalY);
          vec3 col = pineDark + frostRim;

          // 按距离与树底高度做电影级指数雾吞吐
          float dist = length(vWorldPos.xz);
          float distFog = clamp(1.0 - exp(-max(dist - 32.0, 0.0) * 0.028), 0.0, 0.92);
          float groundMist = smoothstep(0.45, 0.0, vLocalY) * 0.65;
          col = mix(col, uFogColor, clamp(distFog + groundMist, 0.0, 0.94));
          col *= (1.0 - uFocusDim * 0.25);

          gl_FragColor = vec4(col, uTerrainOpacity);
        }
      `,
      transparent: true,
      depthWrite: true,
      fog: false
    });
  }

  /* ===========================================================================
   * 0E. 树下微起伏星霜雪原地面着色器 (Snowfield + Warm Tree Pool + Diamond Sparkles)
   * 严格控光：雪原主体线性亮度 0.02~0.38，仅极稀疏微米级雪晶闪点产生星芒微光
   * =========================================================================== */
  function createSnowfieldTerrainMaterial(moonDir, fogColor) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMoonDir: { value: moonDir ? moonDir.clone().normalize() : new THREE.Vector3(0.37, 0.25, -0.895).normalize() },
        uFogColor: { value: fogColor || new THREE.Color(0.0045, 0.0135, 0.035) },
        uTerrainOpacity: { value: 1.0 },
        uWarmPoolIntensity: { value: 1.0 },
        uSeedGlow: { value: 0.0 },
        uStarPulse: { value: 0.0 },
        uCrownWave: { value: 2.0 },
        uFocusDim: { value: 0.0 }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;

        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal + vec3(0.0, 0.0001, 0.0));
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uMoonDir;
        uniform vec3 uFogColor;
        uniform float uTerrainOpacity;
        uniform float uWarmPoolIntensity;
        uniform float uSeedGlow;
        uniform float uStarPulse;
        uniform float uCrownWave;
        uniform float uFocusDim;

        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        vec3 hash23(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
          p3 += dot(p3, p3.yxz + 33.33);
          return fract((p3.xxy + p3.yzz) * p3.zyx);
        }

        float snowGrainNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          if (uTerrainOpacity <= 0.01) discard;

          float r = length(vWorldPos.xz);
          if (r > 69.5) discard;

          // 微细雪纹起伏法线扰动 (远景已被雾覆盖，仅近中景 r < 32 求值)
          vec3 N = normalize(vWorldNormal + vec3(0.0, 0.0001, 0.0));
          if (r < 32.0) {
            float g1 = snowGrainNoise(vWorldPos.xz * 1.35);
            float g2 = snowGrainNoise(vWorldPos.xz * 4.8);
            N = normalize(N + vec3((g1 - 0.5) * 0.14 + (g2 - 0.5) * 0.06, 0.0, (g2 - 0.5) * 0.14));
          }
          vec3 V = normalize(cameraPosition - vWorldPos + vec3(0.0, 0.0001, 0.0));
          vec3 mDir = normalize(uMoonDir);

          // 1. 静谧清冷月光冰蓝雪地基底
          float moonDiff = clamp(dot(N, mDir) * 0.55 + 0.45, 0.0, 1.0);
          float invNdotV = clamp(1.0 - max(dot(N, V), 0.0), 0.0, 1.0);
          float fresnel = invNdotV * invNdotV * invNdotV;
          vec3 coolShadow = vec3(0.014, 0.032, 0.066);
          vec3 coolLit    = vec3(0.048, 0.092, 0.162);
          vec3 snowCol = mix(coolShadow, coolLit, moonDiff * sqrt(max(moonDiff, 0.0001)));
          snowCol += vec3(0.024, 0.048, 0.088) * fresnel;

          // 2. 圣诞树中心辐射的 24K 暖琥珀倒影光池 + 星轨涟漪叠印
          float breath = 0.92 + 0.08 * sin(uTime * 1.9);
          float warmCore = exp(-r * r * 0.052) * 0.95;
          float warmMid  = exp(-r * 0.19) * 0.46;
          float treeBounce = (warmCore + warmMid) * uWarmPoolIntensity * breath * (1.0 + uStarPulse * 0.45);

          // 树下柔和阴影锚定感 (树干与礼盒正下方微压暗防止悬空)
          float contactOcc = smoothstep(0.35, 2.2, r) * 0.35 + 0.65;

          // 仅树下近景区域 (r < 11.2) 计算流金星轨涟漪，避免全雪原计算 atan/pow
          float astrolabe = 0.0;
          if (r < 11.2 && uWarmPoolIntensity > 0.01) {
            float normR = r * 0.138889;
            float angle = r > 0.0001 ? atan(vWorldPos.z, vWorldPos.x) : 0.0;
            float ripS = clamp(0.5 + 0.5 * sin(normR * 20.0 - uTime * 2.0), 0.0, 1.0);
            float rip2 = ripS * ripS;
            float ripple = rip2 * rip2 * ripS * smoothstep(0.15, 0.45, normR) * smoothstep(1.35, 0.65, normR);
            float ring1 = exp(-abs(normR - 0.54) * 46.0) * 0.32;
            float ring2 = exp(-abs(normR - 0.78) * 52.0) * 0.20;
            float tickS = clamp(0.5 + 0.5 * sin(angle * 12.0 - uTime * 0.8), 0.0, 1.0);
            float tick2 = tickS * tickS;
            float starTicks = (tick2 * tick2 * tick2) * exp(-abs(normR - 0.66) * 38.0) * 0.28;
            astrolabe = (ripple * 0.14 + ring1 + ring2 + starTicks) * uWarmPoolIntensity;
          }

          // 第三幕星冠点亮时自中心向外扫过雪原的金色冲击柔波
          float crownSweep = 0.0;
          if (uCrownWave > 0.72 && uCrownWave < 1.85) {
            float waveR = (uCrownWave - 0.72) * 22.0;
            crownSweep = exp(-abs(r - waveR) * 0.65) * smoothstep(1.85, 0.85, uCrownWave) * 0.42;
          }

          // 第二幕开场中央唤醒暖金光种与涟漪
          float seedPool = 0.0;
          if (uSeedGlow > 0.001 && r < 14.0) {
            float sw = clamp(0.5 + 0.5 * sin(r * 3.4 - uTime * 4.5), 0.0, 1.0);
            float sw2 = sw * sw;
            float seedWave = sw2 * sw2 * exp(-r * 0.35);
            seedPool = (exp(-r * r * 0.32) * 1.15 + seedWave * 0.45) * uSeedGlow;
          }

          vec3 warmGold = vec3(0.32, 0.185, 0.042);
          vec3 brightGold = vec3(0.52, 0.32, 0.075);
          snowCol = snowCol * contactOcc
                  + warmGold * treeBounce
                  + brightGold * (astrolabe + crownSweep + seedPool * 0.85);

          // 3. 微米级雪面钻石晶闪 (仅 r < 30.0，快速连乘替代 pow(96))
          if (r < 30.0) {
            vec2 cellUv = vWorldPos.xz * 26.0;
            vec2 cellId = floor(cellUv);
            vec2 cellF  = fract(cellUv) - vec2(0.5);
            vec3 rnd = hash23(cellId);
            if (rnd.x > 0.72) {
              vec3 facetN = normalize(vec3((rnd.y - 0.5) * 1.5, 1.0, (rnd.z - 0.5) * 1.5));
              vec3 halfVec = normalize(V + normalize(vec3(rnd.z - 0.5, 0.85, rnd.x - 0.5)));
              float g = clamp(dot(facetN, halfVec), 0.0, 1.0);
              float g2 = g * g;
              float g4 = g2 * g2;
              float g8 = g4 * g4;
              float g16 = g8 * g8;
              float g32 = g16 * g16;
              float glint = g32 * g32 * g32;
              float spot = smoothstep(0.34, 0.05, length(cellF - (rnd.yz - 0.5) * 0.35));
              float shimmer = 0.5 + 0.5 * sin(uTime * 2.8 + rnd.x * 40.0 + V.x * 14.0 + V.z * 14.0);
              float distAtten = exp(-r * 0.068);
              float sparkStrength = glint * spot * smoothstep(0.58, 0.98, shimmer) * distAtten * 2.1;

              vec3 sparkTint = mix(vec3(0.76, 0.88, 1.05), vec3(1.02, 0.84, 0.48), exp(-r * 0.16) * uWarmPoolIntensity);
              snowCol += sparkTint * sparkStrength;
            }
          }

          // 远景柔和融于冬夜雾海
          float fogFactor = smoothstep(22.0, 66.0, r);
          snowCol = mix(snowCol, uFogColor, fogFactor * 0.95);
          snowCol *= (1.0 - uFocusDim * 0.22);

          // 边缘平滑羽化淡出，支持 SCATTER 星河态整体雾化隐去
          float edgeAlpha = smoothstep(69.0, 44.0, r) * uTerrainOpacity;
          gl_FragColor = vec4(min(snowCol, vec3(0.92)), edgeAlpha);
        }
      `,
      transparent: true,
      depthWrite: true,
      blending: THREE.NormalBlending,
      fog: false
    });
  }

  /* ===========================================================================
   * 0F. 三层景深 3D 结晶飞雪 + 缓升流金萤火 GPU 粒子着色器
   * aLayerType: 0.0 = 远景细雪, 1.0 = 中景六瓣雪晶, 2.0 = 前景电影虚化大雪(Bokeh), 3.0 = 缓升流金萤火
   * =========================================================================== */
  function createMultiLayerSnowMaterial(pixelRatio, crystalTex) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uCrystalTex: { value: crystalTex },
        uWind: { value: new THREE.Vector2(0, 0) },
        uSnowActiveRatio: { value: 0.78 },
        uSnowSizeScale: { value: 1.0 },
        uSizeBoost: { value: 1.0 },
        uScatterMode: { value: 0.0 },
        uFocusClear: { value: 0.0 }
      },
      vertexShader: `
        attribute vec3 aBoxSpan;
        attribute vec4 aParams;     // x: fallSpeed, y: size, z: phase, w: densitySeed(0..1)
        attribute float aLayerType; // 0: far, 1: mid crystal, 2: fg bokeh, 3: rising gold mote
        attribute vec3 aColor;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform vec2 uWind;
        uniform float uSnowActiveRatio;
        uniform float uSnowSizeScale;
        uniform float uSizeBoost;
        uniform float uScatterMode;
        uniform float uFocusClear;

        varying vec3 vColor;
        varying float vAlpha;
        varying float vLayerType;
        varying float vRotation;

        void main() {
          vLayerType = aLayerType;
          vColor = aColor;

          // 飘雪密度档位平滑渐显/渐隐 (流金萤火始终保留)
          float activeMask = aLayerType > 2.5
            ? 1.0
            : smoothstep(uSnowActiveRatio + 0.04, uSnowActiveRatio - 0.06, aParams.w);

          if (activeMask <= 0.005) {
            vAlpha = 0.0;
            gl_PointSize = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          // SCATTER 模式下飞雪转为轻盈缓慢的星系漂浮感
          float speedScale = mix(1.0, 0.28, uScatterMode);
          float effTime = uTime * (1.0 - uScatterMode * 0.42);

          vec3 span = aBoxSpan;
          vec3 halfSpan = span * 0.5;

          float yTravel = -aParams.x * effTime * speedScale;
          float px = mod(position.x + uWind.x * (2.2 + aLayerType * 1.4) + sin(uTime * 0.55 + aParams.z) * (0.65 + aLayerType * 0.25) + halfSpan.x, span.x) - halfSpan.x;
          float py = mod(position.y + yTravel + halfSpan.y, span.y) - halfSpan.y;
          float pz = mod(position.z + uWind.y * (1.1 + aLayerType * 0.7) + cos(uTime * 0.48 + aParams.z * 1.3) * (0.65 + aLayerType * 0.2) + halfSpan.z, span.z) - halfSpan.z;

          // 星河态下叠加柔和轨道环绕漂浮
          if (uScatterMode > 0.01) {
            float orbA = uTime * 0.06 * uScatterMode;
            float cs = cos(orbA);
            float sn = sin(orbA);
            vec2 rotXZ = vec2(px * cs - pz * sn, px * sn + pz * cs);
            px = mix(px, rotXZ.x, uScatterMode);
            pz = mix(pz, rotXZ.y, uScatterMode);
          }

          vec3 worldP = vec3(px, py, pz);
          // 顶部与底部循环边界柔和淡入淡出，消除瞬移跳变
          float yNorm = (py + halfSpan.y) / max(span.y, 0.01);
          float wrapFade = smoothstep(0.0, 0.12, yNorm) * smoothstep(1.0, 0.86, yNorm);

          vec4 mvPosition = modelViewMatrix * vec4(worldP, 1.0);
          float dist = max(-mvPosition.z, 0.8);
          gl_Position = projectionMatrix * mvPosition;

          // FOCUS 看照片模式下：前景/中景雪花靠近屏幕中心视锥轴线时自动透明避让，绝不遮挡照片与英文题词！
          float centerAvoid = 1.0;
          if (uFocusClear > 0.01 && aLayerType > 0.5 && gl_Position.w > 0.01) {
            vec2 ndc = gl_Position.xy / gl_Position.w;
            float ndcDist = length(ndc * vec2(1.0, 0.82));
            float coneMask = smoothstep(0.20, 0.56, ndcDist);
            centerAvoid = mix(1.0, coneMask, uFocusClear);
          }

          // 极近镜头防贴脸保护
          float nearFade = smoothstep(1.2, 4.2, dist);

          float baseAlpha = aLayerType < 0.5
            ? 0.36
            : (aLayerType < 1.5 ? 0.68 : (aLayerType < 2.5 ? 0.34 : 0.75));

          float twinkle = aLayerType > 2.5
            ? (0.55 + 0.45 * sin(uTime * 2.8 + aParams.z * 3.0))
            : (0.82 + 0.18 * sin(uTime * 1.9 + aParams.z * 2.0));

          vAlpha = baseAlpha * activeMask * wrapFade * nearFade * centerAvoid * twinkle;
          vRotation = aParams.z + uTime * (0.45 + fract(aParams.z) * 0.65) * (aParams.w > 0.5 ? 1.0 : -1.0) + uWind.x * 0.8;

          float sizeMul = aLayerType > 2.5 ? uSizeBoost : uSnowSizeScale * uSizeBoost;
          float maxClamp = aLayerType > 1.5 && aLayerType < 2.5 ? 38.0 : 28.0;
          gl_PointSize = clamp(aParams.y * sizeMul * uPixelRatio * (185.0 / dist), 1.2, maxClamp);
        }
      `,
      fragmentShader: `
        uniform sampler2D uCrystalTex;

        varying vec3 vColor;
        varying float vAlpha;
        varying float vLayerType;
        varying float vRotation;

        void main() {
          if (vAlpha <= 0.004) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d2 = dot(uv, uv);
          if (d2 > 0.25) discard;

          if (vLayerType > 0.5 && vLayerType < 1.5) {
            // 中景：独立自转的精致六瓣结晶雪花
            float cs = cos(vRotation);
            float sn = sin(vRotation);
            vec2 rotUv = vec2(uv.x * cs - uv.y * sn, uv.x * sn + uv.y * cs) + vec2(0.5);
            vec4 texel = texture2D(uCrystalTex, rotUv);
            float a = texel.a * vAlpha;
            if (a <= 0.004) discard;
            gl_FragColor = vec4(vColor * texel.rgb, a);
          } else if (vLayerType >= 1.5 && vLayerType < 2.5) {
            // 前景：电影大光圈柔和虚化圆斑 (多项式快速径向衰减)
            float d = sqrt(d2);
            float disc = smoothstep(0.5, 0.34, d);
            float inv = max(0.0, 1.0 - d2 * 4.0);
            float softCore = inv * inv * 0.58;
            float bokehRim = smoothstep(0.24, 0.42, d) * smoothstep(0.5, 0.41, d) * 0.38;
            float shape = clamp(disc * 0.42 + softCore + bokehRim, 0.0, 1.0);
            gl_FragColor = vec4(vColor, shape * vAlpha);
          } else if (vLayerType >= 2.5) {
            // 缓升流金萤火微尘 (快速多项式光核)
            float inv = max(0.0, 1.0 - d2 * 4.0);
            float inv2 = inv * inv;
            float glow = inv2 * inv;
            float core = inv2 * inv2;
            gl_FragColor = vec4(vColor * (0.9 + core * 0.6), clamp((glow * 0.8 + core * 0.5) * vAlpha, 0.0, 1.0));
          } else {
            // 远景轻柔细雪
            float inv = max(0.0, 1.0 - d2 * 4.0);
            float soft = inv * inv * inv;
            gl_FragColor = vec4(vColor, soft * vAlpha);
          }
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    });
  }

  /* ===========================================================================
   * 1A. 真实深度遮挡云杉树芯层 (支持漫天飞雪双螺旋聚树 + 合拢态深度遮挡背面挂饰)
   * =========================================================================== */
  function createSolidSpruceCoreMaterial(pixelRatio) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uSizeBoost: { value: 1.0 },
        uSnowToTree: { value: 1.0 },
        uWind: { value: new THREE.Vector2(0, 0) }
      },
      vertexShader: `
        attribute vec3 aScatterPos;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        attribute vec4 aIntroSeed;

        uniform float uTime;
        uniform float uMorph;
        uniform float uPixelRatio;
        uniform float uSizeBoost;
        uniform float uSnowToTree;
        uniform vec2 uWind;

        varying vec3 vColor;
        varying float vMorph;
        varying float vFormP;

        ${INTRO_VORTEX_GLSL}

        void main() {
          float hNorm = clamp((position.y + 6.0) / 12.2, 0.0, 1.0);
          vec3 targetPos = position;
          if (uMorph > 0.0005) {
            float swirlAngle = sin(uMorph * 3.14159265) * (1.75 - hNorm * 0.8);
            float cs = cos(swirlAngle);
            float sn = sin(swirlAngle);
            vec3 swirledTree = vec3(
              position.x * cs - position.z * sn,
              position.y,
              position.x * sn + position.z * cs
            );
            targetPos = mix(swirledTree, aScatterPos, uMorph);
          }
          float formP = 1.0;
          vec3 pos = computeSnowToTreePosition(targetPos, aIntroSeed, hNorm, uSnowToTree, uTime, uWind, formP);

          vec3 pineCol = aColor * (0.85 + 0.15 * sin(uTime * 1.8 + aPhase));
          vec3 snowSeedCol = vec3(0.30, 0.40, 0.54);
          vec3 vortexWarm = vec3(0.55, 0.44, 0.18) * sin(formP * 3.14159265) * 0.45;
          vColor = mix(snowSeedCol, pineCol, smoothstep(0.28, 0.92, formP)) + vortexWarm * (1.0 - smoothstep(0.8, 1.0, formP));
          vMorph = uMorph;
          vFormP = formP;

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          float dist = max(-mvPosition.z, 1.0);
          float shrinkOnScatter = mix(1.0, 0.45, uMorph);
          float introSizeScale = mix(0.34, 1.0, smoothstep(0.25, 0.95, formP));
          gl_PointSize = clamp(aSize * uSizeBoost * shrinkOnScatter * introSizeScale * uPixelRatio * (195.0 / dist), 1.4, 26.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vMorph;
        varying float vFormP;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          float formedCutoff = mix(0.46, 0.22, vMorph);
          float cutoff = mix(0.36, formedCutoff, smoothstep(0.35, 1.0, vFormP));
          if (d > cutoff) discard;

          float shade = 0.72 + 0.28 * (1.0 - d / max(cutoff, 0.01));
          float alpha = mix(0.45 * (1.0 - d / max(cutoff, 0.01)), 1.0, smoothstep(0.45, 0.96, vFormP));
          gl_FragColor = vec4(vColor * shade, alpha);
        }
      `,
      transparent: true,
      depthWrite: true
    });
  }

  /* ===========================================================================
   * 1B. 外层轻雪覆霜祖母绿松针粒子层 (支持树梢覆霜 uFrostAmount + 飞雪聚树变形 + 星冠金波扫掠)
   * =========================================================================== */
  function createEmeraldNeedleMaterial(pixelRatio) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uSizeBoost: { value: 1.0 },
        uFrostAmount: { value: 0.52 },
        uSnowToTree: { value: 1.0 },
        uCrownWave: { value: 2.0 },
        uWind: { value: new THREE.Vector2(0, 0) }
      },
      vertexShader: `
        attribute vec3 aScatterPos;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        attribute float aFlowCoord;
        attribute float aRadial;
        attribute float aFrost;
        attribute vec4 aIntroSeed;

        uniform float uTime;
        uniform float uMorph;
        uniform float uPixelRatio;
        uniform float uSizeBoost;
        uniform float uFrostAmount;
        uniform float uSnowToTree;
        uniform float uCrownWave;
        uniform vec2 uWind;

        varying vec3 vColor;
        varying float vAlpha;

        ${INTRO_VORTEX_GLSL}

        void main() {
          float hNorm = clamp((position.y + 6.0) / 12.2, 0.0, 1.0);
          vec3 targetPos = position;
          if (uMorph > 0.0005) {
            float swirlAngle = sin(uMorph * 3.14159265) * (1.75 - hNorm * 0.8);
            float cs = cos(swirlAngle);
            float sn = sin(swirlAngle);
            vec3 swirledTree = vec3(
              position.x * cs - position.z * sn,
              position.y,
              position.x * sn + position.z * cs
            );
            targetPos = mix(swirledTree, aScatterPos, uMorph);
          }
          float floatAmp = mix(0.03, 0.24, uMorph);
          targetPos.x += sin(uTime * 1.15 + aPhase) * floatAmp;
          targetPos.y += cos(uTime * 1.05 + aPhase * 1.2) * floatAmp;
          targetPos.z += sin(uTime * 0.95 + aPhase * 0.8) * floatAmp;

          float formP = 1.0;
          vec3 pos = computeSnowToTreePosition(targetPos, aIntroSeed, hNorm, uSnowToTree, uTime, uWind, formP);

          // 枝梢挂雪覆霜：按 aFrost * uFrostAmount 柔和融入清冷月光霜白
          float frostMix = clamp(aFrost * uFrostAmount, 0.0, 0.88);
          vec3 moonFrostCol = vec3(0.26, 0.35, 0.48);
          vec3 baseNeedleCol = mix(aColor, moonFrostCol, frostMix);

          // 螺旋流光扫掠时，覆霜枝梢同时泛起淡暖金与冰银微光
          float fw = clamp(0.5 + 0.5 * sin(aFlowCoord * 6.2831853 - uTime * 2.2), 0.0, 1.0);
          float fw2 = fw * fw;
          float flowWave = fw2 * fw2 * sqrt(max(fw, 0.0001));
          vec3 flowTint = mix(vec3(0.34, 0.25, 0.05), vec3(0.38, 0.44, 0.52), frostMix * 0.52);
          vec3 formedCol = mix(baseNeedleCol, flowTint, flowWave * 0.48 * aRadial);

          // 第三幕星冠点亮时自顶向下扫过整棵覆霜圣诞树的暖金光波
          if (uCrownWave < 1.45) {
            float waveH = 1.05 - uCrownWave;
            float crownSweep = exp(-abs(hNorm - waveH) * 8.5) * smoothstep(1.45, 0.9, uCrownWave);
            formedCol += vec3(0.42, 0.31, 0.10) * crownSweep * (0.45 + 0.55 * aRadial);
          }

          formedCol *= (0.92 + 0.14 * sin(uTime * 2.2 + aPhase));

          // 漫天银白飞雪 → 双螺旋香槟金微闪 → 覆霜祖母绿松针 的奇迹色彩流转
          vec3 snowFlakeCol = vec3(0.36, 0.46, 0.60);
          float vortexGlow = sin(formP * 3.14159265);
          vColor = mix(snowFlakeCol, formedCol, smoothstep(0.22, 0.88, formP))
                 + vec3(0.38, 0.30, 0.12) * (vortexGlow * 0.42);

          float formedAlpha = mix(0.90, 0.58, uMorph);
          vAlpha = mix(0.62, formedAlpha, smoothstep(0.15, 0.85, formP));

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          float dist = max(-mvPosition.z, 1.0);
          float introScale = mix(0.52, 1.0, smoothstep(0.15, 0.90, formP));
          gl_PointSize = clamp(aSize * uSizeBoost * introScale * uPixelRatio * (190.0 / dist), 1.6, 24.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d2 = dot(uv, uv);
          if (d2 > 0.25) discard;

          float soft = clamp((0.25 - d2) * 4.5, 0.0, 1.0);
          gl_FragColor = vec4(vColor, soft * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending
    });
  }

  /* ===========================================================================
   * 2. 璀璨 24K 鎏金 + 冰晶银闪钻石星尘着色器 (含飞雪聚树双螺旋变形)
   * =========================================================================== */
  function createGoldenSparkleMaterial(pixelRatio) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uSizeBoost: { value: 1.0 },
        uSnowToTree: { value: 1.0 },
        uCrownWave: { value: 2.0 },
        uWind: { value: new THREE.Vector2(0, 0) }
      },
      vertexShader: `
        attribute vec3 aScatterPos;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        attribute float aFlowCoord;
        attribute vec4 aIntroSeed;

        uniform float uTime;
        uniform float uMorph;
        uniform float uPixelRatio;
        uniform float uSizeBoost;
        uniform float uSnowToTree;
        uniform float uCrownWave;
        uniform vec2 uWind;

        varying vec3 vColor;
        varying float vAlpha;
        varying float vGlint;

        ${INTRO_VORTEX_GLSL}

        void main() {
          float hNorm = clamp((position.y + 6.0) / 12.2, 0.0, 1.0);
          vec3 targetPos = position;
          if (uMorph > 0.0005) {
            float swirlAngle = sin(uMorph * 3.14159265) * (1.75 - hNorm * 0.8);
            float cs = cos(swirlAngle);
            float sn = sin(swirlAngle);
            vec3 swirledTree = vec3(
              position.x * cs - position.z * sn,
              position.y,
              position.x * sn + position.z * cs
            );
            targetPos = mix(swirledTree, aScatterPos, uMorph);
          }

          float floatAmp = mix(0.04, 0.28, uMorph);
          targetPos.x += sin(uTime * 1.3 + aPhase) * floatAmp;
          targetPos.y += cos(uTime * 1.15 + aPhase * 1.3) * floatAmp;
          targetPos.z += sin(uTime * 1.1 + aPhase * 0.7) * floatAmp;

          float formP = 1.0;
          vec3 pos = computeSnowToTreePosition(targetPos, aIntroSeed, hNorm, uSnowToTree, uTime, uWind, formP);

          float flS = clamp(0.5 + 0.5 * sin(aFlowCoord * 6.2831853 - uTime * 2.2), 0.0, 1.0);
          float fl2 = flS * flS;
          float flow = fl2 * fl2 * flS;
          float twS = clamp(0.5 + 0.5 * sin(uTime * 3.4 + aPhase * 5.0), 0.0, 1.0);
          float twinkle = twS * twS * twS;

          float crownBoost = 0.0;
          if (uCrownWave < 1.45) {
            float waveH = 1.05 - uCrownWave;
            crownBoost = exp(-abs(hNorm - waveH) * 9.0) * smoothstep(1.45, 0.85, uCrownWave) * 0.95;
          }

          vec3 formedCol = aColor * (0.45 + twinkle * 0.85 + flow * 1.2 + crownBoost);
          vec3 iceSnowCol = vec3(0.45, 0.58, 0.76) * (0.55 + twinkle * 0.55);
          float vortexBurst = sin(formP * 3.14159265) * 0.75;

          vColor = mix(iceSnowCol, formedCol, smoothstep(0.18, 0.85, formP))
                 + vec3(0.65, 0.50, 0.22) * vortexBurst;
          vAlpha = clamp(mix(0.42 + twinkle * 0.3, 0.38 + twinkle * 0.48 + flow * 0.42 + crownBoost * 0.3, formP), 0.0, 1.0);
          vGlint = clamp((flow + twinkle * 0.5 + crownBoost * 0.6 + vortexBurst * 0.4) * smoothstep(0.1, 0.7, formP), 0.0, 1.0);

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          float dist = max(-mvPosition.z, 1.0);
          float s = aSize * uSizeBoost * (1.0 + flow * 0.55 + twinkle * 0.25 + crownBoost * 0.35);
          gl_PointSize = clamp(s * uPixelRatio * (168.0 / dist), 1.4, 20.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        varying float vGlint;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d2 = dot(uv, uv);
          if (d2 > 0.25) discard;

          float inv = max(0.0, 1.0 - d2 * 4.0);
          float inv2 = inv * inv;
          float halo = inv2 * inv;
          float core = inv2 * inv2;
          float crossStar = 0.0;
          if (vGlint > 0.08) {
            vec2 a = abs(uv);
            float sx = 1.0 / (1.0 + a.x * a.x * 260.0 + a.y * a.y * 22.0);
            float sy = 1.0 / (1.0 + a.y * a.y * 260.0 + a.x * a.x * 22.0);
            crossStar = (sx + sy) * inv * vGlint * 0.46;
          }

          float alpha = clamp((halo * 0.72 + core * 0.6 + crossStar) * vAlpha, 0.0, 1.0);
          gl_FragColor = vec4(vColor * (0.85 + core * 0.75 + crossStar), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
  }

  /* ===========================================================================
   * 3. 液态黄金双螺旋流光星河丝带着色器 (支持 uRibbonDraw 自底向顶一笔划盘旋点亮！)
   * =========================================================================== */
  function createStardustRibbonStreamMaterial(pixelRatio, treeBottom, treeHeight, treeBaseRadius) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uSizeBoost: { value: 1.0 },
        uRibbonDraw: { value: 1.0 },
        uStarPulse: { value: 0.0 }
      },
      vertexShader: `
        attribute float aBaseT;
        attribute float aSpeed;
        attribute float aRibbonId;
        attribute vec3 aSpread;
        attribute vec3 aScatterPos;
        attribute vec3 aColor;
        attribute float aSize;

        uniform float uTime;
        uniform float uMorph;
        uniform float uPixelRatio;
        uniform float uSizeBoost;
        uniform float uRibbonDraw;
        uniform float uStarPulse;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          if (uRibbonDraw <= 0.001) {
            vAlpha = 0.0;
            vColor = vec3(0.0);
            gl_PointSize = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          float t = fract(aBaseT + uTime * aSpeed);

          // 开场一笔划流淌遮罩：从树底 (t = 0) 盘旋点亮直抵树顶 (t = 1)
          float drawMask = uRibbonDraw >= 0.999
            ? 1.0
            : smoothstep(uRibbonDraw + 0.025, uRibbonDraw - 0.055, t);

          if (drawMask <= 0.004) {
            vAlpha = 0.0;
            vColor = vec3(0.0);
            gl_PointSize = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          // 开场绘制笔尖彗星高亮光头
          float drawTipBoost = uRibbonDraw < 0.995
            ? exp(-abs(t - uRibbonDraw) * 26.0) * 1.45
            : 0.0;

          float turns = 3.8;
          float phaseOffset = aRibbonId * 3.14159265;
          float angle = t * 6.2831853 * turns + phaseOffset;

          float coneR = pow(clamp(1.0 - t * 0.96, 0.0001, 1.0), 0.86) * ${treeBaseRadius.toFixed(2)} * 1.05 + 0.12;
          float taperSpread = (1.0 - t * 0.64);

          vec3 streamTreePos = vec3(
            cos(angle) * (coneR + aSpread.x * taperSpread),
            ${treeBottom.toFixed(2)} + t * ${treeHeight.toFixed(2)} + aSpread.y * taperSpread + sin(angle * 2.0) * 0.05,
            sin(angle) * (coneR + aSpread.z * taperSpread)
          );

          float cometHead = fract(uTime * 0.30 + aRibbonId * 0.5);
          float behind = fract(cometHead - t);
          float cometBoost = smoothstep(0.48, 0.0, behind) * pow(clamp(1.0 - behind / 0.48, 0.0001, 1.0), 1.7);
          float harmonicWave = pow(clamp(0.5 + 0.5 * sin((t * 3.0 - uTime * 0.8) * 6.2831853), 0.0001, 1.0), 2.8);

          float galAngle = uTime * 0.09 + aBaseT * 6.2831853;
          float cs = cos(galAngle);
          float sn = sin(galAngle);
          vec3 galaxyPos = vec3(
            aScatterPos.x * cs - aScatterPos.z * sn,
            aScatterPos.y + sin(uTime * 1.2 + aBaseT * 10.0) * 0.32,
            aScatterPos.x * sn + aScatterPos.z * cs
          );

          vec3 pos = mix(streamTreePos, galaxyPos, uMorph);

          float centerWeight = exp(-length(aSpread) * 4.2);
          float endFade = smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.94, t);

          float energy = 0.82 + cometBoost * 1.65 + harmonicWave * 0.65 + drawTipBoost + uStarPulse * 0.45;
          vAlpha = mix(endFade * clamp(0.5 + 0.5 * centerWeight, 0.0, 1.0), 0.72, uMorph) * drawMask;
          vColor = aColor * energy * (0.82 + 0.58 * centerWeight);

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          float dist = max(-mvPosition.z, 1.0);
          float dynamicSize = aSize * uSizeBoost * (1.0 + cometBoost * 0.65 + drawTipBoost * 0.5);
          gl_PointSize = clamp(dynamicSize * uPixelRatio * (182.0 / dist), 1.6, 22.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          if (vAlpha <= 0.004) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d2 = dot(uv, uv);
          if (d2 > 0.25) discard;

          float inv = max(0.0, 1.0 - d2 * 4.0);
          float inv2 = inv * inv;
          float glow = inv2 * inv;
          float core = inv2 * inv2;
          float alpha = clamp((glow * 0.84 + core * 0.52) * vAlpha, 0.0, 0.96);
          gl_FragColor = vec4(vColor * (0.95 + core * 0.55), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
  }

  /* ===========================================================================
   * 4. 奢华珠宝烤漆琉璃圣诞球着色器 (暖金主光 + 清冷雪夜月光/极光边缘 Fresnel Rim Light)
   * =========================================================================== */
  function createLuxuryJewelBaubleMaterial(moonDir) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMoonDir: { value: moonDir ? moonDir.clone().normalize() : new THREE.Vector3(0.37, 0.25, -0.895).normalize() }
      },
      vertexShader: `
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        varying vec3 vBaseColor;

        void main() {
          vLocalPos = position;
          #ifdef USE_INSTANCING
            vec4 instPos = instanceMatrix * vec4(position, 1.0);
            vec3 instNormal = mat3(instanceMatrix) * normal;
          #else
            vec4 instPos = vec4(position, 1.0);
            vec3 instNormal = normal;
          #endif

          #ifdef USE_INSTANCING_COLOR
            vBaseColor = instanceColor;
          #else
            vBaseColor = vec3(0.55, 0.30, 0.02);
          #endif

          vec4 worldPosition = modelMatrix * instPos;
          vWorldPos = worldPosition.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * instNormal + vec3(0.0, 0.0001, 0.0));

          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uMoonDir;

        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        varying vec3 vBaseColor;

        void main() {
          vec3 N = normalize(vWorldNormal + vec3(0.0, 0.0001, 0.0));
          vec3 V = normalize(cameraPosition - vWorldPos + vec3(0.0, 0.0001, 0.0));

          float NdotV = clamp(dot(N, V), 0.0, 1.0);
          float fresnel = pow(clamp(1.0 - NdotV, 0.0001, 1.0), 3.1);

          // 暖金主光与树心柔光
          vec3 L1 = normalize(vec3(0.52, 0.76, 0.64));
          vec3 L2 = normalize(vec3(-0.62, 0.22, 0.32));
          // 后上方清冷月光/极光轮廓光源
          vec3 Lmoon = normalize(uMoonDir + vec3(0.0, 0.25, 0.0));

          float wrapDiff = clamp(dot(N, L1) * 0.5 + 0.5, 0.0, 1.0);
          float fillDiff = clamp(dot(N, L2), 0.0, 1.0);
          float moonAlign = clamp(dot(N, Lmoon) * 0.65 + 0.35, 0.0, 1.0);

          vec3 shadowTone = vBaseColor * 0.11;
          vec3 litTone = vBaseColor * (0.28 + 0.82 * pow(max(wrapDiff, 0.0001), 1.6) + 0.15 * fillDiff);
          vec3 bodyColor = mix(shadowTone, litTone, 0.92);

          // 双色高定边缘轮廓光：向树侧映出暖琥珀金，背光迎月侧映出清冷冰蓝月色
          vec3 warmRim = (vBaseColor * 0.62 + vec3(0.28, 0.18, 0.03)) * (fresnel * 0.46 * wrapDiff);
          vec3 coolMoonRim = vec3(0.18, 0.33, 0.54) * (fresnel * 0.85 * moonAlign);

          vec3 H1 = normalize(L1 + V);
          float NdotH = clamp(dot(N, H1), 0.0, 1.0);
          float nh2 = NdotH * NdotH;
          float nh4 = nh2 * nh2;
          float nh8 = nh4 * nh4;
          float nh16 = nh8 * nh8;
          float satinCoat = nh16 * nh2 * 0.38;
          float nh64 = nh16 * nh16 * nh16 * nh16;
          float glassSpec = nh64 * nh64 * nh16 * 1.62;

          // 冷月琉璃清漆副高光点
          vec3 Hmoon = normalize(Lmoon + V);
          float mh = clamp(dot(N, Hmoon), 0.0, 1.0);
          float mh2 = mh * mh;
          float mh4 = mh2 * mh2;
          float mh8 = mh4 * mh4;
          float mh16 = mh8 * mh8;
          float mh64 = mh16 * mh16 * mh16 * mh16;
          float moonSpec = mh64 * mh64 * 0.56;

          float fg = clamp(0.5 + 0.5 * sin(vWorldPos.y * 0.9 - uTime * 2.3 + N.x * 2.0), 0.0, 1.0);
          float fg2 = fg * fg;
          float flowGlint = fg2 * fg2 * fg;

          vec3 finalCol = bodyColor
            + warmRim
            + coolMoonRim
            + vBaseColor * satinCoat
            + vec3(0.32, 0.20, 0.03) * (flowGlint * 0.22 * wrapDiff)
            + vec3(1.25, 1.08, 0.76) * glassSpec
            + vec3(0.62, 0.80, 1.05) * moonSpec;

          gl_FragColor = vec4(finalCol, 1.0);
        }
      `
    });
  }

  /* ===========================================================================
   * 5. 树底流金星轨微光核着色器 (与雪原倒影池叠印衔接，并在第二幕承载中央唤醒光种)
   * =========================================================================== */
  function createGroundHaloMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1.0 },
        uSeedGlow: { value: 0.0 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uSeedGlow;
        varying vec2 vUv;

        void main() {
          if (uOpacity <= 0.005 && uSeedGlow <= 0.005) discard;
          vec2 p = (vUv - vec2(0.5)) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;

          float angle = r > 0.0001 ? atan(p.y, p.x) : 0.0;
          float ripple = pow(clamp(0.5 + 0.5 * sin(r * 20.0 - uTime * 2.0), 0.0001, 1.0), 5.5);
          float softPool = exp(-r * r * 6.2) * 0.20;
          float ring1 = exp(-abs(r - 0.52) * 58.0) * 0.28;
          float ring2 = exp(-abs(r - 0.72) * 64.0) * 0.18;
          float starTicks = pow(clamp(0.5 + 0.5 * sin(angle * 12.0 - uTime * 0.8), 0.0001, 1.0), 6.0)
                          * exp(-abs(r - 0.62) * 44.0) * 0.26;
          float fadeEdge = smoothstep(1.0, 0.62, r);

          float haloVal = (softPool + ripple * 0.10 * smoothstep(0.15, 0.45, r) + ring1 + ring2 + starTicks) * fadeEdge * uOpacity;

          // 开场第二幕雪地中央泛起的暖金光种涟漪
          float seedCore = exp(-r * r * 36.0) * 0.85 * uSeedGlow;
          float seedRing = exp(-abs(r - fract(uTime * 0.45) * 0.55) * 34.0) * (1.0 - fract(uTime * 0.45)) * 0.55 * uSeedGlow;

          vec3 col = vec3(0.86, 0.56, 0.14);
          gl_FragColor = vec4(col, clamp(haloVal + seedCore + seedRing, 0.0, 0.72));
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });
  }

  App.Shaders = {
    createStarrySkyDomeMaterial,
    createAuroraRibbonMaterial,
    createAlpineMountainMaterial,
    createDistantPineMaterial,
    createSnowfieldTerrainMaterial,
    createMultiLayerSnowMaterial,
    createSolidSpruceCoreMaterial,
    createEmeraldNeedleMaterial,
    createGoldenSparkleMaterial,
    createStardustRibbonStreamMaterial,
    createLuxuryJewelBaubleMaterial,
    createGroundHaloMaterial
  };
});
