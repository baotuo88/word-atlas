class AudioPlaylist {
  constructor(createPlayer) {
    this.player = createPlayer();
    this.tracks = [];
    this.index = 0;
    this.playing = false;
    this.repeat = "all";
    this.onChange = null;
    this.player.onEnded(() => this.repeat === "one" ? this.play(this.index) : this.next());
    this.player.onError(() => this.next());
  }

  snapshot() {
    return { index: this.index, count: this.tracks.length, playing: this.playing, repeat: this.repeat, track: this.tracks[this.index] || null };
  }

  notify() { if (this.onChange) this.onChange(this.snapshot()); }

  setTracks(tracks) {
    const previous = this.tracks[this.index];
    const wasPlaying = this.playing;
    this.tracks = (tracks || []).filter((track) => track && track.url);
    const preserved = this.tracks.findIndex((track) => track.id === previous?.id);
    this.index = preserved >= 0 ? preserved : 0;
    if (!this.tracks.length) {
      this.player.stop();
      this.playing = false;
      this.notify();
      return;
    }
    const current = this.tracks[this.index];
    if (wasPlaying && (preserved < 0 || current.url !== previous?.url)) {
      this.play(this.index);
      return;
    }
    this.notify();
  }

  play(index = this.index) {
    if (!this.tracks.length) return false;
    this.index = (index + this.tracks.length) % this.tracks.length;
    this.player.stop();
    this.player.src = this.tracks[this.index].url;
    this.player.play();
    this.playing = true;
    this.notify();
    return true;
  }

  toggle() {
    if (!this.tracks.length) return false;
    if (this.playing) {
      this.player.pause();
      this.playing = false;
      this.notify();
      return true;
    }
    return this.play(this.index);
  }

  next() { return this.play(this.index + 1); }
  prev() { return this.play(this.index - 1); }

  setRepeat(repeat) {
    this.repeat = repeat === "one" ? "one" : "all";
    this.notify();
  }

  stop() {
    this.player.stop();
    this.playing = false;
    this.notify();
  }

  destroy() {
    this.player.stop();
    this.player.destroy?.();
    this.tracks = [];
    this.playing = false;
  }
}

module.exports = { AudioPlaylist };
