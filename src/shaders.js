/**
 * src/shaders.js
 * 终极高定版 · 黑金翡翠流光圣诞树 GLSL 着色器源码：
 * 1. 真实 3D 深度遮挡云杉树芯与松针着色器 (树体合拢时启用柔和深度遮挡，消除前后装饰穿透杂乱感！)
 * 2. 璀璨 24K 鎏金钻石星尘着色器 (四芒星闪烁与螺旋流光扫掠)
 * 3. 液态黄金双螺旋流光星河丝带着色器 (11,000 颗高密度流金星粉融合辉光，宛如流动的黄金绸带)
 * 4. 珠宝级红宝石/24K纯金/祖母绿烤漆琉璃圣诞球着色器
 * 5. 树底柔和流金星轨涟漪着色器
 */
window.XmasTreeModules = window.XmasTreeModules || [];
(function registerShadersModule(factory) {
  window.XmasTreeModules.push(factory);
  factory((window.XmasTree = window.XmasTree || {}));
})(function initShadersModule(App) {
  "use strict";

  /* ===========================================================================
   * 1A. 真实深度遮挡云杉树芯层 (合拢时自然遮挡树背面的球与照片，赋予圣诞树真实厚重的 3D 实体感！)
   * =========================================================================== */
  function createSolidSpruceCoreMaterial(pixelRatio) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uPixelRatio: { value: pixelRatio }
      },
      vertexShader: `
        attribute vec3 aScatterPos;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;

        uniform float uTime;
        uniform float uMorph;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vMorph;

        void main() {
          float hNorm = clamp((position.y + 6.0) / 12.2, 0.0, 1.0);
          float swirlAngle = sin(uMorph * 3.14159265) * (1.75 - hNorm * 0.8);
          float cs = cos(swirlAngle);
          float sn = sin(swirlAngle);
          vec3 swirledTree = vec3(
            position.x * cs - position.z * sn,
            position.y,
            position.x * sn + position.z * cs
          );

          vec3 pos = mix(swirledTree, aScatterPos, uMorph);
          vColor = aColor * (0.85 + 0.15 * sin(uTime * 1.8 + aPhase));
          vMorph = uMorph;

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          float dist = max(-mvPosition.z, 1.0);
          float shrinkOnScatter = mix(1.0, 0.45, uMorph);
          gl_PointSize = clamp(aSize * shrinkOnScatter * uPixelRatio * (195.0 / dist), 1.5, 34.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vMorph;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          // 合拢时启用圆形 Alpha 裁剪写入深度缓冲，散开时平滑消隐为星尘
          float cutoff = mix(0.46, 0.22, vMorph);
          if (d > cutoff) discard;

          float shade = 0.72 + 0.28 * (1.0 - d / cutoff);
          gl_FragColor = vec4(vColor * shade, 1.0);
        }
      `,
      transparent: false,
      depthWrite: true
    });
  }

  /* ===========================================================================
   * 1B. 外层蓬松丝绒祖母绿松针体积粒子层 (赋予边缘柔美羽毛状松枝质感 + 流光暖金映照)
   * =========================================================================== */
  function createEmeraldNeedleMaterial(pixelRatio) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uPixelRatio: { value: pixelRatio }
      },
      vertexShader: `
        attribute vec3 aScatterPos;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        attribute float aFlowCoord;
        attribute float aRadial;

        uniform float uTime;
        uniform float uMorph;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float hNorm = clamp((position.y + 6.0) / 12.2, 0.0, 1.0);
          float swirlAngle = sin(uMorph * 3.14159265) * (1.75 - hNorm * 0.8);
          float cs = cos(swirlAngle);
          float sn = sin(swirlAngle);
          vec3 swirledTree = vec3(
            position.x * cs - position.z * sn,
            position.y,
            position.x * sn + position.z * cs
          );

          vec3 pos = mix(swirledTree, aScatterPos, uMorph);

          float floatAmp = mix(0.03, 0.24, uMorph);
          pos.x += sin(uTime * 1.15 + aPhase) * floatAmp;
          pos.y += cos(uTime * 1.05 + aPhase * 1.2) * floatAmp;
          pos.z += sin(uTime * 0.95 + aPhase * 0.8) * floatAmp;

          // 柔和流光波扫过枝尖时，翠绿松针泛起温暖鎏金边缘光
          float flowWave = pow(clamp(0.5 + 0.5 * sin(aFlowCoord * 6.2831853 - uTime * 2.2), 0.0001, 1.0), 4.5);

          vec3 col = mix(aColor, vec3(0.32, 0.24, 0.045), flowWave * 0.45 * aRadial);
          vColor = col * (0.92 + 0.14 * sin(uTime * 2.2 + aPhase));
          vAlpha = mix(0.9, 0.58, uMorph);

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          float dist = max(-mvPosition.z, 1.0);
          gl_PointSize = clamp(aSize * uPixelRatio * (190.0 / dist), 1.8, 30.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;

          float soft = smoothstep(0.5, 0.06, d);
          gl_FragColor = vec4(vColor, soft * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending
    });
  }

  /* ===========================================================================
   * 2. 璀璨 24K 鎏金闪烁星尘着色器
   * =========================================================================== */
  function createGoldenSparkleMaterial(pixelRatio) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uPixelRatio: { value: pixelRatio }
      },
      vertexShader: `
        attribute vec3 aScatterPos;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        attribute float aFlowCoord;

        uniform float uTime;
        uniform float uMorph;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vAlpha;
        varying float vGlint;

        void main() {
          float hNorm = clamp((position.y + 6.0) / 12.2, 0.0, 1.0);
          float swirlAngle = sin(uMorph * 3.14159265) * (1.75 - hNorm * 0.8);
          float cs = cos(swirlAngle);
          float sn = sin(swirlAngle);
          vec3 swirledTree = vec3(
            position.x * cs - position.z * sn,
            position.y,
            position.x * sn + position.z * cs
          );

          vec3 pos = mix(swirledTree, aScatterPos, uMorph);

          float floatAmp = mix(0.04, 0.28, uMorph);
          pos.x += sin(uTime * 1.3 + aPhase) * floatAmp;
          pos.y += cos(uTime * 1.15 + aPhase * 1.3) * floatAmp;
          pos.z += sin(uTime * 1.1 + aPhase * 0.7) * floatAmp;

          float flow = pow(clamp(0.5 + 0.5 * sin(aFlowCoord * 6.2831853 - uTime * 2.2), 0.0001, 1.0), 5.0);
          float twinkle = pow(clamp(0.5 + 0.5 * sin(uTime * 3.4 + aPhase * 5.0), 0.0001, 1.0), 2.8);

          vColor = aColor * (0.45 + twinkle * 0.85 + flow * 1.2);
          vAlpha = clamp(0.38 + twinkle * 0.48 + flow * 0.42, 0.0, 1.0);
          vGlint = clamp(flow + twinkle * 0.5, 0.0, 1.0);

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          float dist = max(-mvPosition.z, 1.0);
          float s = aSize * (1.0 + flow * 0.55 + twinkle * 0.25);
          gl_PointSize = clamp(s * uPixelRatio * (168.0 / dist), 1.4, 24.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        varying float vGlint;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;

          float halo = exp(-d * d * 18.0);
          float core = pow(clamp(1.0 - d * 2.1, 0.0001, 1.0), 2.8);
          float crossStar = (exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 7.0)
                           + exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 7.0)) * vGlint * 0.5;

          float alpha = clamp((halo * 0.7 + core * 0.6 + crossStar) * vAlpha, 0.0, 1.0);
          gl_FragColor = vec4(vColor * (0.85 + core * 0.75 + crossStar), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
  }

  /* ===========================================================================
   * 3. 液态黄金双螺旋流光星河丝带着色器 (11,000 颗高密流金光粒，丝滑璀璨的流动黄金绸带！)
   * =========================================================================== */
  function createStardustRibbonStreamMaterial(pixelRatio, treeBottom, treeHeight, treeBaseRadius) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uPixelRatio: { value: pixelRatio }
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

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float t = fract(aBaseT + uTime * aSpeed);

          // 3.8 圈黄金分割螺旋倾角，柔美环绕在松枝外侧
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

          // 双彗星追逐流光脉冲，形成流动的液态金光河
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

          float energy = 0.82 + cometBoost * 1.65 + harmonicWave * 0.65;
          vAlpha = mix(endFade * clamp(0.5 + 0.5 * centerWeight, 0.0, 1.0), 0.72, uMorph);
          vColor = aColor * energy * (0.82 + 0.58 * centerWeight);

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          float dist = max(-mvPosition.z, 1.0);
          float dynamicSize = aSize * (1.0 + cometBoost * 0.65);
          gl_PointSize = clamp(dynamicSize * uPixelRatio * (182.0 / dist), 1.6, 26.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;

          float glow = exp(-d * d * 15.0);
          float core = pow(clamp(1.0 - d * 2.0, 0.0001, 1.0), 2.3);
          float alpha = clamp((glow * 0.82 + core * 0.52) * vAlpha, 0.0, 0.96);
          gl_FragColor = vec4(vColor * (0.95 + core * 0.55), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
  }

  /* ===========================================================================
   * 4. 奢华珠宝烤漆琉璃圣诞球着色器
   * =========================================================================== */
  function createLuxuryJewelBaubleMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }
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
          vWorldNormal = normalize(mat3(modelMatrix) * instNormal);

          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform float uTime;

        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        varying vec3 vBaseColor;

        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);

          float NdotV = clamp(dot(N, V), 0.0, 1.0);
          float fresnel = pow(clamp(1.0 - NdotV, 0.0001, 1.0), 3.2);

          vec3 L1 = normalize(vec3(0.52, 0.76, 0.64));
          vec3 L2 = normalize(vec3(-0.62, 0.22, 0.32));

          float wrapDiff = clamp(dot(N, L1) * 0.5 + 0.5, 0.0, 1.0);
          float fillDiff = clamp(dot(N, L2), 0.0, 1.0);

          vec3 shadowTone = vBaseColor * 0.12;
          vec3 litTone = vBaseColor * (0.28 + 0.82 * pow(wrapDiff, 1.6) + 0.16 * fillDiff);
          vec3 bodyColor = mix(shadowTone, litTone, 0.92);

          vec3 rimColor = (vBaseColor * 0.65 + vec3(0.28, 0.18, 0.03)) * (fresnel * 0.55);

          vec3 H1 = normalize(L1 + V);
          float NdotH = clamp(dot(N, H1), 0.0, 1.0);
          float satinCoat = pow(max(NdotH, 0.0001), 18.0) * 0.38;
          float glassSpec = pow(max(NdotH, 0.0001), 180.0) * 1.65;

          float flowGlint = pow(clamp(0.5 + 0.5 * sin(vWorldPos.y * 0.9 - uTime * 2.3 + N.x * 2.0), 0.0001, 1.0), 5.0);

          vec3 finalCol = bodyColor
            + rimColor
            + vBaseColor * satinCoat
            + vec3(0.32, 0.20, 0.03) * (flowGlint * 0.22 * wrapDiff)
            + vec3(1.25, 1.08, 0.76) * glassSpec;

          gl_FragColor = vec4(finalCol, 1.0);
        }
      `
    });
  }

  /* ===========================================================================
   * 5. 树底流金星轨涟漪光环着色器
   * =========================================================================== */
  function createGroundHaloMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1.0 }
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
        varying vec2 vUv;

        void main() {
          if (uOpacity <= 0.01) discard;
          vec2 p = (vUv - vec2(0.5)) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;

          float angle = atan(p.y, p.x);
          float ripple = pow(clamp(0.5 + 0.5 * sin(r * 20.0 - uTime * 2.0), 0.0001, 1.0), 5.5);
          float softPool = exp(-r * r * 5.5) * 0.26;
          float ring1 = exp(-abs(r - 0.52) * 55.0) * 0.36;
          float ring2 = exp(-abs(r - 0.72) * 62.0) * 0.22;
          float starTicks = pow(clamp(0.5 + 0.5 * sin(angle * 12.0 - uTime * 0.8), 0.0001, 1.0), 6.0) * exp(-abs(r - 0.62) * 42.0) * 0.32;
          float fadeEdge = smoothstep(1.0, 0.62, r);

          float intensity = (softPool + ripple * 0.12 * smoothstep(0.15, 0.45, r) + ring1 + ring2 + starTicks) * fadeEdge;
          vec3 col = vec3(0.85, 0.54, 0.12);

          gl_FragColor = vec4(col, clamp(intensity * uOpacity, 0.0, 0.65));
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });
  }

  App.Shaders = {
    createSolidSpruceCoreMaterial,
    createEmeraldNeedleMaterial,
    createGoldenSparkleMaterial,
    createStardustRibbonStreamMaterial,
    createLuxuryJewelBaubleMaterial,
    createGroundHaloMaterial
  };
});
