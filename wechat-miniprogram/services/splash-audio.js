const { loadSettings } = require("./settings");
const { duckAmbience } = require("./ambience");

let players = [];
let timers = [];
let generation = 0;

function stopSplashAudio() {
  generation += 1;
  timers.forEach(clearTimeout);
  timers = [];
  const active = players;
  players = [];
  active.forEach((player) => {
    try { player.destroy(); } catch (_) { /* already released */ }
  });
  duckAmbience(false);
}

function playSplashAudio() {
  stopSplashAudio();
  if (!loadSettings().sfx) return false;
  const mine = generation;
  duckAmbience(true);
  const clips = [
    { name: "burst", delay: 0, volume: 0.55 },
    { name: "door", delay: 120, volume: 0.6 },
    { name: "voice", delay: 350, volume: 0.95 },
  ];
  let remaining = clips.length;
  clips.forEach((clip) => {
    const play = () => {
      if (mine !== generation) return;
      let audio;
      let finished = false;
      const finish = () => {
        if (finished || mine !== generation) return;
        finished = true;
        if (audio) {
          players = players.filter((player) => player !== audio);
          try { audio.destroy(); } catch (_) { /* already released */ }
        }
        remaining -= 1;
        if (!remaining) stopSplashAudio();
      };
      try {
        audio = wx.createInnerAudioContext();
        players.push(audio);
        audio.obeyMuteSwitch = true;
        audio.src = `/audio/splash-${clip.name}.mp3`;
        audio.volume = clip.volume;
        audio.onEnded(finish);
        audio.onError(finish);
        audio.play();
      } catch (_) { finish(); }
    };
    if (clip.delay) timers.push(setTimeout(play, clip.delay));
    else play();
  });
  if (remaining) timers.push(setTimeout(stopSplashAudio, 6000));
  return true;
}

module.exports = { playSplashAudio, stopSplashAudio };
