/**
 * src/storage.js
 * 本地离线存储模块 (IndexedDB + 便携 photos-data.js 数据同步)
 */
window.XmasTreeModules = window.XmasTreeModules || [];
(function registerStorageModule(factory) {
  window.XmasTreeModules.push(factory);
  factory((window.XmasTree = window.XmasTree || {}));
})(function initStorageModule(App) {
  "use strict";

  const DB_NAME = "OfflineDreamyXmasTreeDB";
  const STORE_NAME = "treeState";
  const STATE_KEY = "userConfig_v2";

  const appData = {
    title: "Merry Christmas",
    subtitle: "流光溢彩 · 愿岁岁常欢愉",
    photos: [] // Array of { id, dataUrl, caption }
  };

  let toastTimer = null;
  function showToast(msg, durationMs = 2800) {
    const el = document.getElementById("toast-msg");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), durationMs);
  }

  function openLocalDB() {
    return new Promise((resolve) => {
      if (!window.indexedDB) {
        resolve(null);
        return;
      }
      let settled = false;
      const done = (val) => {
        if (!settled) {
          settled = true;
          resolve(val);
        }
      };
      // 600ms fail-safe timeout so file:// IndexedDB lock never blocks rendering
      const timer = setTimeout(() => done(null), 600);
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = () => {
          clearTimeout(timer);
          done(req.result);
        };
        req.onerror = () => {
          clearTimeout(timer);
          done(null);
        };
        req.onblocked = () => {
          clearTimeout(timer);
          done(null);
        };
      } catch (e) {
        clearTimeout(timer);
        done(null);
      }
    });
  }

  async function loadSavedState() {
    const portable = window.__PORTABLE_TREE_DATA__;
    if (portable && typeof portable === "object") {
      if (portable.title) appData.title = portable.title;
      if (portable.subtitle) appData.subtitle = portable.subtitle;
      if (Array.isArray(portable.photos) && portable.photos.length > 0) {
        appData.photos = portable.photos.map((p, idx) => ({
          id: p.id || "portable_" + idx + "_" + Date.now(),
          dataUrl: p.dataUrl,
          caption: p.caption || ""
        }));
      }
    }

    try {
      const db = await openLocalDB();
      if (!db) return;
      const localData = await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(STATE_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
      if (localData) {
        const hasPortablePhotos =
          portable && Array.isArray(portable.photos) && portable.photos.length > 0;
        if (!hasPortablePhotos) {
          if (localData.title) appData.title = localData.title;
          if (localData.subtitle) appData.subtitle = localData.subtitle;
          if (Array.isArray(localData.photos)) appData.photos = localData.photos;
        }
      }
    } catch (e) {
      console.warn("IndexedDB load skipped:", e);
    }
  }

  async function persistStateToLocalDB() {
    try {
      const db = await openLocalDB();
      if (!db) return;
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(
        {
          title: appData.title,
          subtitle: appData.subtitle,
          photos: appData.photos
        },
        STATE_KEY
      );
    } catch (e) {
      console.warn("IndexedDB save skipped:", e);
    }
  }

  function compressImageFileToDataUrl(file, maxSide = 1080, quality = 0.86) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("File read failed"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Invalid image"));
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxSide || h > maxSide) {
            if (w >= h) {
              h = Math.round((h * maxSide) / w);
              w = maxSide;
            } else {
              w = Math.round((w * maxSide) / h);
              h = maxSide;
            }
          }
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(c.toDataURL("image/jpeg", quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  App.appData = appData;
  App.showToast = showToast;
  App.loadSavedState = loadSavedState;
  App.persistStateToLocalDB = persistStateToLocalDB;
  App.compressImageFileToDataUrl = compressImageFileToDataUrl;
});
