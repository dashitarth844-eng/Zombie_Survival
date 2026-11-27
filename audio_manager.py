from pathlib import Path
import time
import pygame


class AudioManager:
    """Reusable pygame.mixer audio controller for Zombie Survival."""

    SUPPORTED_EXTENSIONS = (".ogg", ".wav", ".mp3")

    MUSIC_TRACKS = {
        "menu": "menu_horror_ambience.ogg",
        "gameplay": "gameplay_suspense.ogg",
        "boss": "boss_horror_intense.ogg",
    }

    SFX_FILES = {
        "gunshot": ("gunshot.wav", 40),
        "zombie_growl": ("zombie_growl.wav", 1800),
        "zombie_attack": ("zombie_attack.wav", 120),
        "zombie_death": ("zombie_death.wav", 60),
        "player_damage": ("player_damage.wav", 120),
        "player_death": ("player_death.wav", 300),
        "reload": ("reload.wav", 200),
        "pickup_medkit": ("pickup_medkit.wav", 80),
        "pickup_ammo": ("pickup_ammo.wav", 80),
        "pickup_shield": ("pickup_shield.wav", 80),
        "pickup_rapid_fire": ("pickup_rapid_fire.wav", 80),
        "pickup_spread_shot": ("pickup_spread_shot.wav", 80),
        "menu_click": ("menu_click.wav", 50),
        "wave_complete": ("wave_complete.wav", 300),
    }

    def __init__(self, base_dir=None, music_volume=0.65, sfx_volume=0.80):
        root_dir = Path(base_dir) if base_dir is not None else Path(__file__).resolve().parent
        self.audio_dir = root_dir / "assets" / "audio"
        self.music_dir = self.audio_dir / "music"
        self.sfx_dir = self.audio_dir / "sfx"

        self.music_volume = self._clamp_volume(music_volume)
        self.sfx_volume = self._clamp_volume(sfx_volume)
        self.muted = False

        self.mixer_ready = False
        self.current_music_key = None
        self.music_loaded = False
        self.music_paused = False

        self._sfx_cache = {}
        self._sfx_cooldowns_ms = {}
        self._last_sfx_played_ms = {}
        self._missing_logged = set()

        self._ensure_mixer()
        self._preload_sfx()

    @staticmethod
    def _clamp_volume(value):
        return max(0.0, min(1.0, float(value)))

    @staticmethod
    def _now_ms():
        if pygame.get_init():
            return pygame.time.get_ticks()
        return int(time.monotonic() * 1000)

    def _ensure_mixer(self):
        """Initialize pygame.mixer only once and configure channels safely."""
        try:
            if not pygame.mixer.get_init():
                pygame.mixer.init(frequency=44100, size=-16, channels=2, buffer=512)
            pygame.mixer.set_num_channels(16)
            self.mixer_ready = True
        except pygame.error as error:
            self.mixer_ready = False
            print(f"[AudioManager] Mixer unavailable (running silently): {error}")

    def _resolve_audio_path(self, directory, canonical_filename):
        """Resolve canonical file path or fallback to same stem with supported extensions."""
        primary = directory / canonical_filename
        if primary.is_file():
            return primary

        stem = Path(canonical_filename).stem
        for ext in self.SUPPORTED_EXTENSIONS:
            candidate = directory / f"{stem}{ext}"
            if candidate.is_file():
                return candidate

        return None

    def _log_missing_once(self, asset_path):
        key = str(asset_path)
        if key not in self._missing_logged:
            self._missing_logged.add(key)
            print(f"[AudioManager] Missing audio file (skipped): {asset_path}")

    def _preload_sfx(self):
        """Load all configured sound effects safely into memory."""
        for sfx_key, (filename, cooldown_ms) in self.SFX_FILES.items():
            self._sfx_cooldowns_ms[sfx_key] = cooldown_ms
            self._last_sfx_played_ms[sfx_key] = -100000

            if not self.mixer_ready:
                self._sfx_cache[sfx_key] = None
                continue

            resolved = self._resolve_audio_path(self.sfx_dir, filename)
            if resolved is None:
                self._log_missing_once(self.sfx_dir / filename)
                self._sfx_cache[sfx_key] = None
                continue

            try:
                sound = pygame.mixer.Sound(str(resolved))
                sound.set_volume(0.0 if self.muted else self.sfx_volume)
                self._sfx_cache[sfx_key] = sound
            except (pygame.error, OSError) as error:
                print(f"[AudioManager] Could not load SFX '{resolved}': {error}")
                self._sfx_cache[sfx_key] = None

    # ==================================================
    # VOLUME & MUTE CONTROLS
    # ==================================================

    def _apply_volumes(self):
        if not self.mixer_ready:
            return

        effective_music = 0.0 if self.muted else self.music_volume
        effective_sfx = 0.0 if self.muted else self.sfx_volume

        try:
            pygame.mixer.music.set_volume(effective_music)
        except pygame.error:
            pass

        for sound in self._sfx_cache.values():
            if sound is not None:
                try:
                    sound.set_volume(effective_sfx)
                except pygame.error:
                    pass

    def set_music_volume(self, volume):
        self.music_volume = self._clamp_volume(volume)
        self._apply_volumes()

    def set_sfx_volume(self, volume):
        self.sfx_volume = self._clamp_volume(volume)
        self._apply_volumes()

    def set_muted(self, muted):
        self.muted = bool(muted)
        self._apply_volumes()

    def toggle_mute(self):
        self.set_muted(not self.muted)
        return self.muted

    # ==================================================
    # BACKGROUND MUSIC CONTROLS
    # ==================================================

    def play_music(self, track_key, fade_ms=700, loops=-1):
        """Play a looping music track unless it is already active."""
        if track_key not in self.MUSIC_TRACKS:
            return False

        if self.current_music_key == track_key:
            if not self.music_loaded:
                return False
            if self.mixer_ready:
                try:
                    if pygame.mixer.music.get_busy() or self.music_paused:
                        if self.music_paused:
                            pygame.mixer.music.unpause()
                            self.music_paused = False
                        return True
                except pygame.error:
                    return False

        filename = self.MUSIC_TRACKS[track_key]
        resolved = self._resolve_audio_path(self.music_dir, filename)

        if not self.mixer_ready:
            self.current_music_key = track_key
            self.music_loaded = False
            self.music_paused = False
            return False

        if resolved is None:
            self._log_missing_once(self.music_dir / filename)
            self.stop_music(fade_ms=min(fade_ms, 300))
            self.current_music_key = track_key
            self.music_loaded = False
            return False

        try:
            if pygame.mixer.music.get_busy():
                pygame.mixer.music.fadeout(min(350, max(0, fade_ms // 2)))

            pygame.mixer.music.load(str(resolved))
            pygame.mixer.music.set_volume(0.0 if self.muted else self.music_volume)
            pygame.mixer.music.play(loops=loops, fade_ms=max(0, fade_ms))
            self.current_music_key = track_key
            self.music_loaded = True
            self.music_paused = False
            return True
        except (pygame.error, OSError) as error:
            print(f"[AudioManager] Could not play music '{resolved}': {error}")
            self.current_music_key = track_key
            self.music_loaded = False
            self.music_paused = False
            return False

    def stop_music(self, fade_ms=400):
        """Stop background music cleanly."""
        self.current_music_key = None
        self.music_loaded = False
        self.music_paused = False

        if not self.mixer_ready:
            return

        try:
            if pygame.mixer.music.get_busy():
                if fade_ms > 0:
                    pygame.mixer.music.fadeout(fade_ms)
                else:
                    pygame.mixer.music.stop()
            else:
                pygame.mixer.music.stop()
        except pygame.error:
            pass

    def pause_music(self):
        """Pause active background music."""
        if not self.mixer_ready or not self.music_loaded or self.music_paused:
            return

        try:
            pygame.mixer.music.pause()
            self.music_paused = True
        except pygame.error:
            pass

    def resume_music(self):
        """Resume paused background music."""
        if not self.mixer_ready or not self.music_loaded or not self.music_paused:
            return

        try:
            pygame.mixer.music.unpause()
            self.music_paused = False
        except pygame.error:
            pass

    # ==================================================
    # SOUND EFFECTS CONTROLS
    # ==================================================

    def play_sfx(self, sfx_key):
        """Play a one-shot sound effect on an available channel with anti-spam cooldown."""
        sound = self._sfx_cache.get(sfx_key)
        if sound is None or not self.mixer_ready:
            return False

        now = self._now_ms()
        cooldown = self._sfx_cooldowns_ms.get(sfx_key, 0)
        last_played = self._last_sfx_played_ms.get(sfx_key, -100000)
        if now - last_played < cooldown:
            return False

        try:
            sound.set_volume(0.0 if self.muted else self.sfx_volume)
            channel = pygame.mixer.find_channel(True)
            if channel is not None:
                channel.play(sound)
            else:
                sound.play()
            self._last_sfx_played_ms[sfx_key] = now
            return True
        except pygame.error:
            return False

    def play_reload(self):
        return self.play_sfx("reload")

    def play_pickup_ammo(self):
        return self.play_sfx("pickup_ammo")

    def get_missing_assets(self):
        """Return relative paths of any configured music or SFX files not yet present on disk."""
        missing = []
        for filename in self.MUSIC_TRACKS.values():
            if self._resolve_audio_path(self.music_dir, filename) is None:
                missing.append(str(Path("assets/audio/music") / filename))

        for filename, _ in self.SFX_FILES.values():
            if self._resolve_audio_path(self.sfx_dir, filename) is None:
                missing.append(str(Path("assets/audio/sfx") / filename))

        return missing

    def shutdown(self):
        """Stop playback cleanly when exiting the game."""
        self.stop_music(fade_ms=0)
