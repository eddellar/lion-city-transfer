#!/usr/bin/env python3
"""
Studio-Quality Study BGM Generator (v2.3 — 6 Brand-New Light Music Tracks)
for 《狮城转学生：校园大侦探》 (Lion City Transfer).

Generates 6 completely new, melodic, warm, memory-aid stereo MP3 loops engineered
specifically for studying English & STEM vocabulary without ear fatigue or masking UK speech:
  1. bgm-morning-piano.mp3       — 晨光木钢琴 (Morning Courtyard Piano · D maj, 68 BPM, ~56.5s)
  2. bgm-nylon-breeze.mp3        — 午后尼龙吉他 (Afternoon Nylon Guitar · C maj, 72 BPM, ~53.3s)
  3. bgm-starlight-musicbox.mp3  — 星夜八音盒 (Starlight Music Box · Eb maj, 62 BPM, ~61.9s)
  4. bgm-bamboo-kalimba.mp3      — 清泉拇指琴 (Bamboo Kalimba & Flute · G pentatonic, 66 BPM, ~58.2s)
  5. bgm-cafe-marimba.mp3        — 咖啡馆木琴漫步 (Study Cafe Marimba · F maj, 74 BPM, ~51.9s)
  6. bgm-botanic-strings.mp3     — 植物园大提琴与长笛 (Botanic Chamber Strings · Bb maj, 60 BPM, 64.0s)

Output format: Stereo 44100 Hz, 96 kbps CBR MP3 (libmp3lame), normalized via
FFmpeg to -22.0 dB RMS (max peak <= -6.0 dB, <2% energy >4.5 kHz), seamless click-free loops.
Also cleans up deprecated v2.2 BGM MP3 files so dist/ and portable packages stay lean.
"""

from __future__ import annotations

import json
import math
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 44100
PROJECT_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = PROJECT_ROOT / "public" / "assets" / "audio" / "bgm"

# Target loudness: intentionally ~6 dB quieter than -16 dB UK speech sprites
TARGET_MEAN_DB = -21.7  # Lands right around -22.0 dB RMS after 96kbps MP3 encode
MAX_PEAK_CEILING_DB = -7.2  # Guarantees <= -6.5 dB peak after MP3 encoding

LEGACY_BGM_FILES = (
    "bgm-baroque-piano.mp3",
    "bgm-rainy-lofi.mp3",
    "bgm-library-harp.mp3",
    "bgm-soft-rain.mp3",
)

# =============================================================================
# Music Theory & Pitch Utilities
# =============================================================================

NOTE_NAMES = {
    "C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3,
    "E": 4, "F": 5, "F#": 6, "Gb": 6, "G": 7, "G#": 8,
    "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11,
}


def note_to_midi(name: str) -> int:
    m = re.fullmatch(r"([A-G][#b]?)(-?\d)", name.strip())
    if not m:
        raise ValueError(f"Invalid note name: {name}")
    pitch, octave = m.group(1), int(m.group(2))
    return (octave + 1) * 12 + NOTE_NAMES[pitch]


def midi_to_hz(midi: float) -> float:
    return 440.0 * (2.0 ** ((midi - 69.0) / 12.0))


def note_to_hz(name: str) -> float:
    return midi_to_hz(note_to_midi(name))


# =============================================================================
# Core Studio DSP Building Blocks
# =============================================================================

def butter_lowpass(audio: np.ndarray, cutoff_hz: float, order: int = 2) -> np.ndarray:
    sos = signal.butter(order, cutoff_hz / (SR * 0.5), btype="low", output="sos")
    return signal.sosfilt(sos, audio, axis=0)


def butter_highpass(audio: np.ndarray, cutoff_hz: float, order: int = 2) -> np.ndarray:
    sos = signal.butter(order, cutoff_hz / (SR * 0.5), btype="high", output="sos")
    return signal.sosfilt(sos, audio, axis=0)


def butter_bandpass(audio: np.ndarray, low_hz: float, high_hz: float, order: int = 2) -> np.ndarray:
    sos = signal.butter(
        order, [low_hz / (SR * 0.5), high_hz / (SR * 0.5)], btype="band", output="sos"
    )
    return signal.sosfilt(sos, audio, axis=0)


def peaking_eq(audio: np.ndarray, center_hz: float, gain_db: float, q: float = 1.0) -> np.ndarray:
    """RBJ Audio EQ Cookbook peaking EQ biquad filter."""
    a = 10.0 ** (gain_db / 40.0)
    w0 = 2.0 * math.pi * center_hz / SR
    cos_w0 = math.cos(w0)
    alpha = math.sin(w0) / (2.0 * q)

    b0 = 1.0 + alpha * a
    b1 = -2.0 * cos_w0
    b2 = 1.0 - alpha * a
    a0 = 1.0 + alpha / a
    a1 = -2.0 * cos_w0
    a2 = 1.0 - alpha / a

    b = np.array([b0 / a0, b1 / a0, b2 / a0], dtype=np.float64)
    a_coef = np.array([1.0, a1 / a0, a2 / a0], dtype=np.float64)
    return signal.lfilter(b, a_coef, audio, axis=0)


def low_shelf_eq(audio: np.ndarray, freq_hz: float, gain_db: float, slope: float = 0.7) -> np.ndarray:
    """RBJ low-shelf biquad filter for analog warmth."""
    a = 10.0 ** (gain_db / 40.0)
    w0 = 2.0 * math.pi * freq_hz / SR
    cos_w0 = math.cos(w0)
    sin_w0 = math.sin(w0)
    alpha = sin_w0 / 2.0 * math.sqrt((a + 1.0 / a) * (1.0 / slope - 1.0) + 2.0)
    sqrt_a2 = 2.0 * math.sqrt(a) * alpha

    b0 = a * ((a + 1.0) - (a - 1.0) * cos_w0 + sqrt_a2)
    b1 = 2.0 * a * ((a - 1.0) - (a + 1.0) * cos_w0)
    b2 = a * ((a + 1.0) - (a - 1.0) * cos_w0 - sqrt_a2)
    a0 = (a + 1.0) + (a - 1.0) * cos_w0 + sqrt_a2
    a1 = -2.0 * ((a - 1.0) + (a + 1.0) * cos_w0)
    a2 = (a + 1.0) + (a - 1.0) * cos_w0 - sqrt_a2

    b = np.array([b0 / a0, b1 / a0, b2 / a0], dtype=np.float64)
    a_coef = np.array([1.0, a1 / a0, a2 / a0], dtype=np.float64)
    return signal.lfilter(b, a_coef, audio, axis=0)


def pan_stereo(mono: np.ndarray, pan: float) -> np.ndarray:
    """Constant-power stereo panning; pan in [-1.0 (L), +1.0 (R)]."""
    angle = (np.clip(pan, -1.0, 1.0) + 1.0) * 0.25 * math.pi
    out = np.empty((len(mono), 2), dtype=np.float64)
    out[:, 0] = mono * math.cos(angle)
    out[:, 1] = mono * math.sin(angle)
    return out


def mix_into(buf: np.ndarray, clip: np.ndarray, start_sample: int) -> None:
    """Safely accumulate stereo clip into stereo buffer at start_sample."""
    if start_sample >= len(buf):
        return
    if start_sample < 0:
        clip = clip[-start_sample:]
        start_sample = 0
    end = min(len(buf), start_sample + len(clip))
    n = end - start_sample
    if n > 0:
        buf[start_sample:end] += clip[:n]


def make_pink_noise(n_samples: int, rng: np.random.Generator) -> np.ndarray:
    white = rng.standard_normal(n_samples)
    spec = np.fft.rfft(white)
    freqs = np.fft.rfftfreq(n_samples, d=1.0 / SR)
    scale = 1.0 / np.sqrt(np.maximum(freqs, 25.0))
    scale[0] = 0.0
    pink = np.fft.irfft(spec * scale, n=n_samples)
    pink /= (np.std(pink) + 1e-12)
    return pink


def make_brown_noise(n_samples: int, rng: np.random.Generator) -> np.ndarray:
    white = rng.standard_normal(n_samples)
    spec = np.fft.rfft(white)
    freqs = np.fft.rfftfreq(n_samples, d=1.0 / SR)
    scale = 1.0 / np.maximum(freqs, 30.0)
    scale[0] = 0.0
    brown = np.fft.irfft(spec * scale, n=n_samples)
    brown /= (np.std(brown) + 1e-12)
    return brown


def build_hall_ir(
    rt60_low: float = 2.8,
    rt60_mid: float = 2.2,
    rt60_high: float = 0.85,
    pre_delay_ms: float = 20.0,
    seed: int = 101,
) -> np.ndarray:
    """Warm wooden recital room / studio chamber stereo impulse response."""
    rng = np.random.default_rng(seed)
    ir_len = int((max(rt60_low, rt60_mid) * 1.2 + pre_delay_ms * 1e-3) * SR)
    t = np.arange(ir_len, dtype=np.float64) / SR
    ir = np.zeros((ir_len, 2), dtype=np.float64)

    er_taps_ms = [
        (10.8, 0.28, -0.52), (16.1, 0.24, +0.58), (21.7, 0.20, -0.32),
        (28.4, 0.17, +0.44), (34.9, 0.15, -0.68), (42.5, 0.13, +0.62),
        (51.1, 0.11, -0.28), (60.7, 0.09, +0.36), (70.3, 0.07, -0.48),
    ]
    for delay_ms, amp, pan in er_taps_ms:
        idx = int(delay_ms * 1e-3 * SR)
        if idx + 16 < ir_len:
            angle = (pan + 1.0) * 0.25 * math.pi
            l_gain, r_gain = amp * math.cos(angle), amp * math.sin(angle)
            sign = 1.0 if rng.random() > 0.5 else -1.0
            for k, w in enumerate((0.25, 0.50, 0.25)):
                ir[idx + k, 0] += sign * l_gain * w
                ir[idx + k, 1] += sign * r_gain * w

    t_late = np.maximum(0.0, t - pre_delay_ms * 1e-3)
    attack_env = np.where(t >= pre_delay_ms * 1e-3, 1.0 - np.exp(-t_late / 0.055), 0.0)

    noise = rng.standard_normal((ir_len, 2))
    low_band = butter_lowpass(noise, 380.0, order=2)
    mid_band = butter_bandpass(noise, 350.0, 2000.0, order=2)
    high_band = butter_bandpass(noise, 1800.0, 4600.0, order=2)

    env_low = attack_env * np.exp(-6.907755 * t_late / rt60_low)
    env_mid = attack_env * np.exp(-6.907755 * t_late / rt60_mid)
    env_high = attack_env * np.exp(-6.907755 * t_late / rt60_high)

    late = (
        low_band * env_low[:, None] * 0.52
        + mid_band * env_mid[:, None] * 0.48
        + high_band * env_high[:, None] * 0.15
    )

    late_l = late[:, 0] * 0.88 + late[:, 1] * 0.12
    late_r = late[:, 1] * 0.88 + late[:, 0] * 0.12
    late[:, 0] = late_l
    late[:, 1] = late_r

    late /= (np.sqrt(np.mean(late ** 2)) + 1e-12)
    ir = butter_lowpass(ir, 3200.0, order=1) * 0.25 + late * 0.055
    energy = math.sqrt(float(np.sum(ir ** 2)) / 2.0)
    ir /= (energy + 1e-12)
    return ir


def apply_hall_reverb(
    dry: np.ndarray,
    wet_mix: float = 0.36,
    rt60_low: float = 2.8,
    rt60_mid: float = 2.2,
    rt60_high: float = 0.85,
    pre_delay_ms: float = 20.0,
    seed: int = 101,
) -> np.ndarray:
    ir = build_hall_ir(rt60_low, rt60_mid, rt60_high, pre_delay_ms, seed)
    wet_l = signal.fftconvolve(dry[:, 0], ir[:, 0], mode="full")
    wet_r = signal.fftconvolve(dry[:, 1], ir[:, 1], mode="full")
    out = np.zeros((len(wet_l), 2), dtype=np.float64)
    out[: len(dry)] += dry * (1.0 - wet_mix * 0.45)
    out[:, 0] += wet_l * wet_mix
    out[:, 1] += wet_r * wet_mix
    return out


def fold_musical_loop(audio_with_tail: np.ndarray, loop_samples: int) -> np.ndarray:
    """Circular overlap-add of reverb & sustain tails into the beginning of the loop."""
    out = audio_with_tail[:loop_samples].copy()
    pos = loop_samples
    while pos < len(audio_with_tail):
        chunk = audio_with_tail[pos : min(pos + loop_samples, len(audio_with_tail))]
        out[: len(chunk)] += chunk
        pos += loop_samples
    return out


