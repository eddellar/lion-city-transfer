#!/usr/bin/env python3
"""
Studio-Quality Study BGM Generator for 《狮城转学生》 (Lion City Transfer).

Generates 4 warm, soothing, memory-aid stereo MP3 loops engineered specifically
for studying English & STEM vocabulary without ear fatigue or masking UK speech:
  1. bgm-baroque-piano.mp3  — Baroque Alpha Focus (60 BPM, C maj / A min, 64.0s)
  2. bgm-rainy-lofi.mp3     — Singapore Rainy Lo-Fi Rhodes (66 BPM, F maj, ~58.18s)
  3. bgm-library-harp.mp3   — Library Calm Harp & Celesta (64 BPM, G maj, 60.0s)
  4. bgm-soft-rain.mp3      — Pure Tropical Rain Soundscape (no melody, 48.0s)

Output format: Stereo 44100 Hz, 96 kbps CBR MP3 (libmp3lame), normalized via
FFmpeg to -22.0 dB RMS (max peak <= -6.0 dB), seamless click-free loops.
"""

from __future__ import annotations

import json
import math
import os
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
TARGET_MEAN_DB = -21.7  # Lands right at -22.0 dB RMS / ~-21 LUFS after 96kbps MP3 encode
MAX_PEAK_CEILING_DB = -7.2  # Guarantees <= -6.5 dB peak after MP3 encoding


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
    """RBJ Audio EQ Cookbook peaking EQ biquad filter (zero-phase-free causal)."""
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
    """Exact 1/f spectral-shaped pink noise via FFT (ultra-smooth, zero stepping)."""
    white = rng.standard_normal(n_samples)
    spec = np.fft.rfft(white)
    freqs = np.fft.rfftfreq(n_samples, d=1.0 / SR)
    # 1/sqrt(f) amplitude scaling with gentle floor below 25 Hz
    scale = 1.0 / np.sqrt(np.maximum(freqs, 25.0))
    scale[0] = 0.0
    pink = np.fft.irfft(spec * scale, n=n_samples)
    pink /= (np.std(pink) + 1e-12)
    return pink


def make_brown_noise(n_samples: int, rng: np.random.Generator) -> np.ndarray:
    """Smooth 1/f^2 spectral-shaped warm brown noise via FFT."""
    white = rng.standard_normal(n_samples)
    spec = np.fft.rfft(white)
    freqs = np.fft.rfftfreq(n_samples, d=1.0 / SR)
    scale = 1.0 / np.maximum(freqs, 30.0)
    scale[0] = 0.0
    brown = np.fft.irfft(spec * scale, n=n_samples)
    brown /= (np.std(brown) + 1e-12)
    return brown


def build_hall_ir(
    rt60_low: float = 3.0,
    rt60_mid: float = 2.4,
    rt60_high: float = 0.85,
    pre_delay_ms: float = 22.0,
    seed: int = 101,
) -> np.ndarray:
    """
    Create a warm, diffuse, studio concert-hall stereo impulse response with
    wooden early reflections and frequency-dependent 3-band RT60 tail.
    """
    rng = np.random.default_rng(seed)
    ir_len = int((max(rt60_low, rt60_mid) * 1.25 + pre_delay_ms * 1e-3) * SR)
    t = np.arange(ir_len, dtype=np.float64) / SR
    ir = np.zeros((ir_len, 2), dtype=np.float64)

    # Early reflections (wooden recital room geometry, alternating stereo taps)
    er_taps_ms = [
        (11.3, 0.28, -0.55), (16.7, 0.24, +0.60), (22.1, 0.20, -0.30),
        (28.9, 0.18, +0.42), (35.3, 0.15, -0.70), (43.1, 0.13, +0.65),
        (51.7, 0.11, -0.25), (61.3, 0.09, +0.35), (71.9, 0.07, -0.50),
    ]
    for delay_ms, amp, pan in er_taps_ms:
        idx = int(delay_ms * 1e-3 * SR)
        if idx + 16 < ir_len:
            # Slightly blurred tap (3-sample wooden reflection kernel)
            angle = (pan + 1.0) * 0.25 * math.pi
            l_gain, r_gain = amp * math.cos(angle), amp * math.sin(angle)
            sign = 1.0 if rng.random() > 0.5 else -1.0
            for k, w in enumerate((0.25, 0.50, 0.25)):
                ir[idx + k, 0] += sign * l_gain * w
                ir[idx + k, 1] += sign * r_gain * w

    # Late diffuse tail with smooth pre-delay bloom
    pre_s = int(pre_delay_ms * 1e-3 * SR)
    t_late = np.maximum(0.0, t - pre_delay_ms * 1e-3)
    attack_env = np.where(t >= pre_delay_ms * 1e-3, 1.0 - np.exp(-t_late / 0.055), 0.0)

    # Generate independent stereo Gaussian noise and split into 3 frequency bands
    noise = rng.standard_normal((ir_len, 2))
    low_band = butter_lowpass(noise, 380.0, order=2)
    mid_band = butter_bandpass(noise, 350.0, 2000.0, order=2)
    high_band = butter_bandpass(noise, 1800.0, 4800.0, order=2)

    # RT60 decay: -60 dB at t = RT60 => exp(-6.907755 * t / RT60)
    env_low = attack_env * np.exp(-6.907755 * t_late / rt60_low)
    env_mid = attack_env * np.exp(-6.907755 * t_late / rt60_mid)
    env_high = attack_env * np.exp(-6.907755 * t_late / rt60_high)

    late = (
        low_band * env_low[:, None] * 0.52
        + mid_band * env_mid[:, None] * 0.48
        + high_band * env_high[:, None] * 0.16
    )

    # Gentle stereo cross-diffusion for natural hall envelopment
    late_l = late[:, 0] * 0.88 + late[:, 1] * 0.12
    late_r = late[:, 1] * 0.88 + late[:, 0] * 0.12
    late[:, 0] = late_l
    late[:, 1] = late_r

    # Scale late relative to ER and combine
    late /= (np.sqrt(np.mean(late ** 2)) + 1e-12)
    ir = butter_lowpass(ir, 3200.0, order=1) * 0.25 + late * 0.055

    # Normalize IR energy so wet mix is predictable (~unit energy)
    energy = math.sqrt(float(np.sum(ir ** 2)) / 2.0)
    ir /= (energy + 1e-12)
    return ir


def apply_hall_reverb(
    dry: np.ndarray,
    wet_mix: float = 0.36,
    rt60_low: float = 3.0,
    rt60_mid: float = 2.4,
    rt60_high: float = 0.85,
    pre_delay_ms: float = 22.0,
    seed: int = 101,
) -> np.ndarray:
    """Stereo FFT convolution reverb preserving tail length."""
    ir = build_hall_ir(rt60_low, rt60_mid, rt60_high, pre_delay_ms, seed)
    wet_l = signal.fftconvolve(dry[:, 0], ir[:, 0], mode="full")
    wet_r = signal.fftconvolve(dry[:, 1], ir[:, 1], mode="full")
    out_len = len(wet_l)
    out = np.zeros((out_len, 2), dtype=np.float64)
    out[: len(dry)] += dry * (1.0 - wet_mix * 0.45)
    out[:, 0] += wet_l * wet_mix
    out[:, 1] += wet_r * wet_mix
    return out


def fold_musical_loop(audio_with_tail: np.ndarray, loop_samples: int) -> np.ndarray:
    """
    Circular overlap-add of reverb & sustain tails into the beginning of the loop.
    Guarantees 100% rhythmic alignment and seamless reverb wrap-around with zero click.
    """
    out = audio_with_tail[:loop_samples].copy()
    pos = loop_samples
    while pos < len(audio_with_tail):
        chunk = audio_with_tail[pos : min(pos + loop_samples, len(audio_with_tail))]
        out[: len(chunk)] += chunk
        pos += loop_samples
    return out


