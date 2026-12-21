import { call } from './api.js';
import { icon, crest } from './icons.js';
import { MODES, STAGES, TYPES, WAVES, SKILLS, relicsFor } from '../engine/catalog.js';
import { Painter } from './paint.js';
import { portrait } from './animations/burrow.js';
import { Duel } from './duel.js';
import { signatures } from '../engine/bosses.js';
import { schools } from '../engine/expedition.js';
import { styles, challenge, saveJournal, dailyNumber, untilReset, shareText } from './records.js';
import { lossCard, cardBlob } from './card.js';
const buttons = (key, text, style = 'link', symbol = '') => `<button type="button" class="${style}" data-action="${key}">${symbol ? icon(symbol) : ''}${text}</button>`;
const control = (key, label, symbol) => `<button type="button" data-action="${key}" class="tool" aria-label="${label}" title="${label}">${icon(symbol)}</button>`;
const face = (src, size = '') => src ? `<img class="face ${size}" src="${encode(src)}" alt="">` : `<span class="face ${size}">${icon('player')}</span>`;
const peakLine = (wpm, level) => wpm == null ? 'No ranked runs yet' : 'Peak ' + wpm + ' WPM · Level ' + (STAGES[level - 1]?.numeral || level);
const person = p => `<button type="button" class="person" data-action="who-${encode(p.name)}">${face(p.avatar)}<span><strong>${encode(p.name)}</strong><small>${peakLine(p.wpm, p.level)}</small></span></button>`;
// Pictures are cropped to fill and re-encoded small enough for the server's limits.
async function shrink(file, kind) {
  const [w, h, limit] = kind === 'avatar' ? [160, 160, 16000] : [720, 240, 30000];
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const k = Math.max(w / image.width, h / image.height);
  canvas.getContext('2d').drawImage(image, (w - image.width * k) / 2, (h - image.height * k) / 2, image.width * k, image.height * k);
  for (let q = .86; q > .2; q -= .08) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length <= limit) return url;
  }
  throw new Error('That picture is too detailed. Try another one.');
}
const encode = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", "&#39;");
const GRAPHICS = [['Auto', 'Every effect and animation stays on. Auto lowers the resolution the moment the game would stutter and raises it back when there is room.'], ['High', 'High draws everything at full resolution.'], ['Smooth', 'Smooth keeps every effect and animation at a lower resolution, for slower devices and phones.']];
const menuArt = i => `<span class="sprite s${i}" aria-hidden="true"></span>`;
const format = n => n.toLocaleString('en-US');
const note = 'Ranked games send in-game letters, spell actions and timing for score checks. Only your name and game statistics appear on the board.';
export class Lobby {
  constructor(game, root, resize) {
    this.game = game;
    this.root = root;
    this.resize = resize;
    this.me = null;
    this.stage = 0;
    this.period = 'today';
    this.offset = 0;
    this.revision = 0;
    // Last result per board, shown instantly while a fresh copy loads.
    this.boards = new Map();
    root.innerHTML = `
      <div id="home" hidden>
        <header>
          <button type="button" class="identity" data-action="preview"><span class="avatar">${icon('player')}</span><span id="player">Sign in</span></button>
          <div class="tools">${control('mute', 'Toggle sound', 'sound')}${control('options', 'Settings', 'settings')}${control('fullscreen', 'Full screen', 'full')}</div>
        </header>
        <div class="masthead">
          ${crest}
          <h1>GLYPH</h1>
          <p class="sub"><i></i>Arcane Survival<i></i></p>
          <p class="tagline">Type the words. Defeat the guardians.</p>
          <div class="actions">
            ${buttons('ranked', 'Daily challenge', 'gold', 'swords')}
            ${buttons('practice', 'Practice', 'outline', 'practice')}
            ${buttons('versus', 'Versus a friend', 'outline', 'swords')}
          </div>
          <nav>
          ${buttons('board', 'Leaderboard', 'link', 'trophy')}<b aria-hidden="true"></b>${buttons('players', 'Players', 'link', 'player')}<b aria-hidden="true"></b>${buttons('book', 'Spellbook', 'link', 'book')}
          </nav>
        </div>
        <footer><div id="record"></div></footer>
      </div>
      <dialog aria-labelledby="dialog-title"></dialog>
      <div role="status" aria-live="polite" id="notice" hidden></div>
      <div id="keys" hidden></div><div id="touch-menu" hidden></div>`;
    this.home = root.querySelector('#home');
    this.dialog = root.querySelector('dialog');
    this.keys = root.querySelector('#keys');
    this.quick = root.querySelector('#touch-menu');
    this.dialog.addEventListener('close', () => {
      // A closed dialog stays in the DOM. Release the two full-size card
      // surfaces and their event handlers until the next profile preview.
      if (!this.dialog.open) this.dialog.querySelector('.player-pass')?.remove();
      this.revision++;
      // Closing the room dialog before a round starts leaves the room.
      if (this.game.duel && this.game.screen === 'title') this.game.leaveDuel();
      this.pending = false;
      if (!this.dialog.open) this.game.canvas.focus({
        preventScroll: true
      });
    });
    root.addEventListener('click', event => {
      const button = event.target.closest('[data-action]');
      if (!button || button.disabled) return;
      this.dispatch(button.dataset.action);
    });
    this.dialog.addEventListener('submit', event => {
      event.preventDefault();
      if (event.target.dataset.op === 'search') this.findPlayers(event.target);
      else this.sendAccount(event.target);
    });
    this.dialog.addEventListener('change', event => {
      if (event.target.matches('input[type=file]') && event.target.files[0]) this.setPicture(event.target.dataset.kind, event.target.files[0]);
    });
    this.dialog.addEventListener('click', e => {
      if (e.target === this.dialog && !this.pending) this.dismiss();
    });
    this.keys.innerHTML = '<output></output>' + ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '12345'].map((row, i) => '<div>' + [...row].map(ch => `<button tabindex="-1" type="button" data-key="${ch}">${i === 3 ? SKILLS[+ch - 1].word : ch}</button>`).join('') + (i === 2 ? '<button tabindex="-1" data-key="&lt;">Del</button><button tabindex="-1" data-key=" ">Clear</button>' : '') + '</div>').join('');
    this.keys.addEventListener('pointerdown', e => {
      if (e.target.dataset.key !== undefined) {
        e.preventDefault();
        game.act(e.target.dataset.key);
      }
    });
  }

  touchPrompt() {
    const run = this.game.run;
    const label = run.lock ? run.input + ' · ' + run.lock.word.slice(run.input.length) :
      run.nearest().filter(u => run.visible(u)).sort((a, b) => Number(!!b.guardian) - Number(!!a.guardian))
        .slice(0, 5).map(u => u.word).join('   ');
    if (this.touchLabel !== label) {
      this.keys.querySelector('output').textContent = label || 'Get ready';
      this.touchLabel = label;
    }
  }

  async refresh() {
    try {
      this.me = await call('me');
      this.syncSkin();
    } catch {
      this.me = null;
    }
    this.sync();
    this.refreshBest();
  }

  // The same journal drives gameplay and the owner's card. Serialize saves so
  // quickly cycling through the available styles cannot publish a stale skin.
  async syncSkin() {
    const me = this.me;
    if (!me?.profile || me.skin === undefined || this.savingSkin === me) return;
    this.savingSkin = me;
    try {
      while (this.me === me && me.skin !== this.game.book.skin) {
        const skin = this.game.book.skin;
        await call('skin', { skin });
        me.skin = skin;
      }
    } catch {
      if (this.me === me) this.message('Skin equipped locally. Reopen your profile to sync it.', 3000);
    } finally {
      if (this.savingSkin === me) this.savingSkin = null;
    }
  }

  async refreshBest() {
    const field = this.root.querySelector('#record');
    field.innerHTML = icon('diamond') + '<span>Ten arenas</span><i></i><span>90s waves &amp; boss fights</span>';
    // Warm the board the Leaderboard button opens first, so it shows without waiting.
    call('board', undefined, { stage: 0, period: 'today', offset: 0 }).then(d => this.boards.set('0|today|0', d), () => {});
    if (!this.me?.profile) return;
    const data = await call('board', undefined, {
      stage: 0,
      period: 'all',
      offset: 0
    }).catch(() => null);
    if (data) this.boards.set('0|all|0', data);
    if (data?.me && this.me?.profile) field.innerHTML = icon('trophy') + '<span>Personal best</span> <strong>' + format(data.me.score) + '</strong><i></i> Rank #' + data.me.position;
  }

  sync() {
    const game = this.game;
    this.root.querySelector('#player').textContent = this.me?.profile?.name || (this.me?.email ? 'Register name' : 'Sign in');
    this.root.querySelector('[data-action=mute]').innerHTML = icon(game.opts.mute ? 'mute' : 'sound');
    this.home.hidden = game.screen !== 'title';
    this.keys.hidden = !window.matchMedia('(pointer:coarse)').matches || game.screen !== 'play';
    this.touchMenu();
    this.root.parentElement.dataset.screen = game.screen;
    this.root.parentElement.dataset.reduced = String(game.opts.low);
    this.resize();
  }

  touchMenu() {
    const g = this.game,
      r = g.run;
    const show = window.matchMedia('(pointer:coarse) and (orientation:portrait)').matches;
    this.quick.hidden = !show || !['pause', 'result', 'play'].includes(g.screen);
    if (this.quick.hidden) return;
    if (g.screen === 'play') {
      this.quick.innerHTML = buttons('pause', 'Pause', 'link');
      return;
    }
    if (g.screen === 'pause') {
      this.quick.innerHTML = buttons('resume', 'Resume', 'gold') + buttons('retry', 'Retry in practice', 'link') + buttons('home', 'Title screen', 'link');
      return;
    }
    const clear = r.state === 'clear';
    const pick = clear ? (r.offers?.() ?? relicsFor(r.level)).map((item, i) => buttons('relic' + i, '<b>' + item.title + '</b> · ' + item.desc, g.selected === i ? 'chosen' : 'relic')).join('') : '';
    const action = clear ? 'next' : g.ranked ? 'ranked' : r.state === 'lost' ? 'retry' : 'start';
    const label = g.upload === 'error' ? 'Retry save' : g.upload === 'waiting' ? 'Saving…' : clear ? 'Continue' : g.ranked ? 'New run' : 'Play again';
    this.quick.innerHTML = (g.ranked ? '<p>' + encode(g.submissionMessage) + '</p>' : '') + pick + buttons(action, label, 'gold') + '<div>' + buttons('board', 'Leaderboard') + buttons('share-result', 'Share') + buttons('home', 'Home') + '</div>';
  }

  message(text, delay = 0) {
    const item = this.root.querySelector('#notice');
    clearTimeout(this.timer);
    item.textContent = text;
    item.hidden = !text;
    if (delay) this.timer = setTimeout(() => item.hidden = true, delay);
  }

  dismiss() {
    if (this.dialog.open) this.dialog.close();
  }

  frame(kind, title, body, kicker = 'Glyph') {
    this.revision++;
    this.dialog.className = kind;
    this.dialog.innerHTML = `<section><div class="heading"><div><div class="eyebrow">${kicker}</div><h2 id="dialog-title">${title}</h2></div>
      ${control('close', 'Close', 'close')}</div>${body}</section>`;
    if (!this.dialog.open) this.dialog.showModal();
    this.dialog.scrollTop = 0;
  }

  async dispatch(code) {
    const g = this.game;
    if (g.busy) return;
    g.sound.wake();
    g.sound.cue('pick');
    if (code === 'close') return this.dismiss();
    if (code === 'preview') return this.me?.profile ? this.profile(this.me.profile.name) : this.account();
    if (code === 'submit-ranked') {
      this.dismiss();
      return g.playRanked();
    }
    if (code === 'restore') return this.refresh().then(() => this.account(this.wantRank));
    if (code === 'signup' || code === 'login') return this.account(this.wantRank, code);
    if (code === 'logout') {
      try {
        await call('logout', {});
        await this.refresh();
        this.dismiss();
        this.message('Signed out.', 1800);
      } catch (error) {
        this.message(error.message, 3800);
      }
      return;
    }
    if (code === 'all' || code === 'today') {
      this.period = code;
      this.offset = 0;
      return this.board(true);
    }
    if (code.startsWith('stage-')) {
      this.stage = Number(code.slice(6));
      this.offset = 0;
      return this.board(true);
    }
    if (code === 'prev' || code === 'next') {
      this.offset += code === 'prev' ? -10 : 10;
      return this.board(true);
    }
    if (code === 'reload') return this.board(true);
    if (code === 'share') {
      const url = new URL('/', location.origin);
      url.searchParams.set('board', String(this.stage));
      url.searchParams.set('period', this.period);
      const sharing = this.dialog.querySelector('.sharing');
      try {
        await navigator.clipboard.writeText(url.href);
        sharing.textContent = 'Challenge link copied';
      } catch {
        sharing.innerHTML = '<input aria-label="Challenge link" readonly value="' + encode(url.href) + '">';
        sharing.firstChild.select();
      }
      return;
    }
    if (code === 'journal') return this.journal();
    if (code.startsWith('look-')) {
      const part = code.slice(5);
      const unlocked = styles.filter(s => s[2] <= g.book.chain);
      g.book[part] = (g.book[part]+1) % unlocked.length;
      saveJournal(g.book);
      if (part === 'skin') this.syncSkin();
      return this.journal();
    }
    if (code.startsWith('variant-')) {
      this.variant = code.slice(8);
      return this.practice();
    }
    if (code.startsWith('school-')) {
      this.school = Number(code.slice(7));
      return this.practice();
    }
    if (code.startsWith('race-')) {
      const race = challenge(code.slice(5));
      this.dismiss();
      return g.practice(race.level, 1, 'Expedition', race.school, race);
    }
    if (code.startsWith('arena-')) {
      this.dismiss();
      g.practice(Number(code.slice(6)), g.opts.mode, this.variant, this.school);
      return;
    }
    if (code.startsWith('mode-')) {
      g.opts.mode = Number(code.slice(-1));
      g.save();
      this.practice();
      return;
    }
    if (code === 'enemies') return this.book(true);
    if (code.startsWith('dstage-')) {
      this.duelStage = Number(code.slice(7));
      return this.versus();
    }
    if (code === 'duel-make' || code === 'duel-join') return this.openRoom(code);
    if (code === 'duel-ready' && g.duel) {
      g.duel.ready(!(g.duel.wantReady ?? g.duel.room.me.ready));
      return this.room(true);
    }
    if (code === 'duel-leave') return g.leaveDuel();
    if (code === 'duel-copy') {
      const url = new URL('/', location.origin);
      url.searchParams.set('duel', g.duel.code);
      const spot = this.dialog.querySelector('.invite');
      try {
        await navigator.clipboard.writeText(url.href);
        spot.textContent = 'Invite link copied';
      } catch {
        spot.innerHTML = '<input aria-label="Invite link" readonly value="' + encode(url.href) + '">';
        spot.firstChild.select();
      }
      return;
    }
    if (code === 'versus') return this.versus();
    if (code === 'invite-signin') {
      sessionStorage.setItem('glyph.invite', this.invite);
      return this.account();
    }
    if (code === 'players') return this.players();
    if (code.startsWith('who-')) return this.profile(code.slice(4));
    if (code === 'befriend' || code === 'unfriend') return this.befriend(code === 'befriend');
    if (code === 'drop-avatar' || code === 'drop-banner') return this.setPicture(code.slice(5), null);
    if (code === 'card-share' || code === 'card-save') return this.sendCard(code === 'card-share');
    if (code === 'options' || code === 'book' || code === 'practice' || code === 'board' || code === 'account') return this[code]();
    if (code === 'ranked' && g.upload === 'error') return g.submit();
    if (code === 'ranked' && this.me?.profile) return this.rankedBrief();
    g.choose(code);
    if (this.dialog.className === 'options' && this.dialog.open) this.options();
  }

  account(wantRank = false, op = 'signup') {
    this.wantRank = wantRank;
    if (!this.me) {
      this.frame('account', 'League offline', `<p>Play a practice arena while the score server is unavailable.</p>
      <div class="actions">${buttons('restore', 'Reconnect', 'gold')}${buttons('practice', 'Practice', 'outline')}</div>`);
      return;
    }
    const {
      provider,
      email,
      profile
    } = this.me;
    const hosted = provider.kind === 'hosted';
    if (profile) {
      this.frame('account', encode(profile.name), `<p class="private">Private email</p><p class="email">${encode(email)}</p>
        <p>${note}</p><div class="actions">${buttons('who-' + encode(profile.name), 'Profile & friends', 'gold', 'player')}${buttons('board', 'Leaderboard', 'outline', 'trophy')}
        ${hosted ? `<a class="outline" target="_top" href="${encode(provider.signOut)}">Sign out</a>` : buttons('logout', 'Sign out', 'outline')}</div>`, 'Player profile');
      return;
    }
    if (hosted && !email) {
      this.frame('account', 'Join the league', `<p>Sign in with ChatGPT to register your email and choose your leaderboard name. Your email stays private.</p>
        <div class="actions"><a class="gold" target="_top" href="${encode(provider.signIn)}">Sign in with ChatGPT</a>
        ${buttons('practice', 'Practice as guest', 'outline')}</div>`, 'Ranked play');
      return;
    }
    const register = hosted || op === 'signup';
    this.frame('account', register ? 'Register a player' : 'Welcome back', `
      <form data-op="${hosted ? 'register' : op}">
      ${register ? `<label>Leaderboard name<input required name="name" autocomplete="nickname" minlength="3" maxlength="18" placeholder="Your public name"></label>` : ''}
      <label>Email address<input type="email" name="email" required autocomplete="email" maxlength="254"
        ${hosted ? 'readonly value="' + encode(email) + '"' : 'placeholder="you@example.com"'}></label>
      ${hosted ? '' : `<label>Password<input name="password" type="password" required autocomplete="${register ? 'new-password' : 'current-password'}" minlength="12" maxlength="128" placeholder="12 characters or more"></label>`}
      <p class="fine">${register ? note : 'Your email stays private.'}</p>
      <div class="error" role="alert"></div>
      <button type="submit" class="gold">${register ? 'Register' : 'Sign in'}</button>
      ${hosted ? '' : buttons(register ? 'login' : 'signup', register ? 'Already registered? Sign in' : 'Create an account')}
      </form>`, 'Player profile');
    this.dialog.querySelector('input:not([readonly])')?.focus();
  }

  async sendAccount(form) {
    if (this.pending) return;
    const submit = form.querySelector('[type=submit]'),
      err = form.querySelector('.error');
    this.pending = true;
    submit.disabled = true;
    err.textContent = '';
    try {
      const data = Object.fromEntries(new FormData(form));
      await call(form.dataset.op, data);
      form.reset();
      await this.refresh();
      if (!this.me?.profile) throw new Error('Could not restore your session. Check cookies and sign in again.');
      if (!this.dialog.open || !form.isConnected) return;
      const invite = sessionStorage.getItem('glyph.invite');
      if (invite) {
        sessionStorage.removeItem('glyph.invite');
        await this.profile(null, invite);
      } else this.rankedBrief();
    } catch (error) {
      err.textContent = error.message;
    } finally {
      this.pending = false;
      submit.disabled = false;
    }
  }

  players() {
    const signed = !!this.me?.profile, rev = this.revision + 1;
    this.frame('players', 'Players', `
      <form data-op="search" class="find"><input name="q" type="search" required minlength="2" maxlength="18" placeholder="Player name or 12-digit code" aria-label="Player name or code" autocomplete="off"><button type="submit" class="gold">Search</button></form>
      <div class="error" role="alert"></div><div class="people" id="found"></div>
      <div class="eyebrow">Friends</div>
      <div class="people" id="friends">${signed ? '<p class="fine">Loading…</p>' : '<p class="fine">Sign in to keep a friends list.</p>'}</div>
      ${signed ? '' : buttons('account', 'Sign in', 'outline')}`, 'Glyph league');
    this.dialog.querySelector('input').focus();
    if (!signed) return;
    call('friends').then(d => {
      if (this.revision !== rev) return;
      this.dialog.querySelector('#friends').innerHTML = d.players.length ? d.players.map(person).join('') : '<p class="fine">No friends yet. Search for a player and add them.</p>';
    }, e => this.revision === rev && (this.dialog.querySelector('#friends').innerHTML = '<p class="fine">' + encode(e.message) + '</p>'));
  }

  async findPlayers(form) {
    const list = this.dialog.querySelector('#found'), err = this.dialog.querySelector('.error'), rev = this.revision;
    err.textContent = '';
    try {
      const q = new FormData(form).get('q').trim();
      if (/^\d{4} ?\d{4} ?\d{4}$/.test(q)) return this.profile(null, q.replaceAll(' ', ''));
      const d = await call('search', undefined, { q });
      if (this.revision === rev) list.innerHTML = d.players.length ? d.players.map(person).join('') : '<p class="fine">No player names start with that.</p>';
    } catch (e) {
      if (this.revision === rev) err.textContent = e.message;
    }
  }

  async profile(name, invite = null, editing = false) {
    const rev = this.revision;
    let p;
    try {
      p = await call('profile', undefined, invite ? { invite } : { name });
    } catch (e) {
      if (rev === this.revision && name && name === this.me?.profile?.name && !this.dialog.open) this.account();
      return this.message(e.message, 3000);
    }
    if (rev !== this.revision) return;
    if (p.mine) {
      p.skin = this.game.book.skin;
      this.syncSkin();
    }
    this.viewing = p.name;
    this.invite = p.card?.code;
    const peak = p.peak ? STAGES[p.peak.level - 1] : null;
    const stat = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
    const pick = (kind, label) => `<label class="outline">${label}<input type="file" accept="image/*" data-kind="${kind}" hidden></label>`;
    const signed = !!this.me?.profile;
    const pictures = p.mine || p.avatar || p.banner ? `
      <details class="profile-pictures" ${editing ? 'open' : ''}>
        <summary>Profile pictures</summary>
        ${p.avatar || p.banner ? `<div class="profile-top">${p.banner ? `<img class="banner" src="${encode(p.banner)}" alt="">` : ''}${p.avatar ? face(p.avatar, 'big') : ''}</div>` : ''}
        ${p.mine ? `<div class="actions">${pick('avatar', p.avatar ? 'Change picture' : 'Add picture')}${pick('banner', p.banner ? 'Change background' : 'Add background')}
          ${p.avatar ? buttons('drop-avatar', 'Remove picture') : ''}${p.banner ? buttons('drop-banner', 'Remove background') : ''}</div>` : ''}
      </details>` : '';
    const actions = p.mine
      ? buttons('journal', 'Mage journal', 'link', 'book') + buttons('account', 'Account', 'link', 'player')
      : signed ? buttons(p.friend ? 'unfriend' : 'befriend', p.friend ? 'Remove friend' : 'Add friend', p.friend ? 'outline' : 'gold') : buttons(p.card ? 'invite-signin' : 'account', 'Sign in to add friends', 'outline');
    this.frame('profile', encode(p.name), `
      <div class="player-pass" aria-live="polite"></div>
      <dl class="peak">${stat('Peak speed', p.peak ? p.peak.wpm + ' WPM' : '—')}${stat('Peak level', peak ? 'Level ' + peak.numeral + ' · ' + peak.name : '—')}
        ${stat('Furthest run', p.furthest ? 'Level ' + STAGES[p.furthest - 1].numeral : '—')}${stat('Best run', p.best ? format(p.best) : '—')}</dl>
      <p class="fine"><strong style="color:${styles[p.skin ?? 0][1]}">${styles[p.skin ?? 0][0]} wizard</strong> · Playing since ${new Date(p.joined).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
      <div class="error" role="alert"></div>
      <div class="profile-links">${actions}${buttons('players', 'All players', 'link')}</div>${pictures}`, p.mine ? 'Your profile' : 'Player profile');
    const slot = this.dialog.querySelector('.player-pass');
    try {
      const { mountCard } = await import('./profile-card.js');
      await mountCard(slot, p, this.game.opts.low);
    } catch {
      slot.textContent = 'Profile card unavailable. Reopen the profile to try again.';
    }
  }

  async befriend(add) {
    try {
      await call('friend', { name: this.viewing, add });
      this.message(add ? this.viewing + ' added to your friends.' : this.viewing + ' removed from your friends.', 2200);
      await this.profile(this.viewing);
    } catch (e) {
      this.message(e.message, 3000);
    }
  }

  async setPicture(kind, file) {
    const err = this.dialog.querySelector('.error');
    try {
      if (err) err.textContent = file ? 'Uploading…' : '';
      await call('picture', { kind, image: file ? await shrink(file, kind) : null });
      await this.profile(this.viewing, null, true);
    } catch (e) {
      if (err?.isConnected) err.textContent = e.message;
    }
  }

  async shareCard() {
    const blob = await cardBlob(lossCard(this.game, this.me?.profile?.name));
    if (this.cardUrl) URL.revokeObjectURL(this.cardUrl);
    this.cardUrl = URL.createObjectURL(blob);
    this.cardFile = new File([blob], 'glyph-last-stand.jpg', { type: 'image/jpeg' });
    this.frame('card', 'Share your run', `<img class="card-preview" src="${this.cardUrl}" alt="Your run: the guardian you faced, your medals and your typing speed.">
      <div class="actions">${buttons('card-share', 'Share', 'gold')}${buttons('card-save', 'Save image', 'outline')}</div>`, 'Glyph');
  }

  async sendCard(share) {
    const text = shareText(this.game);
    if (share && navigator.canShare?.({ files: [this.cardFile] })) return navigator.share({ files: [this.cardFile], text }).catch(() => {});
    // No file sharing here (most desktops): save the picture and copy the caption.
    const a = document.createElement('a');
    a.href = this.cardUrl;
    a.download = this.cardFile.name;
    a.click();
    if (share) navigator.clipboard?.writeText(text).then(() => this.message('Image saved and caption copied. Post them anywhere.', 3200), () => {});
  }

  rankedBrief() {
    const day = this.me.day, left = untilReset(), streak = this.game.book.streak;
    const going = streak && (streak.day === day || Date.parse(day) - Date.parse(streak.day) === 86400000) ? streak.count : 0;
    this.frame('account', 'Daily challenge #' + dailyNumber(day), `
      <p>Everyone in the world plays the same ten arenas today, each harder than the last. Your best run counts on today’s board. A new challenge starts in ${Math.floor(left / 3600000)}h ${Math.floor(left / 60000) % 60}m.</p>
      ${going ? `<p><strong>🔥 ${going}-day streak.</strong> ${streak.day === day ? 'Today’s run is in.' : 'Play today to keep it going.'}</p>` : ''}
      <p><strong>Type a monster’s word to strike.</strong> Hit the guardian to interrupt its charged attack.</p>
      <p class="fine">Pausing or switching tabs turns the current arena into practice. ${note}</p>
      <div class="actions">${buttons('submit-ranked', 'Enter arena', 'gold', 'swords')}${buttons('practice', 'Practice first', 'outline')}</div>`, encode(this.me.profile.name));
  }

  versus(code = '') {
    if (this.game.duel) return this.room(true);
    const named = this.me?.profile?.name;
    this.duelStage ??= 0;
    this.frame('atlas versus', 'Versus a friend', `
      <p>Both of you fight the same monsters and words on the same clock, side by side. Survive, then outscore your friend.</p>
      ${named ? '' : '<label>Your name<input name="duel-name" maxlength="18" placeholder="Shown to your friend"></label>'}
      <h3>Create a room</h3>
      <div class="tabs stages">${STAGES.map((s, i) => buttons('dstage-' + i, s.numeral, this.duelStage === i ? 'active' : '')).join('')}</div>
      <p class="fine">Stage ${STAGES[this.duelStage].numeral} · ${STAGES[this.duelStage].name} · guardian ${WAVES[this.duelStage].title}</p>
      <div class="actions">${buttons('duel-make', 'Create room', 'gold', 'swords')}</div>
      <h3>Join a room</h3>
      <div class="join"><input name="duel-code" maxlength="5" autocapitalize="characters" spellcheck="false" placeholder="ROOM CODE" value="${encode(code)}">${buttons('duel-join', 'Join', 'outline')}</div>
      <div class="error" role="alert"></div>`, 'Challenge');
    if (code) this.dialog.querySelector('[name=duel-name]')?.focus();
  }

  async openRoom(kind) {
    if (this.pending) return;
    const field = name => this.dialog.querySelector('[name=' + name + ']')?.value || '',
      err = this.dialog.querySelector('.error');
    this.pending = true;
    try {
      const body = { name: field('duel-name') };
      const room = kind === 'duel-make' ? await call('duel-open', { ...body, stage: this.duelStage }) : await call('duel-join', { ...body, code: field('duel-code').trim().toUpperCase() });
      const duel = new Duel(this.game, room);
      this.game.duel = duel;
      duel.listeners.add(() => this.room());
      this.room(true);
    } catch (error) {
      if (err) err.textContent = error.message;
    } finally {
      this.pending = false;
    }
  }

  // Waiting room: room code, invite link and both players' ready state. Redrawn when it changes.
  room(force = false) {
    const d = this.game.duel;
    if (!d || this.game.screen !== 'title') return;
    const r = d.room,
      mine = d.wantReady ?? r.me.ready,
      key = [r.foe.joined, r.foe.ready, r.foe.name, mine, r.stage, d.error].join('|');
    if (!force && (key === this.roomKey || !this.dialog.open)) return;
    this.roomKey = key;
    const line = (name, state, ok) => `<div class="player-line ${ok ? 'ok' : ''}"><b>${encode(name)}</b><span>${state}</span></div>`;
    this.frame('atlas versus', 'Room ' + encode(d.code), `
      <p>Send your friend the code <strong>${encode(d.code)}</strong> or the invite link. When you are both ready, a 3-2-1 countdown starts you together.</p>
      <div class="invite">${buttons('duel-copy', 'Copy invite link')}</div>
      <p class="fine">Stage ${STAGES[r.stage].numeral} · ${STAGES[r.stage].name}</p>
      ${line(r.me.name + ' (you)', mine ? 'Ready' : 'Not ready', mine)}
      ${line(r.foe.joined ? r.foe.name : 'Waiting for a friend…', r.foe.joined ? (r.foe.ready ? 'Ready' : 'Not ready') : '', r.foe.ready)}
      <div class="actions">${buttons('duel-ready', mine ? 'Not ready' : 'Ready', mine ? 'outline' : 'gold', mine ? '' : 'swords')}${buttons('duel-leave', 'Leave room', 'link')}</div>
      <div class="error" role="alert">${encode(d.error || '')}</div>`, 'Versus');
  }

  journal() {
    const b = this.game.book;
    const title = b.chain >= 30 ? 'Ascendant' : b.chain >= 15 ? 'Master' : b.chain >= 5 ? 'Arcanist' : 'Initiate';
    this.frame('atlas', 'Mage journal', `
      <div class="mage-preview hue-${b.skin}">${menuArt(0)}</div><p>${title} · Best score ${format(b.best)} · Longest chain ${b.chain}</p>
      <div class="switches">${['skin','staff','spell','familiar'].map(part => buttons('look-'+part,
        part.toUpperCase()+'<span>'+(!b[part] && part==='familiar' ? 'None' : styles[b[part]][0])+'</span>')).join('')}</div>
      <p class="fine">Tap to cycle styles. Unlock Orchid at 5 clean words, Aurora at 15 and Solar at 30.</p>
      ${this.me?.profile ? buttons('preview', 'View profile card', 'link', 'player') : ''}
      <h3>Arena mastery · ${b.arenas.length}/10</h3>
      <p>${b.arenas.map(i => '✦ '+STAGES[i].name).join(' · ') || 'Clear an arena to earn its badge.'}</p>
      ${buttons('practice','Back to practice','outline')}
      <h3>Recent matches · This device</h3>
      ${b.history.map(m => `<p class="fine">${encode(m.date)} · ${encode(m.mode)} · ${STAGES[m.level].name} · ${encode(m.result)} · ${format(m.score)} pts</p>`).join('') || '<p>Finish a match to start your history.</p>'}`, 'Local profile');
  }

  practice() {
    this.variant ??= 'Classic';
    this.school ??= 0;
    const races = ['Daily','Weekly'].map(period => {
      const race = challenge(period), best = this.game.book.races[period];
      return buttons('race-'+period, period+' · '+schools[race.school][0]+' · '+STAGES[race.level].numeral+
        (best?.id === race.id ? ' · '+format(best.score) : ''), 'outline');
    });
    this.frame('atlas', 'Practice', `
      <div class="actions race-actions">${buttons('journal','Mage journal','gold')}${races.join('')}</div>
      <p class="fine">Race your best local score each second. Daily and weekly races use Arcanist speed and reset at midnight UTC and Monday UTC.</p>
      <div class="tabs mode">${['Classic','Expedition','Endless'].map(v => buttons('variant-'+v,v,this.variant===v?'active':'')).join('')}</div>
      ${this.variant==='Classic' ? '<p>90-second waves and timed bosses. Pick a speed and arena.</p>' :
        `<p>${this.variant==='Endless'?'Start at the shrine. Each round gets faster.':'60-second waves, elite enemies and relics.'} Choose your magic.</p>
        <div class="tabs schools">${schools.map(([name],i) => buttons('school-'+i,name,i===this.school?'active':'')).join('')}</div>
        <p class="fine">${schools[this.school][2]} One mistake per arena is forgiven after a chain of five.</p>`}
      <div class="tabs mode">${MODES.map((m, i) => buttons('mode-' + i, m.name, this.game.opts.mode === i ? 'active' : '')).join('')}</div>
      <div class="maps">${STAGES.slice(0,this.variant === 'Endless' ? 1 : STAGES.length).map((s, i) => {
      const boss = TYPES[WAVES[i].guardian],
        len = WAVES[i].guardLength + [-3, 0, 2][this.game.opts.mode];
      return `<button class="map map${s.theme}" data-action="arena-${i}">
          <span class="chapter">Stage ${s.numeral}</span>${menuArt(boss.sprite)}
          <span class="arena-name">${s.name}</span><span class="guardian">${WAVES[i].title}</span>
          <small>${WAVES[i].colossus ? 'Dodge each attack' : Math.min(15,len)+'–'+Math.min(15,len+1)+' letter boss words'}</small></button>`;
    }).join('')}</div>`, 'Training grounds');
  }

  options() {
    const fields = [['mute', 'Master sound'], ['music', 'Music'], ['sfx', 'Spell sounds'], ['cinematics', '3D skill and boss scenes'], ['low', 'Reduced motion'], ['steady', 'Disable shake'], ['subtle', 'Lighter effects'], ['fullscreen', 'Full screen']];
    this.frame('options', 'Settings', `<div class="switches">${fields.map(([id, label]) => {
      const value = id === 'fullscreen' ? !!document.fullscreenElement : id === 'mute' ? !this.game.opts.mute : this.game.opts[id];
      return `<button data-action="${id}" role="switch" aria-checked="${value}">${label}<span>${value ? 'On' : 'Off'}</span></button>`;
    }).join('')}<button data-action="graphics" aria-label="Graphics: ${GRAPHICS[this.game.opts.graphics][0]}. Press to change.">Graphics<span>${GRAPHICS[this.game.opts.graphics][0]}</span></button></div><p class="fine">${GRAPHICS[this.game.opts.graphics][1]} Typing skips a skill scene. Reduced motion disables cut-ins and steadies the camera.</p>`);
  }

  book(enemies = false) {
    this.frame('manual', enemies ? 'Bestiary' : 'Spellbook', `
      <div class="tabs">${buttons('book', 'Spells', enemies ? '' : 'active')}${buttons('enemies', 'Enemies', enemies ? 'active' : '')}</div>
      ${enemies ? `<div class="bestiary">${Object.entries(TYPES).map(([key, u], i) => `<div>${key === 'burrower' ? '<canvas class="sprite worm" width="124" height="124" aria-hidden="true"></canvas>' : menuArt(u.sprite)}<span><strong>${u.name}</strong><small>${['A single word banishes it.', 'Fast flight, shorter word.', 'Two layers of armor.', 'Splits into two wisps.', 'Hunt it before it catches up.', 'Zigzags around your spells.', 'Tunnels unseen, then bursts up halfway in.', 'Guards stages I, IV, VII', 'Guards stages II, V, VIII', 'Demon of III, VI, IX: type its attack word to dodge. Guards X.'][i]}</small></span></div>`).join('')}</div>
      <p class="fine">Guardians grow tougher and charge faster on every stage. Strike a guardian to reset its charge before the ring fills.</p>
      <h3>Guardian landings</h3>
      <p class="fine">The ring marks the landing. Type the word before the attack reaches you. Ward blocks damage and the extra effect. Frost pauses jumps.</p>
      ${signatures.map((s,i) => `<p class="fine"><strong>${STAGES[i].numeral} · ${WAVES[i].title} · ${s.name}</strong> — ${s.description}</p>`).join('')}
      <h3>Expedition and Endless</h3>
      <p class="fine">Summoners call wisps. Shielders block one hit on a nearby minion. Healers restore wounded foes. Assassins dash after a warning. Catch a Mimic within four seconds for bonus points.</p>
      <p class="fine">At 70% health a colossus can summon wisps and power up its signature attack. At 35% its attacks accelerate again.</p>` : `<p>Type an enemy’s word to attack. The first letter selects it. Space releases the target and Backspace removes a letter.</p>
      <div class="spell-list">${SKILLS.map((s, i) => `<div><kbd>${i + 1}</kbd><b style="color:${s.color}">${s.word}</b><span>${s.desc}</span><small>${s.charge ? '10 charge' : s.cd + ' sec'}</small></div>`).join('')}</div>
      <p class="fine">Type a spell or press its number. Ten kills earn one Ward or Nova. Every five clean words raise your kill multiplier up to 2× at 20. Reach 30 for spectral wings. Classic waves run for 90 seconds and Expedition waves for 60. Then defeat the guardian and clear every monster to advance. Boss arenas have no clock: your kill time is recorded.</p>`}
    `, 'Field guide');
    for (const canvas of this.dialog.querySelectorAll('canvas.worm')) portrait(canvas, Painter);
  }

  async board(keep = false) {
    if (!keep) {
      this.stage = 0;
      this.offset = 0;
      this.period = 'today';
    }
    const stage = this.stage,
      period = this.period,
      offset = this.offset;
    this.frame('ranking', 'Leaderboard', `
       <div class="board-tools"><div class="tabs period">${buttons('today', 'Today', period === 'today' ? 'active' : '')}${buttons('all', 'All time', period === 'all' ? 'active' : '')}</div><div class="sharing">${buttons('share', 'Copy challenge link')}</div></div>
       <div class="tabs stages">${['Overall', ...STAGES.map(s => s.numeral)].map((s, i) => buttons('stage-' + i, s, stage === i ? 'active' : '')).join('')}</div>
       <div class="table" aria-live="polite"><p>Reading scores…</p></div>
       <p class="fine">Best ${stage ? 'arena' : 'run'} per player. Ties use accuracy, then speed, then the earliest finish. Daily scores reset at 00:00 UTC.</p>`, 'Ranked play');
    const body = this.dialog.querySelector('.table'),
      rev = this.revision,
      key = [stage, period, offset].join('|');
    if (this.boards.has(key)) this.table(body, this.boards.get(key), period, offset);
    try {
      const result = await call('board', undefined, {
        stage,
        period,
        offset
      });
      this.boards.set(key, result);
      if (rev !== this.revision) return;
      this.table(body, result, period, offset);
    } catch (error) {
      if (rev === this.revision && !this.boards.has(key)) body.innerHTML = '<p>' + encode(error.message) + '</p>' + buttons('reload', 'Retry', 'outline');
    }
  }

  table(body, result, period, offset) {
      const {
        entries,
        total,
        me
      } = result;
      if (!total) {
        body.innerHTML = `<div class="empty">${icon('trophy')}<h3>No scores ${period === 'today' ? 'today' : 'yet'}</h3>
          <p>Be the first to finish a ranked arena on this board.</p>
          ${this.game.screen === 'title' ? buttons('ranked', 'Start ranked run', 'gold') : ''}</div>`;
        return;
      }
      const row = r => `<tr class="${r.mine ? 'mine' : ''}"><td>${r.position}</td>
        <th scope="row">${encode(r.name)}${r.mine ? ' <small>YOU</small>' : ''}</th>
        <td class="optional">${STAGES[r.level - 1].numeral}${r.cleared ? ' ✓' : ''}</td>
        <td>${r.wpm}</td><td>${r.accuracy}%</td><td>${format(r.score)}</td></tr>`;
      const pin = me && !entries.some(r => r.mine);
      body.innerHTML = `<table><thead><tr><th>#</th><th>Player</th><th class="optional">Stage</th><th>WPM</th><th>Acc.</th><th>Score</th></tr></thead>
        <tbody>${entries.map(row).join('')}</tbody>${pin ? '<tfoot>' + row(me) + '</tfoot>' : ''}</table>
        <div class="pager">${offset > 0 ? buttons('prev', 'Previous') : '<span></span>'}<span>${offset + 1}–${offset + entries.length} of ${total}</span>${offset + 10 < total ? buttons('next', 'Next') : buttons('reload', 'Refresh')}</div>`;
  }
}