def crossfade_ambient_loop(audio_extended: np.ndarray, loop_samples: int, xfade_sec: float = 3.0) -> np.ndarray:
    m = int(round(xfade_sec * SR))
    assert len(audio_extended) >= loop_samples + m
    out = audio_extended[:loop_samples].copy()
    u = np.linspace(0.0, 1.0, m, endpoint=False)
    w_in = np.sin(0.5 * math.pi * u)[:, None]
    w_out = np.cos(0.5 * math.pi * u)[:, None]
    out[:m] = audio_extended[:m] * w_in + audio_extended[loop_samples : loop_samples + m] * w_out
    return out


def apply_study_mastering(
    stereo: np.ndarray,
    lowpass_hz: float = 4150.0,
    speech_pocket_db: float = -2.6,
    warmth_shelf_db: float = 1.2,
    mud_cut_db: float = -1.6,
    tape_drive: float = 0.28,
) -> np.ndarray:
    """Wrap-padded stationary mastering chain ensuring seamless click-free loop boundaries."""
    n = len(stereo)
    pad = min(SR * 2, n // 2)
    padded = np.vstack([stereo[-pad:], stereo])

    y = butter_highpass(padded, 34.0, order=2)
    if abs(warmth_shelf_db) > 0.01:
        y = low_shelf_eq(y, 175.0, warmth_shelf_db, slope=0.65)
    if abs(mud_cut_db) > 0.01:
        y = peaking_eq(y, 155.0, mud_cut_db, q=0.80)
    if abs(speech_pocket_db) > 0.01:
        y = peaking_eq(y, 2400.0, speech_pocket_db, q=0.85)
    y = butter_lowpass(y, lowpass_hz, order=2)
    y = y[pad:]

    rms = math.sqrt(float(np.mean(y ** 2)) + 1e-12)
    y = y * (0.14 / rms)
    if tape_drive > 0.0:
        y = np.tanh(y * tape_drive) / tape_drive

    target_rms = 10.0 ** (TARGET_MEAN_DB / 20.0)
    cur_rms = math.sqrt(float(np.mean(y ** 2)) + 1e-12)
    y = y * (target_rms / cur_rms)

    ceiling = 10.0 ** (MAX_PEAK_CEILING_DB / 20.0)
    peak = float(np.max(np.abs(y)))
    if peak > ceiling:
        knee = ceiling * 0.72
        abs_y = np.abs(y)
        excess = np.maximum(0.0, abs_y - knee)
        headroom = ceiling - knee
        compressed = knee + headroom * np.tanh(excess / headroom)
        y = np.sign(y) * np.where(abs_y > knee, compressed, abs_y)

    y -= np.mean(y, axis=0, keepdims=True)
    return y


# =============================================================================
# Acoustic & Physical-Modeling Instrument Synthesizers
# =============================================================================

def synth_felt_piano_note(
    midi: float,
    dur_sec: float,
    velocity: float = 0.65,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Warm singing acoustic felt piano with inharmonic partials and 3-string unison chorus."""
    if rng is None:
        rng = np.random.default_rng(0)
    f0 = midi_to_hz(midi)
    release_sec = min(1.7, max(0.55, 2.1 - (midi - 36) * 0.025))
    n = int((dur_sec + release_sec) * SR)
    t = np.arange(n, dtype=np.float64) / SR

    b_inharm = 0.00014 * ((f0 / 261.63) ** 0.55)
    max_harm = min(10, int(4500.0 / max(f0, 40.0)))
    bright = 0.58 + 0.42 * velocity

    if midi < 45:
        detunes = (0.0, 0.00032)
        det_weights = (0.62, 0.38)
    else:
        detunes = (-0.00036, 0.0, +0.00042)
        det_weights = (0.30, 0.42, 0.28)

    sig = np.zeros(n, dtype=np.float64)
    base_tau = max(1.1, min(3.3, 3.0 * ((261.63 / f0) ** 0.28)))

    for k in range(1, max_harm + 1):
        fk = f0 * k * math.sqrt(1.0 + b_inharm * k * k)
        if fk > 4500.0:
            break
        harm_amp = (1.0 / (k ** (1.20 - 0.18 * bright))) * math.exp(-0.11 * (k - 1))
        if k == 2:
            harm_amp *= 1.18
        elif k == 3:
            harm_amp *= 0.96
        tau_k = base_tau / (k ** 1.15)
        env_k = 0.55 * np.exp(-t / (tau_k * 0.48)) + 0.45 * np.exp(-t / (tau_k * 1.32))

        partial = np.zeros(n, dtype=np.float64)
        for d_ratio, d_w in zip(detunes, det_weights):
            ph0 = rng.uniform(0.0, 2.0 * math.pi)
            partial += d_w * np.sin(2.0 * math.pi * fk * (1.0 + d_ratio) * t + ph0)
        sig += harm_amp * env_k * partial

    reg_gain = 0.72 if midi < 48 else (0.96 if midi < 60 else 1.26)
    attack_sec = 0.009 + (1.0 - velocity) * 0.011
    att_n = max(1, int(attack_sec * SR))
    env = np.ones(n, dtype=np.float64)
    env[:att_n] = 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, att_n)))

    rel_start = min(n - 1, int(dur_sec * SR))
    rel_len = n - rel_start
    if rel_len > 1:
        t_rel = np.linspace(0.0, 1.0, rel_len)
        env[rel_start:] *= np.exp(-4.8 * t_rel) * (1.0 - t_rel ** 4)
    sig *= env

    thump_n = min(n, int(0.030 * SR))
    thump_noise = butter_bandpass(rng.standard_normal(thump_n), 180.0, 600.0, order=2)
    thump_t = np.arange(thump_n, dtype=np.float64) / SR
    thump = thump_noise * np.sin(math.pi * np.minimum(1.0, thump_t / 0.005)) * np.exp(-thump_t / 0.008)
    sig[:thump_n] += thump * (0.038 * velocity)

    return sig * (velocity * 0.55 * reg_gain)


def synth_warm_string_pad(
    chords: list[tuple[float, float, list[str]]],
    total_sec: float,
    loop_sec: float,
    seed: int = 201,
    cutoff_hz: float = 840.0,
) -> np.ndarray:
    """Silky low-passed bowed cello/viola ensemble pad."""
    rng = np.random.default_rng(seed)
    n_total = int(round(total_sec * SR))
    buf = np.zeros((n_total, 2), dtype=np.float64)
    vib_hz = max(1, round(0.28 * loop_sec)) / loop_sec

    for start_s, dur_s, notes in chords:
        pad_attack = 1.25
        pad_release = 1.55
        n = int(round((dur_s + pad_release) * SR))
        t = np.arange(n, dtype=np.float64) / SR
        start_idx = int(round(start_s * SR))

        env = np.ones(n, dtype=np.float64)
        a_n = min(n, int(pad_attack * SR))
        env[:a_n] = 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, a_n)))
        r_start = max(0, int(dur_s * SR))
        r_n = n - r_start
        if r_n > 1:
            env[r_start:] *= 0.5 * (1.0 + np.cos(math.pi * np.linspace(0.0, 1.0, r_n)))

        chord_stereo = np.zeros((n, 2), dtype=np.float64)
        for idx_note, note_name in enumerate(notes):
            f0 = note_to_hz(note_name)
            voice = np.zeros(n, dtype=np.float64)
            for dc in (-7.2, -2.4, +2.6, +7.0):
                f = f0 * (2.0 ** (dc / 1200.0))
                ph0 = rng.uniform(0.0, 2.0 * math.pi)
                vib = 0.0020 * np.sin(2.0 * math.pi * vib_hz * (t + start_s) + ph0)
                phase = 2.0 * math.pi * f * (t + np.cumsum(vib) / SR) + ph0
                voice += (
                    1.00 * np.sin(phase)
                    + 0.44 * np.sin(2.0 * phase + 0.3)
                    + 0.20 * np.sin(3.0 * phase + 0.7)
                    + 0.08 * np.sin(4.0 * phase + 1.1)
                ) * 0.25
            pan = -0.35 + 0.70 * (idx_note / max(1, len(notes) - 1))
            chord_stereo += pan_stereo(voice * env, pan)

        chord_stereo /= max(1, len(notes))
        mix_into(buf, chord_stereo, start_idx)

    return butter_lowpass(buf, cutoff_hz, order=2)


def synth_nylon_guitar_note(
    midi: float,
    dur_sec: float,
    velocity: float = 0.65,
    rng: np.random.Generator | None = None,
    pluck_pos: float = 0.22,
) -> np.ndarray:
    """
    Physical-modeling classical nylon-string guitar via fractional-delay Karplus-Strong
    coupled to a warm spruce/mahogany guitar body resonator.
    """
    if rng is None:
        rng = np.random.default_rng(0)
    f0 = midi_to_hz(midi)
    total_sec = max(dur_sec + 1.1, 2.5 if midi < 56 else 1.9)
    n = int(total_sec * SR)

    period_exact = SR / f0
    delay_int = max(4, int(math.floor(period_exact - 1.0)))
    frac = max(0.0, (period_exact - 1.0) - delay_int)
    ap_coef = (1.0 - frac) / (1.0 + frac)

    exc_len = delay_int + 2
    exc = rng.standard_normal(exc_len * 4)
    exc_cut = min(2900.0, max(850.0, f0 * (3.0 + 2.2 * velocity)))
    exc = butter_lowpass(exc, exc_cut, order=2)[exc_len : exc_len * 2]
    pluck_shift = max(1, int(round(delay_int * pluck_pos)))
    exc_comb = exc - 0.62 * np.roll(exc, pluck_shift)
    exc_comb *= np.hanning(len(exc_comb))
    exc_comb /= (np.max(np.abs(exc_comb)) + 1e-12)

    target_rt60 = max(1.5, min(4.2, 3.5 * ((220.0 / f0) ** 0.36)))
    decay = min(0.9988, max(0.984, 10.0 ** (-3.0 / (target_rt60 * f0))))

    buf = np.zeros(n + delay_int + 4, dtype=np.float64)
    buf[1 : delay_int + 1] = exc_comb[:delay_int]

    ap_x_prev = 0.0
    ap_y_prev = 0.0
    w0, w1, w2 = 0.21, 0.58, 0.21  # Slightly warmer nylon damping than concert harp

    start_pos = delay_int + 1
    end_pos = start_pos + n
    max_step = max(1, delay_int - 1)
    pos = start_pos
    b_ap = np.array([ap_coef, 1.0], dtype=np.float64)
    a_ap = np.array([1.0, ap_coef], dtype=np.float64)
    while pos < end_pos:
        step = min(max_step, end_pos - pos)
        prev = buf[pos - delay_int : pos - delay_int + step]
        prev_m1 = buf[pos - delay_int - 1 : pos - delay_int - 1 + step]
        prev_p1 = buf[pos - delay_int + 1 : pos - delay_int + 1 + step]
        smoothed = decay * (w0 * prev_m1 + w1 * prev + w2 * prev_p1)
        zi = np.array([ap_x_prev - ap_coef * ap_y_prev], dtype=np.float64)
        out_chunk, _ = signal.lfilter(b_ap, a_ap, smoothed, zi=zi)
        ap_x_prev = float(smoothed[-1])
        ap_y_prev = float(out_chunk[-1])
        buf[pos : pos + step] = out_chunk
        pos += step

    sig = buf[start_pos:end_pos].copy()
    # Gentle fingertip onset + smooth finger-lift release after dur_sec
    att_n = max(1, int(0.005 * SR))
    sig[:att_n] *= 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, att_n)))
    rel_start = min(n - 1, int(dur_sec * SR))
    rel_n = n - rel_start
    if rel_n > 1:
        u = np.linspace(0.0, 1.0, rel_n)
        sig[rel_start:] *= np.exp(-3.6 * u) * (1.0 - u ** 4)

    # Spruce classical guitar body resonances (air mode ~110Hz, main wood mode ~220Hz)
    sig = peaking_eq(sig, 115.0, +2.0, q=1.5)
    sig = peaking_eq(sig, 225.0, +3.0, q=1.3)
    sig = peaking_eq(sig, 460.0, +1.2, q=1.0)
    sig = butter_lowpass(sig, 3400.0, order=2)

    rms_init = math.sqrt(float(np.mean(sig[: min(n, int(0.32 * SR))] ** 2)) + 1e-12)
    return sig * (0.30 * velocity / max(rms_init, 0.04))


def synth_upright_bass_note(midi: float, dur_sec: float, velocity: float = 0.60) -> np.ndarray:
    """Warm plucked acoustic upright bass with woody thumb attack."""
    f0 = midi_to_hz(midi)
    release_sec = 0.42
    n = int((dur_sec + release_sec) * SR)
    t = np.arange(n, dtype=np.float64) / SR

    sig = (
        1.00 * np.exp(-t / 2.2) * np.sin(2.0 * math.pi * f0 * t)
        + 0.34 * np.exp(-t / 0.72) * np.sin(2.0 * math.pi * 2.0 * f0 * t + 0.15)
        + 0.11 * np.exp(-t / 0.28) * np.sin(2.0 * math.pi * 3.0 * f0 * t)
    )
    att_n = max(1, int(0.018 * SR))
    env = np.ones(n, dtype=np.float64)
    env[:att_n] = 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, att_n)))
    rel_start = min(n - 1, int(dur_sec * SR))
    rel_n = n - rel_start
    if rel_n > 1:
        env[rel_start:] *= 0.5 * (1.0 + np.cos(math.pi * np.linspace(0.0, 1.0, rel_n)))
    return butter_lowpass(sig * env * velocity * 0.46, 300.0, order=2)


def synth_musicbox_note(
    midi: float,
    dur_sec: float,
    velocity: float = 0.60,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """
    Velvet starlight music-box / celesta hybrid:
    Crystal-clear glowing fundamental + fleeting gentle music-box tine shimmer,
    strictly low-passed so it sparkles warmly without ever fatiguing young ears.
    """
    if rng is None:
        rng = np.random.default_rng(0)
    f0 = midi_to_hz(midi)
    n = int((dur_sec + 1.8) * SR)
    t = np.arange(n, dtype=np.float64) / SR
    ph = rng.uniform(0.0, 2.0 * math.pi)

    tau1 = max(1.15, 2.4 * ((523.25 / max(f0, 120.0)) ** 0.35))
    sig = (
        1.00 * np.exp(-t / tau1) * np.sin(2.0 * math.pi * f0 * t + ph)
        + 0.20 * np.exp(-t / (tau1 * 0.34)) * np.sin(2.0 * math.pi * 2.0 * f0 * t + ph * 0.7)
    )
    # Soft music-box steel-comb shimmer (only when well below 4.2 kHz ceiling)
    if f0 * 2.76 < 4100.0:
        sig += 0.14 * np.exp(-t / 0.11) * np.sin(2.0 * math.pi * (f0 * 2.76) * t + 0.4)
    if f0 * 4.02 < 4200.0:
        sig += 0.05 * np.exp(-t / 0.045) * np.sin(2.0 * math.pi * (f0 * 4.02) * t + 1.2)

    att_n = max(1, int(0.004 * SR))
    sig[:att_n] *= 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, att_n)))
    fade_n = int(0.25 * SR)
    sig[-fade_n:] *= 0.5 * (1.0 + np.cos(math.pi * np.linspace(0.0, 1.0, fade_n)))
    return butter_lowpass(sig * (velocity * 0.44), 4100.0, order=2)


def synth_kalimba_note(
    midi: float,
    dur_sec: float,
    velocity: float = 0.65,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """
    Wooden African Kalimba (thumb piano):
    - Pure singing spring-steel tine fundamental
    - Characteristic inharmonic 2nd tine mode (~2.93x f0, decays quickly)
    - Subtle warm mahogany soundbox body knock on thumb pluck
    """
    if rng is None:
        rng = np.random.default_rng(0)
    f0 = midi_to_hz(midi)
    n = int((dur_sec + 1.45) * SR)
    t = np.arange(n, dtype=np.float64) / SR
    ph = rng.uniform(0.0, 2.0 * math.pi)

    tau1 = max(0.85, 2.0 * ((440.0 / max(f0, 140.0)) ** 0.35))
    sig = (
        1.00 * np.exp(-t / tau1) * np.sin(2.0 * math.pi * f0 * t + ph)
        + 0.14 * np.exp(-t / (tau1 * 0.40)) * np.sin(2.0 * math.pi * 2.0 * f0 * t + ph * 1.1)
    )
    if f0 * 2.93 < 4200.0:
        sig += 0.22 * np.exp(-t / 0.085) * np.sin(2.0 * math.pi * (f0 * 2.93) * t + 0.3)
    if f0 * 5.75 < 4300.0:
        sig += 0.05 * np.exp(-t / 0.028) * np.sin(2.0 * math.pi * (f0 * 5.75) * t + 0.9)

    # Subtle wooden soundbox thumb-pluck thump (~260-480 Hz)
    knock_n = min(n, int(0.028 * SR))
    tk = np.arange(knock_n, dtype=np.float64) / SR
    knock = butter_bandpass(rng.standard_normal(knock_n), 220.0, 720.0, order=2)
    knock *= np.sin(math.pi * np.minimum(1.0, tk / 0.004)) * np.exp(-tk / 0.007)
    sig[:knock_n] += knock * (0.055 * velocity)

    att_n = max(1, int(0.004 * SR))
    sig[:att_n] *= 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, att_n)))
    fade_n = int(0.22 * SR)
    sig[-fade_n:] *= 0.5 * (1.0 + np.cos(math.pi * np.linspace(0.0, 1.0, fade_n)))

    sig = peaking_eq(sig, 290.0, +2.2, q=1.4)
    return sig * (velocity * 0.48)


def synth_marimba_note(
    midi: float,
    dur_sec: float,
    velocity: float = 0.65,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """
    Warm concert rosewood marimba (soft yarn mallet):
    - Fundamental + classic tuned 4th-harmonic rosewood bar overtone (3.98x f0)
    - Gentle wood-mallet body warmth, clean mellow decay
    """
    if rng is None:
        rng = np.random.default_rng(0)
    f0 = midi_to_hz(midi)
    n = int((dur_sec + 0.85) * SR)
    t = np.arange(n, dtype=np.float64) / SR
    ph = rng.uniform(0.0, 2.0 * math.pi)

    tau1 = max(0.32, 0.92 * ((261.63 / max(f0, 90.0)) ** 0.42))
    sig = (
        1.00 * np.exp(-t / tau1) * np.sin(2.0 * math.pi * f0 * t + ph)
        + 0.08 * np.exp(-t / (tau1 * 0.35)) * np.sin(2.0 * math.pi * 2.0 * f0 * t + ph)
    )
    if f0 * 3.98 < 4200.0:
        sig += 0.24 * np.exp(-t / 0.055) * np.sin(2.0 * math.pi * (f0 * 3.98) * t + 0.5)

    # Soft yarn-mallet wood knock
    kn_n = min(n, int(0.020 * SR))
    tk = np.arange(kn_n, dtype=np.float64) / SR
    kn = butter_bandpass(rng.standard_normal(kn_n), 280.0, 900.0, order=2)
    kn *= np.sin(math.pi * np.minimum(1.0, tk / 0.003)) * np.exp(-tk / 0.005)
    sig[:kn_n] += kn * (0.045 * velocity)

    att_n = max(1, int(0.004 * SR))
    sig[:att_n] *= 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, att_n)))
    fade_n = int(0.14 * SR)
    sig[-fade_n:] *= 0.5 * (1.0 + np.cos(math.pi * np.linspace(0.0, 1.0, fade_n)))
    return sig * (velocity * 0.54)


def synth_vibraphone_note(
    midi: float,
    dur_sec: float,
    velocity: float = 0.55,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Warm mellow jazz vibraphone with smooth velvet sustain."""
    if rng is None:
        rng = np.random.default_rng(0)
    f0 = midi_to_hz(midi)
    n = int((dur_sec + 1.35) * SR)
    t = np.arange(n, dtype=np.float64) / SR
    ph = rng.uniform(0.0, 2.0 * math.pi)

    tau1 = max(1.4, 3.0 * ((330.0 / max(f0, 110.0)) ** 0.3))
    sig = 1.00 * np.exp(-t / tau1) * np.sin(2.0 * math.pi * f0 * t + ph)
    if f0 * 3.99 < 4000.0:
        sig += 0.14 * np.exp(-t / 0.16) * np.sin(2.0 * math.pi * (f0 * 3.99) * t + 0.3)

    att_n = max(1, int(0.010 * SR))
    env = np.ones(n, dtype=np.float64)
    env[:att_n] = 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, att_n)))
    rel_start = min(n - 1, int(dur_sec * SR))
    rel_n = n - rel_start
    if rel_n > 1:
        u = np.linspace(0.0, 1.0, rel_n)
        env[rel_start:] *= np.exp(-4.0 * u) * (1.0 - u ** 4)
    return sig * env * (velocity * 0.44)