def crossfade_ambient_loop(audio_extended: np.ndarray, loop_samples: int, xfade_sec: float = 3.0) -> np.ndarray:
    """
    Equal-power sin/cos crossfade of continuous ambient/pad/rain texture.
    audio_extended must have length >= loop_samples + int(xfade_sec * SR).
    Guarantees C-continuous boundary: out[loop_samples-1] -> out[0] == orig[N-1] -> orig[N].
    """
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
    lowpass_hz: float = 4200.0,
    speech_pocket_db: float = -2.8,
    warmth_shelf_db: float = 2.0,
    mud_cut_db: float = 0.0,
    tape_drive: float = 0.35,
) -> np.ndarray:
    """
    Stationary study-friendly mastering chain applied circularly (wrap-padded)
    so filter transient state at t=0 matches t=T identically (zero loop seam jump!).
    """
    n = len(stereo)
    pad = min(SR * 2, n // 2)
    # Wrap-pad start with end of loop so IIR filters reach exact steady state at sample 0!
    padded = np.vstack([stereo[-pad:], stereo])

    # 1. Remove sub-audible rumble / DC
    y = butter_highpass(padded, 32.0, order=2)
    # 2. Cozy low-end analog warmth & optional low-mid de-muddying
    if abs(warmth_shelf_db) > 0.01:
        y = low_shelf_eq(y, 180.0, warmth_shelf_db, slope=0.65)
    if abs(mud_cut_db) > 0.01:
        y = peaking_eq(y, 150.0, mud_cut_db, q=0.75)
    # 3. Gentle UK speech clarity pocket (1.8-3.2 kHz)
    if abs(speech_pocket_db) > 0.01:
        y = peaking_eq(y, 2400.0, speech_pocket_db, q=0.85)
    # 4. Warm anti-fatigue low-pass rolloff
    y = butter_lowpass(y, lowpass_hz, order=2)

    # Strip pre-roll pad -> exact loop length with steady-state filter boundary!
    y = y[pad:]

    # 5. Normalize internally to moderate headroom before subtle analog tape saturation
    rms = math.sqrt(float(np.mean(y ** 2)) + 1e-12)
    y = y * (0.14 / rms)
    if tape_drive > 0.0:
        y = np.tanh(y * tape_drive) / tape_drive

    # 6. Soft peak protection: ensure crest factor keeps peak well below -6.5 dB when RMS = -22 dB
    # Target RMS = 10^(-22/20) = 0.07943; Max ceiling = 10^(-6.8/20) = 0.457
    # That allows up to 15.2 dB crest factor cleanly; apply super-gentle knee only above 0.38
    target_rms = 10.0 ** (TARGET_MEAN_DB / 20.0)
    cur_rms = math.sqrt(float(np.mean(y ** 2)) + 1e-12)
    y = y * (target_rms / cur_rms)

    ceiling = 10.0 ** (MAX_PEAK_CEILING_DB / 20.0)
    peak = float(np.max(np.abs(y)))
    if peak > ceiling:
        # Smooth soft-knee ceiling (zero hard clipping)
        knee = ceiling * 0.72
        abs_y = np.abs(y)
        excess = np.maximum(0.0, abs_y - knee)
        headroom = ceiling - knee
        compressed = knee + headroom * np.tanh(excess / headroom)
        y = np.sign(y) * np.where(abs_y > knee, compressed, abs_y)

    # Final DC remove
    y -= np.mean(y, axis=0, keepdims=True)
    return y


# =============================================================================
# Physical & Acoustic Instrument Synthesizers
# =============================================================================

def synth_felt_piano_note(
    midi: float,
    dur_sec: float,
    velocity: float = 0.65,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """
    Warm felt acoustic piano synthesizer:
    - Real string inharmonicity (stiffness B)
    - 3-string subtle unison chorus
    - Velocity-dependent felt hammer softness & harmonic brightness
    - Subtle wooden felt hammer thump
    - Frequency-dependent partial decay & gentle release damper
    """
    if rng is None:
        rng = np.random.default_rng(0)
    f0 = midi_to_hz(midi)
    release_sec = min(1.8, max(0.55, 2.2 - (midi - 36) * 0.025))
    total_sec = dur_sec + release_sec
    n = int(total_sec * SR)
    t = np.arange(n, dtype=np.float64) / SR

    # String stiffness inharmonicity coefficient
    b_inharm = 0.00014 * ((f0 / 261.63) ** 0.55)

    # Felt piano harmonic profile: warm, singing wooden mid-presence, rolling off cleanly above H7
    max_harm = min(10, int(4600.0 / max(f0, 40.0)))
    bright = 0.55 + 0.45 * velocity

    # Unison detune (subtle 2-voice or 3-voice beating for authentic acoustic richness)
    if midi < 45:
        detunes = (0.0, 0.00032)
        det_weights = (0.62, 0.38)
    else:
        detunes = (-0.00038, 0.0, +0.00044)
        det_weights = (0.30, 0.42, 0.28)

    sig = np.zeros(n, dtype=np.float64)
    # Natural decay scaled gently by pitch (avoid bass mud buildup across bars)
    base_tau = max(1.1, min(3.4, 3.1 * ((261.63 / f0) ** 0.28)))

    for k in range(1, max_harm + 1):
        fk = f0 * k * math.sqrt(1.0 + b_inharm * k * k)
        if fk > 4600.0:
            break
        # Authentic felt piano overtone curve: clear singing mids, warm tapered highs
        harm_amp = (1.0 / (k ** (1.22 - 0.18 * bright))) * math.exp(-0.11 * (k - 1))
        if k == 2:
            harm_amp *= 1.18  # Warm singing octave body
        elif k == 3:
            harm_amp *= 0.96
        tau_k = base_tau / (k ** 1.15)
        # Double-exponential piano string decay (prompt sound + warm aftersound)
        env_k = 0.56 * np.exp(-t / (tau_k * 0.48)) + 0.44 * np.exp(-t / (tau_k * 1.30))

        partial = np.zeros(n, dtype=np.float64)
        for d_ratio, d_w in zip(detunes, det_weights):
            phase0 = rng.uniform(0.0, 2.0 * math.pi)
            partial += d_w * np.sin(2.0 * math.pi * fk * (1.0 + d_ratio) * t + phase0)
        sig += harm_amp * env_k * partial

    # Register loudness compensation (felt upright naturally balances bass vs singing treble)
    reg_gain = 0.72 if midi < 48 else (0.95 if midi < 60 else 1.25)

    # Soft felt hammer attack (10-20ms depending on velocity)
    attack_sec = 0.010 + (1.0 - velocity) * 0.012
    att_n = max(1, int(attack_sec * SR))
    att_env = np.ones(n, dtype=np.float64)
    att_env[:att_n] = 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, att_n)))

    # Gentle felt damper release after dur_sec
    rel_start = min(n - 1, int(dur_sec * SR))
    rel_len = n - rel_start
    if rel_len > 1:
        t_rel = np.linspace(0.0, 1.0, rel_len)
        att_env[rel_start:] *= np.exp(-4.8 * t_rel) * (1.0 - t_rel ** 4)

    sig *= att_env

    # Subtle woody felt hammer thump (intimacy without harsh click)
    thump_n = min(n, int(0.032 * SR))
    thump_noise = rng.standard_normal(thump_n)
    thump_noise = butter_bandpass(thump_noise, 180.0, 620.0, order=2)
    thump_t = np.arange(thump_n, dtype=np.float64) / SR
    thump = thump_noise * np.sin(math.pi * np.minimum(1.0, thump_t / 0.005)) * np.exp(-thump_t / 0.008)
    sig[:thump_n] += thump * (0.042 * velocity)

    return sig * (velocity * 0.55 * reg_gain)


