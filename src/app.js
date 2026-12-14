/**
 * src/app.js
 * 应用主控、雪夜启幕演出编排、氛围微调、照片上传管理与离线跨电脑单文件打包模块
 */
window.XmasTreeModules = window.XmasTreeModules || [];
(function registerAppModule(factory) {
  window.XmasTreeModules.push(factory);
  factory((window.XmasTree = window.XmasTree || {}));
})(function initAppModule(App) {
  "use strict";

  let treeScene = null;
  let gestureCtrl = null;
  let userExplicitlyMutedMusic = false;

  const DEFAULT_TITLE = "Merry Christmas";
  const DEFAULT_SUBTITLE =
    "May this starry snow bring you all the gentle warmth of winter";
  const DEFAULT_LOVE_QUOTE =
    "Of all the snowflakes drifting through this winter night, meeting you is my favorite magic.";

  function syncMusicButtonUI(playing) {
    const btn = document.getElementById("btn-music");
    const icon = document.getElementById("music-icon");
    const label = document.getElementById("music-label");
    if (btn) btn.classList.toggle("active", !!playing);
    if (icon) icon.textContent = playing ? "🎵" : "🔇";
    if (label) label.textContent = playing ? "播放中" : "音乐";
  }

  function closeAtmospherePopover() {
    const pop = document.getElementById("atmosphere-popover");
    const btn = document.getElementById("btn-atmosphere");
    if (pop) pop.classList.remove("open");
    if (btn) btn.classList.remove("active");
  }

  function toggleAtmospherePopover() {
    const pop = document.getElementById("atmosphere-popover");
    const btn = document.getElementById("btn-atmosphere");
    if (!pop || !btn) return;
    const willOpen = !pop.classList.contains("open");
    pop.classList.toggle("open", willOpen);
    btn.classList.toggle("active", willOpen);
  }

  function syncAtmosphereButtonsUI() {
    const atmo = (App.appData && App.appData.atmosphere) || {
      aurora: "soft",
      snow: "medium",
      frost: "light",
      quality: "auto"
    };
    document.querySelectorAll(".atmo-seg-btn").forEach((btn) => {
      const grp = btn.getAttribute("data-atmo-group");
      const val = btn.getAttribute("data-atmo-value");
      btn.classList.toggle("active", (atmo[grp] || (grp === "quality" ? "auto" : "")) === val);
    });
  }

  function buildIntroCallbacks() {
    const loveOverlay = document.getElementById("intro-love-overlay");
    return {
      onLoveQuoteShow: () => {
        if (loveOverlay) loveOverlay.classList.add("visible");
      },
      onLoveQuoteHide: () => {
        if (loveOverlay) loveOverlay.classList.remove("visible");
      },
      onIntroComplete: () => {
        if (loveOverlay) loveOverlay.classList.remove("visible");
        document.body.classList.remove("intro-pending", "intro-playing");
      }
    };
  }

  function triggerOpeningCurtainStart() {
    if (!treeScene || treeScene.getIntroState() !== "IDLE_CURTAIN") return;

    const curtain = document.getElementById("intro-curtain");
    if (curtain) curtain.classList.add("hidden");

    document.body.classList.remove("intro-pending");
    document.body.classList.add("intro-playing");

    // 声画同步：轻点瞬间解锁并平滑淡入圣诞八音盒音乐
    if (!userExplicitlyMutedMusic && App.musicBox) {
      const playing = App.musicBox.startWithFadeIn(1.65);
      syncMusicButtonUI(playing);
    }

    treeScene.startIntro(buildIntroCallbacks());
  }

  function triggerReplayIntro() {
    if (!treeScene) return;
    closeDrawer();
    closeAtmospherePopover();
    if (document.body.classList.contains("clean-mode")) {
      document.body.classList.remove("clean-mode");
    }

    const navBar = document.getElementById("focus-nav-bar");
    if (navBar) navBar.classList.remove("visible");
    document.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.classList.toggle("mode-active", btn.getAttribute("data-mode") === "TREE");
    });

    const curtain = document.getElementById("intro-curtain");
    if (curtain) curtain.classList.add("hidden");
    const loveOverlay = document.getElementById("intro-love-overlay");
    if (loveOverlay) loveOverlay.classList.remove("visible");

    document.body.classList.remove("intro-pending");
    document.body.classList.add("intro-playing");

    if (!userExplicitlyMutedMusic && App.musicBox && !App.musicBox.isPlaying) {
      const playing = App.musicBox.startWithFadeIn(1.4);
      syncMusicButtonUI(playing);
    }

    treeScene.replayIntro(buildIntroCallbacks());
  }

  function setInteractionMode(mode, specificOrnamentIdx = null, fromGesture = false) {
    if (!treeScene || treeScene.getIntroState() !== "INTERACTIVE") return;
    const ornaments = treeScene.getOrnaments();
    if (mode === "FOCUS" && ornaments.length === 0) return;

    if (mode === "FOCUS") {
      if (specificOrnamentIdx !== null) {
        treeScene.setFocusedIdx(
          (specificOrnamentIdx + ornaments.length) % ornaments.length
        );
      } else if (treeScene.getMode() !== "FOCUS") {
        treeScene.setFocusedIdx(treeScene.selectClosestOrnamentToCamera());
      }
    }

    treeScene.setMode(mode);

    if (!fromGesture && gestureCtrl && gestureCtrl.syncMode) {
      gestureCtrl.syncMode(mode);
    }

    document.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.classList.toggle("mode-active", btn.getAttribute("data-mode") === mode);
    });

    const navBar = document.getElementById("focus-nav-bar");
    if (navBar) {
      navBar.classList.toggle("visible", mode === "FOCUS");
    }
    updateFocusNavUI();
  }

  function updateFocusNavUI() {
    const label = document.getElementById("focus-photo-index");
    const ornaments = treeScene.getOrnaments();
    const activePhotos = treeScene.getActivePhotos();
    if (!label || ornaments.length === 0) return;
    const focusedIdx = treeScene.getFocusedIdx();
    const srcIdx = ornaments[focusedIdx] ? ornaments[focusedIdx].photoSourceIndex : 0;
    label.textContent = srcIdx + 1 + " / " + Math.max(1, activePhotos.length);
  }

  function stepFocusedPhoto(delta, fromGesture = false) {
    if (!treeScene || treeScene.getIntroState() !== "INTERACTIVE") return;
    const ornaments = treeScene.getOrnaments();
    const activePhotos = treeScene.getActivePhotos();
    if (ornaments.length === 0) return;
    const curSrc = ornaments[treeScene.getFocusedIdx()].photoSourceIndex;
    const targetSrc = (curSrc + delta + activePhotos.length) % activePhotos.length;
    const foundIdx = ornaments.findIndex((o) => o.photoSourceIndex === targetSrc);
    const nextIdx =
      foundIdx >= 0
        ? foundIdx
        : (treeScene.getFocusedIdx() + delta + ornaments.length) % ornaments.length;
    setInteractionMode("FOCUS", nextIdx, fromGesture);
  }

  function bindCanvasRaycaster() {
    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };
    let activePointerId = null;
    const domEl = treeScene.renderer.domElement;

    function clearPointerTracking() {
      if (activePointerId !== null) {
        activePointerId = null;
        if (gestureCtrl && gestureCtrl.setMouseDragging) {
          gestureCtrl.setMouseDragging(false);
        }
      }
    }

    domEl.addEventListener("pointerdown", (e) => {
      if (e.isPrimary === false || (e.pointerType === "mouse" && e.button !== 0)) return;
      activePointerId = e.pointerId;
      downPos = { x: e.clientX, y: e.clientY };
      if (gestureCtrl && gestureCtrl.setMouseDragging) {
        gestureCtrl.setMouseDragging(true);
      }
    });

    domEl.addEventListener("pointerup", (e) => {
      if (activePointerId === null || e.pointerId !== activePointerId) return;
      clearPointerTracking();

      if (treeScene.getIntroState() !== "INTERACTIVE") return;
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 7) return;

      pointerNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(pointerNDC, treeScene.camera);

      const pickTargets = [];
      for (const o of treeScene.getOrnaments()) {
        pickTargets.push(o.frontMesh, o.backMesh);
      }
      const hits = raycaster.intersectObjects(pickTargets, false);
      if (hits.length > 0) {
        const hitIdx = hits[0].object.userData.ornamentIndex;
        if (treeScene.getMode() === "FOCUS" && hitIdx === treeScene.getFocusedIdx()) {
          setInteractionMode("SCATTER");
        } else {
          setInteractionMode("FOCUS", hitIdx);
        }
      } else if (treeScene.getMode() === "FOCUS") {
        setInteractionMode("TREE");
      }
    });

    domEl.addEventListener("pointercancel", clearPointerTracking);
    window.addEventListener("blur", clearPointerTracking);
  }

  /* ===========================================================================
   * 照片上传、管理与跨电脑导出功能
   * =========================================================================== */
  function deriveRomanticDefaultCaption(filename) {
    const raw = (filename || "").replace(/\.[^.]+$/, "").trim();
    if (!raw) return "Warm Winter Memory ✦";
    const isAutoCameraName =
      /^(IMG|DSC|DCIM|PXL|MVIMG|Screenshot|Screen Shot|mmexport|wx_camera|微信图片|image|photo|pic)[-_0-9a-z\s()]*$/i.test(
        raw
      );
    if (isAutoCameraName) return "Warm Winter Memory ✦";
    return raw.slice(0, 28);
  }

  async function handleIncomingPhotoFiles(fileList) {
    const files = Array.from(fileList || []).filter(
      (f) => f.type && f.type.startsWith("image/")
    );
    if (files.length === 0) {
      App.showToast("请选择 JPG / PNG / WebP 等图片文件");
      return;
    }

    App.showToast("正在本地处理并挂载 " + files.length + " 张照片...");
    let added = 0;
    for (const file of files) {
      try {
        const dataUrl = await App.compressImageFileToDataUrl(file);
        App.appData.photos.push({
          id: "photo_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
          dataUrl,
          caption: deriveRomanticDefaultCaption(file.name)
        });
        added++;
      } catch (err) {
        console.warn("Skipped image:", file.name, err);
      }
    }

    if (added > 0) {
      await App.persistStateToLocalDB();
      await treeScene.rebuildPolaroidOrnaments(App.appData.photos);
      updateFocusNavUI();
      renderDrawerPhotoList();
      App.showToast("✨ 已成功将 " + added + " 张照片挂上圣诞树！");
    }
  }

  function syncHeaderTextsUI() {
    const titleVal = App.appData.title || DEFAULT_TITLE;
    const subVal = App.appData.subtitle || DEFAULT_SUBTITLE;
    const quoteVal = App.appData.loveQuote || DEFAULT_LOVE_QUOTE;

    const elTitle = document.getElementById("hero-title");
    const elSub = document.getElementById("hero-subtitle");
    const elQuote = document.getElementById("intro-love-quote");
    const inTitle = document.getElementById("input-title");
    const inSub = document.getElementById("input-subtitle");
    const inQuote = document.getElementById("input-love-quote");

    if (elTitle) elTitle.textContent = titleVal;
    if (elSub) elSub.textContent = subVal;
    if (elQuote) elQuote.textContent = quoteVal;
    if (inTitle) inTitle.value = App.appData.title || "";
    if (inSub) inSub.value = App.appData.subtitle || "";
    if (inQuote) inQuote.value = App.appData.loveQuote || DEFAULT_LOVE_QUOTE;
  }

  function openDrawer() {
    closeAtmospherePopover();
    document.getElementById("drawer-backdrop").classList.add("open");
    document.getElementById("photo-drawer").classList.add("open");
  }

  function closeDrawer() {
    document.getElementById("drawer-backdrop").classList.remove("open");
    document.getElementById("photo-drawer").classList.remove("open");
  }

  function toggleCleanMode() {
    if (treeScene && treeScene.getIntroState() !== "INTERACTIVE") return;
    closeAtmospherePopover();
    document.body.classList.toggle("clean-mode");
  }

  function renderDrawerPhotoList() {
    const count = App.appData.photos.length;
    document.getElementById("photo-count-badge").textContent = String(count);
    document.getElementById("drawer-photo-count").textContent = String(count);

    const containerEl = document.getElementById("photo-list-container");
    containerEl.innerHTML = "";

    if (count === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-photo-tip";
      empty.innerHTML =
        "当前展示为默认节日贺卡。<br/>点击上方按钮或直接把照片拖入网页，即可定制您的专属流光圣诞树！";
      containerEl.appendChild(empty);
      return;
    }

    const grid = document.createElement("div");
    grid.className = "photo-grid";

    App.appData.photos.forEach((photo, idx) => {
      const card = document.createElement("div");
      card.className = "photo-item-card";

      const thumbWrap = document.createElement("div");
      thumbWrap.className = "photo-thumb-wrap";
      thumbWrap.title = "点击在 3D 场景中聚焦查看此照片";
      const img = document.createElement("img");
      img.src = photo.dataUrl;
      thumbWrap.appendChild(img);

      thumbWrap.addEventListener("click", () => {
        closeDrawer();
        if (treeScene.getIntroState() !== "INTERACTIVE") {
          treeScene.skipIntro();
        }
        const ornIdx = treeScene
          .getOrnaments()
          .findIndex((o) => o.photoSourceIndex === idx);
        setInteractionMode("FOCUS", ornIdx >= 0 ? ornIdx : 0);
      });

      const delBtn = document.createElement("button");
      delBtn.className = "photo-del-btn";
      delBtn.textContent = "✕";
      delBtn.title = "删除这张照片";
      delBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        App.appData.photos.splice(idx, 1);
        await App.persistStateToLocalDB();
        await treeScene.rebuildPolaroidOrnaments(App.appData.photos);
        updateFocusNavUI();
        renderDrawerPhotoList();
      });
      thumbWrap.appendChild(delBtn);

      const capInput = document.createElement("input");
      capInput.className = "photo-caption-input";
      capInput.type = "text";
      capInput.placeholder = "Warm Winter Memory ✦";
      capInput.maxLength = 34;
      capInput.value = photo.caption || "";
      capInput.addEventListener("change", async () => {
        photo.caption = capInput.value.trim() || "Warm Winter Memory ✦";
        await App.persistStateToLocalDB();
        await treeScene.rebuildPolaroidOrnaments(App.appData.photos);
      });

      card.appendChild(thumbWrap);
      card.appendChild(capInput);
      grid.appendChild(card);
    });

    containerEl.appendChild(grid);
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  async function savePhotosDataJsToFolder() {
    const payload = JSON.stringify(
      {
        title: App.appData.title,
        subtitle: App.appData.subtitle,
        loveQuote: App.appData.loveQuote,
        atmosphere: App.appData.atmosphere,
        photos: App.appData.photos
      },
      null,
      2
    );
    const jsContent =
      "/**\n * 圣诞树便携照片与祝福语数据包 (离线跨电脑移植专用)\n */\nwindow.__PORTABLE_TREE_DATA__ = " +
      payload +
      ";\n";

    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: "photos-data.js",
          types: [
            {
              description: "JavaScript 照片数据包",
              accept: { "text/javascript": [".js"] }
            }
          ]
        });
        const writable = await handle.createWritable();
        await writable.write(jsContent);
        await writable.close();
        App.showToast(
          "✅ 已更新 photos-data.js！直接拷贝整个 TREE 文件夹到任何电脑均可离线展示照片与配置",
          4200
        );
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }

    triggerBlobDownload(
      new Blob([jsContent], { type: "text/javascript;charset=utf-8" }),
      "photos-data.js"
    );
    App.showToast("已下载 photos-data.js，覆盖当前文件夹同名文件即可随文件夹移植！", 4200);
  }

  function escapeInlineScriptClose(code) {
    return code.replace(/<\/script/gi, "<\\/script");
  }

  function collectEmbeddedFontsCss() {
    if (window.__EMBEDDED_FONTS_CSS__) {
      return window.__EMBEDDED_FONTS_CSS__;
    }
    const fontEl = document.getElementById("tree-embedded-fonts");
    if (fontEl && fontEl.textContent) {
      return fontEl.textContent;
    }
    return "";
  }

  function collectActiveCssText() {
    const inlineEl = document.getElementById("tree-inline-style");
    if (inlineEl && inlineEl.textContent.trim().length > 50) {
      return inlineEl.textContent;
    }
    if (window.__TREE_CSS_FALLBACK__ && window.__TREE_CSS_FALLBACK__.length > 50) {
      return window.__TREE_CSS_FALLBACK__;
    }
    try {
      for (const sheet of Array.from(document.styleSheets)) {
        if (
          sheet.ownerNode &&
          sheet.ownerNode.id === "tree-embedded-fonts"
        ) {
          continue;
        }
        if (sheet.cssRules && sheet.cssRules.length > 0) {
          return Array.from(sheet.cssRules)
            .map((r) => r.cssText)
            .join("\n");
        }
      }
    } catch (e) {
      // file:// protocol restricts cross-file cssRules reading in Chromium; use synced CSS fallback
    }
    return window.__TREE_CSS_FALLBACK__ || "";
  }

  function exportStandaloneSingleFileHtml() {
    if (
      !window.__THREE_SRC_B64__ ||
      !window.__MP_RUNTIME_SRC_B64__ ||
      !window.__MP_WASM_B64__ ||
      !window.__MP_MODEL_B64__
    ) {
      App.showToast("离线引擎资源未完整就绪，请使用保存 photos-data.js 方式");
      return;
    }

    App.showToast("正在打包单文件离线版（含极光雪原引擎、内嵌花体字、手势 AI 与全部照片）...");

    setTimeout(() => {
      try {
        const embeddedFontsCss = collectEmbeddedFontsCss();
        const cssText = collectActiveCssText();
        const decodeUtf8 = (b64) =>
          new TextDecoder("utf-8").decode(window.decodeOfflineBase64(b64));

        const threeCoreJs = escapeInlineScriptClose(decodeUtf8(window.__THREE_SRC_B64__));
        const mpRuntimeJs = escapeInlineScriptClose(
          decodeUtf8(window.__MP_RUNTIME_SRC_B64__)
        );
        const portableJson = escapeInlineScriptClose(
          JSON.stringify({
            title: App.appData.title,
            subtitle: App.appData.subtitle,
            loveQuote: App.appData.loveQuote,
            atmosphere: App.appData.atmosphere,
            photos: App.appData.photos
          })
        );
        const safeFontsCssJson = escapeInlineScriptClose(JSON.stringify(embeddedFontsCss));

        const reconstructedModules = (window.XmasTreeModules || [])
          .map(
            (fn) =>
              "window.XmasTreeModules = window.XmasTreeModules || [];\n" +
              "(function(f){ window.XmasTreeModules.push(f); f(window.XmasTree = window.XmasTree || {}); })(" +
              fn.toString() +
              ");"
          )
          .join("\n\n");
        const safeAppModulesJs = escapeInlineScriptClose(reconstructedModules);
        const safeTitle = (App.appData.title || DEFAULT_TITLE).replace(/[<>&"]/g, "");

        const htmlParts = [
          '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n',
          '  <meta charset="UTF-8" />\n',
          '  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />\n',
          "  <title>" + safeTitle + " · Starlit Aurora Snow Tree</title>\n",
          '  <style id="tree-embedded-fonts">' + embeddedFontsCss + "</style>\n",
          '  <style id="tree-inline-style">' + cssText + "</style>\n",
          '</head>\n<body class="intro-pending">\n',
          '  <div class="cosmic-backdrop"></div>\n',
          '  <div id="canvas-container"></div>\n',
          '  <div class="vignette-overlay"></div>\n',
          '  <div class="intro-curtain" id="intro-curtain" role="button" tabindex="0" aria-label="Touch the Snow to Begin">\n',
          '    <div class="curtain-center">\n',
          '      <div class="curtain-emblem">\n',
          '        <span class="curtain-pulse-ring"></span>\n',
          '        <span class="curtain-pulse-ring delay"></span>\n',
          '        <svg class="curtain-svg" viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">\n',
          '          <defs><linearGradient id="snowGoldGrad" x1="10" y1="8" x2="70" y2="72" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FFF7DF" /><stop offset="48%" stop-color="#F2CA74" /><stop offset="100%" stop-color="#B9D8FF" /></linearGradient></defs>\n',
          '          <g stroke="url(#snowGoldGrad)" stroke-linecap="round" stroke-linejoin="round">\n',
          '            <line x1="40" y1="8" x2="40" y2="72" stroke-width="1.6" />\n',
          '            <line x1="12.3" y1="24" x2="67.7" y2="56" stroke-width="1.6" />\n',
          '            <line x1="67.7" y1="24" x2="12.3" y2="56" stroke-width="1.6" />\n',
          '            <polyline points="34,15 40,21 46,15" stroke-width="1.35" />\n',
          '            <polyline points="34,65 40,59 46,65" stroke-width="1.35" />\n',
          '            <polyline points="16.5,32.5 24.5,31 23,23" stroke-width="1.35" />\n',
          '            <polyline points="57,57 55.5,49 63.5,47.5" stroke-width="1.35" />\n',
          '            <polyline points="57,23 55.5,31 63.5,32.5" stroke-width="1.35" />\n',
          '            <polyline points="16.5,47.5 24.5,49 23,57" stroke-width="1.35" />\n',
          '            <polygon points="40,29 43.2,36.8 51,40 43.2,43.2 40,51 36.8,43.2 29,40 36.8,36.8" fill="rgba(255,243,208,0.22)" stroke-width="1.25" />\n',
          "          </g>\n",
          '          <circle cx="40" cy="40" r="2.4" fill="#FFF9E8" />\n',
          "        </svg>\n",
          "      </div>\n",
          '      <p class="curtain-main-text">Touch the Snow to Begin</p>\n',
          '      <p class="curtain-sub-text">A quiet winter wish, woven softly in starlight</p>\n',
          "    </div>\n",
          "  </div>\n",
          '  <div class="intro-love-overlay" id="intro-love-overlay" aria-live="polite">\n',
          '    <div class="love-quote-card">\n',
          '      <span class="love-quote-flourish">✦</span>\n',
          '      <p class="intro-love-quote" id="intro-love-quote">Of all the snowflakes drifting through this winter night, meeting you is my favorite magic.</p>\n',
          "    </div>\n",
          "  </div>\n",
          '  <button class="skip-intro-btn" id="btn-skip-intro" title="跳过开场动画 (快捷键 Esc)">跳过开场 ⏭</button>\n',
          '  <header class="hero-header">\n',
          '    <h1 class="hero-title" id="hero-title">Merry Christmas</h1>\n',
          '    <p class="hero-subtitle" id="hero-subtitle">May this starry snow bring you all the gentle warmth of winter</p>\n',
          "  </header>\n",
          '  <div class="gesture-legend">\n',
          "    <span><b>✊ 握拳</b> 合拢圣诞树</span>\n",
          "    <span><b>🖐️ 张开</b> 散开星河 &amp; 移动控向</span>\n",
          "    <span><b>🤏 捏合</b> 放大看照片</span>\n",
          "    <span><b>🖱️ 拖拽/点击</b> 旋转与点选照片</span>\n",
          "  </div>\n",
          '  <div class="top-right-bar">\n',
          '    <button class="icon-pill-btn" id="btn-replay-intro" title="重新播放漫天飞雪聚树与爱意告白开场"><span>✨</span> <span>重播开场</span></button>\n',
          '    <div class="atmo-wrap" id="atmo-wrap">\n',
          '      <button class="icon-pill-btn" id="btn-atmosphere" title="微调极光、飘雪与树梢覆霜氛围"><span>❄️</span> <span>氛围</span></button>\n',
          '      <div class="atmosphere-popover" id="atmosphere-popover">\n',
          '        <div class="atmo-row"><span class="atmo-label">极光强弱</span><div class="atmo-seg-group"><button class="atmo-seg-btn active" data-atmo-group="aurora" data-atmo-value="soft">柔和</button><button class="atmo-seg-btn" data-atmo-group="aurora" data-atmo-value="vivid">璀璨</button><button class="atmo-seg-btn" data-atmo-group="aurora" data-atmo-value="off">关闭</button></div></div>\n',
          '        <div class="atmo-row"><span class="atmo-label">飘雪大小</span><div class="atmo-seg-group"><button class="atmo-seg-btn" data-atmo-group="snow" data-atmo-value="light">轻雪</button><button class="atmo-seg-btn active" data-atmo-group="snow" data-atmo-value="medium">漫雪</button><button class="atmo-seg-btn" data-atmo-group="snow" data-atmo-value="heavy">繁雪</button></div></div>\n',
          '        <div class="atmo-row"><span class="atmo-label">树梢覆霜</span><div class="atmo-seg-group"><button class="atmo-seg-btn active" data-atmo-group="frost" data-atmo-value="light">轻霜</button><button class="atmo-seg-btn" data-atmo-group="frost" data-atmo-value="heavy">浓雪</button><button class="atmo-seg-btn" data-atmo-group="frost" data-atmo-value="classic">经典</button></div></div>\n',
          '        <div class="atmo-row"><span class="atmo-label">流畅画质</span><div class="atmo-seg-group"><button class="atmo-seg-btn active" data-atmo-group="quality" data-atmo-value="auto">智能</button><button class="atmo-seg-btn" data-atmo-group="quality" data-atmo-value="smooth">丝滑</button><button class="atmo-seg-btn" data-atmo-group="quality" data-atmo-value="high">极致</button></div></div>\n',
          "      </div>\n",
          "    </div>\n",
          '    <button class="icon-pill-btn" id="btn-music" title="开关圣诞八音盒背景音乐"><span id="music-icon">🔇</span> <span id="music-label">音乐</span></button>\n',
          '    <button class="icon-pill-btn" id="btn-clean" title="隐藏界面方便录屏截图 (快捷键 H)"><span>👁️</span> <span>纯净模式</span></button>\n',
          "  </div>\n",
          '  <div class="focus-nav-bar" id="focus-nav-bar">\n',
          '    <button class="focus-nav-btn" id="btn-prev-photo">◀ 上一张</button>\n',
          '    <span style="font-size:12.5px;color:var(--gold-bright);" id="focus-photo-index">1 / 1</span>\n',
          '    <button class="focus-nav-btn" id="btn-next-photo">下一张 ▶</button>\n',
          '    <button class="focus-nav-btn" id="btn-exit-focus" style="color:#fff;">返回圣诞树 ✕</button>\n',
          "  </div>\n",
          '  <nav class="control-dock">\n',
          '    <button class="dock-btn primary-gold" id="btn-toggle-camera"><span id="camera-btn-icon">🖐️</span><span id="camera-btn-text">开启手势控制</span></button>\n',
          '    <div class="dock-divider"></div>\n',
          '    <button class="dock-btn mode-active" id="btn-mode-tree" data-mode="TREE">🎄 合拢</button>\n',
          '    <button class="dock-btn" id="btn-mode-scatter" data-mode="SCATTER">✨ 散开</button>\n',
          '    <button class="dock-btn" id="btn-mode-focus" data-mode="FOCUS">🖼️ 看照片</button>\n',
          '    <div class="dock-divider"></div>\n',
          '    <button class="dock-btn" id="btn-upload-quick">📷 添加照片</button>\n',
          '    <button class="dock-btn" id="btn-open-drawer"><span>🎁 相册与移植</span><span class="badge-count" id="photo-count-badge">0</span></button>\n',
          "  </nav>\n",
          '  <input type="file" id="file-input-photos" accept="image/*" multiple style="display:none;" />\n',
          '  <aside class="camera-hud" id="camera-hud">\n',
          '    <div class="camera-stage">\n',
          '      <video id="webcam-video" playsinline muted autoplay></video>\n',
          '      <canvas id="hand-overlay-canvas" width="320" height="240"></canvas>\n',
          "    </div>\n",
          '    <div class="camera-status-bar">\n',
          '      <span class="gesture-state-text" id="gesture-status-text">正在启动离线模型...</span>\n',
          '      <button class="hud-close-btn" id="btn-close-camera" title="关闭摄像头">✕</button>\n',
          "    </div>\n",
          "  </aside>\n",
          '  <button class="clean-restore-btn" id="btn-restore-ui">显示控制栏 (H)</button>\n',
          '  <div class="drop-overlay" id="drop-overlay"><h3>✨ 松开鼠标，将照片挂上流光圣诞树</h3><p>支持批量拖入 JPG / PNG / WebP 照片，全程本地离线处理</p></div>\n',
          '  <div class="toast-msg" id="toast-msg"></div>\n',
          '  <div class="drawer-backdrop" id="drawer-backdrop"></div>\n',
          '  <section class="photo-drawer" id="photo-drawer">\n',
          '    <div class="drawer-header"><h2>🎁 拍立得相册 &amp; 跨电脑移植</h2><button class="drawer-close" id="btn-close-drawer">✕</button></div>\n',
          '    <div class="drawer-body">\n',
          '      <div class="drawer-section"><div class="drawer-section-title"><span>✨ 定制专属祝福标题</span></div>\n',
          '        <div class="field-row"><label for="input-title">顶部主标题</label><input class="text-input" id="input-title" type="text" maxlength="40" value="Merry Christmas" /></div>\n',
          '        <div class="field-row"><label for="input-subtitle">副标题 / 祝福语</label><input class="text-input" id="input-subtitle" type="text" maxlength="90" value="May this starry snow bring you all the gentle warmth of winter" /></div>\n',
          '        <div class="field-row"><label for="input-love-quote">开场爱意语句（英文）</label><textarea class="text-input textarea-input" id="input-love-quote" rows="3" maxlength="140">Of all the snowflakes drifting through this winter night, meeting you is my favorite magic.</textarea></div>\n',
          "      </div>\n",
          '      <div class="drawer-section"><div class="drawer-section-title"><span>💻 离线移植到其他电脑 (含照片)</span></div>\n',
          '        <div class="portable-actions">\n',
          '          <button class="portable-btn highlight" id="btn-export-single-html">🎁 一键打包单文件专属版 (.html)</button>\n',
          '          <button class="portable-btn" id="btn-save-photos-js">💾 保存照片包至当前文件夹 (photos-data.js)</button>\n',
          "        </div>\n",
          '        <p class="portable-hint">• 单文件专属版已内嵌全部极光雪原引擎、离线花体字、手势 AI 模型与照片，直接将该单个 .html 文件发给任意电脑双击即可断网运行！</p>\n',
          "      </div>\n",
          '      <div class="drawer-section"><div class="drawer-section-title"><span>📷 已挂载照片 (<span id="drawer-photo-count">0</span>)</span><button class="small-text-btn" id="btn-clear-photos">清空全部</button></div>\n',
          '        <button class="portable-btn" id="btn-drawer-add-photos">＋ 批量选择本地照片添加</button>\n',
          '        <div id="photo-list-container"></div>\n',
          "      </div>\n",
          "    </div>\n",
          "  </section>\n",
          "  <script>window.__EMBEDDED_FONTS_CSS__=" + safeFontsCssJson + ";<\/script>\n",
          "  <script>" +
            threeCoreJs +
            '\nwindow.__THREE_SRC_B64__="' +
            window.__THREE_SRC_B64__ +
            '";<\/script>\n',
          "  <script>" +
            mpRuntimeJs +
            '\nwindow.__MP_RUNTIME_SRC_B64__="' +
            window.__MP_RUNTIME_SRC_B64__ +
            '";<\/script>\n',
          '  <script>window.__MP_WASM_B64__="' + window.__MP_WASM_B64__ + '";<\/script>\n',
          '  <script>window.__MP_MODEL_B64__="' + window.__MP_MODEL_B64__ + '";<\/script>\n',
          "  <script>window.__PORTABLE_TREE_DATA__=" + portableJson + ";<\/script>\n",
          "  <script>" + safeAppModulesJs + "<\/script>\n",
          "</body>\n</html>"
        ];

        const blob = new Blob(htmlParts, { type: "text/html;charset=utf-8" });
        triggerBlobDownload(blob, "专属极光雪夜3D流光圣诞树-离线单文件版.html");
        App.showToast("🎁 单文件专属极光雪夜圣诞树已生成！发给任何电脑双击即可离线打开", 4200);
      } catch (err) {
        console.error("Single file export failed:", err);
        App.showToast("打包失败：" + err.message);
      }
    }, 60);
  }

  /* ===========================================================================
   * 事件绑定与程序入口
   * =========================================================================== */
  function bindUIEvents() {
    window.addEventListener("resize", () => treeScene.handleResize());

    // 雪夜启幕交互：点击屏幕任意位置（或聚焦回车/空格）
    const introCurtain = document.getElementById("intro-curtain");
    if (introCurtain) {
      introCurtain.addEventListener("click", triggerOpeningCurtainStart);
    }

    const skipBtn = document.getElementById("btn-skip-intro");
    if (skipBtn) {
      skipBtn.addEventListener("click", () => {
        if (treeScene.getIntroState() === "PLAYING_INTRO") {
          treeScene.skipIntro();
        }
      });
    }

    const replayBtn = document.getElementById("btn-replay-intro");
    if (replayBtn) {
      replayBtn.addEventListener("click", triggerReplayIntro);
    }

    // 氛围微调悬浮面板绑定
    const atmoBtn = document.getElementById("btn-atmosphere");
    const atmoWrap = document.getElementById("atmo-wrap");
    if (atmoBtn) {
      atmoBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleAtmospherePopover();
      });
    }
    document.querySelectorAll(".atmo-seg-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const grp = btn.getAttribute("data-atmo-group");
        const val = btn.getAttribute("data-atmo-value");
        if (!grp || !val) return;
        App.appData.atmosphere = App.appData.atmosphere || {
          aurora: "soft",
          snow: "medium",
          frost: "light",
          quality: "auto"
        };
        App.appData.atmosphere[grp] = val;
        syncAtmosphereButtonsUI();
        if (grp === "quality" && treeScene.setQualityMode) {
          treeScene.setQualityMode(val);
        } else {
          treeScene.setAtmosphere(App.appData.atmosphere);
        }
        App.persistStateToLocalDB();
      });
    });

    document.addEventListener("pointerdown", (e) => {
      if (atmoWrap && !atmoWrap.contains(e.target)) {
        closeAtmospherePopover();
      }
    });

    // 鼠标主动移动或滚轮缩放期间暂避摄像头手势抢控，杜绝移动鼠标时圣诞树卡住反复开合
    let lastMouseX = null;
    let lastMouseY = null;
    window.addEventListener(
      "pointermove",
      (e) => {
        if (!gestureCtrl || !gestureCtrl.isActive || !gestureCtrl.isActive()) {
          lastMouseX = e.clientX;
          lastMouseY = e.clientY;
          return;
        }
        if (lastMouseX === null || Math.hypot(e.clientX - lastMouseX, e.clientY - lastMouseY) > 6) {
          lastMouseX = e.clientX;
          lastMouseY = e.clientY;
          gestureCtrl.suppressFor(850);
        }
      },
      { passive: true }
    );
    window.addEventListener(
      "wheel",
      () => {
        if (gestureCtrl && gestureCtrl.isActive && gestureCtrl.isActive()) {
          gestureCtrl.suppressFor(850);
        }
      },
      { passive: true }
    );

    document
      .getElementById("btn-toggle-camera")
      .addEventListener("click", (e) => {
        if (e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();
        gestureCtrl.toggle();
      });
    document
      .getElementById("btn-close-camera")
      .addEventListener("click", (e) => {
        if (e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();
        gestureCtrl.stop();
      });

    document
      .getElementById("btn-mode-tree")
      .addEventListener("click", (e) => {
        if (e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();
        setInteractionMode("TREE");
      });
    document
      .getElementById("btn-mode-scatter")
      .addEventListener("click", (e) => {
        if (e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();
        setInteractionMode("SCATTER");
      });
    document.getElementById("btn-mode-focus").addEventListener("click", (e) => {
      if (e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();
      if (treeScene.getMode() === "FOCUS") stepFocusedPhoto(1);
      else setInteractionMode("FOCUS");
    });

    document
      .getElementById("btn-prev-photo")
      .addEventListener("click", (e) => {
        if (e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();
        stepFocusedPhoto(-1);
      });
    document
      .getElementById("btn-next-photo")
      .addEventListener("click", (e) => {
        if (e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();
        stepFocusedPhoto(1);
      });
    document
      .getElementById("btn-exit-focus")
      .addEventListener("click", (e) => {
        if (e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();
        setInteractionMode("TREE");
      });

    const fileInput = document.getElementById("file-input-photos");
    document
      .getElementById("btn-upload-quick")
      .addEventListener("click", () => fileInput.click());
    document
      .getElementById("btn-drawer-add-photos")
      .addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handleIncomingPhotoFiles(e.target.files);
        e.target.value = "";
      }
    });

    // 全屏拖拽照片导入
    const dropOverlay = document.getElementById("drop-overlay");
    let dragDepth = 0;
    window.addEventListener("dragenter", (e) => {
      e.preventDefault();
      dragDepth++;
      dropOverlay.classList.add("active");
    });
    window.addEventListener("dragover", (e) => e.preventDefault());
    window.addEventListener("dragleave", (e) => {
      e.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) dropOverlay.classList.remove("active");
    });
    window.addEventListener("drop", (e) => {
      e.preventDefault();
      dragDepth = 0;
      dropOverlay.classList.remove("active");
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        handleIncomingPhotoFiles(e.dataTransfer.files);
      }
    });

    document.getElementById("btn-open-drawer").addEventListener("click", openDrawer);
    document.getElementById("btn-close-drawer").addEventListener("click", closeDrawer);
    document.getElementById("drawer-backdrop").addEventListener("click", closeDrawer);

    document.getElementById("input-title").addEventListener("input", (e) => {
      App.appData.title = e.target.value;
      document.getElementById("hero-title").textContent =
        App.appData.title || DEFAULT_TITLE;
      App.persistStateToLocalDB();
    });
    document.getElementById("input-subtitle").addEventListener("input", (e) => {
      App.appData.subtitle = e.target.value;
      document.getElementById("hero-subtitle").textContent = App.appData.subtitle || "";
      App.persistStateToLocalDB();
    });

    const inputLoveQuote = document.getElementById("input-love-quote");
    if (inputLoveQuote) {
      inputLoveQuote.addEventListener("input", (e) => {
        App.appData.loveQuote = e.target.value;
        const quoteEl = document.getElementById("intro-love-quote");
        if (quoteEl) {
          quoteEl.textContent = App.appData.loveQuote || DEFAULT_LOVE_QUOTE;
        }
        App.persistStateToLocalDB();
      });
    }

    document.getElementById("btn-clear-photos").addEventListener("click", async () => {
      if (App.appData.photos.length === 0) return;
      App.appData.photos = [];
      await App.persistStateToLocalDB();
      await treeScene.rebuildPolaroidOrnaments(App.appData.photos);
      updateFocusNavUI();
      renderDrawerPhotoList();
      App.showToast("已清空自定义照片，恢复默认节日贺卡");
    });

    document
      .getElementById("btn-export-single-html")
      .addEventListener("click", exportStandaloneSingleFileHtml);
    document
      .getElementById("btn-save-photos-js")
      .addEventListener("click", savePhotosDataJsToFolder);

    document.getElementById("btn-music").addEventListener("click", () => {
      const playing = App.musicBox.toggle();
      userExplicitlyMutedMusic = !playing;
      syncMusicButtonUI(playing);
    });

    document.getElementById("btn-clean").addEventListener("click", toggleCleanMode);
    document.getElementById("btn-restore-ui").addEventListener("click", toggleCleanMode);

    window.addEventListener("keydown", (e) => {
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
      if (tag === "input" || tag === "textarea") return;

      const introState = treeScene.getIntroState();
      if (introState === "IDLE_CURTAIN") {
        if (e.code === "Space" || e.code === "Enter") {
          e.preventDefault();
          triggerOpeningCurtainStart();
        }
        return;
      }

      if (introState === "PLAYING_INTRO") {
        if (e.key === "Escape") {
          e.preventDefault();
          treeScene.skipIntro();
        }
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        if (e.repeat) return;
        setInteractionMode(treeScene.getMode() === "TREE" ? "SCATTER" : "TREE");
      } else if (e.key === "h" || e.key === "H") {
        if (e.repeat) return;
        toggleCleanMode();
      } else if (e.key === "Escape") {
        if (e.repeat) return;
        closeAtmospherePopover();
        closeDrawer();
        if (treeScene.getMode() === "FOCUS") setInteractionMode("TREE");
        if (document.body.classList.contains("clean-mode")) toggleCleanMode();
      } else if (e.key === "ArrowRight" && treeScene.getMode() === "FOCUS") {
        stepFocusedPhoto(1);
      } else if (e.key === "ArrowLeft" && treeScene.getMode() === "FOCUS") {
        stepFocusedPhoto(-1);
      }
    });
  }

  async function boot() {
    const container = document.getElementById("canvas-container");
    treeScene = App.createDreamyTreeScene(container);

    gestureCtrl = App.createGestureController({
      onGestureChange: (winner) => {
        if (treeScene.getIntroState() !== "INTERACTIVE") return;
        if (winner === "FIST") {
          setInteractionMode("TREE", null, true);
        } else if (winner === "OPEN") {
          setInteractionMode("SCATTER", null, true);
        } else if (winner === "PINCH") {
          if (treeScene.getMode() === "FOCUS") {
            stepFocusedPhoto(1, true);
          } else {
            setInteractionMode("FOCUS", null, true);
          }
        }
      }
    });

    bindCanvasRaycaster();
    bindUIEvents();

    // 立即启动 60FPS 3D 极光雪夜渲染循环，后台切页自动休眠降低轻薄本发热耗电！
    let rafId = 0;
    function loop() {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(loop);
      const handState = gestureCtrl.processFrame();
      treeScene.updateFrame(handState);
    }
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && !rafId) {
        if (treeScene && treeScene.resetClock) treeScene.resetClock();
        rafId = requestAnimationFrame(loop);
      }
    });
    loop();

    if (document.fonts && document.fonts.ready) {
      try {
        await Promise.all([
          document.fonts.load ? document.fonts.load("400 36px 'Great Vibes'") : Promise.resolve(),
          document.fonts.load
            ? document.fonts.load("italic 400 26px 'Cormorant Garamond'")
            : Promise.resolve(),
          document.fonts.ready
        ]);
      } catch (e) {
        // ignore
      }
    }

    await App.loadSavedState();
    syncHeaderTextsUI();
    syncAtmosphereButtonsUI();
    treeScene.setAtmosphere(App.appData.atmosphere);
    if (App.appData.atmosphere && App.appData.atmosphere.quality && treeScene.setQualityMode) {
      treeScene.setQualityMode(App.appData.atmosphere.quality);
    }
    await treeScene.rebuildPolaroidOrnaments(App.appData.photos);
    updateFocusNavUI();
    renderDrawerPhotoList();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
});
