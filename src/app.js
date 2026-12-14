/**
 * src/app.js
 * 应用主控、UI 交互、照片上传管理与离线跨电脑打包导出模块
 */
window.XmasTreeModules = window.XmasTreeModules || [];
(function registerAppModule(factory) {
  window.XmasTreeModules.push(factory);
  factory((window.XmasTree = window.XmasTree || {}));
})(function initAppModule(App) {
  "use strict";

  let treeScene = null;
  let gestureCtrl = null;

  function setInteractionMode(mode, specificOrnamentIdx = null) {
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

  function stepFocusedPhoto(delta) {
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
    setInteractionMode("FOCUS", nextIdx);
  }

  function bindCanvasRaycaster() {
    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };
    const domEl = treeScene.renderer.domElement;

    domEl.addEventListener("pointerdown", (e) => {
      downPos = { x: e.clientX, y: e.clientY };
    });

    domEl.addEventListener("pointerup", (e) => {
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
  }

  /* ===========================================================================
   * 照片上传、管理与跨电脑导出功能
   * =========================================================================== */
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
        const cleanName = (file.name || "").replace(/\.[^.]+$/, "").slice(0, 18);
        App.appData.photos.push({
          id: "photo_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
          dataUrl,
          caption: cleanName || "Merry Christmas"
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
    document.getElementById("hero-title").textContent =
      App.appData.title || "Merry Christmas";
    document.getElementById("hero-subtitle").textContent = App.appData.subtitle || "";
    document.getElementById("input-title").value = App.appData.title || "";
    document.getElementById("input-subtitle").value = App.appData.subtitle || "";
  }

  function openDrawer() {
    document.getElementById("drawer-backdrop").classList.add("open");
    document.getElementById("photo-drawer").classList.add("open");
  }

  function closeDrawer() {
    document.getElementById("drawer-backdrop").classList.remove("open");
    document.getElementById("photo-drawer").classList.remove("open");
  }

  function toggleCleanMode() {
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
      capInput.placeholder = "拍立得底部文字...";
      capInput.maxLength = 22;
      capInput.value = photo.caption || "";
      capInput.addEventListener("change", async () => {
        photo.caption = capInput.value.trim();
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
          "✅ 已更新 photos-data.js！直接拷贝整个 TREE 文件夹到任何电脑均可离线展示照片",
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

  function collectActiveCssText() {
    const inlineEl = document.getElementById("tree-inline-style");
    if (inlineEl && inlineEl.textContent.trim().length > 50) {
      return inlineEl.textContent;
    }
    try {
      for (const sheet of Array.from(document.styleSheets)) {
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

    App.showToast("正在打包单文件离线版（含梦幻流光引擎、手势 AI 与全部照片）...");

    setTimeout(() => {
      try {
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
            photos: App.appData.photos
          })
        );

        // 从已注册的模块化源码函数直接序列化出全部业务源码，保证单文件导出同样包含完整源码！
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
        const safeTitle = (App.appData.title || "Merry Christmas").replace(/[<>&"]/g, "");

        const htmlParts = [
          '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n',
          '  <meta charset="UTF-8" />\n',
          '  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />\n',
          "  <title>" + safeTitle + " · 3D 梦幻流光手势圣诞树</title>\n",
          '  <style id="tree-inline-style">' + cssText + "</style>\n",
          "</head>\n<body>\n",
          '  <div class="cosmic-backdrop"></div>\n',
          '  <div id="canvas-container"></div>\n',
          '  <div class="vignette-overlay"></div>\n',
          '  <header class="hero-header">\n',
          '    <h1 class="hero-title" id="hero-title">Merry Christmas</h1>\n',
          '    <p class="hero-subtitle" id="hero-subtitle">流光溢彩 · 愿岁岁常欢愉</p>\n',
          "  </header>\n",
          '  <div class="gesture-legend">\n',
          "    <span><b>✊ 握拳</b> 合拢圣诞树</span>\n",
          "    <span><b>🖐️ 张开</b> 散开星河 &amp; 移动控向</span>\n",
          "    <span><b>🤏 捏合</b> 放大看照片</span>\n",
          "    <span><b>🖱️ 拖拽/点击</b> 旋转与点选照片</span>\n",
          "  </div>\n",
          '  <div class="top-right-bar">\n',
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
          '        <div class="field-row"><label for="input-subtitle">副标题 / 祝福语</label><input class="text-input" id="input-subtitle" type="text" maxlength="60" value="流光溢彩 · 愿岁岁常欢愉" /></div>\n',
          "      </div>\n",
          '      <div class="drawer-section"><div class="drawer-section-title"><span>💻 离线移植到其他电脑 (含照片)</span></div>\n',
          '        <div class="portable-actions">\n',
          '          <button class="portable-btn highlight" id="btn-export-single-html">🎁 一键打包单文件专属版 (.html)</button>\n',
          '          <button class="portable-btn" id="btn-save-photos-js">💾 保存照片包至当前文件夹 (photos-data.js)</button>\n',
          "        </div>\n",
          '        <p class="portable-hint">• 单文件专属版已内嵌全部 3D 流光引擎、离线手势模型与照片，直接将该单个 .html 文件发给任意电脑双击即可断网运行！</p>\n',
          "      </div>\n",
          '      <div class="drawer-section"><div class="drawer-section-title"><span>📷 已挂载照片 (<span id="drawer-photo-count">0</span>)</span><button class="small-text-btn" id="btn-clear-photos">清空全部</button></div>\n',
          '        <button class="portable-btn" id="btn-drawer-add-photos">＋ 批量选择本地照片添加</button>\n',
          '        <div id="photo-list-container"></div>\n',
          "      </div>\n",
          "    </div>\n",
          "  </section>\n",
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
        triggerBlobDownload(blob, "专属3D流光手势圣诞树-离线单文件版.html");
        App.showToast("🎁 单文件专属流光圣诞树已生成！发给任何电脑双击即可离线打开", 4200);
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

    document
      .getElementById("btn-toggle-camera")
      .addEventListener("click", () => gestureCtrl.toggle());
    document
      .getElementById("btn-close-camera")
      .addEventListener("click", () => gestureCtrl.stop());

    document
      .getElementById("btn-mode-tree")
      .addEventListener("click", () => setInteractionMode("TREE"));
    document
      .getElementById("btn-mode-scatter")
      .addEventListener("click", () => setInteractionMode("SCATTER"));
    document.getElementById("btn-mode-focus").addEventListener("click", () => {
      if (treeScene.getMode() === "FOCUS") stepFocusedPhoto(1);
      else setInteractionMode("FOCUS");
    });

    document
      .getElementById("btn-prev-photo")
      .addEventListener("click", () => stepFocusedPhoto(-1));
    document
      .getElementById("btn-next-photo")
      .addEventListener("click", () => stepFocusedPhoto(1));
    document
      .getElementById("btn-exit-focus")
      .addEventListener("click", () => setInteractionMode("TREE"));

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
        App.appData.title || "Merry Christmas";
      App.persistStateToLocalDB();
    });
    document.getElementById("input-subtitle").addEventListener("input", (e) => {
      App.appData.subtitle = e.target.value;
      document.getElementById("hero-subtitle").textContent = App.appData.subtitle || "";
      App.persistStateToLocalDB();
    });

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
      document.getElementById("btn-music").classList.toggle("active", playing);
      document.getElementById("music-icon").textContent = playing ? "🎵" : "🔇";
      document.getElementById("music-label").textContent = playing ? "播放中" : "音乐";
    });

    document.getElementById("btn-clean").addEventListener("click", toggleCleanMode);
    document.getElementById("btn-restore-ui").addEventListener("click", toggleCleanMode);

    window.addEventListener("keydown", (e) => {
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
      if (tag === "input" || tag === "textarea") return;

      if (e.code === "Space") {
        e.preventDefault();
        setInteractionMode(treeScene.getMode() === "TREE" ? "SCATTER" : "TREE");
      } else if (e.key === "h" || e.key === "H") {
        toggleCleanMode();
      } else if (e.key === "Escape") {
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
        if (winner === "FIST") {
          setInteractionMode("TREE");
        } else if (winner === "OPEN") {
          setInteractionMode("SCATTER");
        } else if (winner === "PINCH") {
          if (treeScene.getMode() === "FOCUS") {
            stepFocusedPhoto(1);
          } else {
            setInteractionMode("FOCUS");
          }
        }
      }
    });

    bindCanvasRaycaster();
    bindUIEvents();

    // 立即启动 60FPS 3D 渲染循环，首帧秒开不等待任何异步数据库操作！
    function loop() {
      requestAnimationFrame(loop);
      const handState = gestureCtrl.processFrame();
      treeScene.updateFrame(handState);
    }
    loop();

    await App.loadSavedState();
    syncHeaderTextsUI();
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
