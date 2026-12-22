import { anySkin } from './skins.js';
import { Track, TRACK } from './track.js';

// PeerJS handles introductions only. Match traffic goes directly to the host.
const invite = /^#join=(jt-[a-f0-9]{32})$/.exec(location.hash)?.[1];
const slots = [0, 1, 2];
let library;
function loadPeer() {
  if (!library) library = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
    script.integrity = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';
    script.crossOrigin = 'anonymous';
    script.onload = () => resolve(window.Peer);
    script.onerror = () => { library = null; reject(); };
    document.head.append(script);
  });
  return library;
}

// Pilots pick a name before they host or join. It is kept for the next visit.
export const NAME_MAX = 30;
const NAME_KEY = 'jet-trainer.name';
// One line, no invisible characters.
const cleanName = (s) => [...String(s).replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim()].slice(0, NAME_MAX).join('');

function savedName() {
  try { return cleanName(localStorage.getItem(NAME_KEY) ?? ''); } catch { return ''; }
}

// A pose is position (3), rotation (4), aircraft (0 to 3), flying, life, time in seconds on that
// pilot's computer, velocity (3).
const TIME = 10;

function validPose(p) {
  return Array.isArray(p) && p.length === 14 &&
    p.every((n, i) => Number.isFinite(n) && (i === TIME || Math.abs(n) < 1000000)) &&
    Math.abs(Math.hypot(...p.slice(3, 7)) - 1) < 0.01;
}

// Positions stop early when older ones are still waiting to leave: a newer one is due soon.
const POSITIONS = 4096;

function send(channel, message, limit = 65536) {
  if (channel?.open && channel.dataChannel.bufferedAmount < limit) channel.send(message);
}

export class Room {
  id = null;
  pilots = [];
  tracks = []; // recent movement of the other pilots, by slot
  channels = new Map();
  status = '';
  name = savedName();
  joining = invite;
  life = 0;
  serial = 0;
  count = 0; // newest snapshot sent by the host, or received by a guest

  constructor(onChange, onLoss) {
    this.onChange = onChange;
    this.onLoss = onLoss;
  }

  get active() { return this.id !== null; }

  mount(panel) {
    this.panel = panel;
    this.render();
  }

  render() {
    const panel = this.panel;
    panel.replaceChildren();
    const tag = panel.closest('.card').parentElement.querySelector('.tag-main');
    tag.textContent = this.busy ? 'Connecting…' : this.joining && !this.active ? 'Join game' : 'Start flying';
    const button = (label, action) => {
      const b = document.createElement('button');
      b.className = 'reset';
      b.textContent = label;
      b.onclick = action;
      panel.append(b);
    };
    if (!this.busy && !this.active) {
      const field = document.createElement('label');
      field.className = 'name';
      field.textContent = 'Your name';
      const input = this.field = document.createElement('input');
      input.id = 'pilot-name';
      input.maxLength = NAME_MAX;
      input.autocomplete = 'nickname';
      input.spellcheck = false;
      input.value = this.name;
      input.oninput = () => { this.name = cleanName(input.value); };
      input.onkeydown = (e) => { if (e.key === 'Enter') this.start(this.joining); };
      field.append(input);
      panel.append(field);
      if (this.joining) button('Join game', () => this.start(this.joining));
      else button('Host game', () => this.start());
    }
    if (this.id === 0) button('Copy invite link', async (e) => {
      const b = e.currentTarget;
      const link = location.origin + location.pathname + '#join=' + this.peer.id;
      try {
        await navigator.clipboard.writeText(link);
        b.textContent = 'Link copied';
        setTimeout(() => { b.textContent = 'Copy invite link'; }, 2000);
      } catch { window.prompt('Copy invite link', link); }
    });
    if (this.busy || this.active || this.joining) button(this.id === 0 ? 'End game' : this.active ? 'Leave game' : 'Cancel', () => {
      if (this.joining) history.replaceState(null, '', location.pathname + location.search);
      this.joining = null;
      this.close('');
    });
    const info = document.createElement('div');
    info.setAttribute('role', 'status');
    info.textContent = this.active ? (this.id ? 'Joined' : 'Hosting') + ', ' +
      this.pilots.filter(Boolean).length + ' of 3 pilots: ' + this.roster()
      : this.status || (this.joining ? 'You have an invite. Join before flying.' : 'Play with up to two friends.');
    panel.append(info);
    if (!this.busy && !this.active) {
      const note = document.createElement('small');
      note.textContent = 'Only play with friends you trust. Direct connections can reveal your IP address.';
      panel.append(note);
    }
  }

