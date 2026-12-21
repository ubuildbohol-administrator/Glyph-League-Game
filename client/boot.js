import { Game } from './main.js';
import { Lobby } from './lobby.js';
async function assets() {
  const urls = {
    title: 'menu/title',
    moon: 'arenas/moon',
    ember: 'arenas/ember',
    astral: 'arenas/astral',
    cast: 'characters/cast',
    poses: 'characters/poses'
  };
  const images = {};
  const files = Object.entries(urls).map(async ([key, url]) => {
    const image = new Image();
    image.src = '/art/' + url + '.webp';
    await image.decode();
    images[key] = image;
  });
  await Promise.all([...files, ...['Jost', 'JostBold', 'Crown'].map(font => document.fonts.load('20px ' + font))]);
  return images;
}

// Both the hosted page and the portable server use this lifecycle.
export function mount() {
  const canvas = document.getElementById('arena');
  const root = document.getElementById('lobby'),
    loader = document.getElementById('loading');
  const controller = new AbortController();
  const bind = (node, event, handler) => node.addEventListener(event, handler, {
    signal: controller.signal
  });
  let game,
    frame,
    previous = 0,
    cost = 0,
    changed = 0,
    interval = 0,
    cap = 2,
    capUntil = 0;
  assets().then(images => {
    if (controller.signal.aborted) return;
    game = new Game(canvas, images);
    game.detail = [1, 2, 0][game.opts.graphics];
    function resize() {
      const rect = canvas.getBoundingClientRect();
      // Cap pixel fill per tier independently of the physical device scale.
      const scale = Math.max(.5, Math.min([.7, 1, 1.25][game.detail], Math.max(rect.width / 1600, rect.height / 900) * window.devicePixelRatio));
      const w = Math.round(1600 * scale),
        h = Math.round(900 * scale);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      game.full = !!document.fullscreenElement;
    }
    const view = game.view = new Lobby(game, root, resize);
    view.sync();
    view.refresh().then(() => {
      const params = new URLSearchParams(location.search);
      if (params.get('profile') === '1' && game.screen === 'title') {
        history.replaceState(null, '', location.pathname);
        view.account(true);
      } else if (/^[A-Z2-9]{5}$/.test(params.get('duel') || '') && game.screen === 'title') {
        history.replaceState(null, '', location.pathname);
        view.versus(params.get('duel'));
      } else if (/^\d{1,2}$/.test(params.get('board')) && game.screen === 'title') {
        view.stage = Number(params.get('board'));
        view.period = params.get('period') === 'all' ? 'all' : 'today';
        view.board(true);
      }
    });
    bind(window, 'resize', () => {
      resize();
      view.touchMenu();
    });
    bind(document, 'fullscreenchange', () => {
      resize();
      if (view.dialog.open && view.dialog.className === 'options') view.options();
    });
    bind(window, 'keydown', event => game.key(event));
    bind(canvas, 'pointermove', event => game.move(event));
    bind(canvas, 'pointerdown', event => {
      event.preventDefault();
      canvas.focus({
        preventScroll: true
      });
      const action = game.move(event);
      if (action) game.choose(action);else if (game.screen === 'intro' && !game.ranked) game.change('play');
    });
    bind(canvas, 'pointerleave', () => {
      game.hover = '';
      game.pointer.x = -1;
    });
    bind(window, 'blur', () => game.pause());
    bind(document, 'visibilitychange', () => {
      previous = 0;
      if (document.hidden) {
        game.pause();
        game.sound.ac?.suspend().catch(() => {});
      } else if (game.sound.ac) game.sound.wake();
    });
    // Auto graphics: watch how long each frame takes to draw and step detail down before the game stutters,
    // then back up once there has been room to spare for a while.
    function govern(ms, now, dt) {
      const fixed = [null, 2, 0][game.opts.graphics];
      if (fixed != null) return void (game.detail !== fixed && (game.detail = fixed, resize()));
      cost = cost ? cost * .9 + ms * .1 : ms;
      if (game.screen !== 'play') { interval = 0; return; }
      // Drawing may be queued by the GPU. Include missed animation frames.
      interval = interval * .9 + Math.min(dt * 1000, 65) * .1;
      if (now > capUntil) cap = 2;
      let next = game.detail;
      if ((cost > 11 || interval > 24) && now - changed > 850 && next > 0) {
        next--;
        // Don't climb straight back to the level that just stuttered.
        cap = next;
        capUntil = now + 30000;
      } else if (cost < 5 && interval < 18 && now - changed > 6000 && next < cap) next++;
      if (next !== game.detail) {
        game.detail = next;
        changed = now;
        cost = interval = 0;
        resize();
      }
    }
    function paint(time) {
      if (!previous) previous = time;
      // Keep the ranked clock aligned with real time during occasional slow
      // frames. The server independently checks time at submission.
      const dt = (time - previous) / 1000;
      const cap = ['play', 'intro', 'outro', 'countdown', 'duelresult'].includes(game.screen) ? 0 : view.dialog.open ? 1 / 15 : 1 / 40;
      if (dt >= cap) {
        game.update(Math.min(game.ranked || game.duel ? 1 : .3, dt));
        previous = time;
        const begun = performance.now();
        game.render();
        govern(performance.now() - begun, time, dt);
        if (!view.keys.hidden) view.touchPrompt();
      }
      frame = requestAnimationFrame(paint);
    }
    game.render();
    loader.hidden = true;
    frame = requestAnimationFrame(paint);
  }).catch(error => {
    console.error(error);
    loader.textContent = 'Could not load the arena. Refresh to retry.';
  });
  return () => {
    controller.abort();
    if (frame) cancelAnimationFrame(frame);
    game?.sound.ac?.close().catch(() => {});
    root.replaceChildren();
  };
}