def synth_wooden_flute_note(
    midi: float,
    dur_sec: float,
    velocity: float = 0.55,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Airy, tender bamboo/wooden alto flute with delayed gentle vibrato & soft breath."""
    if rng is None:
        rng = np.random.default_rng(0)
    f0 = midi_to_hz(midi)
    release_sec = 0.38
    n = int((dur_sec + release_sec) * SR)
    t = np.arange(n, dtype=np.float64) / SR

    # Smooth breath onset & delayed subtle vibrato (enters after ~0.24s)
    vib_depth = 0.0042 * (1.0 - np.exp(-np.maximum(0.0, t - 0.22) / 0.35)) * (t > 0.22)
    vib = vib_depth * np.sin(2.0 * math.pi * 4.8 * t)
    phase = 2.0 * math.pi * f0 * (t + np.cumsum(vib) / SR) + rng.uniform(0.0, 2.0 * math.pi)

    tone = (
        1.00 * np.sin(phase)
        + 0.28 * np.sin(2.0 * phase + 0.2)
        + 0.08 * np.sin(3.0 * phase + 0.5)
    )
    # Delicate wooden breath halo centered gently around f0..2.2*f0
    breath = butter_bandpass(
        rng.standard_normal(n), max(250.0, f0 * 0.75), min(3200.0, f0 * 2.6), order=2
    )
    breath /= (np.std(breath) + 1e-12)
    sig = tone + breath * 0.042

    att_n = max(1, int(0.11 * SR))
    env = np.ones(n, dtype=np.float64)
    env[:att_n] = 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, att_n)))
    # Natural breath phrasing taper
    env *= 0.88 + 0.12 * np.sin(math.pi * np.minimum(1.0, t / max(0.2, dur_sec)))
    rel_start = min(n - 1, int(dur_sec * SR))
    rel_n = n - rel_start
    if rel_n > 1:
        env[rel_start:] *= 0.5 * (1.0 + np.cos(math.pi * np.linspace(0.0, 1.0, rel_n)))

    return butter_lowpass(sig * env * velocity * 0.36, 3600.0, order=2)


def synth_solo_cello_note(
    midi: float,
    dur_sec: float,
    velocity: float = 0.62,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Expressive warm chamber solo cello with delayed vibrato and wooden body formants."""
    if rng is None:
        rng = np.random.default_rng(0)
    f0 = midi_to_hz(midi)
    release_sec = 0.45
    n = int((dur_sec + release_sec) * SR)
    t = np.arange(n, dtype=np.float64) / SR

    vib_depth = 0.0046 * (1.0 - np.exp(-np.maximum(0.0, t - 0.20) / 0.32)) * (t > 0.20)
    vib = vib_depth * np.sin(2.0 * math.pi * 5.1 * t)
    phase = 2.0 * math.pi * f0 * (t + np.cumsum(vib) / SR) + rng.uniform(0.0, 2.0 * math.pi)

    # Rich warm bowed cello harmonic spectrum (no buzzy high partials)
    weights = (1.00, 0.72, 0.46, 0.28, 0.16, 0.09, 0.04)
    sig = np.zeros(n, dtype=np.float64)
    for k, w in enumerate(weights, start=1):
        if f0 * k > 3400.0:
            break
        sig += w * np.sin(k * phase + 0.25 * k)

    # Subtle horsehair rosin warmth
    bow = butter_bandpass(rng.standard_normal(n), 320.0, 1600.0, order=2)
    bow /= (np.std(bow) + 1e-12)
    sig += bow * 0.022

    # Warm expressive bow envelope
    att_n = max(1, int(0.14 * SR))
    env = np.ones(n, dtype=np.float64)
    env[:att_n] = 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, att_n)))
    rel_start = min(n - 1, int(dur_sec * SR))
    rel_n = n - rel_start
    if rel_n > 1:
        env[rel_start:] *= 0.5 * (1.0 + np.cos(math.pi * np.linspace(0.0, 1.0, rel_n)))

    sig = sig * env
    # Cello wooden body resonances
    sig = peaking_eq(sig, 210.0, +2.6, q=1.2)
    sig = peaking_eq(sig, 520.0, +1.8, q=1.1)
    sig = butter_lowpass(sig, 2400.0, order=2)
    return sig * (velocity * 0.32)


