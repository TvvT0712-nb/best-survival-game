// Canvas rendering for Emberfall Vale: the island, its creatures, the
// day/night light, and the HUD — all drawn procedurally, no image assets.

import { CONFIG } from './config.js';
import { phaseProgress } from './survival.js';

const T = CONFIG.TERRAIN;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = canvas.width;
  lightCanvas.height = canvas.height;
  const lctx = lightCanvas.getContext('2d');

  /** Draw one frame of the live game. */
  function render(state, camera, particles, ui) {
    const { width: W, height: H } = canvas;
    ctx.clearRect(0, 0, W, H);
    drawGround(state, camera);
    drawStructures(state, camera);
    drawResources(state, camera);
    drawEnemies(state, camera);
    drawPlayer(state, camera);
    drawParticles(state, camera, particles);
    drawWeather(state, camera);
    drawLighting(state, camera);
    drawHud(state, ui);
    if (ui.craftOpen) drawCraftPanel(state, ui);
    if (state.status === 'title') drawTitleScreen(state);
    if (state.status === 'paused') drawPausedScreen();
    if (state.status === 'lost') drawEndScreen(state, false);
    if (state.status === 'won') drawEndScreen(state, true);
  }

  function worldToScreen(camera, x, y) {
    return { x: x - camera.x, y: y - camera.y };
  }

  function drawGround(state, camera) {
    const tile = CONFIG.TILE;
    const x0 = Math.max(0, Math.floor(camera.x / tile));
    const y0 = Math.max(0, Math.floor(camera.y / tile));
    const x1 = Math.min(state.world.width - 1, Math.ceil((camera.x + canvas.width) / tile));
    const y1 = Math.min(state.world.height - 1, Math.ceil((camera.y + canvas.height) / tile));
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const t = state.world.tiles[ty * state.world.width + tx];
        const sx = tx * tile - camera.x;
        const sy = ty * tile - camera.y;
        const wobble = ((tx * 31 + ty * 17) % 5) - 2;
        if (t === T.WATER) {
          ctx.fillStyle = '#2e6f8e';
          ctx.fillRect(sx, sy, tile, tile);
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          const wave = (state.timePlayed * 24 + tx * 13 + ty * 7) % tile;
          ctx.fillRect(sx + wave * 0.5, sy + 8 + ((tx + ty) % 3) * 6, 12, 2);
          ctx.fillRect(sx + ((tile - wave) * 0.5), sy + 20 + ((tx * 2 + ty) % 3) * 4, 10, 2);
        } else if (t === T.SAND) {
          ctx.fillStyle = '#d9c08a';
          ctx.fillRect(sx, sy, tile, tile);
          ctx.fillStyle = 'rgba(0,0,0,0.08)';
          ctx.fillRect(sx + 6 + wobble, sy + 10, 3, 3);
          ctx.fillRect(sx + 20, sy + 22, 3, 3);
        } else if (t === T.FOREST) {
          ctx.fillStyle = '#3d6b34';
          ctx.fillRect(sx, sy, tile, tile);
          ctx.fillStyle = 'rgba(0,0,0,0.12)';
          ctx.fillRect(sx + 4, sy + 6, 5, 3);
          ctx.fillRect(sx + 20, sy + 22, 6, 3);
        } else if (t === T.ROCK_GROUND) {
          ctx.fillStyle = '#8a8a80';
          ctx.fillRect(sx, sy, tile, tile);
          ctx.fillStyle = 'rgba(0,0,0,0.15)';
          ctx.fillRect(sx + 8, sy + 12, 7, 5);
          ctx.fillRect(sx + 20, sy + 6, 5, 4);
        } else {
          ctx.fillStyle = (tx + ty) % 2 === 0 ? '#5d8a44' : '#568040';
          ctx.fillRect(sx, sy, tile, tile);
          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          ctx.fillRect(sx + 10 + wobble, sy + 14, 2, 5);
          ctx.fillRect(sx + 22, sy + 8, 2, 4);
        }
      }
    }
  }

  function drawResources(state, camera) {
    for (const r of state.world.resources) {
      const s = worldToScreen(camera, r.x, r.y);
      if (s.x < -40 || s.y < -60 || s.x > canvas.width + 40 || s.y > canvas.height + 40) continue;
      const shake = r.hp < r.maxHp ? (r.maxHp - r.hp) * 1.5 : 0;
      const sx = s.x + (shake ? (Math.random() - 0.5) * shake : 0);
      if (r.kind === 'tree') drawPine(sx, s.y, r.variant);
      else if (r.kind === 'rock') drawBoulder(sx, s.y, r.variant);
      else if (r.kind === 'bush') drawBerryBush(sx, s.y);
      else if (r.kind === 'fiber') drawFlaxTuft(sx, s.y);
      // Wounded nodes show cracks / missing chunks.
      if (r.hp < r.maxHp) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✕'.repeat(r.maxHp - r.hp), sx, s.y - 34);
      }
    }
  }

  function drawPine(x, y, variant) {
    const greens = ['#2c5a26', '#356b2d', '#2a5222'];
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(x - 3, y - 2, 6, 12);
    ctx.fillStyle = greens[variant];
    ctx.beginPath();
    ctx.moveTo(x, y - 38); ctx.lineTo(x - 15, y - 8); ctx.lineTo(x + 15, y - 8); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, y - 28); ctx.lineTo(x - 12, y - 2); ctx.lineTo(x + 12, y - 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.moveTo(x, y - 38); ctx.lineTo(x - 7, y - 8); ctx.lineTo(x, y - 8); ctx.closePath(); ctx.fill();
  }

  function drawBoulder(x, y, variant) {
    ctx.fillStyle = variant === 0 ? '#8d8d85' : '#7a7a72';
    ctx.beginPath();
    ctx.moveTo(x - 14, y + 6); ctx.lineTo(x - 10, y - 10); ctx.lineTo(x + 4, y - 14);
    ctx.lineTo(x + 14, y - 4); ctx.lineTo(x + 10, y + 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 10); ctx.lineTo(x + 4, y - 14); ctx.lineTo(x + 2, y - 4); ctx.lineTo(x - 8, y - 2); ctx.closePath(); ctx.fill();
  }

  function drawBerryBush(x, y) {
    ctx.fillStyle = '#3f7a2e';
    ctx.beginPath(); ctx.arc(x - 8, y - 4, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 7, y - 6, 10, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 10, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d64545';
    for (const [bx, by] of [[-8, -8], [4, -12], [9, -3]]) {
      ctx.beginPath(); ctx.arc(x + bx, y + by, 2.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawFlaxTuft(x, y) {
    ctx.strokeStyle = '#d8c25a';
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 4, y + 4);
      ctx.quadraticCurveTo(x + i * 6, y - 8, x + i * 8, y - 14 - Math.abs(i));
      ctx.stroke();
    }
    ctx.fillStyle = '#7fb3e0';
    ctx.beginPath(); ctx.arc(x, y - 12, 2.5, 0, Math.PI * 2); ctx.fill();
  }

  function drawStructures(state, camera) {
    for (const s of state.world.structures) {
      const p = worldToScreen(camera, s.x, s.y);
      if (p.x < -80 || p.y < -80 || p.x > canvas.width + 80 || p.y > canvas.height + 80) continue;
      if (s.kind === 'campfire') drawCampfire(p.x, p.y, state);
      else if (s.kind === 'wall') drawWall(p.x, p.y);
      else if (s.kind === 'beacon') drawBeacon(p.x, p.y, state);
    }
  }

  function drawCampfire(x, y, state) {
    ctx.fillStyle = '#8d8d85';
    for (const [dx, dy] of [[-12, 4], [12, 4], [0, 8], [-7, -2], [8, -2]]) {
      ctx.beginPath(); ctx.arc(x + dx, y + dy, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x - 10, y + 2); ctx.lineTo(x + 10, y + 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 9, y - 3); ctx.lineTo(x + 9, y - 5); ctx.stroke();
    const flick = Math.sin(state.timePlayed * 9) * 2 + Math.sin(state.timePlayed * 23) * 1.2;
    ctx.fillStyle = '#ff7b1c';
    ctx.beginPath();
    ctx.moveTo(x, y - 22 - flick);
    ctx.quadraticCurveTo(x + 8, y - 8, x + 4, y + 2);
    ctx.quadraticCurveTo(x - 4, y + 2, x - 8, y - 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(x, y - 14 - flick * 0.6);
    ctx.quadraticCurveTo(x + 5, y - 4, x, y + 2);
    ctx.quadraticCurveTo(x - 5, y - 4, x, y - 14 - flick * 0.6);
    ctx.closePath(); ctx.fill();
  }

  function drawWall(x, y) {
    ctx.fillStyle = '#7a5230';
    for (let i = -1; i <= 1; i++) {
      ctx.fillRect(x + i * 10 - 4, y - 16, 8, 30);
      ctx.beginPath();
      ctx.moveTo(x + i * 10 - 4, y - 16);
      ctx.lineTo(x + i * 10, y - 22);
      ctx.lineTo(x + i * 10 + 4, y - 16);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#5d3d22';
    ctx.fillRect(x - 16, y - 8, 32, 4);
  }

  function drawBeacon(x, y, state) {
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(x - 14, y - 4, 28, 8);
    ctx.fillRect(x - 10, y - 12, 20, 8);
    ctx.fillStyle = '#8d8d85';
    ctx.beginPath(); ctx.arc(x - 12, y + 4, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 12, y + 4, 4, 0, Math.PI * 2); ctx.fill();
    const flick = Math.sin(state.timePlayed * 11) * 3;
    ctx.fillStyle = '#ff8c1a';
    ctx.beginPath();
    ctx.moveTo(x, y - 34 - flick);
    ctx.quadraticCurveTo(x + 12, y - 10, x + 6, y - 4);
    ctx.quadraticCurveTo(x - 6, y - 4, x - 12, y - 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath();
    ctx.moveTo(x, y - 22 - flick * 0.5);
    ctx.quadraticCurveTo(x + 7, y - 8, x, y - 4);
    ctx.quadraticCurveTo(x - 7, y - 8, x, y - 22 - flick * 0.5);
    ctx.closePath(); ctx.fill();
    // Smoke column.
    ctx.fillStyle = 'rgba(200,200,200,0.35)';
    for (let i = 0; i < 3; i++) {
      const sy = y - 44 - i * 12 - ((state.timePlayed * 12 + i * 20) % 24);
      ctx.beginPath(); ctx.arc(x + Math.sin(state.timePlayed + i * 2) * 4, sy, 4 + i * 2, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawPlayer(state, camera) {
    const p = state.player;
    const s = worldToScreen(camera, p.x, p.y);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(s.x, s.y + 12, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
    // Cloak body (ember-orange ranger).
    ctx.fillStyle = '#c65a1e';
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - 16);
    ctx.quadraticCurveTo(s.x + 11, s.y - 6, s.x + 9, s.y + 10);
    ctx.lineTo(s.x - 9, s.y + 10);
    ctx.quadraticCurveTo(s.x - 11, s.y - 6, s.x, s.y - 16);
    ctx.closePath(); ctx.fill();
    // Hood + face.
    ctx.fillStyle = '#8a3d12';
    ctx.beginPath(); ctx.arc(s.x, s.y - 14, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath(); ctx.arc(s.x + Math.cos(p.facing) * 2, s.y - 13 + Math.sin(p.facing) * 2, 4.5, 0, Math.PI * 2); ctx.fill();
    // Held tool.
    ctx.strokeStyle = p.tool === 'spear' ? '#a8875a' : p.tool === 'stone_axe' ? '#7a6a55' : '#5d3d22';
    ctx.lineWidth = p.tool === 'fists' ? 0 : 3;
    if (p.tool !== 'fists') {
      const hx = s.x + Math.cos(p.facing) * 12;
      const hy = s.y + Math.sin(p.facing) * 6;
      ctx.beginPath();
      ctx.moveTo(hx - Math.cos(p.facing) * 10, hy - Math.sin(p.facing) * 10);
      ctx.lineTo(hx + Math.cos(p.facing) * (p.tool === 'spear' ? 18 : 10), hy + Math.sin(p.facing) * (p.tool === 'spear' ? 18 : 10));
      ctx.stroke();
    }
    if (p.torchLit) {
      ctx.fillStyle = '#ff9d2e';
      ctx.beginPath(); ctx.arc(s.x + Math.cos(p.facing) * 16, s.y - 4 + Math.sin(p.facing) * 8, 4, 0, Math.PI * 2); ctx.fill();
    }
    // Name tag.
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Wren', s.x, s.y - 24);
  }

  function drawEnemies(state, camera) {
    for (const e of state.enemies) {
      const s = worldToScreen(camera, e.x, e.y);
      if (s.x < -60 || s.y < -60 || s.x > canvas.width + 60 || s.y > canvas.height + 60) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(s.x, s.y + 10, e.radius, 5, 0, 0, Math.PI * 2); ctx.fill();
      if (e.kind === 'boar') drawBoar(s.x, s.y, e);
      else drawWolf(s.x, s.y, e);
      if (e.flash > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.beginPath(); ctx.arc(s.x, s.y, e.radius, 0, Math.PI * 2); ctx.fill();
      }
      // Health bar when hurt.
      if (e.hp < e.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(s.x - 16, s.y - e.radius - 14, 32, 5);
        ctx.fillStyle = '#e04040';
        ctx.fillRect(s.x - 15, s.y - e.radius - 13, 30 * (e.hp / e.maxHp), 3);
      }
    }
  }

  function drawWolf(x, y, e) {
    const alpha = e.kind === 'alpha_wolf';
    const body = alpha ? '#1c1420' : '#2e2a33';
    const size = alpha ? 1.35 : 1;
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.ellipse(x, y, 16 * size, 9 * size, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 14 * size, y - 4 * size, 7 * size, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 10 * size, y - 10 * size); ctx.lineTo(x + 12 * size, y - 18 * size); ctx.lineTo(x + 15 * size, y - 10 * size);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 15 * size, y - 10 * size); ctx.lineTo(x + 18 * size, y - 18 * size); ctx.lineTo(x + 20 * size, y - 9 * size);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = alpha ? '#ff2e2e' : '#ffd23e';
    ctx.beginPath(); ctx.arc(x + 16 * size, y - 5 * size, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(x - 14 * size, y); ctx.lineTo(x - 24 * size, y - 6 * size); ctx.lineTo(x - 22 * size, y + 2); ctx.closePath(); ctx.fill();
    if (alpha) {
      ctx.fillStyle = '#ff2e2e';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ALPHA', x, y - 24);
    }
  }

  function drawBoar(x, y, e) {
    ctx.fillStyle = '#6b4a2b';
    ctx.beginPath(); ctx.ellipse(x, y, 15, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 13, y - 3, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4a3018';
    ctx.beginPath(); ctx.moveTo(x + 8, y - 9); ctx.lineTo(x + 10, y - 16); ctx.lineTo(x + 13, y - 9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f5f0dc';
    ctx.beginPath(); ctx.moveTo(x + 18, y + 2); ctx.quadraticCurveTo(x + 24, y - 2, x + 22, y - 6); ctx.stroke();
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath(); ctx.arc(x + 15, y - 4, 1.6, 0, Math.PI * 2); ctx.fill();
  }

  function drawParticles(state, camera, particles) {
    for (const pt of particles) {
      const s = worldToScreen(camera, pt.x, pt.y);
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      if (pt.shape === 'circle') {
        ctx.beginPath(); ctx.arc(s.x, s.y, pt.size, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillRect(s.x - pt.size / 2, s.y - pt.size / 2, pt.size, pt.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawWeather(state, camera) {
    if (state.weather !== 'rain') return;
    ctx.strokeStyle = 'rgba(180,200,220,0.5)';
    ctx.lineWidth = 1;
    const t = state.timePlayed * 900;
    for (let i = 0; i < 60; i++) {
      const x = ((i * 97 + t) % (canvas.width + 40)) - 20;
      const y = ((i * 61 + t * 1.4) % (canvas.height + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y + 12);
      ctx.stroke();
    }
    void camera;
  }

  /** Day/night darkness with pools of light around fires, the player, torches. */
  function drawLighting(state, camera) {
    const isDay = state.phase === 'day';
    const prog = phaseProgress(state);
    let darkness = 0;
    if (isDay) darkness = 0.12 + prog * 0.25; // dusk creeps in
    else darkness = 0.62 - prog * 0.25; // night slowly lifts toward dawn
    if (state.weather === 'rain') darkness = Math.min(0.85, darkness + 0.08);
    if (darkness <= 0.02) return;
    lctx.clearRect(0, 0, canvas.width, canvas.height);
    lctx.fillStyle = `rgba(8, 10, 38, ${darkness})`;
    lctx.fillRect(0, 0, canvas.width, canvas.height);
    lctx.globalCompositeOperation = 'destination-out';
    const cut = (x, y, r) => {
      const g = lctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath(); lctx.arc(x, y, r, 0, Math.PI * 2); lctx.fill();
    };
    const p = worldToScreen(camera, state.player.x, state.player.y);
    cut(p.x, p.y, CONFIG.LIGHT.PLAYER + (state.player.torchLit ? CONFIG.LIGHT.TORCH : 0));
    for (const s of state.world.structures) {
      const sp = worldToScreen(camera, s.x, s.y);
      if (s.kind === 'campfire') cut(sp.x, sp.y, state.weather === 'rain' ? CONFIG.LIGHT.CAMPFIRE_RAIN : CONFIG.LIGHT.CAMPFIRE);
      if (s.kind === 'beacon') cut(sp.x, sp.y, CONFIG.LIGHT.BEACON);
    }
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
  }

  function bar(x, y, w, h, frac, color, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = '#222';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 4, y + h - 3);
  }

  function drawHud(state, ui) {
    if (state.status === 'title') return;
    // Vitals, top-left.
    bar(14, 14, 190, 16, state.player.hp / CONFIG.PLAYER_MAX_HP, '#d64545', `HP ${Math.ceil(state.player.hp)}`);
    bar(14, 34, 190, 14, state.player.hunger / CONFIG.PLAYER_MAX_HUNGER, '#e08a2e', `FOOD ${Math.ceil(state.player.hunger)}`);
    bar(14, 52, 190, 12, state.player.stamina / CONFIG.PLAYER_MAX_STAMINA, '#4da34d', 'STAMINA');
    // Day + clock dial, top-right.
    const cx = canvas.width - 46;
    const cy = 40;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f2e6c9';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2); ctx.stroke();
    const prog = phaseProgress(state);
    const angle = -Math.PI / 2 + prog * Math.PI * 2;
    ctx.fillStyle = state.phase === 'day' ? '#ffd23e' : '#9db8e8';
    ctx.beginPath(); ctx.arc(cx, cy, 24, -Math.PI / 2, angle, false); ctx.lineTo(cx, cy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.phase === 'day' ? '☀' : '☾', cx, cy + 5);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Day ${state.day} / 5`, cx - 40, cy - 4);
    ctx.font = '11px sans-serif';
    ctx.fillStyle = state.weather === 'rain' ? '#9db8e8' : '#f2e6c9';
    ctx.fillText(state.weather === 'rain' ? 'Rain' : state.phase === 'day' ? 'Daylight' : 'Night', cx - 40, cy + 12);
    // Objective line under the vitals.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const obj = state.beaconLit
      ? 'Beacon lit! Survive to dawn of Day 6.'
      : 'Objective: gather, build a Beacon (C), light it before dawn of Day 6.';
    ctx.fillRect(14, 72, ctx.measureText(obj).width + 16, 20);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(obj, 22, 86);
    // Messages, bottom-left above the hotbar.
    ctx.font = '12px sans-serif';
    state.messages.slice(-4).forEach((m, i) => {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      const w = ctx.measureText(m.text).width + 12;
      ctx.fillRect(14, canvas.height - 118 - (3 - i) * 20, w, 17);
      ctx.fillStyle = '#fff';
      ctx.fillText(m.text, 20, canvas.height - 105 - (3 - i) * 20);
    });
    drawHotbar(state, ui);
    drawInventoryRow(state);
  }

  function drawHotbar(state, ui) {
    const slots = [
      { key: '1', label: '🪓', item: 'stone_axe', name: 'Axe' },
      { key: '2', label: '🗡️', item: 'spear', name: 'Spear' },
      { key: '3', label: '🔥', item: 'torch', name: 'Torch' },
      { key: '4', label: '🫐', item: 'berries', name: 'Berries' },
      { key: '5', label: '🍖', item: 'cooked_meat', name: 'Meal' },
      { key: '6', label: '🩹', item: 'bandage', name: 'Bandage' },
    ];
    const size = 46;
    const gap = 6;
    const total = slots.length * (size + gap) - gap;
    let x = (canvas.width - total) / 2;
    const y = canvas.height - size - 12;
    slots.forEach((slot, i) => {
      const owned = (state.inventory[slot.item] || 0) > 0 || (slot.item === 'stone_axe' && state.player.tool === 'stone_axe');
      const active = (slot.item === 'stone_axe' && state.player.tool === 'stone_axe')
        || (slot.item === 'spear' && state.player.tool === 'spear')
        || (slot.item === 'torch' && state.player.torchLit);
      ctx.fillStyle = active ? 'rgba(255,210,62,0.85)' : 'rgba(0,0,0,0.6)';
      ctx.fillRect(x - 1, y - 1, size + 2, size + 2);
      ctx.fillStyle = owned ? '#2e2a26' : '#1a1a1a';
      ctx.fillRect(x, y, size, size);
      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      ctx.globalAlpha = owned ? 1 : 0.35;
      ctx.fillText(slot.label, x + size / 2, y + 26);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(slot.key, x + 8, y + 12);
      const count = state.inventory[slot.item] || 0;
      if (count > 0) {
        ctx.fillStyle = '#ffe9a8';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(String(count), x + size - 5, y + size - 5);
      }
      ctx.textAlign = 'left';
      void i;
      x += size + gap;
    });
    void ui;
  }

  function drawInventoryRow(state) {
    const items = [
      ['🪵', 'wood', state.inventory.wood],
      ['🪨', 'stone', state.inventory.stone],
      ['🌾', 'fiber', state.inventory.fiber],
      ['🥩', 'meat', state.inventory.meat],
    ];
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'left';
    let x = 14;
    const y = canvas.height - 14;
    for (const [icon, , count] of items) {
      const text = `${icon} ${count}`;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x - 4, y - 14, ctx.measureText(text).width + 10, 18);
      ctx.fillStyle = '#fff';
      ctx.fillText(text, x, y);
      x += ctx.measureText(text).width + 16;
    }
    ctx.fillStyle = '#f2e6c9';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    const help = 'WASD move · Click chop / fight · E gather · C craft · 1-6 use · M mute · P pause';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(10, canvas.height - 78, ctx.measureText(help).width + 12, 16);
    ctx.fillStyle = '#f2e6c9';
    ctx.fillText(help, 16, canvas.height - 66);
  }

  function drawCraftPanel(state, ui) {
    const panelW = 400;
    const panelH = 400;
    const rowH = 40;
    const x = (canvas.width - panelW) / 2;
    const y = (canvas.height - panelH) / 2;
    ctx.fillStyle = 'rgba(10,12,8,0.92)';
    ctx.fillRect(x, y, panelW, panelH);
    ctx.strokeStyle = '#c9a86a';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, panelW, panelH);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Crafting — Wren\'s Pack', x + 16, y + 28);
    ctx.fillStyle = '#f2e6c9';
    ctx.font = '12px sans-serif';
    ctx.fillText('Click a recipe to craft it. [C] closes.', x + 16, y + 48);
    let rowY = y + 66;
    ui.craftRows = [];
    const nearFire = ui.nearCampfire;
    for (const [id, recipe] of Object.entries(ui.recipes)) {
      const costText = Object.entries(recipe.cost).map(([item, qty]) => `${qty} ${item}`).join(' + ');
      const afford = Object.entries(recipe.cost).every(([item, qty]) => (state.inventory[item] || 0) >= qty);
      const needsFire = recipe.needsFire && !nearFire;
      ctx.fillStyle = afford && !needsFire ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.3)';
      ctx.fillRect(x + 10, rowY, panelW - 20, rowH - 6);
      ctx.fillStyle = afford && !needsFire ? '#fff' : '#999';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(recipe.name, x + 18, rowY + 15);
      ctx.font = '11px sans-serif';
      ctx.fillStyle = needsFire ? '#ff9d9d' : '#d8c9a0';
      ctx.fillText(needsFire ? `${costText} — needs campfire` : costText, x + 18, rowY + 30);
      ctx.fillStyle = '#aaa';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(recipe.desc.slice(0, 30), x + panelW - 16, rowY + 15);
      ctx.textAlign = 'left';
      ui.craftRows.push({ id, x: x + 10, y: rowY, w: panelW - 20, h: rowH - 6 });
      rowY += rowH;
    }
  }

  function drawTitleScreen(state) {
    ctx.fillStyle = 'rgba(8,14,10,0.72)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 52px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EMBERFALL VALE', canvas.width / 2, 150);
    ctx.fillStyle = '#f2e6c9';
    ctx.font = '20px sans-serif';
    ctx.fillText('A survival game — five days, one beacon, and the wolves of the night.', canvas.width / 2, 185);
    ctx.font = '15px sans-serif';
    const lines = [
      'You are Wren, a ranger shipwrecked on a pine island. Gather wood, stone, berries and flax.',
      'Craft a campfire, an axe, a spear — and before dawn of Day 6, build and light the Signal Beacon.',
      'Wolves hunt at night and fear firelight. Boars charge by day. Hunger never sleeps.',
      '',
      'WASD / arrows — move      Mouse — aim, click to chop or fight      E — gather close by',
      'C — crafting      1-6 — tools & food      Shift — sprint      M — mute      P — pause',
      '',
      'Click anywhere to begin.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, canvas.width / 2, 240 + i * 26));
    void state;
  }

  function drawPausedScreen() {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused', canvas.width / 2, canvas.height / 2 - 10);
    ctx.font = '15px sans-serif';
    ctx.fillText('Press P to carry on.', canvas.width / 2, canvas.height / 2 + 22);
  }

  function drawEndScreen(state, won) {
    ctx.fillStyle = won ? 'rgba(20,40,16,0.78)' : 'rgba(30,8,8,0.78)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = won ? '#ffd23e' : '#ff6b6b';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(won ? 'RESCUED!' : 'THE VALE CLAIMS YOU', canvas.width / 2, 170);
    ctx.fillStyle = '#f2e6c9';
    ctx.font = '17px sans-serif';
    const cause = won
      ? 'The beacon burned bright at dawn — the rescue boat found Wren.'
      : state.lastDamageSource === 'starvation'
        ? 'Hunger won in the end. The vale is quiet again.'
        : `A ${state.lastDamageSource || 'creature'} ended the run.`;
    ctx.fillText(cause, canvas.width / 2, 210);
    ctx.font = '15px sans-serif';
    const lines = [
      `Days survived: ${state.day}   ·   Gathered: ${state.stats.gathered}   ·   Crafted: ${state.stats.crafted}   ·   Kills: ${state.stats.kills}`,
      `Nights survived: ${state.stats.nightsSurvived}`,
      '',
      'Press R to play again.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, canvas.width / 2, 260 + i * 26));
  }

  return { render };
}
