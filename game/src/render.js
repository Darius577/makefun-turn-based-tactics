// Canvas rendering: the board, the terrain, the range overlays, the
// units and their damage numbers. The overlays tint tiles, they never
// cover the units standing on them.
import { COLS, ROWS, terrainAt, terrainCharAt, beaconTile } from './terrain.js';
import { reachableTiles, attackableTiles } from './movement.js';
import { selectedUnit, unitAt, ROUND_LIMIT } from './state.js';

export const TILE = 64;
export const ORIGIN_X = 26;
export const ORIGIN_Y = 70;

export function tileCenter(x, y) {
  return { x: ORIGIN_X + x * TILE + TILE / 2, y: ORIGIN_Y + y * TILE + TILE / 2 };
}

export function tileFromPoint(px, py) {
  const x = Math.floor((px - ORIGIN_X) / TILE);
  const y = Math.floor((py - ORIGIN_Y) / TILE);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

function drawTerrain(ctx, game) {
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const t = terrainAt(x, y);
      const px = ORIGIN_X + x * TILE;
      const py = ORIGIN_Y + y * TILE;
      ctx.fillStyle = t.color;
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = t.edge;
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
      const ch = terrainCharAt(x, y);
      if (ch === 'F') {
        ctx.fillStyle = '#3f8a54';
        ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♣', px + TILE / 2, py + TILE / 2 - 2);
      } else if (ch === 'H') {
        ctx.fillStyle = '#c9a86a';
        ctx.font = 'bold 24px sans-serif';
        ctx.fillText('▲', px + TILE / 2, py + TILE / 2 - 2);
      } else if (ch === 'W') {
        ctx.fillStyle = '#7fc4e8';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText('≈', px + TILE / 2, py + TILE / 2 - 2);
      } else if (ch === 'R') {
        ctx.fillStyle = 'rgba(255,235,180,0.35)';
        ctx.fillRect(px + 6, py + TILE / 2 - 3, TILE - 12, 6);
      } else if (ch === 'B') {
        ctx.fillStyle = '#ffb347';
        ctx.font = 'bold 30px sans-serif';
        ctx.fillText('🔥', px + TILE / 2, py + TILE / 2 - 2);
      }
      // Coordinates, small and out of the way.
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.font = '9px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`${x + 1},${y + 1}`, px + 4, py + 3);
    }
  }
  const b = beaconTile();
  if (b) {
    ctx.strokeStyle = 'rgba(255,179,71,0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(ORIGIN_X + b.x * TILE + 2, ORIGIN_Y + b.y * TILE + 2, TILE - 4, TILE - 4);
  }
}

