(function (root) {
  "use strict";

  const CARD_W = 0.72; // Short side (along Z)
  const CARD_H = 1.05; // Long side (height along card plane)
  const CARD_D = 0.018; // Thickness
  const LEAN_ANGLE = 0.34; // ~19.5 degrees from vertical

  const PAIRS_PER_FLOOR = 2;
  const PAIR_SPACING = 1.08;

  const HALF_H = CARD_H * 0.5;
  const HALF_D = CARD_D * 0.5;
  const SIN_A = Math.sin(LEAN_ANGLE);
  const COS_A = Math.cos(LEAN_ANGLE);

  const TEEPEE_PEAK_H = CARD_H * COS_A + CARD_D * SIN_A;
  const FLOOR_STEP_Y = TEEPEE_PEAK_H + CARD_D;
  const CARD_OFFSET_X = HALF_H * SIN_A + HALF_D * COS_A;
  const TEEPEE_HALF_FOOT_SPAN = CARD_H * SIN_A + CARD_D * COS_A;

  const SWING_AMPLITUDE = 0.40;
  const MAX_DROP_OFFSET = 0.36;

  function getFloorBaseY(floor) {
    return (floor - 1) * FLOOR_STEP_Y;
  }

  function getPairCenterX(pairIdx) {
    return (pairIdx - (PAIRS_PER_FLOOR - 1) / 2) * PAIR_SPACING;
  }

  function getCardTransform(floor, pairIdx, side) {
    const baseY = getFloorBaseY(floor);
    const pairCenterX = getPairCenterX(pairIdx);
    const dir = side === 0 ? -1 : 1;
    return {
      x: pairCenterX + dir * CARD_OFFSET_X,
      y: baseY + HALF_H * COS_A + HALF_D * SIN_A,
      z: 0,
      rotX: 0,
      rotY: 0,
      rotZ: side === 0 ? -LEAN_ANGLE : LEAN_ANGLE
    };
  }

  function getBridgeTransforms(floor) {
    const baseY = getFloorBaseY(floor);
    const y = baseY + TEEPEE_PEAK_H + HALF_D;
    const transforms = [];
    for (let i = 0; i < PAIRS_PER_FLOOR; i++) {
      transforms.push({
        x: getPairCenterX(i),
        y: y,
        z: 0,
        rotX: 0,
        rotY: 0,
        rotZ: i % 2 === 0 ? Math.PI / 2 : -Math.PI / 2
      });
    }
    return transforms;
  }

  function getSwingSpeed(floor) {
    return Math.min(5.0, 2.1 + (floor - 1) * 0.22);
  }

  function evaluateDrop(dx, floor, combo) {
    const absDx = Math.abs(dx);
    if (absDx < 0.065) {
      const nextCombo = combo + 1;
      const comboBonus = Math.min(nextCombo - 1, 5) * 40;
      return {
        quality: "perfect",
        snapToTarget: true,
        clampedDx: 0,
        stabilityDelta: 4,
        points: 150 + floor * 20 + comboBonus,
        nextCombo: nextCombo
      };
    }

    if (absDx < 0.20) {
      return {
        quality: "good",
        snapToTarget: false,
        clampedDx: dx,
        stabilityDelta: -Math.round(absDx * 45),
        points: 100 + floor * 10,
        nextCombo: 0
      };
    }

    const clampedDx = Math.max(-MAX_DROP_OFFSET, Math.min(MAX_DROP_OFFSET, dx));
    return {
      quality: "risky",
      snapToTarget: false,
      clampedDx: clampedDx,
      stabilityDelta: -Math.round(absDx * 95),
      points: 40,
      nextCombo: 0
    };
  }

  const api = {
    CARD_W,
    CARD_H,
    CARD_D,
    LEAN_ANGLE,
    PAIRS_PER_FLOOR,
    PAIR_SPACING,
    TEEPEE_PEAK_H,
    FLOOR_STEP_Y,
    CARD_OFFSET_X,
    TEEPEE_HALF_FOOT_SPAN,
    SWING_AMPLITUDE,
    MAX_DROP_OFFSET,
    getFloorBaseY,
    getPairCenterX,
    getCardTransform,
    getBridgeTransforms,
    getSwingSpeed,
    evaluateDrop
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.TrumpTowerLayout = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
