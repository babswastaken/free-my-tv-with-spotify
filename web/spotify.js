/**
 * Spotify on the home screen (LG and Samsung web app), for a build with spotify_client_id and a sign-in made with
 * tools/spotify_login.py: what's playing (or the last song) with its cover, and, once per start, the music carried on
 * on this TV's Spotify app (Spotify Premium: only Premium accounts take playback commands).
 *
 * The sign-in is the person's own Spotify developer app (its Client ID, PKCE, no secret) and a refresh token with four
 * scopes: reading and controlling playback, and the recently played list. The token is never logged or shown; Spotify
 * may hand out a new one at each renewal, which this TV keeps in localStorage (a newer sign-in in the build wins).
 * ES5, as the rest of web/.
 */
var Music = (function () {
  'use strict';

  var C = window.CONFIG || {};
  var ID = C.spotifyClientId || '';
  var STORE = 'fmtv.spotify';
  var SPOTIFY_APP = 'rJeHak5zRg.Spotify';   // Spotify's app id on Samsung TVs (also in tv.js's SAMSUNG_ICONS)
  var listeners = [];
  var track = null;   // {name, artists, cover, coverSmall, uri, playing}
  var access = '', accessUntil = 0, waiting = [];

  function stored() {
    try { return JSON.parse(localStorage.getItem(STORE) || 'null') || {}; } catch (e) { return {}; }
  }

  function save(s) {
    try { localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) {}
  }

  /** The newest refresh token: this TV's renewed one, unless the build carries a newer sign-in. */
  function refreshToken() {
    var s = stored();
    if (s.refresh && s.seed === (C.spotifySeed || '')) return s.refresh;
    return C.spotifyRefresh || '';
  }

  function on() { return !!(ID && refreshToken()); }

  function token(done) {
    if (access && Date.now() < accessUntil - 60000) { done(null, access); return; }
    waiting.push(done);
    if (waiting.length > 1) return;   // one renewal at a time: a refresh token sent twice may be refused
    var x = new XMLHttpRequest();
    x.open('POST', 'https://accounts.spotify.com/api/token', true);
    x.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
    x.timeout = 10000;
    x.onreadystatechange = function () {
      if (x.readyState !== 4) return;
      var j = null, err = null;
      try { j = JSON.parse(x.responseText); } catch (e) {}
      if (x.status === 200 && j && j.access_token) {
        access = j.access_token;
        accessUntil = Date.now() + (j.expires_in || 3600) * 1000;
        if (j.refresh_token) save({seed: C.spotifySeed || '', refresh: j.refresh_token});
      } else {
        err = new Error('Spotify sign-in answered ' + x.status);
      }
      var w = waiting;
      waiting = [];
      for (var i = 0; i < w.length; i++) w[i](err, access);
    };
    x.send('grant_type=refresh_token&refresh_token=' + encodeURIComponent(refreshToken()) +
        '&client_id=' + encodeURIComponent(ID));
  }

  /** done(status, json): status 0 when Spotify couldn't be reached or signed in. */
  function api(method, path, body, done) {
    token(function (err, t) {
      if (err) { done(0, null); return; }
      var x = new XMLHttpRequest();
      x.open(method, 'https://api.spotify.com/v1' + path, true);
      x.setRequestHeader('Authorization', 'Bearer ' + t);
      if (body) x.setRequestHeader('Content-Type', 'application/json');
      x.timeout = 10000;
      x.onreadystatechange = function () {
        if (x.readyState !== 4) return;
        var j = null;
        try { j = x.responseText ? JSON.parse(x.responseText) : null; } catch (e) {}
        if (x.status === 401) access = '';
        done(x.status, j);
      };
      x.send(body ? JSON.stringify(body) : null);
    });
  }

  function images(item) {
    if (item.album && item.album.images && item.album.images.length) return item.album.images;
    if (item.images && item.images.length) return item.images;   // a podcast episode
    if (item.show && item.show.images) return item.show.images;
    return [];
  }

  function trackOf(item, playing) {
    var im = images(item), names = [];
    for (var i = 0; item.artists && i < item.artists.length; i++) names.push(item.artists[i].name);
    if (!names.length && item.show) names.push(item.show.name);
    return {
      name: item.name || '',
      artists: names.join(', '),
      cover: im.length ? im[0].url : '',
      coverSmall: im.length ? im[im.length - 1].url : '',
      uri: item.uri || '',
      duration: item.duration_ms || 0,
      playing: !!playing
    };
  }

  /*
   * Where the song is: the last position heard (Spotify's servers or the player here) and when, so the visualizer can
   * keep the beat. A jump (a seek, a new song, a resume) is told to onSync's listeners.
   */
  var posMs = -1, posAt = 0, syncListeners = [];
  function position() {
    if (posMs < 0) return -1;
    return posMs + (track && track.playing ? Date.now() - posAt : 0);
  }
  function seen(ms) {
    var expected = position();
    posMs = ms;
    posAt = Date.now();
    if (expected < 0 || Math.abs(expected - ms) > 700) {
      for (var i = 0; i < syncListeners.length; i++) syncListeners[i]();
    }
  }

  function set(t) {
    var same = track && t && track.uri === t.uri && track.playing === t.playing;
    if (same || (!track && !t)) return;
    track = t;
    for (var i = 0; i < listeners.length; i++) listeners[i]();
  }

  /** What's playing on the account, else the last thing played. */
  var songEnd = null;
  function refresh(done) {
    if (!on() || document.hidden) { if (done) done(); return; }
    api('GET', '/me/player?additional_types=episode', null, function (s, j) {
      if (s === 200 && j && j.item) {
        var here = speaker && j.device && j.device.id === speaker;
        if (here && sdkSaw) {
          // Playing here: the player itself says what plays, at once. Spotify's servers lag a few seconds behind at
          // every change (and DJ's talk breaks), and name a song by another id, so taking theirs put the song before
          // back on the screen. Only the place in this same song is taken from them.
          if (track && j.item.uri === track.uri && j.progress_ms != null) seen(j.progress_ms);
        } else {
          set(trackOf(j.item, j.is_playing && !(here && heard === false)));
          if (j.progress_ms != null) seen(j.progress_ms);
        }
        // Ask again just after this song ends, so the next one shows as it starts.
        clearTimeout(songEnd);
        if (j.is_playing && j.item.duration_ms && j.progress_ms != null) {
          var left = j.item.duration_ms - j.progress_ms;
          if (left > 0 && left < 20 * 60000) songEnd = setTimeout(function () { refresh(); }, left + 800);
        }
        if (done) done(j);
        return;
      }
      if (s !== 200 && s !== 204) { if (done) done(); return; }
      // Something plays that isn't a song (DJ talking, an ad): the song stays on screen, never the last one played.
      if (s === 200 && j && j.device && track) { if (done) done(j); return; }
      api('GET', '/me/player/recently-played?limit=1', null, function (s2, j2) {
        if (s2 === 200 && j2 && j2.items && j2.items.length) set(trackOf(j2.items[0].track, false));
        if (done) done(null);
      });
    });
  }

  /** This TV among the account's Spotify devices: its Spotify app, open. */
  function findTv(done) {
    api('GET', '/me/player/devices', null, function (s, j) {
      var list = (s === 200 && j && j.devices) || [];
      for (var i = 0; i < list.length; i++) if (/tv/i.test(list[i].type || '')) { done(list[i]); return; }
      done(null);
    });
  }

  /** Is the account playing on this device right now? done(true | false). */
  function playingOn(device, done) {
    api('GET', '/me/player', null, function (s, j) {
      done(!!(s === 200 && j && j.is_playing && j.device && j.device.id === device.id));
    });
  }

  /**
   * Makes the TV play, step by step until it does: carry the account's session over (its queue and place), then
   * resume on the TV, then the last song by itself. Each step is checked with Spotify before the next one.
   */
  function play(device, done, keepQueue) {
    var id = encodeURIComponent(device.id);
    var steps = [
      function (next) { api('PUT', '/me/player', {device_ids: [device.id], play: true}, next); },
      function (next) { api('PUT', '/me/player/play?device_id=' + id, null, next); },
      function (next) {
        // The song by itself replaces the queue (a DJ session, a playlist): never when only picking up where it was.
        if (track && track.uri && !keepQueue) api('PUT', '/me/player/play?device_id=' + id, {uris: [track.uri]}, next);
        else next();
      }
    ];
    var i = 0;
    (function step() {
      if (i >= steps.length) { refresh(); if (done) done(false); return; }
      steps[i++](function () {
        setTimeout(function () {
          playingOn(device, function (yes) {
            if (yes) { refresh(); if (done) done(true); } else step();
          });
        }, 1500);
      });
    })();
  }

  /**
   * Spotify on the TV pauses itself as it goes behind Free My TV: for the next 30 seconds, every 2 seconds, whenever
   * the TV isn't playing, it's told to play again. Only then: a pause the person makes later is theirs.
   */
  function keepPlaying(device) {
    var until = Date.now() + 30000, id = encodeURIComponent(device.id);
    (function check() {
      if (Date.now() > until) { refresh(); return; }
      playingOn(device, function (yes) {
        if (yes) { refresh(); setTimeout(check, 2000); return; }
        api('PUT', '/me/player/play?device_id=' + id, null, function () { setTimeout(check, 2000); });
      });
    })();
  }

  /** Fallback, where the player below can't start: the TV's Spotify app, opened for a moment, then Free My TV again. */
  function wakeSpotify() {
    if (TV.name !== 'tizen' || !TV.comeBack) return;
    launch(SPOTIFY_APP, null, function (ok) {
      if (!ok) return;
      var tries = 0;
      (function look() {
        findTv(function (device) {
          if (device) {
            play(device, function () {
              TV.comeBack();
              keepPlaying(device);
            });
            return;
          }
          if (++tries < 15) setTimeout(look, 1500);
          else TV.comeBack();
        });
      })();
    });
  }

  /*
   * MARK: - Free My TV as a Spotify speaker (Spotify's Web Playback SDK): the music plays in this page itself, so no
   * Spotify app has to open, and nothing pauses it when Free My TV is in front. It needs the "streaming" permission
   * (tools/spotify_login.py asks for it) and Premium. Where it can't start (an old sign-in, or the TV's browser
   * refuses it), the TV's Spotify app above is used.
   */
  var player = null, speaker = '', speakerFailed = false, whenSpeaker = [], pausedByUs = false;
  var blocked = false, blockedListeners = [], sdkSaw = false, lostAt = 0;
  var userPaused = false;   // the pause button here: the one pause that's kept while Free My TV shows
  function speakerDone(id) {
    if (id) speaker = id; else speakerFailed = true;
    var w = whenSpeaker;
    whenSpeaker = [];
    for (var i = 0; i < w.length; i++) w[i]();
  }

  /*
   * Spotify's player asks for its key server's address with a 1 s time limit. Where the browser has AbortController
   * but not AbortSignal.timeout (Chromium 66 to 102: Tizen 5.5 is 69), its stand-in signal goes to fetch, which
   * throws "member signal is not of type AbortSignal": the request never leaves, and unless its own timer wins the
   * race it gives up ("License URL endpoint responded with invalid response") and the song goes silent at 0:10,
   * where the protected part starts (seen in the TV's inspector). A TV app's page may reach into that frame, so its
   * fetch gets a real signal that follows the stand-in.
   */
  function fixSdkFetch() {
    var frames = document.getElementsByTagName('iframe');
    for (var i = 0; i < frames.length; i++) {
      var w;
      try { w = frames[i].contentWindow; if (!w || !w.fetch || w.fetch.__fmtv || !w.AbortController) continue; } catch (e) { continue; }
      (function (w) {
        var original = w.fetch;
        var fixed = function (input, init) {
          var s = init && init.signal;
          if (s && !(s instanceof w.AbortSignal)) {
            var c = new w.AbortController(), copy = {};
            for (var k in init) if (Object.prototype.hasOwnProperty.call(init, k)) copy[k] = init[k];
            if (s.aborted) c.abort();
            else if (s.addEventListener) s.addEventListener('abort', function () { c.abort(); });
            copy.signal = c.signal;
            init = copy;
          }
          return original.call(this, input, init);
        };
        fixed.__fmtv = true;
        w.fetch = fixed;
      })(w);
    }
  }

  function startSpeaker() {
    if (!C.spotifyStreaming) { speakerFailed = true; return; }
    setInterval(fixSdkFetch, 1000);   // the player's frame comes (and may come again) after the script loads
    window.onSpotifyWebPlaybackSDKReady = function () {
      try {
        player = new window.Spotify.Player({
          name: 'Free My TV',
          volume: 1,
          getOAuthToken: function (cb) { token(function (err, t) { if (!err) cb(t); }); }
        });
        player.addListener('ready', function (e) {
          speakerDone(e.device_id);
          // Back after losing its connection: the music goes on here, where it was.
          if (lostAt) { lostAt = 0; speaker = e.device_id; revive('reconnected'); }
        });
        player.addListener('not_ready', function () {
          speaker = '';
          sdkSaw = false;
          lostAt = Date.now();
          // The player lost Spotify (the network dropped): it connects again by itself; if it hasn't in 10 s, again here.
          setTimeout(function () { if (lostAt && !speaker) { try { player.connect(); } catch (e) {} } }, 10000);
        });
        // A song the player couldn't play (its protected part didn't open): a fresh player, at the same place.
        player.addListener('playback_error', function () { setTimeout(function () { revive('error'); }, 2000); });
        var fail = function () { if (!speaker) speakerDone(''); };
        player.addListener('initialization_error', fail);
        player.addListener('authentication_error', fail);
        player.addListener('account_error', fail);
        // The TV's browser held the sound back until a button is pressed here: Spotify still counts it as playing.
        // The bars stop, the screen asks for OK, and the next key starts the sound (below).
        player.addListener('autoplay_failed', function () {
          blocked = true;
          heard = false;
          if (track && track.playing) {
            set({name: track.name, artists: track.artists, cover: track.cover, coverSmall: track.coverSmall, uri: track.uri,
              duration: track.duration, playing: false});
          }
          for (var i = 0; i < blockedListeners.length; i++) blockedListeners[i]();
        });
        player.addListener('player_state_changed', function (s) {
          // What plays here shows at once, without waiting for the next question to Spotify.
          if (!s || !s.track_window || !s.track_window.current_track) return;
          sdkSaw = true;
          var t = s.track_window.current_track, im = (t.album && t.album.images) || [], names = [];
          if (!t.name || !im.length) {
            // DJ's voice between songs (no cover, no song): the song stays on screen, only playing or paused changes.
            if (track) set({name: track.name, artists: track.artists, cover: track.cover, coverSmall: track.coverSmall,
              uri: track.uri, duration: track.duration, playing: !s.paused});
            return;
          }
          for (var i = 0; i < (t.artists || []).length; i++) names.push(t.artists[i].name);
          set({name: t.name || '', artists: names.join(', '), cover: im.length ? im[0].url : '',
            coverSmall: im.length ? im[im.length - 1].url : '', uri: t.uri || '', duration: s.duration || t.duration_ms || 0,
            playing: !s.paused});
          if (s.position != null) seen(s.position);
        });
        player.connect();
      } catch (e) {
        speakerDone('');
      }
    };
    var s = document.createElement('script');
    s.src = 'https://sdk.scdn.co/spotify-player.js';
    s.onerror = function () { speakerDone(''); };
    document.body.appendChild(s);
    setTimeout(function () { if (!speaker) speakerDone(''); }, 20000);
    // A browser that holds sound until a key is pressed says so (autoplay_failed): only then does a key wake the sound.
    // Doing it on keys while the music played sent the song back to 0:10 and paused it (seen in Spotify's own state).
    document.addEventListener('keydown', function () {
      if (!player || !blocked) return;
      blocked = false;
      try { if (player.activateElement) player.activateElement(); } catch (e) {}
      try { player.resume(); } catch (e) {}
    }, true);
  }

  /*
   * Paused or playing, as the player here says (every 2 s): the visualizer follows it. Only that: the player's
   * position doesn't move between its own events, so it can't tell a stall, and seeking on it sent every song back
   * to its start.
   */
  var heard = null;   // (declared before use by the listeners above through hoisting)
  setInterval(function () {
    if (!player || !speaker || !player.getCurrentState) return;
    try {
      player.getCurrentState().then(function (s) {
        if (!s) { heard = null; return; }   // not playing here
        heard = !s.paused && !blocked;   // held back by the browser: no sound, whatever the player says
        if (track && track.playing !== heard) {
          set({name: track.name, artists: track.artists, cover: track.cover, coverSmall: track.coverSmall, uri: track.uri,
            duration: track.duration,
            playing: heard});
        }
      }, function () {});
    } catch (e) {}
  }, 3000);

  /** done() once the speaker is ready or has failed. */
  function withSpeaker(done) {
    if (speaker || speakerFailed) done(); else whenSpeaker.push(done);
  }

  /** Another app opens from Free My TV: the music here stops (it would play over a film), and comes back with us. */
  function pauseHere() {
    if (!player || !track || !track.playing) return;
    api('GET', '/me/player', null, function (s, j) {
      if (s === 200 && j && j.is_playing && j.device && j.device.id === speaker) {
        pausedByUs = true;
        try { player.pause(); } catch (e) {}
      }
    });
  }

  /* Back from that app: only the pause Free My TV made goes, and only if the music is still here and still paused. */
  function resumeHere() {
    if (!pausedByUs || !player) return;
    pausedByUs = false;
    api('GET', '/me/player', null, function (s, j) {
      if (s !== 200 || !j || j.is_playing || !j.device || j.device.id !== speaker) return;   // moved, or played since
      try { player.resume(); } catch (e) {}
    });
  }

  // Every app Free My TV opens goes through TV.launch (the shelf, the drawer, the picks).
  var launch = TV.launch;
  TV.launch = function (id) {
    if (id !== SPOTIFY_APP) pauseHere();
    return launch.apply(TV, arguments);
  };

  /**
   * The buttons under the song: 'prev', 'toggle' (play or pause) or 'next'. Through the player here when it's what
   * plays (at once), else through Spotify, wherever the account plays. Play or pause shows at once.
   */
  function control(what) {
    if (!on()) return;
    var wasPlaying = !!(track && track.playing);
    userPaused = what === 'toggle' ? wasPlaying : false;
    if (what === 'toggle' && track) {
      set({name: track.name, artists: track.artists, cover: track.cover, coverSmall: track.coverSmall, uri: track.uri,
        duration: track.duration, playing: !wasPlaying});
    }
    function web() {
      var call = what === 'next' ? ['POST', '/me/player/next'] : what === 'prev' ? ['POST', '/me/player/previous'] :
        ['PUT', wasPlaying ? '/me/player/pause' : '/me/player/play'];
      api(call[0], call[1], null, function () { setTimeout(function () { refresh(); }, 600); });
    }
    if (!player || !speaker || !player.getCurrentState) { web(); return; }
    player.getCurrentState().then(function (s) {
      if (!s) { web(); return; }   // playing somewhere else
      try {
        if (what === 'next') player.nextTrack();
        else if (what === 'prev') player.previousTrack();
        else { blocked = false; pausedByUs = false; if (wasPlaying) player.pause(); else player.resume(); }
      } catch (e) { web(); }
    }, web);
  }

  /*
   * MARK: - Only with the person's say
   * The music starts by itself once: when Free My TV starts or the TV comes on (startMusic), and then only if nothing
   * plays anywhere. After that nothing here presses play or takes the music from another device: paused (here, on a
   * phone, anywhere) stays paused, and music on a phone stays on the phone. The one thing done unasked is mending:
   * Spotify says this TV plays right now, but the player here lost it (a dropped connection, a song that didn't load);
   * then the same song carries on here, as Spotify already thinks it does.
   */
  var lastRevive = 0, lostChecks = 0;

  /* Mends the music here, only while Spotify says it plays here (asked just before): never a pause, never another device's. */
  function revive(why) {
    if (!speaker || !player || document.hidden) return;
    if (Date.now() - lastRevive < 30000) return;
    api('GET', '/me/player', null, function (s, j) {
      if (s !== 200 || !j || !j.is_playing || !j.device || j.device.id !== speaker) return;
      lastRevive = Date.now();
      try { console.warn('Music: mending the music here (' + why + ')'); } catch (e) {}
      play({id: speaker}, null, true);
    });
  }

  function keepAlive() {
    if (!on() || !player || !speaker || document.hidden) return;
    api('GET', '/me/player', null, function (s, j) {
      // Spotify says it plays here: does the player here still have it? Anything else (paused, another device) is theirs.
      if (s !== 200 || !j || !j.is_playing || !j.device || j.device.id !== speaker) { lostChecks = 0; return; }
      player.getCurrentState().then(function (state) {
        if (state) { lostChecks = 0; return; }
        if (++lostChecks < 2) return;
        lostChecks = 0;
        lostAt = Date.now();
        try { player.disconnect(); } catch (e) {}
        setTimeout(function () { try { player.connect(); } catch (e) {} }, 1000);   // 'ready' mends it (revive)
      }, function () {});
    });
  }

  /** The music carries on, unless it's already playing somewhere. Not twice within 10 minutes. */
  var started = 0;
  function startMusic() {
    if (!on() || !C.spotifyAutoplay) return;
    if (started && Date.now() - started < 10 * 60000) return;
    started = Date.now();
    try { localStorage.removeItem('fmtv.resume'); localStorage.removeItem('fmtv.rebuilds'); } catch (e) {}   // an older build's
    withSpeaker(function () {
      refresh(function (state) {
        if (state && state.is_playing) return;
        if (speaker) { play({id: speaker}); return; }
        findTv(function (device) { if (device) play(device); else wakeSpotify(); });
      });
    });
  }

  if (on()) {
    startSpeaker();
    setTimeout(startMusic, 300);
    setInterval(function () { refresh(); }, 5000);   // a skip or a pause elsewhere shows within 5 s
    setInterval(keepAlive, 10000);
    /*
     * The page keeps running behind other apps and through standby (background-support), so a TV turned on again
     * doesn't load it again: the clock jumping (timers stop in standby) counts as a new start. Coming back from an
     * app only brings back what Free My TV itself paused when that app opened (resumeHere), nothing more.
     */
    var tick = Date.now();
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { pauseHere(); return; }
      resumeHere();
      refresh();
    });
    setInterval(function () {
      var now = Date.now();
      if (now - tick > 60000) { pausedByUs = false; setTimeout(startMusic, 3000); }
      tick = now;
    }, 5000);
  }

  return {
    on: on,
    get track() { return track; },
    position: position,
    onBlocked: function (f) { blockedListeners.push(f); },
    onSync: function (f) { syncListeners.push(f); },
    refresh: refresh,
    control: control,
    onChange: function (f) { listeners.push(f); },
    resumeHere: resumeHere
  };
})();