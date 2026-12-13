// The sidebar and the screens: turn order, unit card, combat log,
// title screen, victory and defeat. DOM text stays crisp where the
// canvas draws the board.
import { turnOrder } from './units.js';
import { currentUnit, selectedUnit, unitById } from './state.js';
import { damagePreview } from './combat.js';
import { ROUND_LIMIT } from './state.js';
import { isMuted } from './audio.js';

let els = null;
let lastVersion = -1;

export function initUI(callbacks) {
  els = {
    phase: document.getElementById('phaseLabel'),
    round: document.getElementById('roundLabel'),
    objective: document.getElementById('objectiveText'),
    order: document.getElementById('turnOrder'),
    card: document.getElementById('unitCard'),
    log: document.getElementById('combatLog'),
    endTurn: document.getElementById('btnEndTurn'),
    mute: document.getElementById('btnMute'),
    restart: document.getElementById('btnRestart'),
    ability: document.getElementById('btnAbility'),
    attack: document.getElementById('btnAttack'),
    title: document.getElementById('titleScreen'),
    end: document.getElementById('endScreen'),
    endTitle: document.getElementById('endTitle'),
    endReason: document.getElementById('endReason'),
    endStats: document.getElementById('endStats'),
  };
  els.endTurn.addEventListener('click', callbacks.onEndTurn);
  els.mute.addEventListener('click', callbacks.onMute);
  els.restart.addEventListener('click', callbacks.onRestart);
  els.ability.addEventListener('click', callbacks.onAbility);
  els.attack.addEventListener('click', callbacks.onAttack);
  document.getElementById('btnStart').addEventListener('click', callbacks.onStart);
  document.getElementById('btnPlayAgain').addEventListener('click', callbacks.onRestart);
  document.getElementById('btnHow').addEventListener('click', () => {
    document.getElementById('howPanel').classList.toggle('open');
  });
}

function hpBar(u) {
  const pct = Math.max(0, (u.hp / u.maxHp) * 100);
  const cls = pct > 50 ? 'good' : pct > 25 ? 'warn' : 'bad';
  return `<span class="hpbar"><span class="hpfill ${cls}" style="width:${pct}%"></span></span>`;
}

function renderOrder(game) {
  const cur = currentUnit(game);
  const order = turnOrder(game.units);
  els.order.innerHTML = order.map((u) => {
    const marks = [];
    if (!u.alive) marks.push('✕');
    else {
      if (u.moved) marks.push('moved');
      if (u.acted) marks.push('acted');
    }
    return `<li class="${u.side} ${cur && cur.id === u.id ? 'current' : ''} ${u.alive ? '' : 'dead'}">
      <span class="dot" style="background:${u.color}"></span>
      <span class="uname">${u.name}</span>
      ${hpBar(u)}<span class="uhp">${u.hp}/${u.maxHp}</span>
      <span class="umarks">${marks.join(' · ')}</span>
    </li>`;
  }).join('');
}

function renderCard(game) {
  const unit = selectedUnit(game);
  if (!unit) {
    els.card.innerHTML = '<p class="hint">No unit selected. Click one of your wardens on the board — or press Tab to cycle through them.</p>';
    els.ability.disabled = true;
    els.attack.disabled = true;
    return;
  }
  const target = game.targetId !== null ? unitById(game, game.targetId) : null;
  let previewHtml = '';
  if (target) {
    const p = damagePreview(unit, target);
    previewHtml = `<div class="preview">
      <strong>Damage preview — ${target.name}</strong><br>
      Hit <b>${p.chance}%</b> · <b>${p.damage} damage</b><br>
      <span class="notes">${p.notes.join(' · ') || 'Clean shot.'}</span>
    </div>`;
  }
  const ab = unit.ability;
  els.card.innerHTML = `
    <div class="cardhead"><span class="dot" style="background:${unit.color}"></span>
    <strong>${unit.name}</strong> <span class="cls">${unit.shortName}</span></div>
    <p class="blurb">${unit.blurb}</p>
    <div class="stats">HP ${unit.hp}/${unit.maxHp} · Move ${unit.move} · Range ${unit.range} · Dmg ${unit.damage} · Speed ${unit.speed}</div>
    <div class="status">${unit.shielded ? '🛡 Shielded ' : ''}${unit.longshot ? '◎ Longshot primed ' : ''}${unit.moved ? '· moved' : ''}${unit.acted ? ' · acted' : ''}</div>
    ${ab ? `<p class="ability"><strong>${ab.name}:</strong> ${ab.blurb}</p>` : ''}
    ${previewHtml}`;
  els.ability.disabled = !ab || unit.abilityUsed || game.phase !== 'player' || game.busy;
  els.ability.textContent = ab ? `Use ${ab.name}${unit.abilityUsed ? ' (spent)' : ''}` : 'No ability';
  els.attack.disabled = !target || unit.acted;
  els.attack.textContent = target ? `Attack ${target.shortName}` : 'Attack';
}

function renderLog(game) {
  els.log.innerHTML = [...game.log].slice(-9).map((line) => `<div>${line}</div>`).join('');
  els.log.scrollTop = els.log.scrollHeight;
}

export function updateUI(game) {
  if (!els || game.version === lastVersion) return;
  lastVersion = game.version;
  const enemiesLeft = game.units.filter((u) => u.alive && u.side === 'enemy').length;
  const playersLeft = game.units.filter((u) => u.alive && u.side === 'player').length;
  els.phase.textContent = game.screen === 'playing'
    ? (game.phase === 'player' ? 'Your turn' : 'Enemy phase')
    : game.screen;
  els.round.textContent = `Round ${game.round} / ${ROUND_LIMIT}`;
  els.objective.textContent = game.screen === 'playing'
    ? `Defeat all ash raiders — ${enemiesLeft} left, ${playersLeft} wardens standing. The Ember Beacon (+1 dmg) burns at the centre.`
    : (game.result?.reason ?? '');
  renderOrder(game);
  renderCard(game);
  renderLog(game);
  els.endTurn.disabled = game.screen !== 'playing' || game.phase !== 'player' || game.busy;
  els.mute.textContent = isMuted() ? '🔇 Sound off' : '🔊 Sound on';
  // End screen.
  if (game.screen === 'victory' || game.screen === 'defeat') {
    els.end.classList.remove('hidden');
    els.endTitle.textContent = game.screen === 'victory' ? '🏆 VICTORY — the ridge is safe!' : '💀 DEFEAT — the beacon goes dark';
    els.endTitle.className = game.screen === 'victory' ? 'win' : 'lose';
    els.endReason.textContent = game.result?.reason ?? '';
    const s = game.result?.stats ?? { attacks: 0, hits: 0, misses: 0, damageDealt: 0, healed: 0 };
    const acc = s.attacks > 0 ? Math.round((s.hits / s.attacks) * 100) : 0;
    els.endStats.textContent = `Rounds: ${game.result?.rounds ?? game.round} · Raiders defeated: ${game.kills} · Attacks: ${s.attacks} (${acc}% hit) · Damage dealt: ${s.damageDealt} · Healing: ${s.healed}`;
  } else {
    els.end.classList.add('hidden');
  }
  els.title.classList.toggle('hidden', game.screen !== 'title');
}