def synth_ks_harp_note(
    midi: float,
    dur_sec: float,
    velocity: float = 0.58,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Soft concert harp pluck for chamber accompaniment."""
    return synth_nylon_guitar_note(midi, max(dur_sec, 1.6), velocity=velocity * 0.92, rng=rng, pluck_pos=0.30)


def synth_soft_brook_bed(loop_sec: float, seed: int = 707) -> np.ndarray:
    """Ultra-delicate distant garden brook shimmer (pure background texture for Kalimba)."""
    rng = np.random.default_rng(seed)
    xfade_sec = 3.2
    loop_samples = int(round(loop_sec * SR))
    total_samples = loop_samples + int(round(xfade_sec * SR))
    t = np.arange(total_samples, dtype=np.float64) / SR

    bed = np.zeros((total_samples, 2), dtype=np.float64)
    w1 = 2.0 * math.pi * (1.0 / loop_sec)
    w2 = 2.0 * math.pi * (3.0 / loop_sec)
    for ch in range(2):
        pink = make_pink_noise(total_samples, rng)
        brown = make_brown_noise(total_samples, rng)
        water = 0.55 * butter_bandpass(brown, 120.0, 900.0, order=2) + 0.45 * butter_bandpass(
            pink, 420.0, 2200.0, order=2
        )
        ph = 0.0 if ch == 0 else 1.1
        mod = 1.0 + 0.14 * np.sin(w1 * t + ph) + 0.07 * np.sin(w2 * t + 1.8 - ph)
        bed[:, ch] = water * mod

    # Sparse gentle pebble ripples
    n_ripples = int(round((total_samples / SR) * 2.2))
    for rt in rng.uniform(0.05, (total_samples / SR) - 0.12, size=n_ripples):
        f_r = rng.uniform(540.0, 1280.0)
        tau = rng.uniform(0.010, 0.022)
        d_len = int(0.09 * SR)
        td = np.arange(d_len, dtype=np.float64) / SR
        rip = np.sin(2.0 * math.pi * f_r * (td + 0.07 * (td ** 2) / tau))
        rip *= (1.0 - np.exp(-td / 0.0018)) * np.exp(-td / tau)
        mix_into(bed, pan_stereo(rip * rng.uniform(0.012, 0.028), rng.uniform(-0.75, 0.75)), int(rt * SR))

    return crossfade_ambient_loop(bed, loop_samples, xfade_sec=xfade_sec)


# =============================================================================
# Track 1: 晨光木钢琴 — Morning Courtyard Piano (D Major, 68 BPM, ~56.5s)
# =============================================================================

def compose_morning_piano() -> tuple[np.ndarray, float]:
    """Bright, warm Joe-Hisaishi-inspired acoustic felt piano + velvety strings in D Major."""
    rng = np.random.default_rng(5101)
    bpm = 68.0
    beat = 60.0 / bpm
    loop_sec = 64.0 * beat  # 16 bars of 4/4 (~56.47s)
    loop_samples = int(round(loop_sec * SR))
    render_samples = loop_samples + int(8.0 * SR)

    piano_buf = np.zeros((render_samples, 2), dtype=np.float64)

    # (bass, 8th-note arp[8], [(beat_off, melody_note, dur_beats, vel), ...], pad_chord)
    bars = [
        # Phrase A: Sunlit morning opening (Dmaj9 -> A/C# -> Bm7 -> F#m7)
        ("D3",  ["D3", "A3", "E4", "F#4", "A4", "F#4", "E4", "A3"], [(0.0, "F#5", 1.5, 0.56), (1.5, "E5", 0.5, 0.48), (2.0, "D5", 2.0, 0.52)], ["D2", "A2", "F#3"]),
        ("C#3", ["C#3", "A3", "E4", "A4", "E4", "A3", "E4", "A3"], [(0.0, "E5", 2.5, 0.54), (2.5, "C#5", 1.5, 0.48)], ["C#2", "A2", "E3"]),
        ("B2",  ["B2", "F#3", "D4", "A4", "F#4", "D4", "A3", "F#3"], [(0.0, "D5", 1.5, 0.54), (1.5, "E5", 1.0, 0.52), (2.5, "F#5", 1.5, 0.56)], ["B2", "F#3", "D4"]),
        ("F#2", ["F#2", "C#3", "A3", "E4", "C#4", "A3", "E3", "C#3"], [(0.0, "C#5", 2.5, 0.50), (2.5, "A4", 1.5, 0.46)], ["F#2", "C#3", "A3"]),
        # Phrase A': Gentle flowering (Gmaj7 -> D/F# -> Em7 -> A9sus4)
        ("G2",  ["G2", "D3", "B3", "F#4", "G4", "F#4", "B3", "D3"], [(0.0, "B4", 1.0, 0.52), (1.0, "D5", 1.5, 0.56), (2.5, "F#5", 1.5, 0.58)], ["G2", "D3", "B3"]),
        ("F#2", ["F#2", "D3", "A3", "D4", "F#4", "D4", "A3", "D3"], [(0.0, "A5", 2.0, 0.56), (2.0, "F#5", 2.0, 0.50)], ["F#2", "D3", "A3"]),
        ("E2",  ["E2", "B2", "G3", "D4", "G4", "D4", "B3", "G3"], [(0.0, "G5", 1.5, 0.54), (1.5, "F#5", 1.0, 0.50), (2.5, "E5", 1.5, 0.52)], ["E2", "B2", "G3"]),
        ("A2",  ["A2", "E3", "B3", "D4", "E4", "C#4", "A3", "E3"], [(0.0, "E5", 2.0, 0.52), (2.0, "C#5", 2.0, 0.46)], ["A2", "E3", "C#4"]),
        # Phrase B: Soaring breeze across the courtyard (Gmaj7 -> A/G -> F#m7 -> Bm7)
        ("G2",  ["G2", "D3", "A3", "B3", "F#4", "D4", "B3", "D3"], [(0.0, "F#5", 1.5, 0.58), (1.5, "G5", 1.0, 0.56), (2.5, "A5", 1.5, 0.60)], ["G2", "D3", "B3", "F#4"]),
        ("G2",  ["G2", "E3", "A3", "C#4", "E4", "C#4", "A3", "E3"], [(0.0, "G5", 2.0, 0.54), (2.0, "E5", 2.0, 0.50)], ["G2", "E3", "C#4"]),
        ("F#2", ["F#2", "C#3", "A3", "E4", "F#4", "E4", "A3", "C#3"], [(0.0, "F#5", 1.5, 0.56), (1.5, "E5", 1.0, 0.52), (2.5, "D5", 1.5, 0.54)], ["F#2", "C#3", "A3"]),
        ("B2",  ["B2", "F#3", "D4", "F#4", "A4", "F#4", "D4", "F#3"], [(0.0, "D5", 2.5, 0.52), (2.5, "B4", 1.5, 0.46)], ["B2", "F#3", "D4"]),
        # Phrase C: Warm serene homecoming (Em7 -> D/F# -> Gmaj9 -> A9sus4)
        ("E2",  ["E2", "B2", "G3", "D4", "F#4", "D4", "G3", "B2"], [(0.0, "E5", 1.5, 0.54), (1.5, "F#5", 1.0, 0.52), (2.5, "G5", 1.5, 0.54)], ["E2", "B2", "G3"]),
        ("F#2", ["F#2", "D3", "A3", "E4", "F#4", "D4", "A3", "D3"], [(0.0, "F#5", 2.0, 0.52), (2.0, "D5", 2.0, 0.48)], ["F#2", "D3", "A3"]),
        ("G2",  ["G2", "D3", "A3", "B3", "D4", "B3", "A3", "D3"], [(0.0, "B4", 1.5, 0.50), (1.5, "D5", 1.5, 0.52), (3.0, "E5", 1.0, 0.48)], ["G2", "D3", "B3"]),
        ("A2",  ["A2", "E3", "B3", "D4", "E4", "C#4", "B3", "E3"], [(0.0, "D5", 1.5, 0.50), (1.5, "C#5", 1.5, 0.46), (3.0, "A4", 1.0, 0.44)], ["A2", "E3", "C#4"]),
    ]

    bar_arcs = [0.90, 0.96, 1.02, 0.94, 0.96, 1.02, 0.98, 0.92, 1.04, 1.00, 1.02, 0.94, 0.98, 0.94, 0.92, 0.88]

    for bar_idx, (bass_n, arp, melody, _) in enumerate(bars):
        bar_t = bar_idx * 4.0 * beat
        arc = bar_arcs[bar_idx]

        b_midi = note_to_midi(bass_n)
        mix_into(
            piano_buf,
            pan_stereo(synth_felt_piano_note(b_midi, 3.2 * beat, 0.34 * arc, rng), -0.22),
            int((bar_t + 0.016) * SR),
        )

        for s_idx, n_name in enumerate(arp):
            jitter = rng.uniform(-0.009, 0.011)
            t_n = 0.018 if (bar_idx == 0 and s_idx == 0) else max(0.015, min(loop_sec - 0.05, bar_t + s_idx * 0.5 * beat + jitter))
            midi = note_to_midi(n_name)
            w = (0.78, 0.70, 0.78, 0.86, 0.88, 0.76, 0.72, 0.66)[s_idx]
            sig = synth_felt_piano_note(midi, 1.75 * beat, 0.42 * arc * w * rng.uniform(0.95, 1.05), rng)
            pan = float(np.clip((midi - 62) / 34.0, -0.34, 0.34))
            mix_into(piano_buf, pan_stereo(sig, pan), int(t_n * SR))

        for off_b, m_name, dur_b, m_vel in melody:
            t_m = max(0.024, min(loop_sec - 0.05, bar_t + off_b * beat + rng.uniform(0.004, 0.018)))
            midi = note_to_midi(m_name)
            sig = synth_felt_piano_note(midi, (dur_b + 0.32) * beat, min(0.86, m_vel * 1.24 * arc), rng)
            pan = float(np.clip((midi - 60) / 30.0, -0.28, 0.34))
            mix_into(piano_buf, pan_stereo(sig, pan), int(t_m * SR))

    piano_wet = apply_hall_reverb(piano_buf, wet_mix=0.38, rt60_low=2.9, rt60_mid=2.4, rt60_high=0.90, pre_delay_ms=22.0, seed=511)
    piano_loop = fold_musical_loop(piano_wet, loop_samples)

    pad_chords = [(i * 4.0 * beat, 4.0 * beat, bars[i][3]) for i in range(len(bars))]
    pad_chords.append((loop_sec, 4.0 * beat, bars[0][3]))
    pad_raw = butter_highpass(synth_warm_string_pad(pad_chords, loop_sec + 4.0, loop_sec, seed=512), 115.0, order=2)
    pad_wet = apply_hall_reverb(pad_raw, wet_mix=0.44, rt60_low=3.1, rt60_mid=2.6, rt60_high=0.80, pre_delay_ms=26.0, seed=513)
    pad_loop = crossfade_ambient_loop(pad_wet, loop_samples, xfade_sec=3.0)

    p_rms = math.sqrt(float(np.mean(piano_loop ** 2)) + 1e-12)
    s_rms = math.sqrt(float(np.mean(pad_loop ** 2)) + 1e-12)
    mixed = piano_loop / p_rms + (pad_loop / s_rms) * 0.22
    mastered = apply_study_mastering(mixed, lowpass_hz=4200.0, speech_pocket_db=-2.5, warmth_shelf_db=0.6, mud_cut_db=-2.2, tape_drive=0.26)
    return mastered, loop_sec


# =============================================================================
# Track 2: 午后尼龙吉他 — Afternoon Nylon Guitar (C Major, 72 BPM, ~53.3s)
# =============================================================================

def compose_nylon_breeze() -> tuple[np.ndarray, float]:
    """Warm classical/acoustic nylon-string fingerstyle guitar + upright bass + subtle airy pad."""
    rng = np.random.default_rng(5202)
    bpm = 72.0
    beat = 60.0 / bpm
    loop_sec = 64.0 * beat  # 16 bars (~53.333s)
    loop_samples = int(round(loop_sec * SR))
    render_samples = loop_samples + int(7.0 * SR)

    guitar_buf = np.zeros((render_samples, 2), dtype=np.float64)
    bass_buf = np.zeros((render_samples, 2), dtype=np.float64)

    # (bass, fingerpick_8_notes, melody_accents[(beat_off, note, dur_b, vel)], pad_chord)
    bars = [
        # A: Cmaj7 -> G/B -> Am7 -> Em7
        ("C3", ["C3", "G3", "B3", "E4", "G3", "E4", "B3", "G3"], [(0.5, "E5", 1.5, 0.56), (2.5, "D5", 1.5, 0.50)], ["C3", "G3", "E4"]),
        ("B2", ["B2", "G3", "D4", "G4", "G3", "D4", "B3", "G3"], [(0.5, "D5", 2.0, 0.54), (2.5, "B4", 1.5, 0.48)], ["B2", "G3", "D4"]),
        ("A2", ["A2", "E3", "C4", "E4", "G3", "C4", "E4", "C4"], [(0.0, "C5", 1.5, 0.54), (2.0, "E5", 1.5, 0.56)], ["A2", "E3", "C4"]),
        ("E2", ["E2", "B2", "G3", "B3", "E4", "B3", "G3", "B2"], [(0.5, "B4", 2.0, 0.50), (2.5, "G4", 1.5, 0.46)], ["E2", "B2", "G3"]),
        # A': Fmaj7 -> C/E -> Dm7 -> G13
        ("F2", ["F2", "C3", "A3", "E4", "C4", "A3", "E3", "C3"], [(0.0, "A4", 1.5, 0.54), (1.5, "C5", 1.0, 0.52), (2.5, "E5", 1.5, 0.56)], ["F2", "C3", "A3"]),
        ("E2", ["E2", "C3", "G3", "C4", "E4", "C4", "G3", "C3"], [(0.5, "G5", 1.5, 0.56), (2.5, "E5", 1.5, 0.52)], ["E2", "C3", "G3"]),
        ("D2", ["D2", "A2", "F3", "C4", "A3", "F3", "C4", "A3"], [(0.0, "F5", 1.5, 0.54), (2.0, "E5", 1.5, 0.50)], ["D2", "A2", "F3"]),
        ("G2", ["G2", "D3", "B3", "E4", "D4", "B3", "A3", "D3"], [(0.5, "D5", 2.0, 0.52), (2.5, "B4", 1.5, 0.46)], ["G2", "D3", "B3"]),
        # B: Gentle sunny lift (Fmaj7 -> G6 -> Em7 -> Am9)
        ("F2", ["F2", "C3", "A3", "C4", "E4", "C4", "A3", "C3"], [(0.0, "C5", 1.5, 0.56), (2.0, "E5", 1.5, 0.58)], ["F2", "C3", "A3"]),
        ("G2", ["G2", "D3", "B3", "E4", "G4", "E4", "B3", "D3"], [(0.5, "D5", 1.5, 0.54), (2.0, "G5", 1.5, 0.58)], ["G2", "D3", "B3"]),
        ("E2", ["E2", "B2", "G3", "D4", "G4", "D4", "B3", "G3"], [(0.0, "E5", 2.0, 0.54), (2.0, "D5", 1.5, 0.50)], ["E2", "B2", "G3"]),
        ("A2", ["A2", "E3", "B3", "C4", "E4", "C4", "B3", "E3"], [(0.5, "C5", 2.0, 0.54), (2.5, "A4", 1.5, 0.48)], ["A2", "E3", "C4"]),
        # C: Easy breezy cadence (Dm9 -> Em7 -> Fmaj7 -> G9sus4)
        ("D2", ["D2", "A2", "F3", "C4", "E4", "C4", "F3", "A2"], [(0.0, "A4", 1.5, 0.52), (1.5, "C5", 1.0, 0.54), (2.5, "E5", 1.5, 0.54)], ["D2", "A2", "F3"]),
        ("E2", ["E2", "B2", "G3", "D4", "E4", "B3", "G3", "B2"], [(0.5, "D5", 2.0, 0.52), (2.5, "B4", 1.5, 0.48)], ["E2", "B2", "G3"]),
        ("F2", ["F2", "C3", "A3", "E4", "C4", "A3", "G3", "C3"], [(0.0, "C5", 2.0, 0.54), (2.0, "A4", 1.5, 0.50)], ["F2", "C3", "A3"]),
        ("G2", ["G2", "D3", "A3", "C4", "D4", "B3", "A3", "D3"], [(0.5, "B4", 1.5, 0.50), (2.5, "G4", 1.5, 0.46)], ["G2", "D3", "B3"]),
    ]

    for bar_idx, (bass_n, pick, melody, _) in enumerate(bars):
        bar_t = bar_idx * 4.0 * beat
        b_midi = note_to_midi(bass_n)
        if b_midi < 40:
            b_midi += 12
        mix_into(bass_buf, pan_stereo(synth_upright_bass_note(b_midi - 12 if b_midi >= 48 else b_midi, 3.3 * beat, 0.54), -0.06), int((bar_t + 0.018) * SR))

        for s_idx, n_name in enumerate(pick):
            jitter = rng.uniform(-0.008, 0.010)
            t_n = 0.018 if (bar_idx == 0 and s_idx == 0) else max(0.015, min(loop_sec - 0.05, bar_t + s_idx * 0.5 * beat + jitter))
            midi = note_to_midi(n_name)
            vel_pat = (0.76, 0.56, 0.64, 0.72, 0.62, 0.68, 0.58, 0.54)[s_idx]
            sig = synth_nylon_guitar_note(midi, 1.45 * beat, vel_pat * rng.uniform(0.94, 1.06), rng, pluck_pos=0.22)
            pan = -0.18 + 0.36 * (s_idx % 4) / 3.0
            mix_into(guitar_buf, pan_stereo(sig, pan), int(t_n * SR))

        for off_b, m_name, dur_b, m_vel in melody:
            t_m = max(0.022, min(loop_sec - 0.05, bar_t + off_b * beat + rng.uniform(0.003, 0.014)))
            midi = note_to_midi(m_name)
            sig = synth_nylon_guitar_note(midi, (dur_b + 0.4) * beat, m_vel * 1.12, rng, pluck_pos=0.19)
            mix_into(guitar_buf, pan_stereo(sig, 0.16), int(t_m * SR))

    gtr_wet = apply_hall_reverb(guitar_buf, wet_mix=0.34, rt60_low=2.2, rt60_mid=1.8, rt60_high=0.75, pre_delay_ms=16.0, seed=521)
    gtr_loop = fold_musical_loop(gtr_wet, loop_samples)
    bass_loop = fold_musical_loop(bass_buf, loop_samples)

    pad_chords = [(i * 4.0 * beat, 4.0 * beat, bars[i][3]) for i in range(len(bars))]
    pad_chords.append((loop_sec, 4.0 * beat, bars[0][3]))
    pad_raw = butter_highpass(synth_warm_string_pad(pad_chords, loop_sec + 4.0, loop_sec, seed=522, cutoff_hz=720.0), 140.0, order=2)
    pad_loop = crossfade_ambient_loop(pad_raw, loop_samples, xfade_sec=3.0)

    g_rms = math.sqrt(float(np.mean(gtr_loop ** 2)) + 1e-12)
    b_rms = math.sqrt(float(np.mean(bass_loop ** 2)) + 1e-12)
    p_rms = math.sqrt(float(np.mean(pad_loop ** 2)) + 1e-12)
    mixed = (gtr_loop / g_rms) * 1.00 + (bass_loop / b_rms) * 0.28 + (pad_loop / p_rms) * 0.16
    mastered = apply_study_mastering(mixed, lowpass_hz=3950.0, speech_pocket_db=-2.6, warmth_shelf_db=0.8, mud_cut_db=-1.8, tape_drive=0.30)
    return mastered, loop_sec


# =============================================================================
# Track 3: 星夜八音盒 — Starlight Music Box (Eb Major, 62 BPM, ~61.9s)
# =============================================================================

def compose_starlight_musicbox() -> tuple[np.ndarray, float]:
    """Velvet starlight music box & celesta + tender felt piano bed in Eb Major."""
    rng = np.random.default_rng(5303)
    bpm = 62.0
    beat = 60.0 / bpm
    loop_sec = 64.0 * beat  # 16 bars (~61.935s)
    loop_samples = int(round(loop_sec * SR))
    render_samples = loop_samples + int(8.0 * SR)

    box_buf = np.zeros((render_samples, 2), dtype=np.float64)
    piano_buf = np.zeros((render_samples, 2), dtype=np.float64)

    # (piano_chord_arp[4], box_melody[(beat_off, note, dur_b, vel)], pad_chord)
    bars = [
        # A: Ebmaj7 -> Bb/D -> Cm9 -> Gm7
        (["Eb3", "Bb3", "G4", "D4"], [(0.0, "G5", 1.5, 0.56), (1.5, "F5", 0.5, 0.48), (2.0, "Eb5", 1.5, 0.52), (3.5, "D5", 0.5, 0.46)], ["Eb2", "Bb2", "G3"]),
        (["D3",  "Bb3", "F4", "Bb3"], [(0.0, "F5", 2.5, 0.54), (2.5, "D5", 1.5, 0.48)], ["D2", "Bb2", "F3"]),
        (["C3",  "G3", "D4", "Eb4"], [(0.0, "Eb5", 1.5, 0.54), (1.5, "G5", 1.0, 0.52), (2.5, "Bb5", 1.5, 0.56)], ["C2", "G2", "Eb3"]),
        (["G2",  "D3", "Bb3", "F4"], [(0.0, "F5", 2.5, 0.50), (2.5, "D5", 1.5, 0.46)], ["G2", "D3", "Bb3"]),
        # A': Abmaj7 -> Eb/G -> Fm9 -> Bb9sus4
        (["Ab2", "Eb3", "C4", "G4"], [(0.0, "C5", 1.0, 0.52), (1.0, "Eb5", 1.5, 0.56), (2.5, "G5", 1.5, 0.58)], ["Ab2", "Eb3", "C4"]),
        (["G2",  "Eb3", "Bb3", "Eb4"], [(0.0, "Bb5", 2.0, 0.54), (2.0, "G5", 2.0, 0.50)], ["G2", "Eb3", "Bb3"]),
        (["F2",  "C3", "G3", "Ab3"], [(0.0, "Ab5", 1.5, 0.54), (1.5, "G5", 1.0, 0.50), (2.5, "F5", 1.5, 0.52)], ["F2", "C3", "Ab3"]),
        (["Bb2", "F3", "C4", "D4"], [(0.0, "F5", 2.0, 0.52), (2.0, "D5", 2.0, 0.46)], ["Bb2", "F3", "D4"]),
        # B: Starry twinkle bridge (Cm9 -> Abmaj7 -> Ebmaj7 -> Bb/D)
        (["C3",  "G3", "D4", "Eb4"], [(0.0, "G5", 1.0, 0.56), (1.0, "Bb5", 1.5, 0.58), (2.5, "G5", 1.5, 0.52)], ["C2", "G2", "Eb3"]),
        (["Ab2", "Eb3", "C4", "G4"], [(0.0, "C6", 1.5, 0.50), (1.5, "Bb5", 1.0, 0.52), (2.5, "G5", 1.5, 0.50)], ["Ab2", "Eb3", "C4"]),
        (["Eb3", "Bb3", "G4", "D4"], [(0.0, "Bb5", 2.0, 0.54), (2.0, "G5", 1.0, 0.50), (3.0, "F5", 1.0, 0.48)], ["Eb2", "Bb2", "G3"]),
        (["D3",  "Bb3", "F4", "C4"], [(0.0, "F5", 2.5, 0.52), (2.5, "D5", 1.5, 0.46)], ["D2", "Bb2", "F3"]),
        # C: Peaceful moonlight landing (Abmaj7 -> Gm7 -> Fm9 -> Bb13)
        (["Ab2", "Eb3", "C4", "G4"], [(0.0, "Eb5", 1.5, 0.52), (1.5, "G5", 1.5, 0.54), (3.0, "F5", 1.0, 0.50)], ["Ab2", "Eb3", "C4"]),
        (["G2",  "D3", "Bb3", "F4"], [(0.0, "D5", 2.0, 0.50), (2.0, "G5", 2.0, 0.52)], ["G2", "D3", "Bb3"]),
        (["F2",  "C3", "G3", "Ab3"], [(0.0, "C5", 1.5, 0.50), (1.5, "Eb5", 1.5, 0.52), (3.0, "F5", 1.0, 0.48)], ["F2", "C3", "Ab3"]),
        (["Bb2", "F3", "C4", "D4"], [(0.0, "F5", 1.5, 0.50), (1.5, "D5", 1.5, 0.46), (3.0, "Bb4", 1.0, 0.44)], ["Bb2", "F3", "D4"]),
    ]

    for bar_idx, (p_notes, box_notes, _) in enumerate(bars):
        bar_t = bar_idx * 4.0 * beat

        # Gentle breathing quarter-note felt piano accompaniment
        for q_idx, p_name in enumerate(p_notes):
            t_p = 0.020 if (bar_idx == 0 and q_idx == 0) else max(0.016, min(loop_sec - 0.05, bar_t + q_idx * beat + rng.uniform(-0.008, 0.012)))
            midi = note_to_midi(p_name)
            vel = (0.42, 0.34, 0.38, 0.32)[q_idx]
            sig = synth_felt_piano_note(midi, 2.4 * beat, vel, rng)
            pan = float(np.clip((midi - 58) / 36.0, -0.32, 0.32))
            mix_into(piano_buf, pan_stereo(sig, pan), int(t_p * SR))

        # Delicate upper music-box shimmer arpeggio echo on offbeats
        sparkle_note = p_notes[2]
        sp_midi = note_to_midi(sparkle_note) + 12
        if sp_midi <= 84:
            mix_into(
                box_buf,
                pan_stereo(synth_musicbox_note(sp_midi, 1.4 * beat, 0.24, rng), -0.34 if bar_idx % 2 == 0 else 0.34),
                int((bar_t + 2.0 * beat) * SR),
            )

        # Singing starlight music-box melody
        for off_b, m_name, dur_b, m_vel in box_notes:
            t_m = max(0.022, min(loop_sec - 0.05, bar_t + off_b * beat + rng.uniform(0.002, 0.012)))
            midi = note_to_midi(m_name)
            sig = synth_musicbox_note(midi, (dur_b + 0.5) * beat, m_vel, rng)
            pan = float(np.clip((midi - 72) / 24.0, -0.32, 0.32))
            mix_into(box_buf, pan_stereo(sig, pan), int(t_m * SR))

    combined_dry = box_buf * 0.85 + piano_buf * 0.78
    hall_wet = apply_hall_reverb(combined_dry, wet_mix=0.45, rt60_low=3.2, rt60_mid=2.8, rt60_high=0.95, pre_delay_ms=26.0, seed=531)
    main_loop = fold_musical_loop(hall_wet, loop_samples)

    pad_chords = [(i * 4.0 * beat, 4.0 * beat, bars[i][2]) for i in range(len(bars))]
    pad_chords.append((loop_sec, 4.0 * beat, bars[0][2]))
    pad_raw = butter_highpass(synth_warm_string_pad(pad_chords, loop_sec + 4.0, loop_sec, seed=532, cutoff_hz=680.0), 120.0, order=2)
    pad_loop = crossfade_ambient_loop(pad_raw, loop_samples, xfade_sec=3.2)

    m_rms = math.sqrt(float(np.mean(main_loop ** 2)) + 1e-12)
    p_rms = math.sqrt(float(np.mean(pad_loop ** 2)) + 1e-12)
    mixed = main_loop / m_rms + (pad_loop / p_rms) * 0.28
    mastered = apply_study_mastering(mixed, lowpass_hz=3900.0, speech_pocket_db=-2.8, warmth_shelf_db=1.4, mud_cut_db=-1.6, tape_drive=0.22)
    return mastered, loop_sec


# =============================================================================
# Track 4: 清泉拇指琴 — Bamboo Kalimba & Flute (G Pentatonic, 66 BPM, ~58.2s)
# =============================================================================

def compose_bamboo_kalimba() -> tuple[np.ndarray, float]:
    """Fresh wooden kalimba + lyrical airy bamboo flute + whisper-soft brook in G Pentatonic."""
    rng = np.random.default_rng(5404)
    bpm = 66.0
    beat = 60.0 / bpm
    loop_sec = 64.0 * beat  # 16 bars (~58.18s)
    loop_samples = int(round(loop_sec * SR))
    render_samples = loop_samples + int(7.5 * SR)

    kalimba_buf = np.zeros((render_samples, 2), dtype=np.float64)
    flute_buf = np.zeros((render_samples, 2), dtype=np.float64)

    # (bass_kalimba, kalimba_8_pattern, flute_phrases[(beat_off, note, dur_b, vel)], pad_chord)
    bars = [
        # A: Pure crystalline kalimba dawn
        ("G3", ["G4", "B4", "D5", "E5", "D5", "B4", "A4", "D4"], [], ["G2", "D3", "B3"]),
        ("E3", ["E4", "G4", "B4", "D5", "B4", "G4", "A4", "B4"], [], ["E2", "B2", "G3"]),
        ("C3", ["C4", "E4", "G4", "A4", "D5", "A4", "G4", "E4"], [], ["C2", "G2", "E3"]),
        ("D3", ["D4", "A4", "B4", "D5", "E5", "D5", "B4", "A4"], [], ["D2", "A2", "E3"]),
        # A': Gentle answering flute whispers
        ("G3", ["G4", "D5", "E5", "G5", "E5", "D5", "B4", "A4"], [(0.0, "D5", 2.0, 0.44), (2.0, "E5", 2.0, 0.46)], ["G2", "D3", "B3"]),
        ("B2", ["B3", "D4", "G4", "B4", "D5", "B4", "A4", "G4"], [(0.0, "B4", 2.5, 0.44), (2.5, "A4", 1.5, 0.40)], ["B2", "G3", "D4"]),
        ("A2", ["A3", "E4", "G4", "B4", "A4", "G4", "E4", "D4"], [(0.0, "G4", 1.5, 0.42), (1.5, "A4", 2.5, 0.44)], ["A2", "E3", "G3"]),
        ("D3", ["D4", "A4", "D5", "E5", "D5", "B4", "A4", "G4"], [(0.0, "A4", 3.0, 0.42)], ["D2", "A2", "E3"]),
        # B: Bamboo flute takes flight over rippling kalimba
        ("C3", ["C4", "G4", "A4", "D5", "E5", "D5", "A4", "G4"], [(0.0, "E5", 1.5, 0.50), (1.5, "G5", 1.5, 0.52), (3.0, "E5", 1.0, 0.46)], ["C2", "G2", "E3"]),
        ("D3", ["D4", "A4", "B4", "E5", "D5", "B4", "A4", "E4"], [(0.0, "D5", 2.0, 0.50), (2.0, "B4", 2.0, 0.46)], ["D2", "A2", "E3"]),
        ("B2", ["B3", "G4", "A4", "D5", "B4", "A4", "G4", "D4"], [(0.0, "D5", 1.5, 0.48), (1.5, "E5", 1.0, 0.48), (2.5, "G5", 1.5, 0.52)], ["B2", "G3", "D4"]),
        ("E3", ["E4", "B4", "D5", "E5", "D5", "B4", "A4", "G4"], [(0.0, "E5", 2.5, 0.48), (2.5, "D5", 1.5, 0.44)], ["E2", "B2", "G3"]),
        # C: Serene zen return to G6/9
        ("A2", ["A3", "E4", "G4", "B4", "D5", "B4", "G4", "E4"], [(0.0, "B4", 2.0, 0.46), (2.0, "A4", 2.0, 0.44)], ["A2", "E3", "G3"]),
        ("B2", ["B3", "D4", "G4", "A4", "B4", "A4", "G4", "D4"], [(0.0, "G4", 2.0, 0.44), (2.0, "B4", 2.0, 0.46)], ["B2", "G3", "D4"]),
        ("C3", ["C4", "G4", "A4", "D5", "B4", "A4", "G4", "E4"], [(0.0, "A4", 2.0, 0.44), (2.0, "G4", 2.0, 0.42)], ["C2", "G2", "E3"]),
        ("D3", ["D4", "A4", "B4", "D5", "B4", "A4", "G4", "E4"], [(0.0, "A4", 1.5, 0.42), (1.5, "G4", 2.0, 0.40)], ["D2", "A2", "E3"]),
    ]

    for bar_idx, (root_n, pattern, flute_notes, _) in enumerate(bars):
        bar_t = bar_idx * 4.0 * beat
        mix_into(
            kalimba_buf,
            pan_stereo(synth_kalimba_note(note_to_midi(root_n), 2.8 * beat, 0.52, rng), -0.14),
            int((bar_t + 0.016) * SR),
        )

        for s_idx, n_name in enumerate(pattern):
            # Occasional delicate breath pause on beat 4.5 for organic lightness
            if bar_idx % 4 == 3 and s_idx == 7:
                continue
            t_n = 0.018 if (bar_idx == 0 and s_idx == 0) else max(0.015, min(loop_sec - 0.05, bar_t + s_idx * 0.5 * beat + rng.uniform(-0.007, 0.010)))
            midi = note_to_midi(n_name)
            vel = (0.68, 0.54, 0.62, 0.70, 0.64, 0.56, 0.52, 0.48)[s_idx]
            sig = synth_kalimba_note(midi, 1.6 * beat, vel * rng.uniform(0.93, 1.07), rng)
            # Authentic alternating left/right kalimba thumb stereo spread!
            pan = -0.34 if (s_idx % 2 == 0) else +0.34
            mix_into(kalimba_buf, pan_stereo(sig, pan), int(t_n * SR))

        for off_b, f_name, dur_b, f_vel in flute_notes:
            t_f = max(0.025, min(loop_sec - 0.08, bar_t + off_b * beat + rng.uniform(0.005, 0.018)))
            sig = synth_wooden_flute_note(note_to_midi(f_name), dur_b * beat, f_vel, rng)
            mix_into(flute_buf, pan_stereo(sig, 0.08), int(t_f * SR))

    kal_wet = apply_hall_reverb(kalimba_buf + flute_buf * 0.92, wet_mix=0.40, rt60_low=2.6, rt60_mid=2.2, rt60_high=0.85, pre_delay_ms=20.0, seed=541)
    main_loop = fold_musical_loop(kal_wet, loop_samples)

    pad_chords = [(i * 4.0 * beat, 4.0 * beat, bars[i][3]) for i in range(len(bars))]
    pad_chords.append((loop_sec, 4.0 * beat, bars[0][3]))
    pad_raw = butter_highpass(synth_warm_string_pad(pad_chords, loop_sec + 4.0, loop_sec, seed=542, cutoff_hz=640.0), 130.0, order=2)
    pad_loop = crossfade_ambient_loop(pad_raw, loop_samples, xfade_sec=3.0)

    brook_loop = synth_soft_brook_bed(loop_sec, seed=543)

    m_rms = math.sqrt(float(np.mean(main_loop ** 2)) + 1e-12)
    p_rms = math.sqrt(float(np.mean(pad_loop ** 2)) + 1e-12)
    b_rms = math.sqrt(float(np.mean(brook_loop ** 2)) + 1e-12)
    mixed = main_loop / m_rms + (pad_loop / p_rms) * 0.22 + (brook_loop / b_rms) * 0.14
    mastered = apply_study_mastering(mixed, lowpass_hz=4050.0, speech_pocket_db=-2.7, warmth_shelf_db=1.2, mud_cut_db=-1.6, tape_drive=0.26)
    return mastered, loop_sec


# =============================================================================
# Track 5: 咖啡馆木琴漫步 — Study Cafe Marimba (F Major, 74 BPM, ~51.9s)
# =============================================================================

def compose_cafe_marimba() -> tuple[np.ndarray, float]:
    """Cheerful warm rosewood marimba + mellow jazz vibraphone + upright bass in F Major."""
    rng = np.random.default_rng(5505)
    bpm = 74.0
    beat = 60.0 / bpm
    loop_sec = 64.0 * beat  # 16 bars (~51.89s)
    loop_samples = int(round(loop_sec * SR))
    render_samples = loop_samples + int(7.0 * SR)

    marimba_buf = np.zeros((render_samples, 2), dtype=np.float64)
    vibe_buf = np.zeros((render_samples, 2), dtype=np.float64)
    bass_buf = np.zeros((render_samples, 2), dtype=np.float64)

    # (bass_root, bass_walk, vibe_chord, marimba_melody[(beat_off, note, vel)])
    bars = [
        # A: Fmaj9 -> Am7 -> Dm9 -> C6/9
        ("F2",  "C3", ["F3", "A3", "C4", "E4", "G4"], [(0.0, "A4", 0.62), (0.5, "C5", 0.52), (1.0, "E5", 0.60), (2.0, "D5", 0.56), (2.5, "C5", 0.50), (3.0, "A4", 0.54)]),
        ("A2",  "E3", ["A3", "C4", "E4", "G4"],       [(0.0, "G4", 0.56), (1.0, "C5", 0.60), (1.5, "E5", 0.54), (2.5, "D5", 0.58), (3.5, "C5", 0.48)]),
        ("D2",  "A2", ["D3", "F3", "A3", "C4", "E4"], [(0.0, "A4", 0.60), (0.5, "D5", 0.52), (1.0, "F5", 0.62), (2.0, "E5", 0.56), (3.0, "C5", 0.52)]),
        ("C2",  "G2", ["C3", "E3", "A3", "D4"],       [(0.0, "D5", 0.58), (1.0, "C5", 0.54), (2.0, "A4", 0.56), (3.0, "G4", 0.50)]),
        # A': Bbmaj7 -> Am7 -> Gm9 -> C13
        ("Bb2", "F2", ["Bb2", "D3", "F3", "A3", "C4"], [(0.0, "D5", 0.62), (0.5, "C5", 0.50), (1.0, "A4", 0.56), (2.0, "F4", 0.52), (2.5, "A4", 0.54), (3.0, "C5", 0.58)]),
        ("A2",  "E3", ["A3", "C4", "E4", "G4"],        [(0.0, "E5", 0.62), (1.0, "D5", 0.54), (2.0, "C5", 0.58), (3.0, "A4", 0.52)]),
        ("G2",  "D3", ["G3", "Bb3", "D4", "F4", "A4"], [(0.0, "Bb4", 0.58), (0.5, "D5", 0.54), (1.5, "F5", 0.60), (2.5, "D5", 0.54), (3.5, "C5", 0.48)]),
        ("C2",  "G2", ["C3", "E3", "Bb3", "D4", "A4"], [(0.0, "D5", 0.58), (1.0, "C5", 0.54), (2.0, "Bb4", 0.52), (3.0, "G4", 0.50)]),
        # B: Café stroll bridge (Dm9 -> G13 -> Gm9 -> C9sus4)
        ("D2",  "A2", ["D3", "F3", "A3", "C4", "E4"],  [(0.0, "F5", 0.62), (1.0, "E5", 0.56), (1.5, "D5", 0.52), (2.5, "C5", 0.58), (3.5, "A4", 0.50)]),
        ("G2",  "D3", ["G3", "B3", "F4", "A4", "E4"],  [(0.0, "E5", 0.60), (1.0, "D5", 0.56), (2.0, "B4", 0.54), (3.0, "D5", 0.56)]),
        ("G2",  "D3", ["G3", "Bb3", "D4", "F4", "A4"], [(0.0, "F5", 0.62), (0.5, "D5", 0.52), (1.5, "C5", 0.56), (2.5, "Bb4", 0.54), (3.0, "A4", 0.52)]),
        ("C2",  "G2", ["C3", "F3", "Bb3", "D4", "G4"], [(0.0, "G4", 0.54), (1.0, "A4", 0.56), (2.0, "C5", 0.60), (3.0, "D5", 0.54)]),
        # C: Warm cozy resolution (Bbmaj9 -> Am7 -> Gm9 -> C13)
        ("Bb2", "F2", ["Bb2", "F3", "A3", "C4", "D4"], [(0.0, "D5", 0.62), (1.0, "C5", 0.56), (2.0, "A4", 0.58), (3.0, "C5", 0.54)]),
        ("A2",  "E3", ["A3", "C4", "E4", "G4"],        [(0.0, "C5", 0.58), (1.0, "E5", 0.60), (2.0, "D5", 0.54), (3.0, "C5", 0.50)]),
        ("G2",  "D3", ["G3", "Bb3", "D4", "F4", "A4"], [(0.0, "Bb4", 0.58), (0.5, "A4", 0.52), (1.5, "G4", 0.54), (2.5, "A4", 0.56), (3.5, "C5", 0.50)]),
        ("C2",  "G2", ["C3", "E3", "Bb3", "D4", "A4"], [(0.0, "A4", 0.56), (1.0, "G4", 0.52), (2.0, "F4", 0.50), (3.0, "G4", 0.48)]),
    ]

    for bar_idx, (b1, b2, vibe_chord, mel) in enumerate(bars):
        bar_t = bar_idx * 4.0 * beat

        # Walking-feel acoustic upright bass (beats 1 and 3)
        mix_into(bass_buf, pan_stereo(synth_upright_bass_note(note_to_midi(b1), 1.9 * beat, 0.60), -0.05), int((bar_t + 0.016) * SR))
        mix_into(bass_buf, pan_stereo(synth_upright_bass_note(note_to_midi(b2), 1.8 * beat, 0.50), +0.05), int((bar_t + 2.0 * beat) * SR))

        # Gently rolled mellow jazz vibraphone chord on beat 1
        roll_base = bar_t + (0.022 if bar_idx == 0 else rng.uniform(0.008, 0.018))
        for fi, v_name in enumerate(vibe_chord):
            sig = synth_vibraphone_note(note_to_midi(v_name), 3.4 * beat, 0.34, rng)
            pan = -0.30 + 0.60 * (fi / max(1, len(vibe_chord) - 1))
            mix_into(vibe_buf, pan_stereo(sig, pan), int((roll_base + fi * 0.024) * SR))

        # Light marimba bass-ostinato pulse on beats 1.5 and 3.5 (warm woody groove)
        for pulse_b, chord_idx, p_vel in ((0.5, 1, 0.36), (1.5, 2, 0.34), (2.5, 1, 0.36), (3.5, 2, 0.32)):
            n_pick = vibe_chord[min(chord_idx, len(vibe_chord) - 1)]
            sig = synth_marimba_note(note_to_midi(n_pick), 0.7 * beat, p_vel, rng)
            mix_into(marimba_buf, pan_stereo(sig, -0.22), int((bar_t + pulse_b * beat) * SR))

        # Singing rosewood marimba melody
        for off_b, m_name, m_vel in mel:
            t_m = max(0.018, min(loop_sec - 0.05, bar_t + off_b * beat + rng.uniform(-0.006, 0.010)))
            midi = note_to_midi(m_name)
            sig = synth_marimba_note(midi, 1.0 * beat, m_vel, rng)
            pan = float(np.clip((midi - 65) / 26.0, -0.24, 0.34))
            mix_into(marimba_buf, pan_stereo(sig, pan), int(t_m * SR))

    # Gentle jazz vibraphone motor tremolo synced to integer loop cycles!
    t_ren = np.arange(render_samples, dtype=np.float64) / SR
    trem_hz = max(1, round(3.2 * loop_sec)) / loop_sec
    lfo = np.sin(2.0 * math.pi * trem_hz * t_ren)
    vibe_buf[:, 0] *= 1.0 + 0.14 * lfo
    vibe_buf[:, 1] *= 1.0 - 0.14 * lfo

    room_wet = apply_hall_reverb(marimba_buf + vibe_buf * 0.72, wet_mix=0.32, rt60_low=2.0, rt60_mid=1.6, rt60_high=0.65, pre_delay_ms=15.0, seed=551)
    main_loop = fold_musical_loop(room_wet, loop_samples)
    bass_loop = fold_musical_loop(bass_buf, loop_samples)

    m_rms = math.sqrt(float(np.mean(main_loop ** 2)) + 1e-12)
    b_rms = math.sqrt(float(np.mean(bass_loop ** 2)) + 1e-12)
    mixed = main_loop / m_rms + (bass_loop / b_rms) * 0.28
    mastered = apply_study_mastering(mixed, lowpass_hz=3950.0, speech_pocket_db=-2.6, warmth_shelf_db=0.8, mud_cut_db=-1.8, tape_drive=0.30)
    return mastered, loop_sec


# =============================================================================
# Track 6: 植物园大提琴与长笛 — Botanic Chamber Strings (Bb Major, 60 BPM, 64.0s)
# =============================================================================

def compose_botanic_strings() -> tuple[np.ndarray, float]:
    """60 BPM alpha-wave chamber piece: expressive solo cello + wooden alto flute + harp in Bb Major."""
    rng = np.random.default_rng(5606)
    bpm = 60.0
    beat = 60.0 / bpm  # 1.000s exact
    loop_sec = 64.0 * beat  # 64.000s exact!
    loop_samples = int(round(loop_sec * SR))
    render_samples = loop_samples + int(8.0 * SR)

    cello_buf = np.zeros((render_samples, 2), dtype=np.float64)
    flute_buf = np.zeros((render_samples, 2), dtype=np.float64)
    harp_buf = np.zeros((render_samples, 2), dtype=np.float64)

    # (harp_arp[4], cello_notes[(off, note, dur, vel)], flute_notes[(off, note, dur, vel)], pad_chord)
    bars = [
        # A: Warm solo cello sings in Singapore Botanic Gardens (Bbmaj7 -> F/A -> Gm9 -> Dm7)
        (["Bb2", "F3", "D4", "A4"], [(0.0, "D4", 2.0, 0.58), (2.0, "F4", 2.0, 0.56)], [], ["Bb2", "F3", "D4"]),
        (["A2",  "F3", "C4", "F4"], [(0.0, "C4", 2.5, 0.56), (2.5, "A3", 1.5, 0.50)], [], ["A2", "F3", "C4"]),
        (["G2",  "D3", "A3", "Bb3"], [(0.0, "Bb3", 1.5, 0.54), (1.5, "C4", 1.0, 0.54), (2.5, "D4", 1.5, 0.58)], [(2.0, "Bb4", 2.0, 0.36)], ["G2", "D3", "Bb3"]),
        (["D2",  "A2", "F3", "C4"], [(0.0, "A3", 3.2, 0.52)], [(0.5, "A4", 2.5, 0.38)], ["D2", "A2", "F3"]),
        # A': Flute joins in gentle harmony (Ebmaj7 -> Bb/D -> Cm9 -> F9sus4)
        (["Eb2", "Bb2", "G3", "D4"], [(0.0, "G3", 2.0, 0.54), (2.0, "Bb3", 2.0, 0.56)], [(0.0, "G4", 2.0, 0.44), (2.0, "Bb4", 2.0, 0.46)], ["Eb2", "Bb2", "G3"]),
        (["D2",  "Bb2", "F3", "Bb3"], [(0.0, "F3", 2.5, 0.52), (2.5, "D4", 1.5, 0.54)], [(0.0, "D5", 2.0, 0.46), (2.0, "Bb4", 2.0, 0.44)], ["D2", "Bb2", "F3"]),
        (["C2",  "G2", "D3", "Eb3"], [(0.0, "Eb4", 2.0, 0.56), (2.0, "C4", 2.0, 0.52)], [(0.0, "C5", 1.5, 0.46), (1.5, "Bb4", 1.0, 0.44), (2.5, "G4", 1.5, 0.42)], ["C2", "G2", "Eb3"]),
        (["F2",  "C3", "G3", "A3"], [(0.0, "C4", 3.0, 0.52)], [(0.0, "A4", 2.5, 0.42)], ["F2", "C3", "A3"]),
        # B: Alto flute leads gently while cello provides warm counter-line (Ebmaj7 -> F6 -> Dm7 -> Gm9)
        (["Eb2", "Bb2", "G3", "D4"], [(0.0, "Bb3", 3.5, 0.48)], [(0.0, "Bb4", 1.5, 0.50), (1.5, "C5", 1.0, 0.50), (2.5, "D5", 1.5, 0.52)], ["Eb2", "Bb2", "G3"]),
        (["F2",  "C3", "A3", "D4"], [(0.0, "A3", 3.5, 0.48)], [(0.0, "C5", 2.0, 0.50), (2.0, "A4", 2.0, 0.46)], ["F2", "C3", "A3"]),
        (["D2",  "A2", "F3", "C4"], [(0.0, "F3", 2.0, 0.48), (2.0, "A3", 2.0, 0.50)], [(0.0, "A4", 1.5, 0.48), (1.5, "C5", 1.0, 0.48), (2.5, "D5", 1.5, 0.50)], ["D2", "A2", "F3"]),
        (["G2",  "D3", "A3", "Bb3"], [(0.0, "G3", 3.5, 0.50)], [(0.0, "Bb4", 2.5, 0.48), (2.5, "G4", 1.5, 0.44)], ["G2", "D3", "Bb3"]),
        # C: Tranquil duet homecoming (Cm9 -> Bb/D -> Ebmaj7 -> F13)
        (["C2",  "G2", "D3", "Eb3"], [(0.0, "C4", 2.0, 0.54), (2.0, "Eb4", 2.0, 0.54)], [(0.0, "G4", 2.0, 0.44), (2.0, "Bb4", 2.0, 0.46)], ["C2", "G2", "Eb3"]),
        (["D2",  "Bb2", "F3", "D4"], [(0.0, "D4", 2.0, 0.54), (2.0, "Bb3", 2.0, 0.50)], [(0.0, "F4", 2.0, 0.44), (2.0, "D5", 2.0, 0.46)], ["D2", "Bb2", "F3"]),
        (["Eb2", "Bb2", "G3", "D4"], [(0.0, "Bb3", 2.0, 0.52), (2.0, "G3", 2.0, 0.50)], [(0.0, "C5", 2.0, 0.44), (2.0, "Bb4", 2.0, 0.42)], ["Eb2", "Bb2", "G3"]),
        (["F2",  "C3", "G3", "A3"], [(0.0, "A3", 2.0, 0.50), (2.0, "F3", 1.8, 0.46)], [(0.0, "A4", 1.5, 0.42), (1.5, "F4", 2.0, 0.38)], ["F2", "C3", "A3"]),
    ]

    for bar_idx, (h_arp, cello_notes, flute_notes, _) in enumerate(bars):
        bar_t = bar_idx * 4.0 * beat

        # Flowing 4-beat harp arpeggio shimmer
        for q_idx, h_name in enumerate(h_arp):
            t_h = 0.020 if (bar_idx == 0 and q_idx == 0) else max(0.018, min(loop_sec - 0.05, bar_t + q_idx * beat + rng.uniform(-0.006, 0.010)))
            midi = note_to_midi(h_name)
            if midi < 45:
                midi += 12
            sig = synth_ks_harp_note(midi, 2.6 * beat, 0.44, rng)
            pan = -0.34 + 0.68 * (q_idx / 3.0)
            mix_into(harp_buf, pan_stereo(sig, pan), int(t_h * SR))

        for off_b, c_name, dur_b, c_vel in cello_notes:
            t_c = max(0.020, min(loop_sec - 0.08, bar_t + off_b * beat + rng.uniform(0.002, 0.014)))
            sig = synth_solo_cello_note(note_to_midi(c_name), dur_b * beat, c_vel, rng)
            mix_into(cello_buf, pan_stereo(sig, -0.18), int(t_c * SR))

        for off_b, f_name, dur_b, f_vel in flute_notes:
            t_f = max(0.024, min(loop_sec - 0.08, bar_t + off_b * beat + rng.uniform(0.004, 0.016)))
            sig = synth_wooden_flute_note(note_to_midi(f_name), dur_b * beat, f_vel, rng)
            mix_into(flute_buf, pan_stereo(sig, +0.20), int(t_f * SR))

    chamber_dry = cello_buf * 1.00 + flute_buf * 0.85 + harp_buf * 0.56
    chamber_wet = apply_hall_reverb(chamber_dry, wet_mix=0.44, rt60_low=3.2, rt60_mid=2.7, rt60_high=0.90, pre_delay_ms=26.0, seed=561)
    chamber_loop = fold_musical_loop(chamber_wet, loop_samples)

    pad_chords = [(i * 4.0 * beat, 4.0 * beat, bars[i][3]) for i in range(len(bars))]
    pad_chords.append((loop_sec, 4.0 * beat, bars[0][3]))
    pad_raw = butter_highpass(synth_warm_string_pad(pad_chords, loop_sec + 4.0, loop_sec, seed=562, cutoff_hz=760.0), 115.0, order=2)
    pad_loop = crossfade_ambient_loop(pad_raw, loop_samples, xfade_sec=3.2)

    c_rms = math.sqrt(float(np.mean(chamber_loop ** 2)) + 1e-12)
    p_rms = math.sqrt(float(np.mean(pad_loop ** 2)) + 1e-12)
    mixed = chamber_loop / c_rms + (pad_loop / p_rms) * 0.24
    mastered = apply_study_mastering(mixed, lowpass_hz=3900.0, speech_pocket_db=-2.6, warmth_shelf_db=1.0, mud_cut_db=-2.0, tape_drive=0.26)
    return mastered, loop_sec


# =============================================================================
# FFmpeg Normalization, Encoding & Objective QA Verification
# =============================================================================

def measure_volumedetect(path: Path) -> tuple[float, float]:
    cmd = ["ffmpeg", "-hide_banner", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    stderr = res.stderr
    m_mean = re.search(r"mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB", stderr)
    m_max = re.search(r"max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB", stderr)
    if not m_mean or not m_max:
        raise RuntimeError(f"Failed to parse volumedetect for {path}:\n{stderr}")
    return float(m_mean.group(1)), float(m_max.group(1))


def measure_lufs(path: Path) -> float:
    cmd = [
        "ffmpeg", "-hide_banner", "-i", str(path),
        "-af", "ebur128=framelog=quiet", "-f", "null", "-",
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    m = re.search(r"Summary:.*?I:\s*(-?\d+(?:\.\d+)?)\s*LUFS", res.stderr, flags=re.S)
    return float(m.group(1)) if m else float("nan")


def probe_mp3(path: Path) -> dict:
    cmd = [
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration,size,bit_rate:stream=codec_name,sample_rate,channels,bit_rate",
        "-of", "json", str(path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return json.loads(res.stdout)


def inspect_decoded_mp3(path: Path) -> dict:
    cmd = [
        "ffmpeg", "-v", "error", "-i", str(path),
        "-f", "f32le", "-acodec", "pcm_f32le", "-ac", "2", "-ar", str(SR), "pipe:1",
    ]
    res = subprocess.run(cmd, capture_output=True, check=True)
    pcm = np.frombuffer(res.stdout, dtype=np.float32).reshape(-1, 2).astype(np.float64)

    seam_delta = float(np.max(np.abs(pcm[0] - pcm[-1])))
    typical_delta = float(np.percentile(np.abs(np.diff(pcm, axis=0)), 99))
    seam_win = np.vstack([pcm[-2048:], pcm[:2048]])
    seam_hp = butter_highpass(seam_win, 2500.0, order=2)
    seam_click_peak = float(np.max(np.abs(seam_hp[2040:2056])))
    seam_click_db = round(20.0 * math.log10(seam_click_peak + 1e-12), 1)
    stereo_corr = float(np.corrcoef(pcm[:, 0], pcm[:, 1])[0, 1])

    mono = 0.5 * (pcm[:, 0] + pcm[:, 1])
    spec = np.abs(np.fft.rfft(mono)) ** 2
    freqs = np.fft.rfftfreq(len(mono), d=1.0 / SR)
    total_e = float(np.sum(spec)) + 1e-18
    pct_low = float(np.sum(spec[freqs < 400.0]) / total_e * 100.0)
    pct_mid = float(np.sum(spec[(freqs >= 400.0) & (freqs < 2000.0)]) / total_e * 100.0)
    pct_pres = float(np.sum(spec[(freqs >= 2000.0) & (freqs < 4500.0)]) / total_e * 100.0)
    pct_high = float(np.sum(spec[freqs >= 4500.0]) / total_e * 100.0)

    n_sec = len(pcm) // SR
    sec_rms_db = [
        20.0 * math.log10(math.sqrt(float(np.mean(pcm[i * SR : (i + 1) * SR] ** 2)) + 1e-12))
        for i in range(n_sec)
    ]
    return {
        "decoded_samples": len(pcm),
        "seam_delta": round(seam_delta, 5),
        "p99_sample_delta": round(typical_delta, 5),
        "seam_hf_click_db": seam_click_db,
        "stereo_corr": round(stereo_corr, 3),
        "energy_pct_lt400": round(pct_low, 1),
        "energy_pct_400_2k": round(pct_mid, 1),
        "energy_pct_2k_4k5": round(pct_pres, 1),
        "energy_pct_gt4k5": round(pct_high, 2),
        "sec_rms_min_db": round(min(sec_rms_db), 1),
        "sec_rms_max_db": round(max(sec_rms_db), 1),
    }


def export_normalized_mp3(audio: np.ndarray, out_mp3: Path, tmp_dir: Path) -> dict:
    raw_wav = tmp_dir / f"{out_mp3.stem}_raw.wav"
    wav_seam_delta = float(np.max(np.abs(audio[0] - audio[-1])))
    wavfile.write(str(raw_wav), SR, audio.astype(np.float32))

    mean_db, max_db = measure_volumedetect(raw_wav)
    gain_db = TARGET_MEAN_DB - mean_db
    projected_max = max_db + gain_db
    if projected_max > MAX_PEAK_CEILING_DB:
        gain_db -= (projected_max - MAX_PEAK_CEILING_DB)

    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(raw_wav),
        "-af", f"volume={gain_db:.3f}dB",
        "-c:a", "libmp3lame",
        "-b:a", "96k",
        "-ar", str(SR),
        "-ac", "2",
        "-map_metadata", "-1",
        str(out_mp3),
    ]
    subprocess.run(cmd, check=True)

    final_mean, final_max = measure_volumedetect(out_mp3)
    final_lufs = measure_lufs(out_mp3)
    probe = probe_mp3(out_mp3)
    qa = inspect_decoded_mp3(out_mp3)
    qa["wav_seam_delta"] = round(wav_seam_delta, 6)

    stream = probe["streams"][0]
    fmt = probe["format"]
    return {
        "file": out_mp3.name,
        "duration_s": round(float(fmt["duration"]), 3),
        "size_bytes": int(fmt["size"]),
        "size_kib": round(int(fmt["size"]) / 1024.0, 1),
        "codec": stream["codec_name"],
        "sample_rate": int(stream["sample_rate"]),
        "channels": int(stream["channels"]),
        "bit_rate_kbps": round(int(fmt["bit_rate"]) / 1000.0, 1),
        "mean_volume_db": final_mean,
        "max_volume_db": final_max,
        "lufs": round(final_lufs, 1),
        "qa": qa,
    }


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # Remove deprecated v2.2 BGM files so only the 6 fresh tracks ship
    for legacy in LEGACY_BGM_FILES:
        lp = OUT_DIR / legacy
        if lp.exists():
            lp.unlink()
            print(f"[build-bgm] Removed legacy track: {legacy}", flush=True)

    tracks = [
        ("bgm-morning-piano.mp3", "Morning Courtyard Piano (D maj, 68 BPM)", compose_morning_piano),
        ("bgm-nylon-breeze.mp3", "Afternoon Nylon Guitar (C maj, 72 BPM)", compose_nylon_breeze),
        ("bgm-starlight-musicbox.mp3", "Starlight Music Box (Eb maj, 62 BPM)", compose_starlight_musicbox),
        ("bgm-bamboo-kalimba.mp3", "Bamboo Kalimba & Flute (G pentatonic, 66 BPM)", compose_bamboo_kalimba),
        ("bgm-cafe-marimba.mp3", "Study Cafe Marimba (F maj, 74 BPM)", compose_cafe_marimba),
        ("bgm-botanic-strings.mp3", "Botanic Chamber Strings (Bb maj, 60 BPM)", compose_botanic_strings),
    ]

    results = []
    with tempfile.TemporaryDirectory(prefix="lion_city_bgm_v23_") as td:
        tmp_dir = Path(td)
        for filename, desc, composer in tracks:
            print(f"[build-bgm] Synthesizing {filename} — {desc} ...", flush=True)
            stereo, expected_sec = composer()
            out_path = OUT_DIR / filename
            meta = export_normalized_mp3(stereo, out_path, tmp_dir)
            meta["expected_s"] = round(expected_sec, 3)
            results.append(meta)
            print(
                f"  -> {meta['file']}: {meta['duration_s']}s | {meta['size_kib']} KiB | "
                f"{meta['sample_rate']}Hz {meta['channels']}ch {meta['bit_rate_kbps']}kbps | "
                f"mean={meta['mean_volume_db']} dB, peak={meta['max_volume_db']} dB, "
                f"LUFS={meta['lufs']} | >4.5kHz={meta['qa']['energy_pct_gt4k5']}% | "
                f"seam={meta['qa']['seam_delta']} (p99={meta['qa']['p99_sample_delta']})",
                flush=True,
            )

    total_bytes = sum(r["size_bytes"] for r in results)
    total_mib = total_bytes / (1024.0 * 1024.0)
    print(f"\n[build-bgm] Total size across {len(results)} tracks: {total_bytes:,} bytes ({total_mib:.2f} MiB)")

    failures = []
    if total_mib > 5.0:
        failures.append(f"Total size {total_mib:.2f} MiB exceeds 5.0 MiB budget")
    for r in results:
        if r["codec"] != "mp3":
            failures.append(f"{r['file']}: codec={r['codec']} != mp3")
        if r["channels"] != 2 or r["sample_rate"] != 44100:
            failures.append(f"{r['file']}: expected stereo 44100Hz")
        if not (92.0 <= r["bit_rate_kbps"] <= 100.0):
            failures.append(f"{r['file']}: bitrate {r['bit_rate_kbps']} kbps outside 96 kbps CBR")
        if not (-23.0 <= r["mean_volume_db"] <= -20.0):
            failures.append(f"{r['file']}: mean_volume {r['mean_volume_db']} dB outside [-23, -20]")
        if r["max_volume_db"] > -6.0:
            failures.append(f"{r['file']}: max_volume {r['max_volume_db']} dB exceeds -6.0 dB")
        if r["qa"]["energy_pct_gt4k5"] > 2.0:
            failures.append(f"{r['file']}: >4.5kHz energy {r['qa']['energy_pct_gt4k5']}% too bright")

    print("\n[build-bgm] Detailed QA JSON:")
    print(json.dumps({"total_mib": round(total_mib, 3), "tracks": results}, indent=2))

    if failures:
        print("\n[build-bgm] QA FAILURES:", file=sys.stderr)
        for f in failures:
            print(f"  - {f}", file=sys.stderr)
        return 1

    print("\n[build-bgm] ALL 6 NEW LIGHT MUSIC TRACKS PASSED STRICT STUDIO QA!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