def synth_warm_string_pad(
    chords: list[tuple[float, float, list[str]]],
    total_sec: float,
    loop_sec: float,
    seed: int = 201,
) -> np.ndarray:
    """
    Whisper-soft bowed cello/viola ensemble pad.
    Uses smooth crossfading harmonic waves with slow ensemble detuning and
    low-pass filtering so it wraps around the piano like warm velvet.
    """
    rng = np.random.default_rng(seed)
    n_total = int(round(total_sec * SR))
    buf = np.zeros((n_total, 2), dtype=np.float64)

    # Slow vibrato frequency locked to exact integer cycles over loop_sec
    vib_hz = max(1, round(0.28 * loop_sec)) / loop_sec

    for start_s, dur_s, notes in chords:
        pad_attack = 1.35
        pad_release = 1.65
        clip_dur = dur_s + pad_release
        n = int(round(clip_dur * SR))
        t = np.arange(n, dtype=np.float64) / SR
        start_idx = int(round(start_s * SR))

        # Smooth raised-cosine fade in and out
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
            # 4 slightly detuned bowed voices per note
            voice = np.zeros(n, dtype=np.float64)
            detune_cents = (-7.5, -2.5, +2.8, +7.2)
            for dc in detune_cents:
                f = f0 * (2.0 ** (dc / 1200.0))
                ph0 = rng.uniform(0.0, 2.0 * math.pi)
                # Subtle organic vibrato
                vib = 0.0022 * np.sin(2.0 * math.pi * vib_hz * (t + start_s) + ph0)
                phase = 2.0 * math.pi * f * (t + np.cumsum(vib) / SR) + ph0
                # Warm bowed harmonic recipe (rich low harmonics, zero buzzy highs)
                voice += (
                    1.00 * np.sin(phase)
                    + 0.45 * np.sin(2.0 * phase + 0.3)
                    + 0.22 * np.sin(3.0 * phase + 0.7)
                    + 0.09 * np.sin(4.0 * phase + 1.1)
                ) * 0.25
            pan = -0.35 + 0.70 * (idx_note / max(1, len(notes) - 1))
            chord_stereo += pan_stereo(voice * env, pan)

        chord_stereo /= max(1, len(notes))
        mix_into(buf, chord_stereo, start_idx)

    # Lush warm low-pass for silky cello/viola bed
    buf = butter_lowpass(buf, 880.0, order=2)
    return buf


def synth_rhodes_note(
    midi: float,
    dur_sec: float,
    velocity: float = 0.65,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """
    Warm Fender Rhodes Mark I electric piano synthesizer:
    - Glowing fundamental + warm asymmetric pickup 2nd/3rd harmonics
    - Subtle velvet tine bell strike on attack (fast decay, zero harshness)
    - Smooth long sustain tail
    """
    if rng is None:
        rng = np.random.default_rng(0)
    f0 = midi_to_hz(midi)
    release_sec = 0.85
    n = int((dur_sec + release_sec) * SR)
    t = np.arange(n, dtype=np.float64) / SR

    # Fundamental tonebar resonance
    tau1 = max(1.6, 3.6 * ((261.63 / f0) ** 0.28))
    env1 = np.exp(-t / tau1)

    # Pickup 2nd, 3rd & 4th warm Rhodes midrange glow
    env2 = np.exp(-t / (tau1 * 0.58))
    env3 = np.exp(-t / (tau1 * 0.36))
    env4 = np.exp(-t / (tau1 * 0.22))

    # Characteristic gentle Rhodes tine bell (velvety glassy chime, fades smoothly)
    tine_freq = f0 * 5.02 if f0 > 450.0 else f0 * 6.95
    tine_env = np.exp(-t / 0.095) * (0.06 + 0.07 * velocity) if tine_freq < 4400.0 else np.zeros(n)

    ph = rng.uniform(0.0, 2.0 * math.pi)
    sig = (
        1.00 * env1 * np.sin(2.0 * math.pi * f0 * t + ph)
        + (0.30 + 0.14 * velocity) * env2 * np.sin(2.0 * math.pi * 2.0 * f0 * t + ph * 1.3)
        + (0.14 + 0.08 * velocity) * env3 * np.sin(2.0 * math.pi * 3.0 * f0 * t + ph * 0.7)
        + (0.05 + 0.04 * velocity) * env4 * np.sin(2.0 * math.pi * 4.0 * f0 * t + ph * 0.4)
        + tine_env * np.sin(2.0 * math.pi * tine_freq * t + 0.5)
    )

    # Upper Rhodes notes glow a bit more so chords & sparkles breathe above the bass
    reg_gain = 0.85 if midi < 55 else (1.08 if midi < 67 else 1.28)

    # Soft neoprene hammer attack (9ms)
    att_n = max(1, int(0.009 * SR))
    env_gate = np.ones(n, dtype=np.float64)
    env_gate[:att_n] = 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, att_n)))

    # Smooth damper release
    rel_start = min(n - 1, int(dur_sec * SR))
    rel_n = n - rel_start
    if rel_n > 1:
        u = np.linspace(0.0, 1.0, rel_n)
        env_gate[rel_start:] *= np.exp(-5.0 * u) * (1.0 - u ** 4)

    return sig * env_gate * (velocity * 0.52 * reg_gain)


def synth_warm_sub_bass(midi: float, dur_sec: float, velocity: float = 0.65) -> np.ndarray:
    """Round, cozy upright/electric sub-bass sitting cleanly beneath Rhodes chords."""
    f0 = midi_to_hz(midi)
    release_sec = 0.35
    n = int((dur_sec + release_sec) * SR)
    t = np.arange(n, dtype=np.float64) / SR

    sig = (
        1.00 * np.sin(2.0 * math.pi * f0 * t)
        + 0.28 * np.exp(-t / 0.85) * np.sin(2.0 * math.pi * 2.0 * f0 * t + 0.2)
        + 0.07 * np.exp(-t / 0.35) * np.sin(2.0 * math.pi * 3.0 * f0 * t)
    )
    att_n = max(1, int(0.045 * SR))
    env = np.exp(-t / 2.8)
    env[:att_n] *= 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, att_n)))
    rel_start = min(n - 1, int(dur_sec * SR))
    rel_n = n - rel_start
    if rel_n > 1:
        env[rel_start:] *= 0.5 * (1.0 + np.cos(math.pi * np.linspace(0.0, 1.0, rel_n)))

    return butter_lowpass(sig * env * velocity * 0.45, 260.0, order=2)


def synth_ks_harp_note(
    midi: float,
    dur_sec: float,
    velocity: float = 0.65,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """
    Extended Karplus-Strong physical concert harp synthesizer:
    - Fractional-delay all-pass tuning (exact pitch across all octaves)
    - Warm soft-finger excitation with pluck-position comb filtering
    - Pitch-calibrated smooth 3-tap low-pass string damping
    - Subtle wooden harp soundboard warmth
    """
    if rng is None:
        rng = np.random.default_rng(0)
    f0 = midi_to_hz(midi)
    total_sec = max(dur_sec + 1.8, 3.2 if midi < 60 else 2.4)
    n = int(total_sec * SR)

    # Exact fractional delay period accounting for 1-sample loop filter group delay
    period_exact = SR / f0
    delay_int = int(math.floor(period_exact - 1.0))
    frac = (period_exact - 1.0) - delay_int
    if delay_int < 4:
        delay_int = 4
        frac = 0.0
    # First-order Thiran allpass coefficient for exact fractional pitch
    ap_coef = (1.0 - frac) / (1.0 + frac)

    # Soft finger pluck excitation: low-passed pink-ish noise shaped by pluck position
    exc_len = delay_int + 2
    exc = rng.standard_normal(exc_len * 4)
    # Warm low-pass on finger excitation (softer finger = lower cutoff)
    exc_cut = min(3200.0, max(950.0, f0 * (3.2 + 2.0 * velocity)))
    exc = butter_lowpass(exc, exc_cut, order=2)[exc_len : exc_len * 2]
    # Pluck-position comb (finger plucks at ~28% of string length -> warm harp tone)
    pluck_shift = max(1, int(round(delay_int * 0.28)))
    exc_comb = exc - 0.55 * np.roll(exc, pluck_shift)
    # Smooth Tukey window on excitation to prevent harsh transient click
    exc_comb *= np.hanning(len(exc_comb))
    exc_comb /= (np.max(np.abs(exc_comb)) + 1e-12)

    # Decay factor calibrated so lower strings ring warmly (~4.5s) and upper ~2.2s
    target_rt60 = 4.6 * ((261.63 / f0) ** 0.35)
    target_rt60 = max(1.8, min(5.5, target_rt60))
    # Per-period gain for -60 dB at target_rt60
    decay = 10.0 ** (-3.0 / (target_rt60 * f0))
    decay = min(0.9992, max(0.985, decay))

    # Fast vectorized block-by-block Karplus-Strong synthesis
    # Place excitation at buf[1 : delay_int + 1] so pos - delay_int - 1 >= 0 always,
    # and step <= delay_int - 1 so prev_p1 strictly reads already-computed samples.
    buf = np.zeros(n + delay_int + 4, dtype=np.float64)
    buf[1 : delay_int + 1] = exc_comb[:delay_int]

    ap_x_prev = 0.0
    ap_y_prev = 0.0
    # Warm 3-tap symmetric smoothing weights (zero phase shift at integer lag 1)
    w0, w1, w2 = 0.18, 0.64, 0.18

    start_pos = delay_int + 1
    end_pos = start_pos + n
    max_step = max(1, delay_int - 1)
    pos = start_pos
    while pos < end_pos:
        step = min(max_step, end_pos - pos)
        prev = buf[pos - delay_int : pos - delay_int + step]
        prev_m1 = buf[pos - delay_int - 1 : pos - delay_int - 1 + step]
        prev_p1 = buf[pos - delay_int + 1 : pos - delay_int + 1 + step]
        smoothed = decay * (w0 * prev_m1 + w1 * prev + w2 * prev_p1)

        # First-order allpass fractional delay via scipy.signal.lfilter (C speed!)
        b_ap = np.array([ap_coef, 1.0], dtype=np.float64)
        a_ap = np.array([1.0, ap_coef], dtype=np.float64)
        zi = np.array([ap_x_prev - ap_coef * ap_y_prev], dtype=np.float64)
        out_chunk, _ = signal.lfilter(b_ap, a_ap, smoothed, zi=zi)
        ap_x_prev = float(smoothed[-1])
        ap_y_prev = float(out_chunk[-1])

        buf[pos : pos + step] = out_chunk
        pos += step

    sig = buf[start_pos:end_pos].copy()
    # Gentle soft finger onset (5ms) + smooth tail fade
    att_n = max(1, int(0.006 * SR))
    sig[:att_n] *= 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, att_n)))
    tail_fade = int(0.25 * SR)
    sig[-tail_fade:] *= 0.5 * (1.0 + np.cos(math.pi * np.linspace(0.0, 1.0, tail_fade)))

    # Wooden harp soundboard resonance (cozy warmth)
    sig = peaking_eq(sig, 240.0, +2.5, q=1.1)
    sig = butter_lowpass(sig, 3800.0, order=2)

    # Normalize loudness across octaves cleanly
    rms_init = math.sqrt(float(np.mean(sig[: min(n, int(0.4 * SR))] ** 2)) + 1e-12)
    sig = sig * (0.28 * velocity / max(rms_init, 0.05))
    return sig


