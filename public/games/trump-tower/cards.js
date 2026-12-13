(function (root) {
  "use strict";

  const SUITS = [
    { symbol: "♠", color: "#0f172a" },
    { symbol: "♥", color: "#dc2626" },
    { symbol: "♦", color: "#dc2626" },
    { symbol: "♣", color: "#0f172a" }
  ];
  const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function makeCardFrontTexture(suit, rank) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 384;
    const ctx = c.getContext("2d");

    ctx.fillStyle = "#fcfbf7";
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 5;
    drawRoundedRect(ctx, 8, 8, c.width - 16, c.height - 16, 14);
    ctx.stroke();

    // Inner subtle frame for court/ace cards
    if (rank === "A" || rank === "J" || rank === "Q" || rank === "K") {
      ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, 44, 56, c.width - 88, c.height - 112, 8);
      ctx.stroke();
    }

    ctx.fillStyle = suit.color;

    // Top-left corner index
    ctx.font = "bold 40px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(rank, 32, 18);
    ctx.font = "34px sans-serif";
    ctx.fillText(suit.symbol, 32, 60);

    // Center pip
    ctx.font = rank === "A" ? "132px sans-serif" : "108px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(suit.symbol, c.width / 2, c.height / 2);

    // Bottom-right inverted index
    ctx.save();
    ctx.translate(c.width - 32, c.height - 18);
    ctx.rotate(Math.PI);
    ctx.font = "bold 40px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(rank, 0, 0);
    ctx.font = "34px sans-serif";
    ctx.fillText(suit.symbol, 0, 42);
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  function makeCardBackTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 384;
    const ctx = c.getContext("2d");

    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.fillStyle = "#1e3a8a";
    drawRoundedRect(ctx, 14, 14, c.width - 28, c.height - 28, 10);
    ctx.fill();

    ctx.strokeStyle = "#93c5fd";
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, 24, 24, c.width - 48, c.height - 48, 6);
    ctx.stroke();

    ctx.strokeStyle = "rgba(147, 197, 253, 0.35)";
    ctx.lineWidth = 2;
    for (let y = 38; y < c.height - 40; y += 22) {
      for (let x = 38; x < c.width - 40; x += 22) {
        ctx.strokeRect(x, y, 12, 12);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  class CardFactory {
    constructor(layout) {
      // Geometry has thickness along X, height along Y, width along Z
      // so a single Z-rotation tilts the card cleanly in the XY teepee plane.
      this.geometry = new THREE.BoxGeometry(layout.CARD_D, layout.CARD_H, layout.CARD_W);
      this.edgeMaterial = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
      this.backMaterial = new THREE.MeshStandardMaterial({
        map: makeCardBackTexture(),
        roughness: 0.45
      });

      this.frontMaterials = [];
      for (let s = 0; s < SUITS.length; s++) {
        for (let r = 0; r < RANKS.length; r++) {
          this.frontMaterials.push(
            new THREE.MeshStandardMaterial({
              map: makeCardFrontTexture(SUITS[s], RANKS[r]),
              roughness: 0.45
            })
          );
        }
      }

      this.deckIndices = [];
      this.resetDeck();
    }

    resetDeck() {
      this.deckIndices = this.frontMaterials.map((_, idx) => idx);
      for (let i = this.deckIndices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = this.deckIndices[i];
        this.deckIndices[i] = this.deckIndices[j];
        this.deckIndices[j] = tmp;
      }
    }

    drawFrontMaterial() {
      if (this.deckIndices.length === 0) {
        this.resetDeck();
      }
      const idx = this.deckIndices.pop();
      return this.frontMaterials[idx];
    }

    createCardMesh(frontOnPositiveX = true) {
      const frontMat = this.drawFrontMaterial();
      const posXMat = frontOnPositiveX ? frontMat : this.backMaterial;
      const negXMat = frontOnPositiveX ? this.backMaterial : frontMat;
      const materials = [
        posXMat,
        negXMat,
        this.edgeMaterial,
        this.edgeMaterial,
        this.edgeMaterial,
        this.edgeMaterial
      ];
      const mesh = new THREE.Mesh(this.geometry, materials);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    }

    createGhostMesh() {
      const ghostMat = new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.24,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(this.geometry, ghostMat);

      const edgesGeo = new THREE.EdgesGeometry(this.geometry);
      const edgesMat = new THREE.LineBasicMaterial({
        color: 0x6ee7b7,
        transparent: true,
        opacity: 0.8
      });
      const outline = new THREE.LineSegments(edgesGeo, edgesMat);
      mesh.add(outline);
      return { mesh, material: ghostMat, outlineMaterial: edgesMat };
    }
  }

  root.TrumpTowerCards = CardFactory;
})(window);
