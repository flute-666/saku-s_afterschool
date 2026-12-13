const gridEl = document.getElementById("games-grid");
const filtersEl = document.getElementById("tag-filters");
const countEl = document.getElementById("game-count");

let allGames = [];
let activeTag = "すべて";

function renderFilters() {
  const tags = ["すべて", ...new Set(allGames.flatMap((g) => g.tags || []))];
  filtersEl.innerHTML = "";
  tags.forEach((tag) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "filter-btn" + (tag === activeTag ? " active" : "");
    btn.textContent = tag;
    btn.addEventListener("click", () => {
      activeTag = tag;
      renderFilters();
      renderGames();
    });
    filtersEl.appendChild(btn);
  });
}

function renderGames() {
  const filtered =
    activeTag === "すべて"
      ? allGames
      : allGames.filter((g) => (g.tags || []).includes(activeTag));

  countEl.textContent = `${filtered.length} 本のゲーム`;
  gridEl.innerHTML = "";

  filtered.forEach((game) => {
    const card = document.createElement("article");
    card.className = "game-card";
    const accent = game.accent || "#38bdf8";

    card.innerHTML = `
      <div class="card-thumb" style="background: linear-gradient(135deg, ${accent}33, #0f172a);">
        <span>${game.icon || "🎮"}</span>
      </div>
      <div class="card-body">
        <h2 class="card-title">${escapeHtml(game.title)}</h2>
        <p class="card-desc">${escapeHtml(game.description)}</p>
        <div class="card-tags">
          ${(game.tags || []).map((t) => `<span class="card-tag">${escapeHtml(t)}</span>`).join("")}
        </div>
        <a class="btn-primary" href="${escapeHtml(game.path)}">プレイする</a>
      </div>
    `;
    gridEl.appendChild(card);
  });
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function init() {
  try {
    const res = await fetch("./data/games.json");
    if (!res.ok) throw new Error("Failed to load games.json");
    allGames = await res.json();
    renderFilters();
    renderGames();
  } catch (err) {
    gridEl.innerHTML = `<p style="color:#f87171;">ゲーム一覧の読み込みに失敗しました。</p>`;
    console.error(err);
  }
}

init();