  // The paint of the jet we fly, for the others to see. Older open pages ignore it.
  setSkin(skin) {
    this.skin = skin;
    if (!this.active) return;
    this.pilots[this.id].skin = skin;
    if (this.id) this.channels.get(0)?.send({ name: this.name, skin });
  }

  roster() { return this.pilots.filter(Boolean).map(p => p.name).join(', '); }

  close(status) {
    const active = this.active;
    this.attempt = null;
    clearTimeout(this.timer);
    clearInterval(this.tick);
    const peer = this.peer;
    this.peer = null;
    this.channels.clear();
    this.local = null;
    this.id = null;
    this.busy = false;
    this.pilots = [];
    this.tracks = [];
    this.count = 0;
    this.status = status;
    peer?.destroy();
    this.render();
    if (active) this.onChange();
  }

  async start(host) {
    if (!this.name) {
      this.status = 'Type your name first.';
      this.render();
      this.field.focus();
      return;
    }
    try { localStorage.setItem(NAME_KEY, this.name); } catch { /* private window */ }
    this.busy = true;
    this.status = host ? 'Joining game…' : 'Starting game…';
    this.render();
    const attempt = this.attempt = {};
    const fail = () => {
      if (this.attempt === attempt) this.close(host ? 'Could not join. Check the link, room capacity or network.' : 'Could not start hosting. Try again.');
    };
    this.timer = setTimeout(fail, 20000);
    try {
      const Peer = await loadPeer();
      if (this.attempt !== attempt) return;
      const id = 'jt-' + Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
      const peer = this.peer = new Peer(id, {
        secure: true, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] },
      });
      peer.on('error', err => {
        if (this.peer !== peer) return;
        if (!this.active) fail();
        else if (err.type === 'network' || peer.destroyed) this.close('Connection lost. Start a new game.');
      });
      peer.on('disconnected', () => {
        if (this.peer === peer) this.close('Connection lost. Start or join again.');
      });
      peer.on('connection', c => {
        if (host || this.peer !== peer || c.label !== 'jet-v3') return c.close();
        c.on('error', () => c.close());
        c.on('open', () => {
          const slot = [1, 2].find(i => !this.channels.has(i));
          if (this.peer !== peer || !slot) return c.close();
          c.lastSeen = performance.now();
          this.channels.set(slot, c);
          this.pilots[slot] = this.pilot('Pilot ' + (slot + 1)); // until the name arrives
          this.render();
          c.on('data', msg => {
            if (this.channels.get(slot) !== c) return;
            if (validPose(msg)) {
              c.lastSeen = performance.now();
              this.pose(slot, msg);
              this.follow(slot);
              this.share(slot);
            } else if (Array.isArray(msg) && msg.length === 3) this.hit(slot, ...msg);
            else if (typeof msg?.name === 'string') {
              this.pilots[slot].name = cleanName(msg.name) || this.pilots[slot].name;
              this.pilots[slot].skin = anySkin(msg.skin);
              this.render();
            }
          });
          c.on('close', () => {
            if (this.channels.get(slot) !== c) return;
            this.channels.delete(slot);
            this.pilots[slot] = this.tracks[slot] = null;
            this.render();
          });
        });
      });
      peer.on('open', () => {
        if (this.peer !== peer) return;
        if (!host) {
          this.pilots = [{ ...this.pilot(this.name), skin: this.skin }, null, null];
          this.ready(0);
          return;
        }
        // reliable: false lets a newer message pass a lost one. Nothing is dropped, so hits
        // still arrive, only not always in order.
        const c = peer.connect(host, { label: 'jet-v3', reliable: false, serialization: 'json' });
        this.channels.set(0, c);
        const lost = () => {
          if (this.peer === peer) this.close(this.active ? 'Host left or connection lost.' : 'Room full or unavailable.');
        };
        c.on('error', lost);
        c.on('close', lost);
        c.on('open', () => c.send({ name: this.name, skin: this.skin }));
        c.on('data', msg => {
          if (this.peer !== peer || ![1, 2].includes(msg?.id) || !Number.isInteger(msg.n) || !Array.isArray(msg.players) ||
              msg.players.length !== 3 || !msg.players[msg.id] || !msg.players[0] ||
              !slots.every(i => {
                const p = msg.players[i];
                return p === null || (p && typeof p.name === 'string' && p.name.length <= NAME_MAX * 2 && Number.isInteger(p.hp) && Number.isInteger(p.score) &&
                  Number.isInteger(p.key) && (p.pose === null || validPose(p.pose)));
              })) return;
          c.lastSeen = performance.now();
          if (msg.n <= this.count) return; // a newer one is already here
          this.count = msg.n;
          const before = this.roster();
          this.pilots = msg.players;
          if (!this.active) this.ready(msg.id);
          else if (before !== this.roster()) this.render();
          slots.forEach(i => this.follow(i));
          this.checkLoss();
        });
      });
    } catch { fail(); }
  }

  pilot(name) { return { name, hp: 100, score: 0, key: ++this.serial, pose: null }; }

  ready(id) {
    clearTimeout(this.timer);
    this.id = id;
    this.busy = false;
    this.render();
    this.onChange();
    this.tick = setInterval(() => {
      for (const channel of this.channels.values()) {
        if (performance.now() - channel.lastSeen > 20000) channel.close();
      }
      this.report();
    }, TRACK.interval * 1000);
  }

  // Sends our own jet.
  report() {
    if (!this.active || !this.local) return;
    if (this.id) return send(this.channels.get(0), this.local, POSITIONS);
    this.pose(0, this.local);
    this.share(0);
  }

  // The host passes a guest's update on as soon as it arrives. A timer here would make the
  // gaps uneven, and browsers slow timers to once a second in a hidden tab.
  share(from) {
    this.count++;
    for (const [slot, c] of this.channels) {
      if (slot !== from) send(c, { n: this.count, id: slot, players: this.pilots }, POSITIONS);
    }
  }

  // Adds the newest position to the movement we draw. A new life starts from nothing, so a
  // respawn never slides across the map.
  follow(slot) {
    const p = this.pilots[slot];
    if (slot === this.id || !p?.pose?.[8]) this.tracks[slot] = null;
    else {
      if (this.tracks[slot]?.key !== p.key) this.tracks[slot] = new Track(p.key);
      this.tracks[slot].add(p.pose, performance.now() / 1000);
    }
  }

  pose(id, pose) {
    const p = this.pilots[id];
    if (p.pose && pose[TIME] <= p.pose[TIME]) return;
    if (pose[9] !== p.pose?.[9]) {
      p.hp = 100;
      p.key = ++this.serial;
    }
    p.pose = pose;
  }

  hit(from, to, key, amount) {
    if (this.id !== 0) return send(this.channels.get(0), [to, key, amount]);
    if (!slots.includes(to) || from === to || !Number.isFinite(amount) || amount <= 0) return;
    const p = this.pilots[to];
    if (!p?.pose?.[8] || p.key !== key || !p.hp || !this.pilots[from]?.pose?.[8]) return;
    p.hp = Math.max(0, p.hp - Math.ceil(amount));
    if (!p.hp) this.pilots[from].score++;
    this.checkLoss();
  }

  checkLoss() {
    const me = this.pilots[this.id];
    if (me.hp === 0 && me.pose?.[9] === this.life) this.onLoss();
  }
}
