(() => {
  const channels = Array.isArray(window.CHANNELS) ? window.CHANNELS : [];
  const els = {
    grid: document.querySelector("#channelGrid"),
    cats: document.querySelector("#categoryList"),
    search: document.querySelector("#search"),
    count: document.querySelector("#countText"),
    player: document.querySelector("#playerShell"),
    title: document.querySelector("#currentTitle"),
    category: document.querySelector("#currentCategory"),
    status: document.querySelector("#status"),
    openOfficial: document.querySelector("#openOfficial"),
    openStream: document.querySelector("#openStream"),
    chips: [...document.querySelectorAll(".chip")],
    themeToggle: document.querySelector("#themeToggle"),
  };

  let currentCategory = "Todos";
  let currentFilter = "all";
  let hlsInstance = null;
  let currentChannel = null;

  function normalize(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function categories() {
    const counts = new Map();
    channels.forEach((ch) => counts.set(ch.category, (counts.get(ch.category) || 0) + 1));
    return [["Todos", channels.length], ...[...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]))];
  }

  function renderCategories() {
    els.cats.innerHTML = categories()
      .map(([name, count]) => `
        <button type="button" class="cat-btn ${name === currentCategory ? "active" : ""}" data-category="${escapeAttr(name)}">
          <span>${escapeHtml(name)}</span>
          <strong>${count}</strong>
        </button>
      `)
      .join("");

    els.cats.querySelectorAll(".cat-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentCategory = btn.dataset.category;
        renderCategories();
        renderGrid();
      });
    });
  }

  function matchesFilter(ch) {
    if (currentFilter === "hls") return Boolean(ch.hls || ch.embed);
    if (currentFilter === "official") return Boolean(ch.official);
    return true;
  }

  function filteredChannels() {
    const q = normalize(els.search.value);
    return channels.filter((ch) => {
      const inCategory = currentCategory === "Todos" || ch.category === currentCategory;
      const inSearch = !q || normalize(`${ch.name} ${ch.category} ${ch.country} ${ch.language} ${ch.notes}`).includes(q);
      return inCategory && inSearch && matchesFilter(ch);
    });
  }

  function renderGrid() {
    const list = filteredChannels();
    els.count.textContent = `${list.length} de ${channels.length} canales visibles`;

    if (!list.length) {
      els.grid.innerHTML = `<div class="card"><h3>No encontré canales</h3><p>Prueba limpiando el buscador o cambiando de categoría.</p></div>`;
      return;
    }

    els.grid.innerHTML = list.map((ch, idx) => `
      <article class="card">
        <div class="badges">
          <span class="badge">${escapeHtml(ch.category)}</span>
          <span class="badge">${escapeHtml(ch.quality || "Calidad variable")}</span>
        </div>
        <h3>${escapeHtml(ch.name)}</h3>
        <p>${escapeHtml(ch.country || "")} · ${escapeHtml(ch.language || "")}</p>
        <p>${escapeHtml(ch.notes || "")}</p>
        <div class="card-actions">
          ${(ch.hls || ch.embed) ? `<button class="primary" type="button" data-play="${idx}">Reproducir aquí</button>` : ""}
          ${ch.official ? `<a href="${escapeAttr(ch.official)}" target="_blank" rel="noopener noreferrer">Abrir oficial</a>` : ""}
          ${ch.hls ? `<button type="button" data-copy="${idx}">Copiar HLS</button>` : ""}
        </div>
      </article>
    `).join("");

    els.grid.querySelectorAll("[data-play]").forEach((btn) => {
      btn.addEventListener("click", () => playChannel(list[Number(btn.dataset.play)]));
    });

    els.grid.querySelectorAll("[data-copy]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const ch = list[Number(btn.dataset.copy)];
        try {
          await navigator.clipboard.writeText(ch.hls);
          setStatus(`Copiado HLS de ${ch.name}.`);
        } catch {
          setStatus(`No pude copiar automáticamente. URL: ${ch.hls}`);
        }
      });
    });
  }

  function destroyPlayer() {
    if (hlsInstance) {
      hlsInstance.destroy();
      hlsInstance = null;
    }
    els.player.innerHTML = "";
  }

  function playChannel(ch) {
    currentChannel = ch;
    destroyPlayer();
    els.title.textContent = ch.name;
    els.category.textContent = `${ch.category} · ${ch.quality || "calidad variable"}`;
    els.openOfficial.disabled = !ch.official;
    els.openStream.disabled = !ch.hls;

    if (ch.embed) {
      const iframe = document.createElement("iframe");
      iframe.src = ch.embed;
      iframe.allow = "autoplay; fullscreen; picture-in-picture; encrypted-media";
      iframe.allowFullscreen = true;
      iframe.referrerPolicy = "strict-origin-when-cross-origin";
      els.player.appendChild(iframe);
      setStatus(`Cargando reproductor embebido de ${ch.name}. Si el sitio lo bloquea, usa “Abrir oficial”.`);
      return;
    }

    if (!ch.hls) {
      showPlaceholder("Este canal no tiene HLS directo.", "Usa “Abrir oficial” para verlo en la página del canal.");
      setStatus("Sin HLS directo disponible.");
      return;
    }

    const video = document.createElement("video");
    video.controls = true;
    video.autoplay = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.crossOrigin = "anonymous";
    els.player.appendChild(video);

    video.addEventListener("playing", () => setStatus(`Reproduciendo ${ch.name}.`));
    video.addEventListener("error", () => {
      setStatus(`No se pudo reproducir aquí. Prueba “Abrir oficial” o abre con servidor local.`);
    });

    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = ch.hls;
      video.play().catch(() => setStatus("El navegador bloqueó el autoplay. Presiona play manualmente."));
      return;
    }

    if (window.Hls && window.Hls.isSupported()) {
      hlsInstance = new window.Hls({
        enableWorker: true,
        lowLatencyMode: false,
        backBufferLength: 60,
      });

      hlsInstance.on(window.Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          setStatus(`Error HLS fatal: ${data.type}. Usa “Abrir oficial” como alternativa.`);
          try { hlsInstance.destroy(); } catch {}
          hlsInstance = null;
        }
      });

      hlsInstance.loadSource(ch.hls);
      hlsInstance.attachMedia(video);
      hlsInstance.on(window.Hls.Events.MANIFEST_PARSED, () => {
        video.play().catch(() => setStatus("Canal cargado. Presiona play manualmente."));
      });
      return;
    }

    showPlaceholder("Tu navegador no soporta HLS aquí.", "Prueba Safari, Chrome/Edge moderno o el botón “Abrir oficial”.");
    setStatus("HLS no soportado en este navegador sin hls.js.");
  }

  function showPlaceholder(title, text) {
    destroyPlayer();
    els.player.innerHTML = `<div class="placeholder"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(text)}</span></div>`;
  }

  function setStatus(message) {
    els.status.textContent = message;
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    }[char]));
  }

  function escapeAttr(value) {
    return escapeHtml(value).replace(/`/g, "&#096;");
  }

  els.search.addEventListener("input", renderGrid);

  els.chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      els.chips.forEach((item) => item.classList.remove("active"));
      chip.classList.add("active");
      currentFilter = chip.dataset.filter;
      renderGrid();
    });
  });

  els.openOfficial.addEventListener("click", () => {
    if (currentChannel?.official) window.open(currentChannel.official, "_blank", "noopener,noreferrer");
  });

  els.openStream.addEventListener("click", () => {
    if (currentChannel?.hls) window.open(currentChannel.hls, "_blank", "noopener,noreferrer");
  });

  els.themeToggle.addEventListener("click", () => {
    const current = document.documentElement.dataset.theme;
    const next = current === "dark" ? "" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("mi-tv-theme", next);
  });

  const savedTheme = localStorage.getItem("mi-tv-theme");
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;

  renderCategories();
  renderGrid();

  const first = channels.find((ch) => ch.name === "DW Español") || channels[0];
  if (first) {
    playChannel(first);
  }
})();