function drawOverlays(ctx, game) {
  const unit = selectedUnit(game);
  if (!unit || game.phase !== 'player' || game.busy) return;
  // Attack-range tiles first (red tint), then move tiles (blue tint).
  const atkTiles = attackableTiles(unit);
  for (const t of atkTiles) {
    const occ = unitAt(game, t.x, t.y);
    if (occ && occ.side === 'enemy') continue; // enemies get their own ring
    ctx.fillStyle = 'rgba(255,80,60,0.20)';
    ctx.fillRect(ORIGIN_X + t.x * TILE + 2, ORIGIN_Y + t.y * TILE + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = 'rgba(255,110,90,0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ORIGIN_X + t.x * TILE + 3.5, ORIGIN_Y + t.y * TILE + 3.5, TILE - 7, TILE - 7);
  }
  if (!unit.moved) {
    for (const t of reachableTiles(unit, game.units)) {
      ctx.fillStyle = 'rgba(90,160,255,0.28)';
      ctx.fillRect(ORIGIN_X + t.x * TILE + 2, ORIGIN_Y + t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(140,190,255,0.7)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ORIGIN_X + t.x * TILE + 3.5, ORIGIN_Y + t.y * TILE + 3.5, TILE - 7, TILE - 7);
    }
  }
  // Enemies in range: red ring. The previewed target: thick gold ring.
  for (const t of atkTiles) {
    const occ = unitAt(game, t.x, t.y);
    if (!occ || occ.side !== 'enemy') continue;
    const targeted = game.targetId === occ.id;
    ctx.strokeStyle = targeted ? '#ffd166' : 'rgba(255,90,70,0.95)';
    ctx.lineWidth = targeted ? 4 : 2.5;
    ctx.strokeRect(ORIGIN_X + t.x * TILE + 4, ORIGIN_Y + t.y * TILE + 4, TILE - 8, TILE - 8);
    if (targeted) {
      ctx.fillStyle = 'rgba(255,209,102,0.18)';
      ctx.fillRect(ORIGIN_X + t.x * TILE + 2, ORIGIN_Y + t.y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  // Mend targets: green rings on wounded adjacent allies.
  if (game.abilityMode === 'mend') {
    for (const u of game.units) {
      if (!u.alive || u.side !== 'player' || u.id === unit.id) continue;
      if (Math.abs(u.x - unit.x) + Math.abs(u.y - unit.y) !== 1 || u.hp >= u.maxHp) continue;
      ctx.strokeStyle = '#58c98a';
      ctx.lineWidth = 3;
      ctx.strokeRect(ORIGIN_X + u.x * TILE + 4, ORIGIN_Y + u.y * TILE + 4, TILE - 8, TILE - 8);
    }
  }
  // Selected unit: white ring.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.strokeRect(ORIGIN_X + unit.x * TILE + 2, ORIGIN_Y + unit.y * TILE + 2, TILE - 4, TILE - 4);
}

function drawUnit(ctx, game, unit, now) {
  let px = unit.x;
  let py = unit.y;
  const anim = game.moveAnim;
  if (anim && anim.unitId === unit.id) {
    const k = Math.min(1, (now - anim.born) / anim.dur);
    const e = 1 - (1 - k) * (1 - k);
    px = anim.from.x + (anim.to.x - anim.from.x) * e;
    py = anim.from.y + (anim.to.y - anim.from.y) * e;
  }
  const c = tileCenter(px, py);
  const isCurrent = game.screen === 'playing' && game.phase === 'player'
    && selectedUnit(game)?.id === unit.id;
  const radius = unit.side === 'player' ? 24 : 22;
  // Shadow + body: a round token with a distinct silhouette per class.
  ctx.beginPath();
  ctx.ellipse(c.x, c.y + radius - 4, radius * 0.9, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill();
  ctx.beginPath();
  if (unit.classKey === 'warden') {
    // Shield-shaped token: circle with a flat top.
    ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
  } else if (unit.classKey === 'ranger') {
    // Diamond token.
    ctx.moveTo(c.x, c.y - radius);
    ctx.lineTo(c.x + radius, c.y);
    ctx.lineTo(c.x, c.y + radius);
    ctx.lineTo(c.x - radius, c.y);
    ctx.closePath();
  } else if (unit.classKey === 'sparkkeeper') {
    // Star-ish token: circle with points.
    ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
  } else if (unit.classKey === 'raider') {
    // Square token.
    ctx.rect(c.x - radius * 0.85, c.y - radius * 0.85, radius * 1.7, radius * 1.7);
  } else {
    // Thrower: triangle token.
    ctx.moveTo(c.x, c.y - radius);
    ctx.lineTo(c.x + radius, c.y + radius * 0.8);
    ctx.lineTo(c.x - radius, c.y + radius * 0.8);
    ctx.closePath();
  }
  ctx.fillStyle = unit.color;
  ctx.fill();
  ctx.lineWidth = isCurrent ? 3.5 : 2;
  ctx.strokeStyle = isCurrent ? '#ffffff' : unit.dark;
  ctx.stroke();
  // Glyph.
  ctx.fillStyle = unit.side === 'player' ? '#1a1206' : '#2a0a06';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(unit.glyph, c.x, c.y + 1);
  // Shielded / Longshot pips.
  if (unit.shielded) {
    ctx.fillStyle = '#6fb7ff';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('🛡', c.x + radius - 4, c.y - radius + 4);
  }
  if (unit.longshot) {
    ctx.fillStyle = '#58c98a';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('◎', c.x - radius + 4, c.y - radius + 4);
  }
  // HP bar under the token.
  const bw = 46;
  const bx = c.x - bw / 2;
  const by = c.y + radius + 5;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
  ctx.fillStyle = unit.hp / unit.maxHp > 0.5 ? '#58c98a' : unit.hp / unit.maxHp > 0.25 ? '#ffd166' : '#ff6b5e';
  ctx.fillRect(bx, by, bw * (unit.hp / unit.maxHp), 5);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10px sans-serif';
  ctx.fillText(`${unit.hp}/${unit.maxHp}`, c.x, by + 14);
}

function drawFloaters(ctx, game, now) {
  for (const f of game.floaters) {
    const age = now - f.born;
    if (age > f.life) continue;
    const k = age / f.life;
    const c = tileCenter(f.x, f.y);
    ctx.globalAlpha = 1 - k * 0.8;
    ctx.fillStyle = f.color;
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(f.text, c.x, c.y - 34 - k * 26);
    ctx.globalAlpha = 1;
  }
}

function drawBanner(ctx, game, now) {
  const b = game.banner;
  if (!b) return;
  const age = now - b.born;
  if (age > 1900) return;
  const alpha = age < 150 ? age / 150 : age > 1500 ? Math.max(0, (1900 - age) / 400) : 1;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(10,12,18,0.82)';
  ctx.fillRect(ORIGIN_X, ORIGIN_Y + 220, COLS * TILE, 96);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.text, ORIGIN_X + (COLS * TILE) / 2, ORIGIN_Y + 252);
  if (b.sub) {
    ctx.fillStyle = '#dfe6ee';
    ctx.font = '16px sans-serif';
    ctx.fillText(b.sub, ORIGIN_X + (COLS * TILE) / 2, ORIGIN_Y + 290);
  }
  ctx.globalAlpha = 1;
}

function drawHeader(ctx, game) {
  ctx.fillStyle = '#e8ecf1';
  ctx.font = 'bold 21px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const phaseText = game.screen === 'playing'
    ? (game.phase === 'player' ? 'YOUR TURN' : 'ENEMY PHASE')
    : game.screen.toUpperCase();
  ctx.fillText(`Round ${game.round} / ${ROUND_LIMIT}  ·  ${phaseText}`, 26, 30);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('Forest −25% hit  ·  Hill +1 range/dmg  ·  Road fast  ·  Beacon +1 dmg', 26 + COLS * TILE, 30);
  ctx.textAlign = 'left';
}

function drawFooter(ctx, game) {
  const y = ORIGIN_Y + ROWS * TILE + 22;
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '14px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const unit = selectedUnit(game);
  let hint = 'Click one of your wardens to select it. Blue tiles: move. Red ring: in range.';
  if (game.abilityMode === 'mend') hint = 'Mend: click a wounded ally next to Ilya.';
  else if (unit && game.targetId !== null) hint = 'Target locked — click the same enemy again to fire.';
  else if (unit) hint = `${unit.name} — ${unit.blurb} Click a blue tile to move, a red-ringed enemy to aim.`;
  else if (game.phase === 'enemy') hint = 'The ash raiders are acting…';
  ctx.fillText(hint, ORIGIN_X, y);
  ctx.fillStyle = '#6b7c8f';
  ctx.font = '12px sans-serif';
  ctx.fillText('Tab: cycle units · E: end turn · Esc: cancel · M: mute', ORIGIN_X, y + 22);
}

export function render(ctx, game, now) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#141a20';
  ctx.fillRect(0, 0, W, H);
  drawHeader(ctx, game);
  drawTerrain(ctx, game);
  drawOverlays(ctx, game);
  for (const u of game.units) {
    if (u.alive) drawUnit(ctx, game, u, now);
  }
  drawFloaters(ctx, game, now);
  drawFooter(ctx, game);
  drawBanner(ctx, game, now);
  // Prune spent floaters and finished move animations.
  game.floaters = game.floaters.filter((f) => now - f.born < f.life);
  if (game.moveAnim && now - game.moveAnim.born > game.moveAnim.dur + 50) game.moveAnim = null;
}
