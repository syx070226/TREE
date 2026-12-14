/**
 * src/gesture.js
 * 离线 MediaPipe 21 点手部骨骼追踪与手势分类模块 (✊握拳合拢 / 🖐️张开星河 / 🤏捏合看照片)
 */
window.XmasTreeModules = window.XmasTreeModules || [];
(function registerGestureModule(factory) {
  window.XmasTreeModules.push(factory);
  factory((window.XmasTree = window.XmasTree || {}));
})(function initGestureModule(App) {
  "use strict";

  const HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20],
    [0, 17]
  ];

  function createGestureController(callbacks) {
    let handLandmarker = null;
    let cameraStream = null;
    let gestureActive = false;
    let lastVideoTime = -1;
    let lastInferAt = 0;
    let lastStatusText = "";
    let lastSwitchAt = 0;
    let suppressUntil = 0;
    let mouseDragging = false;
    const INFER_INTERVAL_MS = 55; // ~18Hz 推理 + 60Hz 丝滑插值，大幅降低轻薄本 CPU 占用
    const GESTURE_WINDOW_SIZE = 5; // 滑动窗口（包含 NEUTRAL），彻底防止旧投票残留污染
    const GESTURE_CONFIRM_COUNT = 4; // 连续窗口内至少 4/5 帧确认才触发，杜绝临界姿态抽搐
    const GESTURE_SWITCH_COOLDOWN_MS = 680; // 模式切换最小冷却，杜绝疯狂来回开合
    const MIN_PALM_SCALE = 0.065; // 过滤画面边缘/远处搭在鼠标上的小面积手部误检

    let cachedVideoEl = null;
    let cachedOverlayCanvas = null;
    let cachedOverlayCtx = null;
    let cachedStatusEl = null;

    const handState = {
      detected: false,
      suppressed: false,
      normX: 0,
      normY: 0,
      targetNormX: 0,
      targetNormY: 0,
      gestureHistory: [],
      stableGesture: "NONE"
    };

    function suppressFor(ms = 900) {
      if (!gestureActive) return;
      const until = performance.now() + ms;
      if (until > suppressUntil) suppressUntil = until;
      handState.suppressed = true;
      handState.gestureHistory = [];
    }

    function setMouseDragging(dragging) {
      mouseDragging = !!dragging;
      if (!gestureActive) return;
      if (mouseDragging) {
        handState.suppressed = true;
        handState.gestureHistory = [];
      } else {
        suppressFor(800);
      }
    }

    function syncMode(mode) {
      if (mode === "TREE") handState.stableGesture = "FIST";
      else if (mode === "SCATTER") handState.stableGesture = "OPEN";
      else if (mode === "FOCUS") handState.stableGesture = "PINCH";
      handState.gestureHistory = [];
      lastSwitchAt = performance.now();
      suppressFor(1100);
    }

    function classifySingleHandGesture(lm) {
      // 统一使用 2D 投影尺度（与 tipDist/pipDist 同维度），避免手掌前倾握鼠标时 z 轴拉大 palmScale 导致误判成握拳
      const palmScale = Math.hypot(lm[9].x - lm[0].x, lm[9].y - lm[0].y);
      if (palmScale < MIN_PALM_SCALE) {
        return "NEUTRAL";
      }

      // 忽略画面最底边仅露出半截手腕/握鼠标的手
      const palmY = lm[0].y * 0.4 + lm[9].y * 0.6;
      if (palmY > 0.93) {
        return "NEUTRAL";
      }

      const fingerPairs = [
        [8, 6],   // Index
        [12, 10], // Middle
        [16, 14], // Ring
        [20, 18]  // Pinky
      ];

      let extendedCount = 0;
      let curledCount = 0;
      const tipRatios = [];

      for (const [tipIdx, pipIdx] of fingerPairs) {
        const tipDist = Math.hypot(lm[tipIdx].x - lm[0].x, lm[tipIdx].y - lm[0].y);
        const pipDist = Math.hypot(lm[pipIdx].x - lm[0].x, lm[pipIdx].y - lm[0].y);
        const ratio = tipDist / palmScale;
        tipRatios.push(ratio);

        // 拉宽伸直与弯曲之间的死区，自然半弯（如握鼠标/搭触控板）落入 NEUTRAL 不会乱跳
        if (tipDist > pipDist * 1.14 && ratio > 1.48) {
          extendedCount++;
        } else if (tipDist < pipDist * 1.01 && ratio < 1.26) {
          curledCount++;
        }
      }

      const pinchDist = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y);
      const pinchRatio = pinchDist / palmScale;

      // 1) 握紧拳头 -> 圣诞树合拢
      if (
        curledCount >= 3 &&
        extendedCount === 0 &&
        tipRatios[0] < 1.32 &&
        tipRatios[1] < 1.28 &&
        tipRatios[2] < 1.28
      ) {
        return "FIST";
      }

      // 2) 拇指食指捏合 (且中指、无名指明显伸展，防止握鼠标姿势误触发聚焦散开)
      if (
        pinchRatio < 0.32 &&
        extendedCount >= 2 &&
        tipRatios[1] > 1.40 &&
        tipRatios[2] > 1.32
      ) {
        return "PINCH";
      }

      // 3) 张开五指 (无弯曲手指且拇指食指明显分开) -> 漫天星河展开
      if (extendedCount >= 3 && curledCount === 0 && pinchRatio > 0.46) {
        return "OPEN";
      }

      return "NEUTRAL";
    }

    function drawHandSkeletonOverlay(ctx, w, h, landmarks) {
      ctx.clearRect(0, 0, w, h);
      if (!landmarks || landmarks.length === 0) return;

      const lm = landmarks[0];
      ctx.lineCap = "round";

      // 批量合并所有骨骼连线路径，并用轻量柔光底层笔触替代极耗 CPU 的 ctx.shadowBlur
      ctx.beginPath();
      for (let c = 0; c < HAND_CONNECTIONS.length; c++) {
        const pair = HAND_CONNECTIONS[c];
        ctx.moveTo(lm[pair[0]].x * w, lm[pair[0]].y * h);
        ctx.lineTo(lm[pair[1]].x * w, lm[pair[1]].y * h);
      }
      ctx.lineWidth = 5.0;
      ctx.strokeStyle = "rgba(247, 217, 140, 0.24)";
      ctx.stroke();

      ctx.lineWidth = 2.2;
      ctx.strokeStyle = "rgba(247, 217, 140, 0.92)";
      ctx.stroke();

      ctx.fillStyle = "#fff5d2";
      ctx.beginPath();
      for (let i = 0; i < lm.length; i++) {
        if (i === 4 || i === 8 || i === 12 || i === 16 || i === 20) continue;
        const x = lm[i].x * w;
        const y = lm[i].y * h;
        ctx.moveTo(x + 2.8, y);
        ctx.arc(x, y, 2.8, 0, Math.PI * 2);
      }
      ctx.fill();

      ctx.fillStyle = "#66ffe0";
      ctx.beginPath();
      const tips = [4, 8, 12, 16, 20];
      for (let t = 0; t < tips.length; t++) {
        const p = lm[tips[t]];
        const x = p.x * w;
        const y = p.y * h;
        ctx.moveTo(x + 4.2, y);
        ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    async function start() {
      const statusText = document.getElementById("gesture-status-text");
      const hud = document.getElementById("camera-hud");
      const btnCam = document.getElementById("btn-toggle-camera");
      const btnText = document.getElementById("camera-btn-text");
      const btnIcon = document.getElementById("camera-btn-icon");
      const videoEl = document.getElementById("webcam-video");

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        App.showToast("当前浏览器不支持摄像头调用，请使用 Chrome / Edge / Safari 打开");
        return;
      }

      hud.classList.add("visible");
      statusText.textContent = "正在加载本地离线手势模型...";
      btnText.textContent = "正在启动...";

      try {
        if (!handLandmarker) {
          handLandmarker = await window.createOfflineHandLandmarker({
            runningMode: "VIDEO",
            numHands: 1
          });
        }

        statusText.textContent = "正在请求摄像头权限...";
        cameraStream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 320 },
            height: { ideal: 240 },
            frameRate: { ideal: 24, max: 30 },
            facingMode: "user"
          },
          audio: false
        });

        videoEl.srcObject = cameraStream;
        await videoEl.play();

        cachedVideoEl = videoEl;
        cachedOverlayCanvas = document.getElementById("hand-overlay-canvas");
        cachedOverlayCtx = cachedOverlayCanvas ? cachedOverlayCanvas.getContext("2d") : null;
        cachedStatusEl = statusText;

        gestureActive = true;
        lastVideoTime = -1;
        lastInferAt = 0;
        lastSwitchAt = 0;
        suppressUntil = 0;
        mouseDragging = false;
        handState.detected = false;
        handState.suppressed = false;
        handState.gestureHistory = [];
        handState.stableGesture = "NONE";
        lastStatusText = "👀 请将手掌放入画面";
        btnCam.classList.add("camera-on");
        btnCam.classList.remove("primary-gold");
        btnIcon.textContent = "🟢";
        btnText.textContent = "手势控制已开启";
        statusText.textContent = lastStatusText;
        App.showToast("手势控制已就绪：✊握拳合拢 · 🖐️张开星河 · 🤏捏合看照片");
      } catch (err) {
        console.error("Camera / HandLandmarker start error:", err);
        gestureActive = false;
        hud.classList.remove("visible");
        btnCam.classList.remove("camera-on");
        btnCam.classList.add("primary-gold");
        btnIcon.textContent = "🖐️";
        btnText.textContent = "开启手势控制";
        const msg =
          err && err.name === "NotAllowedError"
            ? "摄像头权限被拒绝，请在浏览器地址栏允许访问摄像头"
            : "未检测到可用摄像头（仍可用鼠标与底部按钮操控开合）";
        App.showToast(msg, 3800);
      }
    }

    function stop() {
      gestureActive = false;
      mouseDragging = false;
      suppressUntil = 0;
      handState.detected = false;
      handState.suppressed = false;
      handState.gestureHistory = [];
      handState.stableGesture = "NONE";
      if (cameraStream) {
        cameraStream.getTracks().forEach((t) => t.stop());
        cameraStream = null;
      }
      const videoEl = document.getElementById("webcam-video");
      if (videoEl) videoEl.srcObject = null;

      document.getElementById("camera-hud").classList.remove("visible");
      const btnCam = document.getElementById("btn-toggle-camera");
      btnCam.classList.remove("camera-on");
      btnCam.classList.add("primary-gold");
      document.getElementById("camera-btn-icon").textContent = "🖐️";
      document.getElementById("camera-btn-text").textContent = "开启手势控制";
    }

    function processFrame() {
      if (!gestureActive || !handLandmarker) {
        handState.suppressed = false;
        return handState;
      }
      const videoEl = cachedVideoEl || document.getElementById("webcam-video");
      if (!videoEl || videoEl.readyState < 2) return handState;

      const now = performance.now();
      const isSuppressed = mouseDragging || now < suppressUntil;
      handState.suppressed = isSuppressed;

      // 60Hz 丝滑插值手掌坐标，即使推理节流至 ~18Hz 也能获得跟手丝滑旋转体验
      if (handState.detected && !isSuppressed) {
        handState.normX += (handState.targetNormX - handState.normX) * 0.28;
        handState.normY += (handState.targetNormY - handState.normY) * 0.28;
      }

      if (videoEl.currentTime === lastVideoTime || now - lastInferAt < INFER_INTERVAL_MS) {
        return handState;
      }
      lastVideoTime = videoEl.currentTime;
      lastInferAt = now;

      const overlayCanvas = cachedOverlayCanvas || document.getElementById("hand-overlay-canvas");
      const overlayCtx = cachedOverlayCtx || (overlayCanvas ? overlayCanvas.getContext("2d") : null);
      const statusText = cachedStatusEl || document.getElementById("gesture-status-text");

      const result = handLandmarker.detectForVideo(videoEl, now);
      const landmarks = result && result.landmarks ? result.landmarks : [];

      if (overlayCtx && overlayCanvas) {
        drawHandSkeletonOverlay(overlayCtx, overlayCanvas.width, overlayCanvas.height, landmarks);
      }

      let nextStatus = lastStatusText;
      if (landmarks.length > 0) {
        const lm = landmarks[0];
        const wasDetected = handState.detected;
        handState.detected = true;
        const palmX = 1.0 - (lm[0].x * 0.4 + lm[9].x * 0.6);
        const palmY = lm[0].y * 0.4 + lm[9].y * 0.6;
        handState.targetNormX = (palmX - 0.5) * 2.0;
        handState.targetNormY = (palmY - 0.5) * 2.0;
        if (!wasDetected) {
          handState.normX = handState.targetNormX;
          handState.normY = handState.targetNormY;
        }

        if (isSuppressed) {
          // 鼠标正在移动/拖拽/点击期间暂避手势切换，避免握鼠标或手部经过摄像头造成疯狂开合
          handState.gestureHistory = [];
          nextStatus = "🖱️ 鼠标操控中 · 手势暂避";
        } else {
          const rawGesture = classifySingleHandGesture(lm);
          // 将 NEUTRAL 也写入滑动窗口，自动冲刷陈旧投票，彻底消除历史队列污染
          handState.gestureHistory.push(rawGesture);
          if (handState.gestureHistory.length > GESTURE_WINDOW_SIZE) {
            handState.gestureHistory.shift();
          }

          const counts = { FIST: 0, OPEN: 0, PINCH: 0 };
          for (let i = 0; i < handState.gestureHistory.length; i++) {
            const g = handState.gestureHistory[i];
            if (g !== "NEUTRAL") counts[g]++;
          }

          let candidate = null;
          if (counts.FIST >= GESTURE_CONFIRM_COUNT) candidate = "FIST";
          else if (counts.OPEN >= GESTURE_CONFIRM_COUNT) candidate = "OPEN";
          else if (counts.PINCH >= GESTURE_CONFIRM_COUNT) candidate = "PINCH";

          if (
            candidate &&
            candidate !== handState.stableGesture &&
            now - lastSwitchAt >= GESTURE_SWITCH_COOLDOWN_MS
          ) {
            handState.stableGesture = candidate;
            lastSwitchAt = now;
            if (callbacks && callbacks.onGestureChange) {
              callbacks.onGestureChange(candidate);
            }
          }

          if (handState.stableGesture === "FIST") {
            nextStatus = "✊ 握拳 · 圣诞树合拢";
          } else if (handState.stableGesture === "OPEN") {
            nextStatus = "🖐️ 张开 · 流光星河";
          } else if (handState.stableGesture === "PINCH") {
            nextStatus = "🤏 捏合 · 聚焦照片";
          } else {
            nextStatus = "✨ 已捕捉手部动作";
          }
        }
      } else {
        handState.detected = false;
        handState.gestureHistory = [];
        handState.stableGesture = "NONE";
        nextStatus = "👀 请将手掌放入画面";
      }

      if (statusText && nextStatus !== lastStatusText) {
        lastStatusText = nextStatus;
        statusText.textContent = nextStatus;
      }

      return handState;
    }

    return {
      start,
      stop,
      toggle: () => (gestureActive ? stop() : start()),
      processFrame,
      suppressFor,
      setMouseDragging,
      syncMode,
      isActive: () => gestureActive,
      getState: () => handState
    };
  }

  App.createGestureController = createGestureController;
});