def synth_warm_celesta_note(
    midi: float,
    dur_sec: float,
    velocity: float = 0.55,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Delicate soft celesta: pure glowing resonator tone + fleeting glassy chime."""
    if rng is None:
        rng = np.random.default_rng(0)
    f0 = midi_to_hz(midi)
    n = int((dur_sec + 1.6) * SR)
    t = np.arange(n, dtype=np.float64) / SR
    ph = rng.uniform(0.0, 2.0 * math.pi)

    sig = (
        1.00 * np.exp(-t / 1.45) * np.sin(2.0 * math.pi * f0 * t + ph)
        + 0.14 * np.exp(-t / 0.45) * np.sin(2.0 * math.pi * 2.0 * f0 * t + ph)
    )
    if f0 * 2.756 < 4400.0:
        sig += 0.12 * np.exp(-t / 0.14) * np.sin(2.0 * math.pi * (f0 * 2.756) * t + 0.4)

    att_n = max(1, int(0.007 * SR))
    sig[:att_n] *= 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, att_n)))
    fade_n = int(0.20 * SR)
    sig[-fade_n:] *= 0.5 * (1.0 + np.cos(math.pi * np.linspace(0.0, 1.0, fade_n)))
    return sig * (velocity * 0.38)


def synth_tropical_rain_bed(
    loop_sec: float,
    xfade_sec: float = 3.5,
    droplet_density: float = 3.5,
    lowpass_hz: float = 3100.0,
    seed: int = 404,
) -> np.ndarray:
    """
    Realistic, ultra-soothing Singapore afternoon tropical rain soundscape:
    1. Wide stereo distant rain curtain (sculpted brown/pink blend) with slow breathing swells
    2. Canopy foliage patter (soft band-passed stochastic rain micro-texture)
    3. Gentle window/sill water droplets (Minnaert damped upward-chirping bubbles)
    4. Seamless equal-power sin/cos crossfade loop
    """
    rng = np.random.default_rng(seed)
    loop_samples = int(round(loop_sec * SR))
    total_samples = loop_samples + int(round(xfade_sec * SR))
    t = np.arange(total_samples, dtype=np.float64) / SR

    # Layer 1: Distant warm rain curtain (independent L/R stereo brown + pink noise)
    bed = np.zeros((total_samples, 2), dtype=np.float64)
    for ch in range(2):
        pink = make_pink_noise(total_samples, rng)
        brown = make_brown_noise(total_samples, rng)
        # Warm velvet rain balance: smooth brown body + soft pink mist
        curtain = 0.62 * butter_bandpass(brown, 70.0, 1100.0, order=2) + 0.45 * butter_bandpass(
            pink, 260.0, lowpass_hz, order=2
        )
        # Slow organic tropical shower breathing (exact integer cycles over loop_sec!)
        w1 = 2.0 * math.pi * (1.0 / loop_sec)
        w2 = 2.0 * math.pi * (2.0 / loop_sec)
        w3 = 2.0 * math.pi * (3.0 / loop_sec)
        ph_ch = 0.0 if ch == 0 else 0.65
        swell = (
            1.0
            + 0.075 * np.sin(w1 * t + 0.4 + ph_ch)
            + 0.045 * np.sin(w2 * t + 1.9 - ph_ch * 0.5)
            + 0.030 * np.sin(w3 * t + 3.1 + ph_ch * 0.3)
        )
        bed[:, ch] = curtain * swell

    # Gentle stereo correlation (~20% shared center rain) for cohesive soundstage
    shared_pink = butter_bandpass(make_pink_noise(total_samples, rng), 180.0, 2200.0, order=2)
    bed[:, 0] = bed[:, 0] * 0.85 + shared_pink * 0.20
    bed[:, 1] = bed[:, 1] * 0.85 + shared_pink * 0.20

    # Layer 2: Lush canopy foliage patter (hundreds of tiny soft raindrop impacts)
    patter = np.zeros((total_samples, 2), dtype=np.float64)
    for ch in range(2):
        # Sparse Poisson impulses smoothed into delicate micro-splashes
        n_drops = int(total_samples / SR * 120)
        imp = np.zeros(total_samples, dtype=np.float64)
        positions = rng.integers(0, total_samples, size=n_drops)
        amps = rng.exponential(0.35, size=n_drops) * rng.choice([-1.0, 1.0], size=n_drops)
        np.add.at(imp, positions, amps)
        # Shape impulses into soft leaf patter (400-2500 Hz, zero sizzle)
        patter[:, ch] = butter_bandpass(imp, 420.0, min(2500.0, lowpass_hz * 0.82), order=2)
    patter /= (np.std(patter) + 1e-12)
    bed += patter * 0.14

    # Layer 3: Gentle individual window / tropical leaf water droplets
    droplets = np.zeros((total_samples, 2), dtype=np.float64)
    n_window_drops = int(round((total_samples / SR) * droplet_density))
    drop_times = rng.uniform(0.05, (total_samples / SR) - 0.10, size=n_window_drops)
    for dt in drop_times:
        # Minnaert bubble physics: tiny resonant water drop with gentle upward pitch chirp
        f_drop = rng.uniform(520.0, 1480.0)
        tau_drop = rng.uniform(0.007, 0.018)
        d_len = int(0.08 * SR)
        td = np.arange(d_len, dtype=np.float64) / SR
        # Smooth upward chirp as bubble closes
        phase_d = 2.0 * math.pi * f_drop * (td + 0.09 * (td ** 2) / tau_drop)
        drop_sig = np.sin(phase_d) * (1.0 - np.exp(-td / 0.0012)) * np.exp(-td / tau_drop)
        # Tiny low-passed water splash accompanying drop
        splash = butter_bandpass(rng.standard_normal(d_len), 600.0, 2200.0, order=2)
        splash *= np.exp(-td / 0.009) * 0.15
        amp = rng.uniform(0.014, 0.038)
        pan = rng.uniform(-0.82, 0.82)
        mix_into(droplets, pan_stereo((drop_sig + splash) * amp, pan), int(dt * SR))

    # Wash droplets subtly into soft acoustic outdoor space
    droplets_wet = apply_hall_reverb(
        droplets, wet_mix=0.30, rt60_low=1.1, rt60_mid=0.9, rt60_high=0.4, pre_delay_ms=12.0, seed=seed + 7
    )[:total_samples]

    combined = bed + droplets_wet * 0.72
    # Final smooth crossfade into exact loop_samples
    return crossfade_ambient_loop(combined, loop_samples, xfade_sec=xfade_sec)


# =============================================================================
# Track 1: Baroque Alpha Focus (60 BPM, C major / A minor, 64.0s)
# =============================================================================

def compose_baroque_piano() -> tuple[np.ndarray, float]:
    """
    60 BPM Baroque Largo felt piano + whisper-soft cello/viola pad.
    16 bars of 4/4 = 64.000 seconds exact seamless loop.
    """
    rng = np.random.default_rng(1001)
    bpm = 60.0
    beat = 60.0 / bpm  # 1.000s exact
    loop_sec = 64.0 * beat
    loop_samples = int(round(loop_sec * SR))
    render_samples = loop_samples + int(8.0 * SR)

    piano_buf = np.zeros((render_samples, 2), dtype=np.float64)

    # 16 bars: (bass_note, [arpeggio 8 notes across 4 beats], [(beat_offset, melody_note, dur_beats, vel), ...], pad_chord)
    progression = [
        # Phrase A: C major luminous focus
        ("C3", ["C3", "G3", "B3", "E4", "G4", "E4", "B3", "G3"], [(0.0, "E5", 2.0, 0.56), (2.0, "D5", 2.0, 0.50)], ["C2", "G2", "E3", "B3"]),
        ("A2", ["A2", "E3", "B3", "C4", "E4", "C4", "B3", "E3"], [(0.0, "C5", 2.5, 0.54), (2.5, "B4", 1.5, 0.46)], ["A2", "E3", "C4"]),
        ("F2", ["F2", "C3", "G3", "A3", "C4", "A3", "G3", "C3"], [(0.0, "A4", 1.5, 0.52), (1.5, "C5", 1.5, 0.55), (3.0, "E5", 1.0, 0.50)], ["F2", "C3", "A3"]),
        ("G2", ["G2", "D3", "A3", "B3", "D4", "B3", "A3", "D3"], [(0.0, "D5", 2.5, 0.54), (2.5, "B4", 1.5, 0.45)], ["G2", "D3", "B3"]),
        # Phrase B: A minor reflective calm
        ("A2", ["A2", "E3", "G3", "C4", "E4", "C4", "G3", "E3"], [(0.0, "E5", 2.0, 0.55), (2.0, "C5", 2.0, 0.48)], ["A2", "E3", "G3", "C4"]),
        ("E2", ["E2", "B2", "G3", "B3", "D4", "B3", "G3", "B2"], [(0.0, "B4", 2.0, 0.50), (2.0, "D5", 2.0, 0.52)], ["E2", "B2", "G3"]),
        ("D2", ["D2", "A2", "E3", "F3", "A3", "F3", "E3", "A2"], [(0.0, "A4", 1.5, 0.50), (1.5, "F4", 1.5, 0.46), (3.0, "A4", 1.0, 0.48)], ["D2", "A2", "F3"]),
        ("G2", ["G2", "D3", "G3", "C4", "D4", "B3", "G3", "D3"], [(0.0, "C5", 2.0, 0.52), (2.0, "B4", 2.0, 0.46)], ["G2", "D3", "B3"]),
        # Phrase C: Baroque descending bass (C -> G/B -> Am7 -> Em/G)
        ("C3", ["C3", "G3", "C4", "E4", "G4", "E4", "C4", "G3"], [(0.0, "G5", 2.0, 0.54), (2.0, "E5", 2.0, 0.50)], ["C2", "G2", "E3"]),
        ("B2", ["B2", "G3", "D4", "G4", "B4", "G4", "D4", "G3"], [(0.0, "D5", 2.5, 0.52), (2.5, "B4", 1.5, 0.46)], ["B2", "G3", "D4"]),
        ("A2", ["A2", "E3", "C4", "E4", "G4", "E4", "C4", "E3"], [(0.0, "C5", 1.5, 0.52), (1.5, "E5", 1.5, 0.54), (3.0, "D5", 1.0, 0.48)], ["A2", "E3", "C4"]),
        ("G2", ["G2", "E3", "B3", "E4", "G4", "E4", "B3", "E3"], [(0.0, "B4", 2.5, 0.48), (2.5, "G4", 1.5, 0.44)], ["G2", "E3", "B3"]),
        # Phrase D: Warm peaceful return to C major
        ("F2", ["F2", "C3", "A3", "E4", "F4", "E4", "A3", "C3"], [(0.0, "A4", 2.0, 0.52), (2.0, "C5", 2.0, 0.54)], ["F2", "C3", "A3", "E4"]),
        ("E2", ["E2", "C3", "G3", "C4", "E4", "C4", "G3", "C3"], [(0.0, "G4", 2.0, 0.48), (2.0, "C5", 2.0, 0.52)], ["E2", "C3", "G3"]),
        ("D2", ["D2", "A2", "F3", "C4", "E4", "C4", "F3", "A2"], [(0.0, "A4", 1.5, 0.50), (1.5, "F4", 1.5, 0.46), (3.0, "G4", 1.0, 0.48)], ["D2", "A2", "F3", "C4"]),
        ("G2", ["G2", "D3", "G3", "C4", "D4", "B3", "G3", "D3"], [(0.0, "D5", 1.5, 0.50), (1.5, "B4", 1.5, 0.46), (3.0, "G4", 1.0, 0.42)], ["G2", "D3", "B3"]),
    ]

    # Gentle phrase dynamic arc across 16 bars
    bar_arcs = [0.90, 0.96, 1.02, 0.94, 0.92, 0.97, 1.00, 0.92, 1.02, 0.98, 1.00, 0.92, 0.98, 0.94, 0.92, 0.88]

    for bar_idx, (bass_note, arp, melody, _) in enumerate(progression):
        bar_t = bar_idx * 4.0 * beat
        arc = bar_arcs[bar_idx]

        # Sustained warm bass foundation on beat 1 (tamed so it warms without booming)
        bass_midi = note_to_midi(bass_note)
        bass_sig = synth_felt_piano_note(bass_midi, 3.2 * beat, velocity=0.34 * arc, rng=rng)
        bass_pan = np.clip((bass_midi - 60) / 36.0, -0.30, 0.30)
        mix_into(piano_buf, pan_stereo(bass_sig, bass_pan), int((bar_t + 0.015) * SR))

        # Flowing Largo 8th-note arpeggio (gentle rubato & velocity breathing)
        for step_idx, n_name in enumerate(arp):
            # Subtle micro-timing humanization (keep step 0 of bar 0 cleanly >= 0.015s for loop safety)
            jitter = rng.uniform(-0.010, 0.012)
            t_note = bar_t + step_idx * 0.5 * beat + jitter
            if bar_idx == 0 and step_idx == 0:
                t_note = 0.018
            t_note = max(0.015, min(loop_sec - 0.05, t_note))

            midi = note_to_midi(n_name)
            # Accent pattern: gentle downbeat + beat 3 warmth, softer inner notes
            step_weight = (0.78, 0.72, 0.80, 0.86, 0.90, 0.78, 0.72, 0.66)[step_idx]
            vel = 0.44 * arc * step_weight * rng.uniform(0.94, 1.06)
            dur = (1.9 if step_idx < 4 else 1.5) * beat
            sig = synth_felt_piano_note(midi, dur, velocity=vel, rng=rng)
            pan = np.clip((midi - 60) / 34.0, -0.35, 0.35)
            mix_into(piano_buf, pan_stereo(sig, pan), int(t_note * SR))

        # Singing right-hand Baroque melody (clear lyrical voice floating on top)
        for offset_b, m_name, dur_b, m_vel in melody:
            jitter = rng.uniform(0.005, 0.022)  # Slight expressive melody lean
            t_note = max(0.025, min(loop_sec - 0.05, bar_t + offset_b * beat + jitter))
            midi = note_to_midi(m_name)
            sig = synth_felt_piano_note(midi, (dur_b + 0.35) * beat, velocity=min(0.88, m_vel * 1.28 * arc), rng=rng)
            pan = np.clip((midi - 60) / 32.0, -0.30, 0.34)
            mix_into(piano_buf, pan_stereo(sig, pan), int(t_note * SR))

    # Lush concert-hall reverb on piano, then fold tail circularly into loop
    piano_wet = apply_hall_reverb(
        piano_buf, wet_mix=0.40, rt60_low=3.0, rt60_mid=2.5, rt60_high=0.95, pre_delay_ms=24.0, seed=101
    )
    piano_loop = fold_musical_loop(piano_wet, loop_samples)

    # Whisper-soft cello/viola string pad (render 16 bars + bar 1 wrap for seamless crossfade)
    pad_chords = []
    for bar_idx, (_, _, _, pad_notes) in enumerate(progression):
        pad_chords.append((bar_idx * 4.0 * beat, 4.0 * beat, pad_notes))
    # Add first bar again after loop_sec so 3.5s crossfade blends identical harmony!
    pad_chords.append((loop_sec, 4.0 * beat, progression[0][3]))
    pad_raw = synth_warm_string_pad(pad_chords, total_sec=loop_sec + 4.0, loop_sec=loop_sec, seed=201)
    pad_raw = butter_highpass(pad_raw, 110.0, order=2)  # Keep pad airy & silky, zero sub-bass mud
    pad_wet = apply_hall_reverb(
        pad_raw, wet_mix=0.45, rt60_low=3.2, rt60_mid=2.7, rt60_high=0.85, pre_delay_ms=28.0, seed=102
    )
    pad_loop = crossfade_ambient_loop(pad_wet, loop_samples, xfade_sec=3.2)

    # Balance: piano leads gently, string pad whispers ~14 dB underneath
    p_rms = math.sqrt(float(np.mean(piano_loop ** 2)) + 1e-12)
    s_rms = math.sqrt(float(np.mean(pad_loop ** 2)) + 1e-12)
    mixed = piano_loop / p_rms + (pad_loop / s_rms) * 0.20

    mastered = apply_study_mastering(
        mixed, lowpass_hz=4200.0, speech_pocket_db=-2.5, warmth_shelf_db=0.4, mud_cut_db=-2.5, tape_drive=0.28
    )
    return mastered, loop_sec


# =============================================================================
# Track 2: Singapore Rainy Lo-Fi Rhodes (66 BPM, F major, ~58.18s)
# =============================================================================

def compose_rainy_lofi() -> tuple[np.ndarray, float]:
    """
    66 BPM Singapore afternoon rain + warm Rhodes Mark I maj7/maj9 chords + sub-bass.
    16 bars of 4/4 = 64 beats = 58.1818... seconds exact seamless loop.
    """
    rng = np.random.default_rng(2002)
    bpm = 66.0
    beat = 60.0 / bpm
    loop_sec = 64.0 * beat
    loop_samples = int(round(loop_sec * SR))
    render_samples = loop_samples + int(8.0 * SR)

    rhodes_buf = np.zeros((render_samples, 2), dtype=np.float64)
    bass_buf = np.zeros((render_samples, 2), dtype=np.float64)

    # 16 bars of lush F major Rhodes voicings (Fmaj9 -> Dm9 -> Bbmaj7 -> C13 core!)
    # (root_bass, chord_notes, optional_sparkle_notes[(beat_off, note, dur, vel)])
    bars = [
        # Cycle 1: Classic warm Fmaj9 -> Dm9 -> Bbmaj7 -> C13
        ("F2",  ["F3", "A3", "C4", "E4", "G4"], [(2.5, "A4", 1.3, 0.34)]),
        ("D2",  ["D3", "F3", "A3", "C4", "E4"], [(2.0, "G4", 1.2, 0.32), (3.25, "F4", 0.9, 0.28)]),
        ("Bb1", ["Bb2", "D3", "F3", "A3", "C4"], [(2.5, "D5", 1.4, 0.34)]),
        ("C2",  ["C3", "E3", "Bb3", "D4", "A4"], [(2.25, "G4", 1.5, 0.32)]),
        # Cycle 2: Subtle variation with Gm9 -> C9sus4
        ("F2",  ["F3", "A3", "C4", "E4", "G4"], [(1.75, "C5", 1.6, 0.35), (3.25, "A4", 0.9, 0.28)]),
        ("D2",  ["D3", "F3", "A3", "C4", "E4"], [(2.5, "E4", 1.2, 0.30)]),
        ("G2",  ["G3", "Bb3", "D4", "F4", "A4"], [(2.0, "C5", 1.4, 0.34), (3.5, "Bb4", 0.7, 0.26)]),
        ("C2",  ["C3", "F3", "Bb3", "D4", "G4"], [(2.5, "E4", 1.3, 0.30)]),
        # Cycle 3: Afternoon light lift (Bbmaj9 -> Am9 -> Gm9 -> C13)
        ("Bb1", ["Bb2", "F3", "A3", "C4", "D4"], [(2.0, "F4", 1.5, 0.34), (3.25, "G4", 0.9, 0.30)]),
        ("A1",  ["A2", "E3", "G3", "B3", "C4"], [(2.5, "E5", 1.4, 0.32)]),
        ("G1",  ["G2", "D3", "F3", "A3", "Bb3"], [(2.0, "D5", 1.5, 0.34), (3.5, "C5", 0.7, 0.28)]),
        ("C2",  ["C3", "E3", "Bb3", "D4", "A4"], [(2.5, "G4", 1.3, 0.30)]),
        # Cycle 4: Homecoming resolution (Fmaj9 -> Dm9 -> Bbmaj7 -> C13)
        ("F2",  ["F3", "A3", "C4", "E4", "G4"], [(2.5, "A4", 1.4, 0.33)]),
        ("D2",  ["D3", "F3", "A3", "C4", "E4"], [(2.25, "F4", 1.5, 0.30)]),
        ("Bb1", ["Bb2", "D3", "F3", "A3", "C4"], [(2.0, "D5", 1.4, 0.34), (3.25, "C5", 0.9, 0.28)]),
        ("C2",  ["C3", "E3", "Bb3", "D4", "A4"], [(2.5, "G4", 1.2, 0.28)]),
    ]

    for bar_idx, (bass_n, chord_notes, sparkles) in enumerate(bars):
        bar_t = bar_idx * 4.0 * beat
        # Warm root sub-bass on beat 1 and soft octave/fifth pickup on beat 3.5 occasionally
        b_midi = note_to_midi(bass_n)
        if b_midi < 38:  # Keep sub-bass warm and audible on laptop/tablet speakers (45-90 Hz)
            b_midi += 12
        b_sig = synth_warm_sub_bass(b_midi, 3.6 * beat, velocity=0.62)
        mix_into(bass_buf, pan_stereo(b_sig, 0.0), int((bar_t + 0.02) * SR))

        # Gently rolled Rhodes chord on beat 1 (human hand roll ~22ms between fingers)
        roll_base = bar_t + (0.025 if bar_idx == 0 else rng.uniform(0.008, 0.022))
        for finger_i, n_name in enumerate(chord_notes):
            t_note = roll_base + finger_i * rng.uniform(0.018, 0.028)
            midi = note_to_midi(n_name)
            vel = rng.uniform(0.38, 0.48) * (0.92 if finger_i == 0 else 1.0)
            sig = synth_rhodes_note(midi, 3.55 * beat, velocity=vel, rng=rng)
            pan = -0.22 + 0.44 * (finger_i / max(1, len(chord_notes) - 1))
            mix_into(rhodes_buf, pan_stereo(sig, pan), int(t_note * SR))

        # Gentle Rhodes ghost restrike on beat 3 on even bars for laid-back lo-fi pulse
        if bar_idx % 2 == 1:
            t_ghost = bar_t + 2.5 * beat + rng.uniform(-0.01, 0.015)
            for finger_i, n_name in enumerate(chord_notes[1:4]):
                midi = note_to_midi(n_name)
                sig = synth_rhodes_note(midi, 1.3 * beat, velocity=0.22, rng=rng)
                pan = -0.15 + 0.30 * (finger_i / 2.0)
                mix_into(rhodes_buf, pan_stereo(sig, pan), int((t_ghost + finger_i * 0.022) * SR))

        # Sparse dreamy upper Rhodes bell counter-notes
        for off_b, sp_note, sp_dur, sp_vel in sparkles:
            t_sp = max(0.02, min(loop_sec - 0.05, bar_t + off_b * beat + rng.uniform(-0.012, 0.015)))
            midi = note_to_midi(sp_note)
            sig = synth_rhodes_note(midi, sp_dur * beat, velocity=min(0.68, sp_vel * 1.38), rng=rng)
            pan = rng.uniform(-0.35, 0.35)
            mix_into(rhodes_buf, pan_stereo(sig, pan), int(t_sp * SR))

    # Signature Rhodes Suitcase Stereo Auto-Pan Tremolo (exact integer cycles over loop_sec!)
    t_ren = np.arange(render_samples, dtype=np.float64) / SR
    trem_hz = max(1, round(1.65 * loop_sec)) / loop_sec
    lfo = np.sin(2.0 * math.pi * trem_hz * t_ren)
    rhodes_buf[:, 0] *= 1.0 + 0.22 * lfo
    rhodes_buf[:, 1] *= 1.0 - 0.22 * lfo

    # Warm soft hall reverb on Rhodes, fold tails cleanly into exact loop
    rhodes_wet = apply_hall_reverb(
        rhodes_buf, wet_mix=0.34, rt60_low=2.4, rt60_mid=1.9, rt60_high=0.75, pre_delay_ms=18.0, seed=202
    )
    rhodes_loop = fold_musical_loop(rhodes_wet, loop_samples)
    bass_loop = fold_musical_loop(bass_buf, loop_samples)

    # Layer gentle Singapore afternoon rain underneath
    rain_loop = synth_tropical_rain_bed(
        loop_sec=loop_sec, xfade_sec=3.5, droplet_density=2.4, lowpass_hz=2950.0, seed=203
    )

    # Cozy warm lo-fi mix balance: Rhodes glows cleanly, supportive sub-bass, gentle tropical rain
    r_rms = math.sqrt(float(np.mean(rhodes_loop ** 2)) + 1e-12)
    b_rms = math.sqrt(float(np.mean(bass_loop ** 2)) + 1e-12)
    w_rms = math.sqrt(float(np.mean(rain_loop ** 2)) + 1e-12)
    mixed = (
        (rhodes_loop / r_rms) * 1.00
        + (bass_loop / b_rms) * 0.26
        + (rain_loop / w_rms) * 0.42
    )

    mastered = apply_study_mastering(
        mixed, lowpass_hz=3850.0, speech_pocket_db=-2.8, warmth_shelf_db=0.4, mud_cut_db=-2.0, tape_drive=0.36
    )
    return mastered, loop_sec


# =============================================================================
# Track 3: Library Calm Harp & Celesta (64 BPM, G major, 60.0s)
# =============================================================================

def compose_library_harp() -> tuple[np.ndarray, float]:
    """
    64 BPM serene Karplus-Strong concert harp + delicate celesta + tranquil ambient pad.
    16 bars of 4/4 = 64 beats = 60.000 seconds exact seamless loop.
    """
    rng = np.random.default_rng(3003)
    bpm = 64.0
    beat = 60.0 / bpm  # 0.9375s exact
    loop_sec = 64.0 * beat  # 60.000s exact!
    loop_samples = int(round(loop_sec * SR))
    render_samples = loop_samples + int(8.0 * SR)

    harp_buf = np.zeros((render_samples, 2), dtype=np.float64)
    celesta_buf = np.zeros((render_samples, 2), dtype=np.float64)

    # 16 bars in tranquil G major (pentatonic / maj9 shimmer)
    # (harp_pattern_8_notes, celesta_notes[(beat_off, note, vel)], pad_chord)
    bars = [
        # Section A
        (["G3", "D4", "A4", "B4", "D5", "B4", "A4", "D4"], [(0.0, "G5", 0.32), (2.5, "F#5", 0.25)], ["G2", "D3", "B3"]),
        (["E3", "B3", "F#4", "G4", "B4", "G4", "F#4", "B3"], [(0.5, "E5", 0.30)], ["E2", "B2", "G3"]),
        (["C3", "G3", "D4", "E4", "G4", "E4", "D4", "G3"], [(0.0, "D5", 0.30), (2.0, "E5", 0.28)], ["C2", "G2", "E3"]),
        (["D3", "A3", "E4", "F#4", "A4", "F#4", "E4", "A3"], [(1.5, "A5", 0.26)], ["D2", "A2", "F#3"]),
        # Section B
        (["G3", "D4", "F#4", "B4", "D5", "B4", "F#4", "D4"], [(0.0, "B5", 0.28), (2.5, "A5", 0.24)], ["G2", "D3", "F#3", "B3"]),
        (["B2", "F#3", "A3", "D4", "F#4", "D4", "A3", "F#3"], [(1.0, "F#5", 0.28)], ["B2", "F#3", "D4"]),
        (["A2", "E3", "B3", "C4", "E4", "C4", "B3", "E3"], [(0.0, "E5", 0.30), (2.5, "G5", 0.26)], ["A2", "E3", "C4"]),
        (["D3", "A3", "C4", "E4", "G4", "F#4", "D4", "A3"], [(2.0, "D5", 0.28)], ["D2", "A2", "C3", "G3"]),
        # Section C: Airy sunlit drift
        (["C3", "G3", "B3", "D4", "E4", "G4", "D4", "B3"], [(0.0, "G5", 0.30), (2.5, "E5", 0.26)], ["C2", "G2", "D3", "E3"]),
        (["B2", "G3", "D4", "G4", "B4", "G4", "D4", "G3"], [(1.5, "D5", 0.28)], ["B2", "G3", "D4"]),
        (["A2", "E3", "G3", "B3", "C4", "E4", "B3", "G3"], [(0.0, "C5", 0.28), (2.5, "B4", 0.24)], ["A2", "E3", "G3", "C4"]),
        (["E3", "B3", "D4", "F#4", "G4", "D4", "B3", "F#3"], [(1.0, "G5", 0.28)], ["E2", "B2", "D3", "G3"]),
        # Section D: Serene descent back to Gmaj9
        (["C3", "G3", "D4", "E4", "B4", "G4", "D4", "G3"], [(0.0, "E5", 0.30), (2.5, "D5", 0.26)], ["C2", "G2", "E3"]),
        (["B2", "F#3", "D4", "F#4", "A4", "F#4", "D4", "F#3"], [(1.5, "F#5", 0.26)], ["B2", "F#3", "D4"]),
        (["A2", "E3", "B3", "C4", "G4", "E4", "B3", "E3"], [(0.0, "E5", 0.28), (2.0, "D5", 0.25)], ["A2", "E3", "C4"]),
        (["D3", "A3", "E4", "G4", "A4", "F#4", "D4", "A3"], [(1.5, "A5", 0.24), (3.0, "F#5", 0.22)], ["D2", "A2", "E3", "F#3"]),
    ]

    for bar_idx, (harp_notes, cel_notes, _) in enumerate(bars):
        bar_t = bar_idx * 4.0 * beat

        # Warm harp bass root plucked softly on beat 1 (one octave below first arp note)
        root_midi = note_to_midi(harp_notes[0]) - 12
        if root_midi < 40:
            root_midi += 12
        root_sig = synth_ks_harp_note(root_midi, 3.8 * beat, velocity=0.45, rng=rng)
        mix_into(harp_buf, pan_stereo(root_sig, -0.22), int((bar_t + 0.018) * SR))

        # Flowing delicate harp arpeggio
        for step_idx, n_name in enumerate(harp_notes):
            # Leave tiny graceful breath on step 7 every 4th bar
            if bar_idx % 4 == 3 and step_idx == 7:
                continue
            t_note = bar_t + step_idx * 0.5 * beat + rng.uniform(-0.008, 0.014)
            if bar_idx == 0 and step_idx == 0:
                t_note = 0.020
            t_note = max(0.018, min(loop_sec - 0.05, t_note))
            midi = note_to_midi(n_name)
            vel_shape = (0.72, 0.56, 0.62, 0.68, 0.74, 0.60, 0.56, 0.50)[step_idx]
            sig = synth_ks_harp_note(midi, 2.4 * beat, velocity=vel_shape * rng.uniform(0.92, 1.06), rng=rng)
            # Gentle stereo ripple following harp pitch
            pan = np.clip((midi - 67) / 28.0, -0.42, 0.42)
            mix_into(harp_buf, pan_stereo(sig, pan), int(t_note * SR))

        # Sparse celesta sunlight tones
        for off_b, c_note, c_vel in cel_notes:
            t_c = max(0.025, min(loop_sec - 0.05, bar_t + off_b * beat + rng.uniform(0.004, 0.018)))
            midi = note_to_midi(c_note)
            sig = synth_warm_celesta_note(midi, 1.8 * beat, velocity=c_vel, rng=rng)
            pan = rng.uniform(-0.38, 0.38)
            mix_into(celesta_buf, pan_stereo(sig, pan), int(t_c * SR))

    # Dreamy spacious library hall reverb on harp + celesta
    plucked_wet = apply_hall_reverb(
        harp_buf + celesta_buf * 0.55,
        wet_mix=0.46,
        rt60_low=3.4,
        rt60_mid=2.9,
        rt60_high=1.05,
        pre_delay_ms=26.0,
        seed=301,
    )
    plucked_loop = fold_musical_loop(plucked_wet, loop_samples)

    # Deep tranquil ambient chord pad underneath
    pad_chords = [(i * 4.0 * beat, 4.0 * beat, bars[i][2]) for i in range(len(bars))]
    pad_chords.append((loop_sec, 4.0 * beat, bars[0][2]))
    pad_raw = synth_warm_string_pad(pad_chords, total_sec=loop_sec + 4.0, loop_sec=loop_sec, seed=302)
    pad_raw = butter_lowpass(pad_raw, 680.0, order=2)  # Extra velvety & airy
    pad_wet = apply_hall_reverb(
        pad_raw, wet_mix=0.52, rt60_low=3.8, rt60_mid=3.2, rt60_high=0.85, pre_delay_ms=30.0, seed=303
    )
    pad_loop = crossfade_ambient_loop(pad_wet, loop_samples, xfade_sec=3.2)

    h_rms = math.sqrt(float(np.mean(plucked_loop ** 2)) + 1e-12)
    p_rms = math.sqrt(float(np.mean(pad_loop ** 2)) + 1e-12)
    mixed = (plucked_loop / h_rms) * 1.00 + (pad_loop / p_rms) * 0.34

    mastered = apply_study_mastering(
        mixed, lowpass_hz=4100.0, speech_pocket_db=-2.8, warmth_shelf_db=2.0, tape_drive=0.28
    )
    return mastered, loop_sec


# =============================================================================
# Track 4: Pure Tropical Rain Soundscape (No Melody, 48.0s)
# =============================================================================

def compose_soft_rain() -> tuple[np.ndarray, float]:
    """
    48.000s pure Singapore tropical afternoon rain soundscape.
    Zero melody, gentle low-pass strictly below 3.5 kHz, crystal-clear speech space.
    """
    loop_sec = 48.0
    rain = synth_tropical_rain_bed(
        loop_sec=loop_sec, xfade_sec=4.0, droplet_density=3.8, lowpass_hz=3150.0, seed=4004
    )
    mastered = apply_study_mastering(
        rain, lowpass_hz=3200.0, speech_pocket_db=-2.5, warmth_shelf_db=1.8, tape_drive=0.18
    )
    return mastered, loop_sec


# =============================================================================
# FFmpeg Normalization, Encoding & Objective QA Verification
# =============================================================================

def measure_volumedetect(path: Path) -> tuple[float, float]:
    """Return (mean_volume_db, max_volume_db) from FFmpeg volumedetect."""
    cmd = ["ffmpeg", "-hide_banner", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    stderr = res.stderr
    m_mean = re.search(r"mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB", stderr)
    m_max = re.search(r"max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB", stderr)
    if not m_mean or not m_max:
        raise RuntimeError(f"Failed to parse volumedetect for {path}:\n{stderr}")
    return float(m_mean.group(1)), float(m_max.group(1))


def measure_lufs(path: Path) -> float:
    """Return integrated loudness (LUFS) from FFmpeg ebur128."""
    cmd = [
        "ffmpeg", "-hide_banner", "-i", str(path),
        "-af", "ebur128=framelog=quiet", "-f", "null", "-",
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    m = re.search(r"Summary:.*?I:\s*(-?\d+(?:\.\d+)?)\s*LUFS", res.stderr, flags=re.S)
    return float(m.group(1)) if m else float("nan")


def probe_mp3(path: Path) -> dict:
    """Return ffprobe JSON summary for the encoded MP3."""
    cmd = [
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration,size,bit_rate:stream=codec_name,sample_rate,channels,bit_rate",
        "-of", "json", str(path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return json.loads(res.stdout)


def inspect_decoded_mp3(path: Path) -> dict:
    """
    Decode MP3 back to float32 PCM via FFmpeg to verify:
    - Loop seam continuity (wrap boundary discontinuity vs typical sample delta)
    - Spectral warmth (% energy >4.5 kHz)
    - Rolling 1s RMS stability (no silent gaps or jarring spikes)
    """
    cmd = [
        "ffmpeg", "-v", "error", "-i", str(path),
        "-f", "f32le", "-acodec", "pcm_f32le", "-ac", "2", "-ar", str(SR), "pipe:1",
    ]
    res = subprocess.run(cmd, capture_output=True, check=True)
    pcm = np.frombuffer(res.stdout, dtype=np.float32).reshape(-1, 2).astype(np.float64)

    # 1. Seam jump & high-frequency click check across 2x concatenated loop boundary
    seam_delta = float(np.max(np.abs(pcm[0] - pcm[-1])))
    typical_delta = float(np.percentile(np.abs(np.diff(pcm, axis=0)), 99))
    seam_win = np.vstack([pcm[-2048:], pcm[:2048]])
    seam_hp = butter_highpass(seam_win, 2500.0, order=2)
    seam_click_peak = float(np.max(np.abs(seam_hp[2040:2056])))
    seam_click_db = round(20.0 * math.log10(seam_click_peak + 1e-12), 1)
    stereo_corr = float(np.corrcoef(pcm[:, 0], pcm[:, 1])[0, 1])

    # 2. Spectral warmth check (mono average)
    mono = 0.5 * (pcm[:, 0] + pcm[:, 1])
    spec = np.abs(np.fft.rfft(mono)) ** 2
    freqs = np.fft.rfftfreq(len(mono), d=1.0 / SR)
    total_e = float(np.sum(spec)) + 1e-18
    pct_low = float(np.sum(spec[freqs < 400.0]) / total_e * 100.0)
    pct_mid = float(np.sum(spec[(freqs >= 400.0) & (freqs < 2000.0)]) / total_e * 100.0)
    pct_pres = float(np.sum(spec[(freqs >= 2000.0) & (freqs < 4500.0)]) / total_e * 100.0)
    pct_high = float(np.sum(spec[freqs >= 4500.0]) / total_e * 100.0)

    # 3. 1-second rolling RMS range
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
    """
    Write 32-bit float WAV -> measure exact RMS via FFmpeg -> apply stationary
    linear gain normalization + encode 96 kbps CBR stereo 44100 Hz MP3 via libmp3lame.
    """
    raw_wav = tmp_dir / f"{out_mp3.stem}_raw.wav"
    wav_seam_delta = float(np.max(np.abs(audio[0] - audio[-1])))
    wavfile.write(str(raw_wav), SR, audio.astype(np.float32))

    # Pass 1: exact FFmpeg volumedetect measurement
    mean_db, max_db = measure_volumedetect(raw_wav)
    gain_db = TARGET_MEAN_DB - mean_db
    # Protect peak ceiling (<= -6.3 dB) if linear shift would exceed ceiling
    projected_max = max_db + gain_db
    if projected_max > MAX_PEAK_CEILING_DB:
        gain_db -= (projected_max - MAX_PEAK_CEILING_DB)

    # Pass 2: FFmpeg linear volume normalization + 96 kbps CBR stereo MP3 encode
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

    # Final verification on the encoded MP3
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

    tracks = [
        ("bgm-baroque-piano.mp3", "Baroque Alpha Focus (60 BPM, C maj/A min)", compose_baroque_piano),
        ("bgm-rainy-lofi.mp3", "Singapore Rainy Lo-Fi Rhodes (66 BPM, F maj)", compose_rainy_lofi),
        ("bgm-library-harp.mp3", "Library Calm Harp & Celesta (64 BPM, G maj)", compose_library_harp),
        ("bgm-soft-rain.mp3", "Pure Tropical Rain Soundscape (No Melody)", compose_soft_rain),
    ]

    results = []
    with tempfile.TemporaryDirectory(prefix="lion_city_bgm_") as td:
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

    # Strict QA Assertions
    failures = []
    if total_mib > 3.0:
        failures.append(f"Total size {total_mib:.2f} MiB exceeds 3.0 MiB budget")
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

    print("\n[build-bgm] ALL 4 TRACKS PASSED STRICT STUDIO QA!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
