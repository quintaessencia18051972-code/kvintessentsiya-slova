/* ==========================================================================
   Квинтэссенция Слова — Аудиобиблиотека проповедей (DOM API, без innerHTML)
   Реальное потоковое воспроизведение MP3 (GitHub Releases) + запоминание позиции
   ========================================================================== */

(function () {
  "use strict";

  const DATA = window.SERMON_SITE_DATA;
  if (!DATA) return;

  const SVG_NS = "http://www.w3.org/2000/svg";

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === "className") {
          node.className = v;
        } else if (k === "text") {
          node.textContent = v;
        } else if (k.startsWith("on") && typeof v === "function") {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else {
          node.setAttribute(k, String(v));
        }
      }
    }
    if (children) {
      const list = Array.isArray(children) ? children : [children];
      for (const child of list) {
        if (child === null || child === undefined || child === false) continue;
        node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
      }
    }
    return node;
  }

  function icon(name, size) {
    const s = size || 18;
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", String(s));
    svg.setAttribute("height", String(s));
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    const addPath = (d, fill) => {
      const p = document.createElementNS(SVG_NS, "path");
      p.setAttribute("d", d);
      if (fill) p.setAttribute("fill", fill);
      svg.appendChild(p);
    };

    const addCircle = (cx, cy, r) => {
      const c = document.createElementNS(SVG_NS, "circle");
      c.setAttribute("cx", String(cx));
      c.setAttribute("cy", String(cy));
      c.setAttribute("r", String(r));
      svg.appendChild(c);
    };

    switch (name) {
      case "play":
        addPath("M7 4.8L19.5 12L7 19.2V4.8Z", "currentColor");
        break;
      case "pause":
        addPath("M6 5h4v14H6zM14 5h4v14h-4z", "currentColor");
        break;
      case "download":
        addPath("M12 3v12");
        addPath("M7 10l5 5 5-5");
        addPath("M5 20h14");
        break;
      case "search":
        addCircle(11, 11, 7);
        addPath("M20 20l-3.8-3.8");
        break;
      case "clock":
        addCircle(12, 12, 9);
        addPath("M12 7v5l3 2");
        break;
      case "back":
        addPath("M19 12H5");
        addPath("M12 19l-7-7 7-7");
        break;
      case "close":
        addPath("M18 6L6 18");
        addPath("M6 6l12 12");
        break;
      case "share":
        addPath("M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7");
        addPath("M16 6l-4-4-4 4");
        addPath("M12 2v13");
        break;
      case "volume":
        addPath("M11 5L6 9H2v6h4l5 4V5z");
        addPath("M15.54 8.46a5 5 0 0 1 0 7.07");
        addPath("M19.07 4.93a10 10 0 0 1 0 14.14");
        break;
      case "volume-muted":
        addPath("M11 5L6 9H2v6h4l5 4V5z");
        addPath("M23 9l-6 6");
        addPath("M17 9l6 6");
        break;
    }
    return svg;
  }

  function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function formatTime(sec) {
    const safe = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(safe / 3600);
    const m = Math.floor((safe % 3600) / 60);
    const s = safe % 60;
    const mm = h > 0 && m < 10 ? "0" + m : String(m);
    const ss = s < 10 ? "0" + s : String(s);
    return h > 0 ? h + ":" + mm + ":" + ss : mm + ":" + ss;
  }

  function storageGet(key, fallback) {
    try {
      const val = window.localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function storageSet(key, val) {
    try {
      window.localStorage.setItem(key, String(val));
    } catch (_) {}
  }

  function getSavedPos(sermonId) {
    const raw = Number(storageGet("sermon_pos_" + sermonId, "0"));
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
  }

  function savePos(sermonId, sec) {
    storageSet("sermon_pos_" + sermonId, Math.floor(sec));
  }

  function getSeriesById(id) {
    return DATA.series.find((s) => s.id === id) || null;
  }

  function getSermonById(id) {
    return DATA.sermons.find((s) => s.id === id) || null;
  }

  function coverUrl(key) {
    return DATA.covers[key] || DATA.covers.home;
  }

  function sermonYear(sermon) {
    return String(sermon.year || (sermon.dateIso ? sermon.dateIso.slice(0, 4) : "2026"));
  }

  function sermonAudioUrl(sermon) {
    if (sermon.audioUrl) return sermon.audioUrl;
    const yr = sermonYear(sermon);
    if (DATA.audioBaseUrls && DATA.audioBaseUrls[yr]) {
      return DATA.audioBaseUrls[yr] + sermon.id + ".mp3";
    }
    if (DATA.audioBaseUrl) return DATA.audioBaseUrl + sermon.id + ".mp3";
    return "";
  }

  function pluralizeRecords(n) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return n + " проповедь";
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return n + " проповеди";
    return n + " проповедей";
  }

  function pluralizeSeries(n) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return n + " серия";
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return n + " серии";
    return n + " серий";
  }

  const PAGE_SIZE = 20;

  const OT_BOOKS = [
    "Бытие", "Исход", "Левит", "Числа", "Второзаконие",
    "Иисус Навин", "Судей", "Руфь", "1 Царств", "2 Царств", "3 Царств", "4 Царств",
    "1 Паралипоменон", "2 Паралипоменон", "Ездра", "Неемия", "Есфирь",
    "Иов", "Псалтирь", "Притчи", "Екклесиаст", "Песня Песней",
    "Исаия", "Иеремия", "Плач Иеремии", "Иезекииль", "Даниил",
    "Осия", "Иоиль", "Амос", "Авдий", "Иона", "Михей", "Наум",
    "Аввакум", "Софония", "Аггей", "Захария", "Малахия"
  ];

  const NT_BOOKS = [
    "Матфея", "Марка", "Луки", "Иоанна", "Евангелия", "Деяния",
    "Римлянам", "1 Коринфянам", "2 Коринфянам", "Галатам", "Ефесянам",
    "Филиппийцам", "Колоссянам", "1 Фессалоникийцам", "2 Фессалоникийцам",
    "1 Тимофею", "2 Тимофею", "Титу", "Филимону", "Евреям",
    "Иакова", "1 Петра", "2 Петра", "1 Иоанна", "2 Иоанна", "3 Иоанна", "Иуды",
    "Откровение"
  ];

  // --- App State ---
  const state = {
    view: "home",
    activeSeriesId: null,
    searchQuery: "",
    filterYear: "all",
    filterBook: "all",
    filterSeries: "all",
    filterTopic: "all",
    sortOrder: "newest",
    currentPage: 1,

    currentSermonId: null,
    renderedPlayerSermonId: null,
    isPlaying: false,
    isBuffering: false,
    isSeeking: false,
    currentTime: 0,
    duration: 0,
    playbackRate: 1,
    volume: (() => {
      const saved = Number(storageGet("sermon_volume", "1"));
      return Number.isFinite(saved) && saved >= 0 && saved <= 1 ? saved : 1;
    })(),
    isMuted: storageGet("sermon_muted", "0") === "1"
  };

  // --- Real HTML5 Audio Engine ---
  const audioEl = new Audio();
  audioEl.preload = "metadata";
  audioEl.volume = state.volume;
  audioEl.muted = state.isMuted;

  function setVolume(val) {
    const v = Math.max(0, Math.min(1, Number(val)));
    state.volume = v;
    state.isMuted = v === 0;
    audioEl.volume = v;
    audioEl.muted = state.isMuted;
    storageSet("sermon_volume", v.toFixed(2));
    storageSet("sermon_muted", state.isMuted ? "1" : "0");
    updateVolumeUI();
  }

  function toggleMute() {
    if (state.isMuted || state.volume === 0) {
      state.isMuted = false;
      if (state.volume === 0) state.volume = 0.8;
    } else {
      state.isMuted = true;
    }
    audioEl.volume = state.volume;
    audioEl.muted = state.isMuted;
    storageSet("sermon_volume", state.volume.toFixed(2));
    storageSet("sermon_muted", state.isMuted ? "1" : "0");
    updateVolumeUI();
  }

  function updateVolumeUI() {
    const btn = document.getElementById("player-mute-btn");
    const slider = document.getElementById("player-volume-slider");
    const eff = state.isMuted ? 0 : state.volume;
    if (btn) {
      clearNode(btn);
      btn.appendChild(icon(eff === 0 ? "volume-muted" : "volume", 16));
      btn.setAttribute("aria-label", eff === 0 ? "Включить звук" : "Выключить звук");
      btn.setAttribute("aria-pressed", eff === 0 ? "true" : "false");
    }
    if (slider) {
      slider.value = String(Math.round(eff * 100));
    }
  }

  let pendingSeekSec = null;

  function playSermon(sermonId) {
    const sermon = getSermonById(sermonId);
    if (!sermon) return;

    const url = sermonAudioUrl(sermon);
    if (!url) {
      showToast("Аудиофайл для этой проповеди скоро будет подключён.");
      return;
    }

    const isSame = state.currentSermonId === sermon.id;
    if (isSame && state.isPlaying) {
      pausePlayback();
      return;
    }

    if (!isSame) {
      if (!audioEl.paused) audioEl.pause();
      state.currentSermonId = sermon.id;
      state.duration = sermon.durationSec;
      const saved = getSavedPos(sermon.id);
      const startPos = saved > 5 && saved < sermon.durationSec - 15 ? saved : 0;
      state.currentTime = startPos;
      pendingSeekSec = startPos > 0 ? startPos : null;

      audioEl.src = url;
      audioEl.playbackRate = state.playbackRate;
      state.isBuffering = true;
    }

    state.isPlaying = true;
    renderPlayer();
    refreshPlayingStates();

    const p = audioEl.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => {
        state.isPlaying = false;
        state.isBuffering = false;
        renderPlayer();
        refreshPlayingStates();
        showToast("Не удалось запустить воспроизведение. Попробуйте ещё раз или скачайте MP3.");
      });
    }
  }

  function pausePlayback() {
    state.isPlaying = false;
    state.isBuffering = false;
    if (!audioEl.paused) audioEl.pause();
    if (state.currentSermonId) savePos(state.currentSermonId, state.currentTime);
    renderPlayer();
    refreshPlayingStates();
  }

  function seekTo(sec) {
    const clamped = Math.max(0, Math.min(state.duration || 0, sec));
    state.currentTime = clamped;
    if (audioEl.readyState >= 1) {
      audioEl.currentTime = clamped;
    } else {
      pendingSeekSec = clamped;
    }
    if (state.currentSermonId) savePos(state.currentSermonId, clamped);
    updatePlayerTimeUI();
  }

  function cycleSpeed() {
    const speeds = [1, 1.2, 0.8];
    const idx = speeds.indexOf(state.playbackRate);
    state.playbackRate = speeds[(idx + 1) % speeds.length];
    audioEl.playbackRate = state.playbackRate;
    renderPlayer();
  }

  audioEl.addEventListener("loadedmetadata", () => {
    if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
      state.duration = audioEl.duration;
    }
    if (pendingSeekSec !== null && pendingSeekSec < state.duration - 5) {
      audioEl.currentTime = pendingSeekSec;
      pendingSeekSec = null;
    }
    audioEl.playbackRate = state.playbackRate;
    updatePlayerTimeUI();
  });

  audioEl.addEventListener("playing", () => {
    state.isBuffering = false;
    state.isPlaying = true;
    renderPlayer();
    refreshPlayingStates();
  });

  audioEl.addEventListener("waiting", () => {
    state.isBuffering = true;
    renderPlayer();
  });

  audioEl.addEventListener("timeupdate", () => {
    if (!state.currentSermonId || state.isSeeking) return;
    state.currentTime = audioEl.currentTime;
    if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
      state.duration = audioEl.duration;
    }
    savePos(state.currentSermonId, state.currentTime);
    updatePlayerTimeUI();
  });

  audioEl.addEventListener("ended", () => {
    if (state.currentSermonId) savePos(state.currentSermonId, 0);
    pausePlayback();
  });

  audioEl.addEventListener("error", () => {
    state.isPlaying = false;
    state.isBuffering = false;
    renderPlayer();
    refreshPlayingStates();
    showToast("Ошибка загрузки аудио. Проверьте интернет или нажмите «Скачать MP3».");
  });

  // --- Toast ---
  let toastTimer = null;
  function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3600);
  }

  function makeDownloadLink(sermon, className, compact) {
    const url = sermonAudioUrl(sermon);
    const label = compact ? "" : ("Скачать MP3" + (sermon.sizeMb ? " · " + sermon.sizeMb + " МБ" : ""));
    return el("a", {
      href: url || "#download",
      className: className,
      target: "_blank",
      rel: "noopener",
      "aria-label": "Скачать MP3: " + sermon.title
    }, [
      icon("download", compact ? 15 : 14),
      label ? el("span", { text: label }) : null
    ]);
  }

  function sermonShareUrl(sermon) {
    return window.location.href.split("#")[0] + "#sermon/" + sermon.id;
  }

  function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopy(text));
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (_) {
      return false;
    }
  }

  function triggerShare(sermon, shareMount, shareBtnLabel) {
    renderInlineShareBox(sermon, shareMount, shareBtnLabel);
  }

  function renderInlineShareBox(sermon, shareMount, shareBtnLabel) {
    if (!shareMount) return;
    const url = sermonShareUrl(sermon);
    const title = sermon.title + " (" + sermon.scripture + ")";
    const fullText = title + " — Квинтэссенция Слова\n" + url;

    const tgHref = "https://t.me/share/url?url=" + encodeURIComponent(url) + "&text=" + encodeURIComponent(title);
    const waHref = "https://wa.me/?text=" + encodeURIComponent(fullText);
    const viberHref = "viber://forward?text=" + encodeURIComponent(fullText);
    const fbHref = "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(url);
    const mailHref = "mailto:?subject=" + encodeURIComponent(title + " — Квинтэссенция Слова") + "&body=" + encodeURIComponent(fullText);

    shareMount.hidden = false;
    clearNode(shareMount);

    const statusEl = el("div", { className: "share-status", text: "Копирую ссылку…" });
    const urlInput = el("input", {
      type: "text",
      className: "share-url-input",
      value: url,
      readonly: "readonly",
      "aria-label": "Прямая ссылка на проповедь"
    });
    urlInput.addEventListener("focus", () => urlInput.select());

    const copyBtn = el("button", {
      type: "button",
      className: "btn btn-secondary btn-sm",
      text: "Скопировать ссылку",
      onClick: () => {
        copyTextToClipboard(url).then((ok) => {
          statusEl.textContent = ok
            ? "✓ Ссылка скопирована в буфер обмена"
            : "Выделите и скопируйте ссылку ниже";
        });
      }
    });

    const imoBtn = el("button", {
      type: "button",
      className: "share-app-btn",
      text: "IMO",
      onClick: () => {
        if (navigator.share) {
          navigator.share({ title: title, text: title + " — Квинтэссенция Слова", url: url }).catch(() => {});
          return;
        }
        copyTextToClipboard(fullText).then(() => {
          statusEl.textContent = "✓ Название и ссылка скопированы — откройте IMO и вставьте в чат";
        });
      }
    });

    const appsRow = el("div", { className: "share-apps" }, [
      el("a", { href: tgHref, target: "_blank", rel: "noopener", className: "share-app-btn", text: "Telegram" }),
      el("a", { href: waHref, target: "_blank", rel: "noopener", className: "share-app-btn", text: "WhatsApp" }),
      el("a", { href: viberHref, className: "share-app-btn", text: "Viber" }),
      el("a", { href: fbHref, target: "_blank", rel: "noopener", className: "share-app-btn", text: "Facebook" }),
      imoBtn,
      el("a", { href: mailHref, className: "share-app-btn", text: "Почта" })
    ]);

    if (navigator.share) {
      appsRow.appendChild(el("button", {
        type: "button",
        className: "share-app-btn",
        text: "Другое приложение…",
        onClick: () => {
          navigator.share({ title: title, text: title + " — Квинтэссенция Слова", url: url }).catch(() => {});
        }
      }));
    }

    shareMount.appendChild(statusEl);
    shareMount.appendChild(appsRow);
    shareMount.appendChild(el("div", { className: "share-url-row" }, [urlInput, copyBtn]));

    copyTextToClipboard(url).then((ok) => {
      if (ok) {
        statusEl.textContent = "✓ Ссылка скопирована — выберите мессенджер или просто вставьте";
        if (shareBtnLabel) shareBtnLabel.textContent = "Поделиться ✓";
      } else {
        statusEl.textContent = "Выберите мессенджер или скопируйте ссылку ниже:";
      }
    });
  }

  // --- Navigation ---
  function setNavActive(target) {
    document.querySelectorAll("[data-nav]").forEach((b) => {
      if (b.getAttribute("data-nav") === target) {
        b.setAttribute("aria-current", "page");
      } else {
        b.removeAttribute("aria-current");
      }
    });
  }

  function openHome(scrollTargetId) {
    state.view = "home";
    state.activeSeriesId = null;
    renderMain();
    setNavActive(scrollTargetId || "home");
    if (scrollTargetId) {
      const sec = document.getElementById(scrollTargetId);
      if (sec) sec.scrollIntoView({ behavior: "smooth" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function openAllSeries() {
    state.view = "series-all";
    state.activeSeriesId = null;
    renderMain();
    setNavActive("series-all");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openBooksIndex() {
    state.view = "books";
    state.activeSeriesId = null;
    renderMain();
    setNavActive("books");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openSeries(seriesId) {
    state.view = "series";
    state.activeSeriesId = seriesId;
    renderMain();
    setNavActive("series-all");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openLibraryFiltered(patch) {
    state.searchQuery = "";
    state.filterYear = "all";
    state.filterBook = "all";
    state.filterSeries = "all";
    state.filterTopic = "all";
    Object.assign(state, patch);
    state.currentPage = 1;
    openHome("library-section");
  }

  function makeCompanionLink(sermon, className) {
    if (!sermon || !sermon.companionUrl) return null;
    return el("a", {
      href: sermon.companionUrl,
      target: "_blank",
      rel: "noopener",
      className: (className || "btn btn-secondary") + " sermon-companion-btn"
    }, [el("span", { text: sermon.companionLabel || "Материалы к проповеди" })]);
  }

  // --- Hero Section ---
  function buildHeroSection() {
    const latest = DATA.sermons[0];
    const isPlayingLatest = state.currentSermonId === latest.id && state.isPlaying;

    const playBtn = el("button", {
      type: "button",
      className: "btn btn-gold",
      "data-play-btn": latest.id,
      onClick: () => playSermon(latest.id)
    }, [
      icon(isPlayingLatest ? "pause" : "play", 16),
      el("span", { text: isPlayingLatest ? "Пауза" : "Слушать · " + latest.durationDisplay })
    ]);

    const dlBtn = makeDownloadLink(latest, "btn btn-ghost-dark", false);

    const detailBtn = el("button", {
      type: "button",
      className: "btn btn-ghost-dark",
      onClick: () => openSermonDialog(latest.id)
    }, [el("span", { text: "Подробнее" })]);

    const companionBtn = makeCompanionLink(latest, "btn btn-ghost-dark");

    return el("section", { className: "section hero-section", id: "home-hero", "aria-label": "Свежая проповедь" }, [
      el("div", { className: "container" }, [
        el("article", { className: "hero-card" }, [
          el("div", { className: "hero-media" }, [
            el("img", {
              src: coverUrl(latest.coverKey),
              alt: "Обложка проповеди «" + latest.title + "»"
            }),
            el("div", { className: "hero-scrim", "aria-hidden": "true" })
          ]),
          el("div", { className: "hero-content" }, [
            el("div", { className: "hero-kicker" }, [
              el("span", { className: "hero-kicker-dot", "aria-hidden": "true" }),
              el("span", { text: "Свежая проповедь" })
            ]),
            el("h1", { className: "hero-title", text: latest.title }),
            el("p", { className: "hero-scripture" }, [
              el("span", { text: latest.scripture }),
              el("span", { className: "hero-date", text: "· " + latest.dateDisplay })
            ]),
            el("p", { className: "hero-summary", text: latest.summary }),
            el("div", { className: "hero-actions" }, [playBtn, dlBtn, companionBtn, detailBtn])
          ])
        ])
      ])
    ]);
  }

  // --- Quick Browse Orientation Strip ---
  function buildBrowseStrip() {
    const years = Array.from(new Set(DATA.sermons.map(sermonYear))).sort();
    const yearSpan = years.length > 1 ? years[0] + "–" + years[years.length - 1] : (years[0] || "2026");
    const uniqueBooksCount = new Set(DATA.sermons.map((s) => s.book)).size;

    return el("section", { className: "browse-strip", "aria-label": "Навигация по библиотеке" }, [
      el("div", { className: "container" }, [
        el("div", { className: "browse-grid" }, [
          el("button", {
            type: "button",
            className: "browse-tile",
            onClick: openAllSeries
          }, [
            el("span", { className: "browse-tile-kicker", text: "По циклам" }),
            el("span", { className: "browse-tile-title", text: "Все серии (" + DATA.series.length + ")" }),
            el("span", { className: "browse-tile-sub", text: "Последовательное изучение книг и тем →" })
          ]),
          el("button", {
            type: "button",
            className: "browse-tile",
            onClick: openBooksIndex
          }, [
            el("span", { className: "browse-tile-kicker", text: "По Писанию" }),
            el("span", { className: "browse-tile-title", text: "Книги Библии (" + uniqueBooksCount + ")" }),
            el("span", { className: "browse-tile-sub", text: "Ветхий и Новый Завет по порядку →" })
          ]),
          el("button", {
            type: "button",
            className: "browse-tile",
            onClick: () => openHome("library-section")
          }, [
            el("span", { className: "browse-tile-kicker", text: "Архив " + yearSpan }),
            el("span", { className: "browse-tile-title", text: pluralizeRecords(DATA.sermons.length) }),
            el("span", { className: "browse-tile-sub", text: "Поиск, фильтры по годам и темам ↓" })
          ])
        ])
      ])
    ]);
  }

  function buildSeriesCard(s) {
    const count = DATA.sermons.filter((item) => item.seriesId === s.id).length;
    return el("button", {
      type: "button",
      className: "series-card",
      onClick: () => openSeries(s.id)
    }, [
      el("div", { className: "series-media" }, [
        el("img", {
          src: coverUrl(s.coverKey),
          alt: "Обложка серии «" + s.title + "»",
          loading: "lazy"
        }),
        el("div", { className: "series-scrim", "aria-hidden": "true" }),
        el("div", { className: "series-overlay" }, [
          el("span", { className: "series-badge", text: s.badge }),
          el("h3", { className: "series-title", text: s.title })
        ])
      ]),
      el("div", { className: "series-body" }, [
        el("p", { className: "series-sub", text: s.description }),
        el("span", { className: "series-count", text: pluralizeRecords(count) + " →" })
      ])
    ]);
  }

  // --- Series Grid (Home shows 3 featured series so mobile stays concise; full page shows all) ---
  function buildSeriesSection(showAll) {
    const list = showAll ? DATA.series : DATA.series.slice(0, 3);
    const grid = el("div", { className: "series-grid" });
    for (const s of list) {
      grid.appendChild(buildSeriesCard(s));
    }

    const headRight = showAll
      ? el("p", { className: "section-meta", text: pluralizeSeries(DATA.series.length) + " · " + pluralizeRecords(DATA.sermons.length) })
      : el("div", { className: "section-head-actions" }, [
          el("button", {
            type: "button",
            className: "section-link-btn",
            text: "Смотреть все серии (" + DATA.series.length + ") →",
            onClick: openAllSeries
          })
        ]);

    return el("section", { className: "section" + (showAll ? " hero-section" : ""), id: "series-section" }, [
      el("div", { className: "container" }, [
        showAll ? el("div", { className: "back-bar" }, [
          el("button", {
            type: "button",
            className: "btn btn-secondary btn-sm",
            onClick: () => openHome()
          }, [
            icon("back", 15),
            el("span", { text: "На главную" })
          ])
        ]) : null,
        el("div", { className: "section-head" }, [
          el(showAll ? "h1" : "h2", { className: "section-title", text: showAll ? "Все серии и подборки" : "Избранные серии" }),
          headRight
        ]),
        grid
      ])
    ]);
  }

  // --- Canonical Bible Books Index View ---
  function buildBooksIndexView() {
    const counts = new Map();
    for (const s of DATA.sermons) {
      counts.set(s.book, (counts.get(s.book) || 0) + 1);
    }

    const used = new Set();
    const otList = OT_BOOKS.filter((b) => counts.has(b));
    otList.forEach((b) => used.add(b));
    const ntList = NT_BOOKS.filter((b) => counts.has(b));
    ntList.forEach((b) => used.add(b));
    const otherList = Array.from(counts.keys()).filter((b) => !used.has(b)).sort((a, b) => a.localeCompare(b, "ru"));

    const buildGroup = (title, books) => {
      if (books.length === 0) return null;
      const grid = el("div", { className: "books-grid" });
      for (const b of books) {
        const c = counts.get(b);
        grid.appendChild(el("button", {
          type: "button",
          className: "book-tile",
          onClick: () => openLibraryFiltered({ filterBook: b })
        }, [
          el("span", { className: "book-tile-name", text: b }),
          el("span", { className: "book-tile-count", text: String(c) })
        ]));
      }
      return el("div", { className: "testament-block" }, [
        el("h2", { className: "testament-title", text: title }),
        grid
      ]);
    };

    return el("section", { className: "section hero-section", id: "books-section" }, [
      el("div", { className: "container" }, [
        el("div", { className: "back-bar" }, [
          el("button", {
            type: "button",
            className: "btn btn-secondary btn-sm",
            onClick: () => openHome()
          }, [
            icon("back", 15),
            el("span", { text: "На главную" })
          ])
        ]),
        el("div", { className: "section-head" }, [
          el("h1", { className: "section-title", text: "Проповеди по книгам Библии" }),
          el("p", { className: "section-meta", text: "Выберите книгу — откроются все записи по ней" })
        ]),
        buildGroup("Ветхий Завет", otList),
        buildGroup("Новый Завет", ntList),
        buildGroup("Тематические и обзорные", otherList)
      ])
    ]);
  }

  // --- Sermon Card with Individual 16:9 Studio Thumbnail ---
  function buildSermonCard(sermon) {
    const series = getSeriesById(sermon.seriesId);
    const isPlaying = state.currentSermonId === sermon.id && state.isPlaying;
    const isCurrent = state.currentSermonId === sermon.id;
    const savedPos = getSavedPos(sermon.id);

    const thumbBtn = el("button", {
      type: "button",
      className: "sermon-thumb-btn",
      "aria-label": (isPlaying ? "Пауза: " : "Слушать: ") + sermon.title,
      onClick: () => playSermon(sermon.id)
    }, [
      el("img", {
        src: coverUrl(sermon.coverKey),
        alt: "Обложка проповеди «" + sermon.title + "»",
        loading: "lazy"
      }),
      el("span", { className: "sermon-thumb-scrim" }, [
        el("span", { className: "play-circle", "data-card-play": sermon.id }, [
          icon(isPlaying ? "pause" : "play", 18)
        ])
      ]),
      el("span", { className: "sermon-thumb-dur", text: sermon.durationDisplay })
    ]);

    const topicsRow = el("div", { className: "sermon-topics" });
    for (const t of sermon.topics) {
      topicsRow.appendChild(el("button", {
        type: "button",
        className: "topic-tag-btn",
        text: "#" + t,
        onClick: () => openLibraryFiltered({ filterTopic: t })
      }));
    }
    if (savedPos > 15 && savedPos < sermon.durationSec - 15) {
      topicsRow.appendChild(el("span", {
        className: "resume-badge",
        text: "Продолжить с " + formatTime(savedPos)
      }));
    }

    return el("article", {
      className: "sermon-card" + (isCurrent ? " is-playing" : ""),
      "data-sermon-card": sermon.id
    }, [
      thumbBtn,
      el("div", { className: "sermon-body" }, [
        el("div", { className: "sermon-meta" }, [
          el("span", { className: "sermon-scripture", text: sermon.scripture }),
          el("span", { text: sermon.dateDisplay }),
          series ? el("button", {
            type: "button",
            className: "sermon-series-btn",
            text: series.title,
            onClick: () => openSeries(series.id)
          }) : null
        ]),
        el("button", {
          type: "button",
          className: "sermon-title-btn",
          text: sermon.title,
          onClick: () => openSermonDialog(sermon.id)
        }),
        el("p", { className: "sermon-summary", text: sermon.summary }),
        topicsRow
      ]),
      el("div", { className: "sermon-actions-col" }, [
        el("span", { className: "duration-label" }, [
          icon("clock", 14),
          el("span", { text: sermon.durationDisplay + (sermon.sizeMb ? " · " + sermon.sizeMb + " МБ" : "") })
        ]),
        makeDownloadLink(sermon, "btn btn-secondary btn-sm", false),
        makeCompanionLink(sermon, "btn btn-secondary btn-sm")
      ])
    ]);
  }

  // --- Filtered Library Section ---
  function getFilteredSermons() {
    const q = state.searchQuery.trim().toLowerCase();
    const list = DATA.sermons.filter((s) => {
      if (state.filterYear !== "all" && sermonYear(s) !== state.filterYear) return false;
      if (state.filterBook !== "all" && s.book !== state.filterBook) return false;
      if (state.filterSeries !== "all" && s.seriesId !== state.filterSeries) return false;
      if (state.filterTopic !== "all" && !s.topics.includes(state.filterTopic)) return false;
      if (q) {
        const hay = [s.title, s.scripture, s.book, sermonYear(s), s.summary, s.topics.join(" ")].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (state.sortOrder === "oldest") {
      return list.slice().sort((a, b) => a.dateIso.localeCompare(b.dateIso));
    }
    return list;
  }

  function getPageNumbers(current, total) {
    if (total <= 7) {
      const out = [];
      for (let i = 1; i <= total; i++) out.push(i);
      return out;
    }
    const pages = new Set([1, total, current - 1, current, current + 1]);
    if (current <= 3) { pages.add(2); pages.add(3); pages.add(4); }
    if (current >= total - 2) { pages.add(total - 1); pages.add(total - 2); pages.add(total - 3); }
    const sorted = Array.from(pages).filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < sorted.length; i++) {
      if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push("...");
      out.push(sorted[i]);
    }
    return out;
  }

  function goToLibraryPage(page) {
    state.currentPage = page;
    renderSermonListOnly();
    const sec = document.getElementById("library-section");
    if (sec) sec.scrollIntoView({ behavior: "smooth" });
  }

  function renderSermonListOnly() {
    const listWrap = document.getElementById("library-list");
    const countEl = document.getElementById("library-count");
    const pagWrap = document.getElementById("library-pagination");
    if (!listWrap) return;
    clearNode(listWrap);
    if (pagWrap) clearNode(pagWrap);

    const items = getFilteredSermons();
    if (items.length === 0) {
      if (countEl) countEl.textContent = "Показано: 0 проповедей";
      if (pagWrap) pagWrap.hidden = true;
      listWrap.appendChild(el("div", { className: "empty-state" }, [
        el("p", { text: "По этому запросу пока ничего не нашлось." }),
        el("button", {
          type: "button",
          className: "btn btn-secondary btn-sm",
          text: "Сбросить фильтры",
          onClick: () => {
            state.searchQuery = "";
            state.filterYear = "all";
            state.filterBook = "all";
            state.filterSeries = "all";
            state.filterTopic = "all";
            state.currentPage = 1;
            renderMain();
          }
        })
      ]));
      return;
    }

    const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
    if (state.currentPage > totalPages) state.currentPage = totalPages;
    if (state.currentPage < 1) state.currentPage = 1;

    const startIdx = (state.currentPage - 1) * PAGE_SIZE;
    const endIdx = Math.min(startIdx + PAGE_SIZE, items.length);
    const pageItems = items.slice(startIdx, endIdx);

    if (countEl) {
      const genitiveWord = (items.length % 10 === 1 && items.length % 100 !== 11) ? "проповеди" : "проповедей";
      countEl.textContent = totalPages > 1
        ? "Показано " + (startIdx + 1) + "–" + endIdx + " из " + items.length + " " + genitiveWord
        : "Показано: " + pluralizeRecords(items.length);
    }

    for (const sermon of pageItems) {
      listWrap.appendChild(buildSermonCard(sermon));
    }

    if (pagWrap) {
      if (totalPages <= 1) {
        pagWrap.hidden = true;
      } else {
        pagWrap.hidden = false;
        const nav = el("nav", { className: "pagination-nav", "aria-label": "Страницы проповедей" });

        nav.appendChild(el("button", {
          type: "button",
          className: "page-btn page-btn-nav",
          text: "← Назад",
          disabled: state.currentPage <= 1 ? "disabled" : false,
          "aria-label": "Предыдущая страница",
          onClick: () => { if (state.currentPage > 1) goToLibraryPage(state.currentPage - 1); }
        }));

        for (const p of getPageNumbers(state.currentPage, totalPages)) {
          if (p === "...") {
            nav.appendChild(el("span", { className: "page-ellipsis", text: "…", "aria-hidden": "true" }));
          } else {
            const isActive = p === state.currentPage;
            nav.appendChild(el("button", {
              type: "button",
              className: "page-btn",
              text: String(p),
              "aria-label": "Страница " + p,
              "aria-current": isActive ? "page" : false,
              onClick: () => { if (!isActive) goToLibraryPage(p); }
            }));
          }
        }

        nav.appendChild(el("button", {
          type: "button",
          className: "page-btn page-btn-nav",
          text: "Вперёд →",
          disabled: state.currentPage >= totalPages ? "disabled" : false,
          "aria-label": "Следующая страница",
          onClick: () => { if (state.currentPage < totalPages) goToLibraryPage(state.currentPage + 1); }
        }));

        pagWrap.appendChild(nav);
        pagWrap.appendChild(el("div", {
          className: "pagination-info",
          text: "Страница " + state.currentPage + " из " + totalPages + " · по " + PAGE_SIZE + " проповедей"
        }));
      }
    }
  }

  function buildLibrarySection() {
    const yearCounts = new Map();
    const bookCounts = new Map();
    const seriesCounts = new Map();
    const topicCounts = new Map();

    for (const s of DATA.sermons) {
      const yr = sermonYear(s);
      yearCounts.set(yr, (yearCounts.get(yr) || 0) + 1);
      bookCounts.set(s.book, (bookCounts.get(s.book) || 0) + 1);
      seriesCounts.set(s.seriesId, (seriesCounts.get(s.seriesId) || 0) + 1);
      for (const t of s.topics) {
        topicCounts.set(t, (topicCounts.get(t) || 0) + 1);
      }
    }

    const years = Array.from(yearCounts.keys()).sort((a, b) => b.localeCompare(a));
    const canonicalOrder = OT_BOOKS.concat(NT_BOOKS);
    const books = Array.from(bookCounts.keys()).sort((a, b) => {
      const ia = canonicalOrder.indexOf(a);
      const ib = canonicalOrder.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, "ru");
    });
    const topics = Array.from(topicCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru"))
      .map((entry) => entry[0]);

    const searchInput = el("input", {
      type: "search",
      className: "search-input",
      placeholder: "Поиск по названию, теме или отрывку Писания (например, «крест», «Еф. 5», «Евр. 11»)",
      "aria-label": "Поиск по проповедям",
      value: state.searchQuery
    });

    const clearBtn = el("button", {
      type: "button",
      className: "search-clear",
      "aria-label": "Очистить поиск",
      hidden: !state.searchQuery,
      onClick: () => {
        state.searchQuery = "";
        state.currentPage = 1;
        searchInput.value = "";
        clearBtn.hidden = true;
        renderSermonListOnly();
        searchInput.focus();
      }
    }, [icon("close", 16)]);

    searchInput.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      state.currentPage = 1;
      clearBtn.hidden = !state.searchQuery;
      renderSermonListOnly();
    });

    const makeYearRow = () => {
      const pills = el("div", { className: "pill-list" });
      const opts = [{ value: "all", label: "Все годы (" + DATA.sermons.length + ")" }]
        .concat(years.map((y) => ({ value: y, label: y + " (" + yearCounts.get(y) + ")" })));
      for (const opt of opts) {
        pills.appendChild(el("button", {
          type: "button",
          className: "pill",
          "aria-pressed": opt.value === state.filterYear ? "true" : "false",
          text: opt.label,
          onClick: () => {
            state.filterYear = opt.value;
            state.currentPage = 1;
            renderMain();
          }
        }));
      }
      return el("div", { className: "filter-row" }, [
        el("span", { className: "filter-label", text: "Год" }),
        pills
      ]);
    };

    const makeSelectField = (id, label, options, currentVal, onChange) => {
      const sel = el("select", {
        id: id,
        className: "filter-select",
        "aria-label": label
      });
      for (const opt of options) {
        const o = el("option", { value: opt.value, text: opt.label });
        if (opt.value === currentVal) o.selected = true;
        sel.appendChild(o);
      }
      sel.addEventListener("change", (e) => {
        onChange(e.target.value);
        state.currentPage = 1;
        renderMain();
      });
      return el("div", { className: "select-field" }, [
        el("label", { className: "select-label", for: id, text: label }),
        sel
      ]);
    };

    const bookOpts = [{ value: "all", label: "Все книги" }]
      .concat(books.map((b) => ({ value: b, label: b + " (" + bookCounts.get(b) + ")" })));
    const seriesOpts = [{ value: "all", label: "Все серии" }]
      .concat(DATA.series.map((s) => ({ value: s.id, label: s.title + " (" + (seriesCounts.get(s.id) || 0) + ")" })));
    const topicOpts = [{ value: "all", label: "Все темы" }]
      .concat(topics.map((t) => ({ value: t, label: "#" + t + " (" + topicCounts.get(t) + ")" })));
    const sortOpts = [
      { value: "newest", label: "Сначала новые" },
      { value: "oldest", label: "Сначала ранние" }
    ];

    const selectGrid = el("div", { className: "select-grid" }, [
      makeSelectField("flt-book", "Книга Библии", bookOpts, state.filterBook, (v) => { state.filterBook = v; }),
      makeSelectField("flt-series", "Серия", seriesOpts, state.filterSeries, (v) => { state.filterSeries = v; }),
      makeSelectField("flt-topic", "Тема", topicOpts, state.filterTopic, (v) => { state.filterTopic = v; }),
      makeSelectField("flt-sort", "Порядок", sortOpts, state.sortOrder, (v) => { state.sortOrder = v; })
    ]);

    const activeChips = [];
    if (state.filterYear !== "all") {
      activeChips.push({ label: "Год: " + state.filterYear, clear: () => { state.filterYear = "all"; } });
    }
    if (state.filterBook !== "all") {
      activeChips.push({ label: "Книга: " + state.filterBook, clear: () => { state.filterBook = "all"; } });
    }
    if (state.filterSeries !== "all") {
      const s = getSeriesById(state.filterSeries);
      activeChips.push({ label: "Серия: " + (s ? s.title : state.filterSeries), clear: () => { state.filterSeries = "all"; } });
    }
    if (state.filterTopic !== "all") {
      activeChips.push({ label: "Тема: #" + state.filterTopic, clear: () => { state.filterTopic = "all"; } });
    }

    let activeBar = null;
    if (activeChips.length > 0) {
      const chipNodes = activeChips.map((c) => el("button", {
        type: "button",
        className: "active-chip",
        text: c.label + " ×",
        onClick: () => {
          c.clear();
          state.currentPage = 1;
          renderMain();
        }
      }));
      chipNodes.push(el("button", {
        type: "button",
        className: "reset-filters-link",
        text: "Сбросить всё",
        onClick: () => {
          state.searchQuery = "";
          state.filterYear = "all";
          state.filterBook = "all";
          state.filterSeries = "all";
          state.filterTopic = "all";
          state.currentPage = 1;
          renderMain();
        }
      }));
      activeBar = el("div", { className: "active-filters-bar" }, chipNodes);
    }

    const filterGroups = [];
    if (years.length > 1) filterGroups.push(makeYearRow());
    filterGroups.push(selectGrid);
    if (activeBar) filterGroups.push(activeBar);

    const filterPanel = el("div", { className: "filter-panel" }, [
      el("div", { className: "search-row" }, [
        el("span", { className: "search-icon" }, [icon("search", 18)]),
        searchInput,
        clearBtn
      ]),
      el("div", { className: "filter-groups" }, filterGroups)
    ]);

    const listWrap = el("div", { className: "sermon-list", id: "library-list" });
    const pagWrap = el("div", { className: "pagination-bar", id: "library-pagination", hidden: true });
    const libHeading = years.length > 1 ? "Все проповеди" : "Все проповеди " + years[0] + " года";

    const section = el("section", { className: "section", id: "library-section" }, [
      el("div", { className: "container" }, [
        el("div", { className: "section-head" }, [
          el("h2", { className: "section-title", text: libHeading }),
          el("p", { className: "section-meta", id: "library-count", text: "" })
        ]),
        filterPanel,
        listWrap,
        pagWrap
      ])
    ]);

    setTimeout(renderSermonListOnly, 0);
    return section;
  }

  // --- Series Detail View ---
  function buildSeriesDetailView() {
    const series = getSeriesById(state.activeSeriesId);
    if (!series) {
      openHome();
      return el("div");
    }

    const items = DATA.sermons
      .filter((s) => s.seriesId === series.id)
      .slice()
      .sort((a, b) => a.dateIso.localeCompare(b.dateIso));

    const listWrap = el("div", { className: "sermon-list" });
    for (const sermon of items) {
      listWrap.appendChild(buildSermonCard(sermon));
    }

    return el("section", { className: "section hero-section" }, [
      el("div", { className: "container" }, [
        el("div", { className: "back-bar" }, [
          el("button", {
            type: "button",
            className: "btn btn-secondary btn-sm",
            onClick: () => openHome()
          }, [
            icon("back", 15),
            el("span", { text: "Ко всем сериям и проповедям" })
          ])
        ]),
        el("article", { className: "series-detail-hero" }, [
          el("div", { className: "hero-media" }, [
            el("img", {
              src: coverUrl(series.coverKey),
              alt: "Обложка серии «" + series.title + "»"
            }),
            el("div", { className: "hero-scrim", "aria-hidden": "true" })
          ]),
          el("div", { className: "hero-content" }, [
            el("div", { className: "hero-kicker" }, [
              el("span", { className: "hero-kicker-dot", "aria-hidden": "true" }),
              el("span", { text: series.badge })
            ]),
            el("h1", { className: "hero-title", text: series.title }),
            el("p", { className: "hero-summary", text: series.description }),
            el("div", { className: "hero-actions" }, [
              el("button", {
                type: "button",
                className: "btn btn-gold",
                onClick: () => { if (items[0]) playSermon(items[0].id); }
              }, [
                icon("play", 16),
                el("span", { text: "Начать с первой проповеди" })
              ])
            ])
          ])
        ]),
        el("div", { className: "section-head" }, [
          el("h2", { className: "section-title", text: "Проповеди серии (по порядку)" }),
          el("p", { className: "section-meta", text: pluralizeRecords(items.length) })
        ]),
        listWrap
      ])
    ]);
  }

  // --- Sermon Detail Modal (<dialog>) ---
  function openSermonDialog(sermonId) {
    const sermon = getSermonById(sermonId);
    const dialog = document.getElementById("sermon-dialog");
    if (!sermon || !dialog) return;

    const series = getSeriesById(sermon.seriesId);
    const isPlaying = state.currentSermonId === sermon.id && state.isPlaying;
    const shareMount = el("div", { className: "share-box", hidden: true });
    const shareBtnLabel = el("span", { text: "Поделиться" });

    clearNode(dialog);
    const content = el("div", { className: "dialog-scroll" }, [
      el("div", { className: "dialog-cover" }, [
        el("img", {
          src: coverUrl(sermon.coverKey),
          alt: "Обложка проповеди «" + sermon.title + "»"
        }),
        el("button", {
          type: "button",
          className: "dialog-close",
          "aria-label": "Закрыть окно",
          onClick: () => dialog.close()
        }, [icon("close", 18)])
      ]),
      el("div", { className: "dialog-body" }, [
        el("div", { className: "dialog-meta" }, [
          el("span", { className: "sermon-scripture", text: sermon.scripture }),
          el("span", { text: sermon.dateDisplay }),
          el("span", { text: sermon.durationDisplay + (sermon.sizeMb ? " · " + sermon.sizeMb + " МБ" : "") }),
          series ? el("span", { className: "sermon-series-tag", text: series.title }) : null
        ]),
        el("h2", { className: "dialog-title", text: sermon.title }),
        el("p", { className: "dialog-summary", text: sermon.summary }),
        el("div", { className: "sermon-topics", style: "margin-bottom: 18px;" },
          sermon.topics.map((t) => el("span", { className: "topic-tag", text: "#" + t }))
        ),
        el("div", { className: "dialog-actions" }, [
          el("button", {
            type: "button",
            className: "btn btn-primary",
            onClick: () => {
              playSermon(sermon.id);
              openSermonDialog(sermon.id);
            }
          }, [
            icon(isPlaying ? "pause" : "play", 16),
            el("span", { text: isPlaying ? "Пауза" : "Слушать проповедь" })
          ]),
          makeDownloadLink(sermon, "btn btn-secondary", false),
          makeCompanionLink(sermon, "btn btn-secondary"),
          el("button", {
            type: "button",
            className: "btn btn-secondary",
            onClick: () => triggerShare(sermon, shareMount, shareBtnLabel)
          }, [
            icon("share", 16),
            shareBtnLabel
          ])
        ]),
        shareMount,
        el("div", { className: "dialog-feedback-row" }, [
          el("button", {
            type: "button",
            className: "sermon-feedback-link",
            text: "Оставить отзыв о проповеди",
            onClick: () => openFeedbackDialog(sermon)
          })
        ])
      ])
    ]);

    dialog.appendChild(content);
    if (!dialog.open) dialog.showModal();
  }

  // --- Private Feedback Modal (<dialog>, per-sermon or general site feedback) ---
  function openFeedbackDialog(sermon) {
    const dialog = document.getElementById("feedback-dialog");
    if (!dialog) return;

    const isSermonFeedback = Boolean(sermon && sermon.id);
    clearNode(dialog);

    const body = el("div", { className: "feedback-body" });
    const nameInput = el("input", {
      type: "text",
      className: "field-input",
      placeholder: "Как к вам обратиться (необязательно)",
      maxlength: "80",
      autocomplete: "name"
    });
    const msgInput = el("textarea", {
      className: "field-textarea",
      placeholder: isSermonFeedback
        ? "Напишите ваш отзыв, вопрос или размышление по этой проповеди…"
        : "Напишите ваш отзыв, вопрос или пожелание по сайту…",
      required: "required",
      maxlength: "3000"
    });
    const gotchaInput = el("input", {
      type: "text",
      tabindex: "-1",
      autocomplete: "off",
      hidden: true
    });
    const errorEl = el("p", { className: "feedback-error", hidden: true });
    const submitBtn = el("button", {
      type: "submit",
      className: "btn btn-primary",
      text: "Отправить"
    });

    const sermonLabel = isSermonFeedback
      ? sermon.title + " (" + sermon.scripture + " · " + sermon.dateDisplay + ")"
      : "Общий отзыв о сайте";

    const noteText = isSermonFeedback
      ? "Проповедь: «" + sermon.title + "» (" + sermon.scripture + "). Сообщение уйдёт напрямую пастору на почту и нигде на сайте не сохраняется — после отправки его не увидит никто, включая отправителя."
      : "Сообщение уйдёт напрямую пастору на почту и нигде на сайте не сохраняется — после отправки его не увидит никто, включая отправителя.";

    const form = el("form", { className: "feedback-form" }, [
      el("p", { className: "feedback-note", text: noteText }),
      el("div", { className: "field-group" }, [
        el("label", { className: "field-label", text: "Имя (необязательно)" }),
        nameInput
      ]),
      el("div", { className: "field-group" }, [
        el("label", { className: "field-label", text: "Отзыв" }),
        msgInput
      ]),
      gotchaInput,
      errorEl,
      el("div", { className: "dialog-actions", style: "padding-top: 8px; border-top: none;" }, [
        submitBtn,
        el("button", {
          type: "button",
          className: "btn btn-secondary",
          text: "Отмена",
          onClick: () => dialog.close()
        })
      ])
    ]);

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (gotchaInput.value) {
        dialog.close();
        return;
      }

      const message = msgInput.value.trim();
      const senderName = nameInput.value.trim();
      if (!message) {
        errorEl.textContent = "Пожалуйста, напишите текст сообщения.";
        errorEl.hidden = false;
        msgInput.focus();
        return;
      }

      if (!DATA.feedbackEndpoint) {
        errorEl.textContent = "Почтовый шлюз ещё подключается пастором — скоро форма заработает.";
        errorEl.hidden = false;
        return;
      }

      errorEl.hidden = true;
      submitBtn.disabled = true;
      submitBtn.textContent = "Отправка…";

      const isAppsScript = DATA.feedbackEndpoint.indexOf("script.google.com") !== -1;
      const payload = {
        name: senderName || "Без имени",
        message: message,
        sermonId: isSermonFeedback ? sermon.id : "general",
        sermonTitle: isSermonFeedback ? sermon.title : "Общий отзыв о сайте",
        scripture: isSermonFeedback ? sermon.scripture : "",
        dateDisplay: isSermonFeedback ? sermon.dateDisplay : "",
        page: isSermonFeedback ? sermonShareUrl(sermon) : window.location.href,
        _subject: isSermonFeedback ? ("Отзыв к проповеди: " + sermonLabel) : "Общий отзыв о сайте «Квинтэссенция Слова»"
      };

      const reqOpts = isAppsScript
        ? {
            method: "POST",
            mode: "no-cors",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
          }
        : {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json"
            },
            body: JSON.stringify(payload)
          };

      fetch(DATA.feedbackEndpoint, reqOpts)
        .then((res) => {
          if (!isAppsScript && !res.ok) throw new Error("HTTP " + res.status);
          nameInput.value = "";
          msgInput.value = "";
          clearNode(body);
          body.appendChild(el("div", { className: "feedback-done" }, [
            el("p", {
              style: "margin: 0 0 16px; font-weight: 600;",
              text: "Спасибо! Ваш отзыв отправлен."
            }),
            el("p", {
              style: "margin: 0 0 20px; color: var(--ink-secondary); font-size: 0.92rem;",
              text: "Сообщение передано напрямую пастору на почту и нигде на сайте не сохраняется."
            }),
            el("button", {
              type: "button",
              className: "btn btn-primary btn-sm",
              text: "Закрыть",
              onClick: () => dialog.close()
            })
          ]));
        })
        .catch(() => {
          submitBtn.disabled = false;
          submitBtn.textContent = "Отправить";
          errorEl.textContent = "Не удалось отправить сообщение. Попробуйте ещё раз чуть позже.";
          errorEl.hidden = false;
        });
    });

    body.appendChild(form);

    const wrapper = el("div", { className: "dialog-scroll" }, [
      el("div", { className: "feedback-head" }, [
        el("h2", { className: "feedback-title", text: "Оставить отзыв" }),
        el("button", {
          type: "button",
          className: "feedback-close",
          "aria-label": "Закрыть окно",
          onClick: () => dialog.close()
        }, [icon("close", 16)])
      ]),
      body
    ]);

    dialog.appendChild(wrapper);
    if (!dialog.open) dialog.showModal();
  }

  // --- Sticky Bottom Audio Player (preserves <input type="range"> DOM while dragging) ---
  function updatePlayerTimeUI() {
    const curEl = document.getElementById("player-cur");
    const durEl = document.getElementById("player-dur");
    const slider = document.getElementById("player-seek");
    if (curEl && !state.isSeeking) curEl.textContent = formatTime(state.currentTime);
    if (durEl) durEl.textContent = formatTime(state.duration);
    if (slider && !state.isSeeking) {
      slider.max = String(Math.max(1, Math.floor(state.duration)));
      slider.value = String(Math.floor(state.currentTime));
    }
  }

  function syncPlayerControlsInPlace() {
    const playBtn = document.getElementById("player-play-btn");
    if (playBtn) {
      playBtn.setAttribute("aria-label", state.isPlaying ? "Пауза" : "Воспроизвести");
      clearNode(playBtn);
      playBtn.appendChild(icon(state.isPlaying ? "pause" : "play", 18));
    }
    const speedBtn = document.getElementById("player-speed-btn");
    if (speedBtn) speedBtn.textContent = state.playbackRate + "×";
    const statusNote = document.getElementById("player-status-note");
    if (statusNote) statusNote.hidden = !state.isBuffering;
    updatePlayerTimeUI();
  }

  function renderPlayer() {
    const dock = document.getElementById("player-dock");
    if (!dock) return;

    const sermon = getSermonById(state.currentSermonId);
    if (!sermon) {
      dock.hidden = true;
      state.renderedPlayerSermonId = null;
      return;
    }

    dock.hidden = false;

    // If same sermon is already mounted, update icons/status in place without destroying the seek slider!
    if (state.renderedPlayerSermonId === sermon.id && document.getElementById("player-seek")) {
      syncPlayerControlsInPlace();
      return;
    }

    state.renderedPlayerSermonId = sermon.id;
    clearNode(dock);

    const slider = el("input", {
      type: "range",
      id: "player-seek",
      className: "seek-slider",
      min: "0",
      max: String(Math.max(1, Math.floor(state.duration))),
      value: String(Math.floor(state.currentTime)),
      "aria-label": "Перемотка проповеди"
    });

    const beginSeek = () => { state.isSeeking = true; };
    const commitSeek = () => {
      if (!state.isSeeking) return;
      state.isSeeking = false;
      seekTo(Number(slider.value));
    };

    slider.addEventListener("pointerdown", beginSeek);
    slider.addEventListener("mousedown", beginSeek);
    slider.addEventListener("touchstart", beginSeek, { passive: true });
    slider.addEventListener("input", () => {
      state.isSeeking = true;
      const curEl = document.getElementById("player-cur");
      if (curEl) curEl.textContent = formatTime(Number(slider.value));
    });
    slider.addEventListener("change", () => {
      state.isSeeking = false;
      seekTo(Number(slider.value));
    });
    slider.addEventListener("pointerup", commitSeek);
    slider.addEventListener("mouseup", commitSeek);
    slider.addEventListener("touchend", commitSeek);

    const inner = el("div", { className: "player-inner" }, [
      el("div", { className: "player-info" }, [
        el("div", { className: "player-title", text: sermon.title }),
        el("div", { className: "player-sub", text: sermon.scripture + " · " + sermon.dateDisplay }),
        el("div", {
          id: "player-status-note",
          className: "player-demo-note",
          text: "Загрузка аудио…",
          hidden: !state.isBuffering
        })
      ]),
      el("div", { className: "player-controls" }, [
        el("div", { className: "player-buttons" }, [
          el("button", {
            type: "button",
            className: "p-btn",
            text: "−15с",
            "aria-label": "Назад на 15 секунд",
            onClick: () => seekTo(state.currentTime - 15)
          }),
          el("button", {
            type: "button",
            id: "player-play-btn",
            className: "p-btn p-play",
            "aria-label": state.isPlaying ? "Пауза" : "Воспроизвести",
            onClick: () => (state.isPlaying ? pausePlayback() : playSermon(sermon.id))
          }, [icon(state.isPlaying ? "pause" : "play", 18)]),
          el("button", {
            type: "button",
            className: "p-btn",
            text: "+30с",
            "aria-label": "Вперёд на 30 секунд",
            onClick: () => seekTo(state.currentTime + 30)
          })
        ]),
        el("div", { className: "player-progress" }, [
          el("span", { className: "time-code", id: "player-cur", text: formatTime(state.currentTime) }),
          slider,
          el("span", { className: "time-code", id: "player-dur", text: formatTime(state.duration) })
        ])
      ]),
      el("div", { className: "player-extra" }, [
        el("div", { className: "player-volume" }, [
          el("button", {
            type: "button",
            id: "player-mute-btn",
            className: "p-btn p-vol-btn",
            "aria-label": state.isMuted || state.volume === 0 ? "Включить звук" : "Выключить звук",
            "aria-pressed": state.isMuted || state.volume === 0 ? "true" : "false",
            onClick: toggleMute
          }, [icon(state.isMuted || state.volume === 0 ? "volume-muted" : "volume", 16)]),
          el("input", {
            type: "range",
            id: "player-volume-slider",
            className: "volume-slider",
            min: "0",
            max: "100",
            step: "1",
            value: String(Math.round((state.isMuted ? 0 : state.volume) * 100)),
            "aria-label": "Громкость воспроизведения",
            onInput: (e) => setVolume(Number(e.target.value) / 100)
          })
        ]),
        el("button", {
          type: "button",
          id: "player-speed-btn",
          className: "p-btn",
          "aria-label": "Скорость воспроизведения",
          text: state.playbackRate + "×",
          onClick: cycleSpeed
        }),
        makeDownloadLink(sermon, "p-btn", true),
        el("button", {
          type: "button",
          className: "p-btn",
          "aria-label": "Закрыть плеер",
          onClick: () => {
            if (!audioEl.paused) audioEl.pause();
            state.isPlaying = false;
            state.isSeeking = false;
            state.currentSermonId = null;
            state.renderedPlayerSermonId = null;
            renderPlayer();
            refreshPlayingStates();
          }
        }, [icon("close", 15)])
      ])
    ]);

    dock.appendChild(inner);
  }

  function refreshPlayingStates() {
    document.querySelectorAll("[data-sermon-card]").forEach((card) => {
      const id = card.getAttribute("data-sermon-card");
      card.classList.toggle("is-playing", id === state.currentSermonId);
    });

    document.querySelectorAll("[data-card-play]").forEach((badge) => {
      const id = badge.getAttribute("data-card-play");
      const active = id === state.currentSermonId && state.isPlaying;
      clearNode(badge);
      badge.appendChild(icon(active ? "pause" : "play", 18));
    });

    document.querySelectorAll("[data-play-btn]").forEach((btn) => {
      const id = btn.getAttribute("data-play-btn");
      const sermon = getSermonById(id);
      if (!sermon) return;
      const active = id === state.currentSermonId && state.isPlaying;
      clearNode(btn);
      btn.appendChild(icon(active ? "pause" : "play", 16));
      btn.appendChild(el("span", { text: active ? "Пауза" : "Слушать · " + sermon.durationDisplay }));
    });
  }

  // --- Main Render ---
  function renderMain() {
    const main = document.getElementById("main-content");
    if (!main) return;
    clearNode(main);

    if (state.view === "series" && state.activeSeriesId) {
      main.appendChild(buildSeriesDetailView());
    } else if (state.view === "series-all") {
      main.appendChild(buildSeriesSection(true));
    } else if (state.view === "books") {
      main.appendChild(buildBooksIndexView());
    } else {
      main.appendChild(buildHeroSection());
      main.appendChild(buildBrowseStrip());
      main.appendChild(buildSeriesSection(false));
      main.appendChild(buildLibrarySection());
    }
  }

  // --- Init ---
  function init() {
    if (DATA.site) {
      const t = document.getElementById("brand-title");
      const s = document.getElementById("brand-sub");
      const f = document.getElementById("footer-brand");
      if (t) t.textContent = DATA.site.title;
      if (s) s.textContent = DATA.site.subtitle;
      if (f) f.textContent = DATA.site.title + " · " + DATA.site.subtitle;
      document.title = DATA.site.title + " — " + DATA.site.subtitle;
    }

    renderMain();
    renderPlayer();

    document.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-nav");
        if (target === "home") openHome();
        else if (target === "series-all") openAllSeries();
        else if (target === "books") openBooksIndex();
        else openHome(target);
      });
    });

    const brand = document.getElementById("brand-link");
    if (brand) {
      brand.addEventListener("click", (e) => {
        e.preventDefault();
        openHome();
      });
    }

    const dialog = document.getElementById("sermon-dialog");
    if (dialog) {
      dialog.addEventListener("click", (e) => {
        if (e.target === dialog) dialog.close();
      });
    }

    const fbDialog = document.getElementById("feedback-dialog");
    if (fbDialog) {
      fbDialog.addEventListener("click", (e) => {
        if (e.target === fbDialog) fbDialog.close();
      });
    }

    const fbTrigger = document.getElementById("feedback-trigger");
    if (fbTrigger) {
      fbTrigger.addEventListener("click", () => openFeedbackDialog(null));
    }

    function applyHashRoute() {
      if (window.location.hash.startsWith("#series/")) {
        const sid = window.location.hash.slice(8);
        if (getSeriesById(sid)) openSeries(sid);
      } else if (window.location.hash.startsWith("#sermon/")) {
        const id = window.location.hash.slice(8);
        if (getSermonById(id)) openSermonDialog(id);
      }
    }

    applyHashRoute();
    window.addEventListener("hashchange", applyHashRoute);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
