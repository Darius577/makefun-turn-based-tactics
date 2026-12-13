// Scripted scenes for screenshots: each ?shot= sets up one deterministic
// moment of the game and the page reports window.__shotReady when drawn.
// Scenes are built through the game's own actions wherever possible.
import {
  startGame, selectUnit, targetOrAttack, useAbility, unitById, checkEnd, log,
} from './state.js';

function unit(game, classKey) {
  return game.units.find((u) => u.classKey === classKey && u.side === 'player');
}

function enemy(game, classKey, index = 0) {
  return game.units.filter((u) => u.classKey === classKey && u.side === 'enemy')[index];
}

export function applyShot(game, shot) {
  startGame(game);
  // Screenshots want the board, not the turn banner: clear it so the
  // scene is fully visible the moment the page reports ready.
  const clearBanner = () => { game.banner = null; };
  if (shot === 'start') {
    // Opening deployment: both forces on the board, objective showing.
    clearBanner();
    return;
  }
  if (shot === 'play') {
    // Mid-battle, round 3: the ranger has advanced to the hill line and
    // is aiming at a cinder thrower; the warden is bloodied up front.
    game.round = 3;
    const ranger = unit(game, 'ranger');
    const warden = unit(game, 'warden');
    const keeper = unit(game, 'sparkkeeper');
    const raider = enemy(game, 'raider', 0);
    const thrower = enemy(game, 'thrower', 0);
    warden.x = 6; warden.y = 4; warden.hp = 8; warden.moved = true;
    ranger.x = 7; ranger.y = 2; ranger.moved = false; // still to move: blue tiles show
    keeper.x = 5; keeper.y = 5; keeper.moved = true;
    raider.x = 8; raider.y = 4; raider.hp = 5;
    thrower.x = 10; thrower.y = 2; thrower.hp = 4;
    game.stats.attacks = 6; game.stats.hits = 4; game.stats.misses = 2; game.stats.damageDealt = 13;
    log(game, 'Round 3 — Sable climbs to the firing line.');
    log(game, 'Bram holds the centre at 8 HP, the beacon at his back.');
    selectUnit(game, ranger);
    targetOrAttack(game, thrower); // first click: damage preview, no shot fired
    clearBanner();
    return;
  }
  if (shot === 'ability') {
    // Ilya the Sparkkeeper stands beside a wounded Bram, Mend ready.
    game.round = 2;
    const warden = unit(game, 'warden');
    const keeper = unit(game, 'sparkkeeper');
    const ranger = unit(game, 'ranger');
    warden.x = 4; warden.y = 4; warden.hp = 6; warden.moved = true;
    keeper.x = 4; keeper.y = 5; keeper.moved = true;
    ranger.x = 6; ranger.y = 2; ranger.moved = true;
    const raider = enemy(game, 'raider', 0);
    raider.x = 7; raider.y = 4; raider.hp = 6;
    selectUnit(game, keeper);
    useAbility(game); // Mend targeting: green rings on the wounded warden
    clearBanner();
    return;
  }
  if (shot === 'end') {
    // The final round: the last raider falls and the victory screen rises.
    game.round = 5;
    game.kills = 3;
    game.stats.attacks = 14; game.stats.hits = 11; game.stats.misses = 3;
    game.stats.damageDealt = 32; game.stats.healed = 5;
    const warden = unit(game, 'warden');
    const ranger = unit(game, 'ranger');
    warden.x = 8; warden.y = 4; warden.hp = 9;
    ranger.x = 8; ranger.y = 2; ranger.hp = 6;
    const keeper = unit(game, 'sparkkeeper');
    keeper.x = 7; keeper.y = 5; keeper.hp = 9;
    for (const e of game.units.filter((u) => u.side === 'enemy')) {
      e.hp = 0;
      e.alive = false;
    }
    game.kills = 4;
    checkEnd(game); // flips the screen to victory with the real end screen
    clearBanner();
    return;
  }
}
