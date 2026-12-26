import { initGame } from './game.js';

function ordinal(n) {
  if (n === 1) return 'ST';
  if (n === 2) return 'ND';
  if (n === 3) return 'RD';
  return 'TH';
}

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '--:--.--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

window.addEventListener('DOMContentLoaded', async () => {
  const $ = (id) => document.getElementById(id);

  const loaderEl = $('loader-overlay');
  const loaderFill = $('loader-fill');
  const loaderStatus = $('loader-status');

  const menuEl = $('menu-overlay');
  const hudEl = $('hud');
  const pauseEl = $('pause-overlay');
  const finishEl = $('finish-overlay');
  const countdownEl = $('countdown');
  const wrongWayEl = $('wrong-way');
  const toastEl = $('toast');
  const speedEl = $('hud-speed');
  const gearEl = $('hud-gear');
  const rpmArc = $('rpm-arc');
  const nitroFill = $('nitro-fill');
  const posNumEl = $('hud-pos-num');
  const posSupEl = $('hud-pos-sup');
  const lapEl = $('hud-lap');
  const timerEl = $('hud-timer');
  const bestEl = $('hud-best');
  const muteBtn = $('btn-mute');
  const glbControls = $('glb-controls');
  const glbInput = $('glb-file-input');
  const dropBanner = $('drop-banner');
  const speedVignette = $('speed-vignette');

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  const ARC_LEN = 276; // stroke-dasharray matching SVG arc path

  const ui = {
    showToast,
    setLoadProgress(fraction, text) {
      if (loaderFill) loaderFill.style.width = `${Math.round(Math.min(1, Math.max(0.05, fraction)) * 100)}%`;
      if (loaderStatus && text) loaderStatus.textContent = text;
    },
    onRaceStart() {
      menuEl.classList.add('hidden');
      finishEl.classList.add('hidden');
      pauseEl.classList.add('hidden');
      hudEl.classList.remove('hidden');
    },
    setMenuVisible(vis) {
      menuEl.classList.toggle('hidden', !vis);
      hudEl.classList.toggle('hidden', vis);
      finishEl.classList.add('hidden');
      pauseEl.classList.add('hidden');
    },
    setPaused(paused) {
      pauseEl.classList.toggle('hidden', !paused);
    },
    setCountdown(text) {
      countdownEl.textContent = text;
      countdownEl.classList.toggle('visible', Boolean(text));
      countdownEl.classList.toggle('go', text === 'GO!');
    },
    updateMuteBtn(muted) {
      muteBtn.textContent = muted ? '🔇' : '🔊';
    },
    updateHUD(d) {
      speedEl.textContent = String(d.kmh).padStart(3, '0');
      gearEl.textContent = d.gear;
      const offset = ARC_LEN * (1 - Math.min(1, Math.max(0, d.rpm)));
      rpmArc.style.strokeDashoffset = String(offset);
      rpmArc.style.stroke = d.rpm > 0.87 ? '#ff2a2a' : d.rpm > 0.68 ? '#ff9d00' : '#00d8ff';
      nitroFill.style.width = `${Math.max(0, Math.min(100, d.nitro))}%`;
      nitroFill.classList.toggle('active', d.nitroActive);
      posNumEl.textContent = String(d.position);
      posSupEl.textContent = ordinal(d.position);
      lapEl.textContent = `${d.lap}/${d.totalLaps}`;
      timerEl.textContent = d.raceTime;
      bestEl.textContent = d.bestLap;
      wrongWayEl.classList.toggle('hidden', !d.wrongWay);
      // Subtle peripheral speed tunnel blur-vignette above 210 km/h
      const vAlpha = Math.max(0, Math.min(0.62, (d.kmh - 195) / 180));
      speedVignette.style.opacity = d.nitroActive ? String(Math.max(0.45, vAlpha)) : String(vAlpha);
    },
    showFinish(racers, player) {
      hudEl.classList.add('hidden');
      finishEl.classList.remove('hidden');
      const sorted = [...racers].sort((a, b) => {
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        return b.totalProgress - a.totalProgress;
      });
      const rank = sorted.indexOf(player) + 1;
      $('finish-rank').textContent = `${rank}${ordinal(rank)}`;
      $('finish-time').textContent = fmtTime(player.finishTime);
      $('finish-best').textContent = fmtTime(player.bestLap);

      const board = $('leaderboard');
      board.innerHTML = '';
      sorted.forEach((r, idx) => {
        const row = document.createElement('div');
        row.className = `lb-row${r.isPlayer ? ' me' : ''}`;
        const gap = r.finished ? fmtTime(r.finishTime) : `${Math.round(Math.max(0, (3 - r.totalProgress) * 2100))}m left`;
        row.innerHTML = `<span class="lb-pos">${idx + 1}</span>
          <span class="lb-swatch" style="background:${r.paint.hex}"></span>
          <span class="lb-name">${r.name}</span>
          <span class="lb-time">${gap}</span>`;
        board.appendChild(row);
      });
    },
  };

  let game;
  try {
    game = await initGame(ui);
  } catch (err) {
    console.error(err);
    if (loaderStatus) loaderStatus.textContent = 'Error loading 3D assets — check console';
    return;
  }
  window.__APEX_GT__ = game;
  if (loaderEl) {
    loaderEl.classList.add('done');
    setTimeout(() => loaderEl.remove(), 550);
  }

  // Populate Paint Swatches
  const swatchesEl = $('paint-swatches');
  game.getPaints().forEach((p, idx) => {
    const b = document.createElement('button');
    b.className = `swatch${idx === 0 ? ' active' : ''}`;
    b.title = p.name;
    b.style.background = p.hex;
    b.addEventListener('click', () => {
      document.querySelectorAll('.swatch').forEach((s) => s.classList.remove('active'));
      b.classList.add('active');
      game.setPaint(idx);
    });
    swatchesEl.appendChild(b);
  });

  // Populate Moods
  const moodsEl = $('mood-pills');
  game.getMoods().forEach((m, idx) => {
    const b = document.createElement('button');
    b.className = `pill${idx === 0 ? ' active' : ''}`;
    b.textContent = m.label;
    b.addEventListener('click', () => {
      document.querySelectorAll('#mood-pills .pill').forEach((s) => s.classList.remove('active'));
      b.classList.add('active');
      game.setMood(m.key);
    });
    moodsEl.appendChild(b);
  });

  // Action Buttons
  $('btn-start').addEventListener('click', () => game.startRace());
  $('btn-restart').addEventListener('click', () => game.restartRace());
  $('btn-resume').addEventListener('click', () => {
    game.togglePause();
    ui.setPaused(false);
  });
  $('btn-pause-restart').addEventListener('click', () => game.restartRace());
  $('btn-pause-menu').addEventListener('click', () => game.returnToMenu());
  $('btn-finish-menu').addEventListener('click', () => game.returnToMenu());
  $('btn-cam').addEventListener('click', () => game.cycleCamera());
  $('btn-pause').addEventListener('click', () => {
    const paused = game.togglePause();
    ui.setPaused(paused);
  });
  muteBtn.addEventListener('click', () => ui.updateMuteBtn(game.toggleMute()));

  // Meshy GLB Loading (Button + Drag & Drop)
  async function handleGLBFile(file) {
    if (!file) return;
    if (!/\.(glb|gltf)$/i.test(file.name)) {
      showToast('Please select a .glb or .gltf 3D model');
      return;
    }
    try {
      showToast(`Loading ${file.name}...`);
      const info = await game.loadMeshyGLB(file);
      glbControls.classList.remove('hidden');
      showToast(`Loaded Meshy model: ${info.name}`);
    } catch (err) {
      console.error(err);
      showToast('Failed to load GLB model');
    }
  }

  $('btn-load-glb').addEventListener('click', () => glbInput.click());
  $('btn-hud-glb').addEventListener('click', () => glbInput.click());
  glbInput.addEventListener('change', (e) => handleGLBFile(e.target.files[0]));

  $('btn-glb-rotate').addEventListener('click', () => {
    if (game.rotateCustomModel()) showToast('Rotated model +90°');
  });
  $('btn-glb-reset').addEventListener('click', () => {
    game.clearCustomModel();
    glbControls.classList.add('hidden');
    showToast('Restored default supercar');
  });

  // Drag & Drop GLB anywhere
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragDepth++;
    dropBanner.classList.remove('hidden');
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropBanner.classList.add('hidden');
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    dropBanner.classList.add('hidden');
    if (e.dataTransfer?.files?.length) {
      handleGLBFile(e.dataTransfer.files[0]);
    }
  });

  // Touch Controls binding
  const bindTouch = (id, key) => {
    const el = $(id);
    if (!el) return;
    const on = (e) => { e.preventDefault(); game.setTouchControl(key, true); el.classList.add('active'); };
    const off = (e) => { e.preventDefault(); game.setTouchControl(key, false); el.classList.remove('active'); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('pointercancel', off);
  };
  bindTouch('t-left', 'left');
  bindTouch('t-right', 'right');
  bindTouch('t-gas', 'gas');
  bindTouch('t-brake', 'brake');
  bindTouch('t-drift', 'drift');
  bindTouch('t-nitro', 'nitro');
});
