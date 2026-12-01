"""Extract a beat-locked audio clip and rhythm envelope for TorusLoom.

Usage:
    python scripts/bgm.py path/to/track.m4a --start 0.0 --bpm 122 --beats 64

Outputs:
    out/bgm-cut.m4a    Trimmed audio segment synchronized to VT=0
    out/bgm-envelope.json    Timeline and sampled kick, snare and energy
"""
import argparse
import json
import math
import os
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
import scipy.signal as sg

ROOT = Path(__file__).resolve().parent.parent


def resolve_ffmpeg() -> str:
    env_ff = os.environ.get("FFMPEG")
    if env_ff:
        return env_ff
    which_ff = shutil.which("ffmpeg")
    if which_ff:
        return which_ff
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError as exc:
        raise RuntimeError("ffmpeg not found. Install ffmpeg on PATH or set FFMPEG.") from exc


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate beat envelope & trimmed audio for TorusLoom.")
    parser.add_argument("src", help="Path to source audio file (mp3, m4a, wav, etc.)")
    parser.add_argument("--start", type=float, default=0.0, help="Start offset in seconds (default: 0.0)")
    parser.add_argument("--bpm", type=float, default=122.0, help="Track tempo in BPM (default: 122.0)")
    parser.add_argument("--beats", type=int, default=64, help="Beat count to extract (default: 64)")
    parser.add_argument("--fps", type=int, default=60, help="Envelope sample rate in FPS (default: 60)")
    parser.add_argument("--out-audio", default="out/bgm-cut.m4a", help="Output trimmed audio path relative to repo root")
    parser.add_argument("--out-env", default="out/bgm-envelope.json", help="Output JSON envelope path relative to repo root")
    args = parser.parse_args()

    src_path = Path(args.src).expanduser().resolve()
    if not src_path.is_file():
        parser.error("Source must be an existing audio file")
    sr = 22050
    if not math.isfinite(args.start) or args.start < 0:
        parser.error("--start must be finite and nonnegative")
    if not math.isfinite(args.bpm) or args.bpm <= 0 or args.beats < 1 or not 1 <= args.fps <= sr:
        parser.error("Expected positive BPM and beats, and an envelope rate between 1 and 22050")
    dur = args.beats * 60.0 / args.bpm
    if not math.isfinite(dur) or dur * sr < 32 or dur * args.fps < 1:
        parser.error("Requested duration must cover at least one envelope frame and 32 audio samples")
    ff = resolve_ffmpeg()
    out_audio = (ROOT / args.out_audio).resolve()
    out_env = (ROOT / args.out_env).resolve()
    if len({src_path, out_audio, out_env}) != 3 or out_env.suffix.lower() not in (".json", ".js") or out_audio.suffix.lower() != ".m4a":
        parser.error("Use distinct paths for the source, .m4a clip and .json or .js envelope")
    source = [ff, "-v", "error", "-ss", str(args.start), "-i", str(src_path), "-map", "0:a:0", "-t", str(dur)]
    pcm = subprocess.check_output(source + ["-ac", "1", "-ar", str(sr), "-f", "s16le", "pipe:1"])
    x = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768.0
    if len(x) < max(32, math.floor(dur * sr)):
        parser.error("Source ends before the requested beat window")
    analysis_rate = sr / (sr // 1000)

    def band_onset(lo: float, hi: float):
        b, a = sg.butter(4, [lo / (sr / 2), hi / (sr / 2)], "band") if lo else sg.butter(4, hi / (sr / 2), "low")
        y = sg.filtfilt(b, a, x)
        env = np.abs(sg.hilbert(y))
        hop = sr // 1000
        env = env[: len(env) // hop * hop].reshape(-1, hop).mean(1)
        on = np.diff(env, prepend=env[0])
        on[on < 0] = 0
        return env, on

    n = math.floor(dur * args.fps + 0.5)
    t = np.arange(n) / args.fps

    def impulses(on: np.ndarray, decay: float, min_gap: float, grid: bool = False) -> np.ndarray:
        pk, props = sg.find_peaks(on, distance=int(min_gap * analysis_rate), height=np.percentile(on, 97) * 0.35)
        h = props["peak_heights"]
        if grid:
            bt = 60.0 / args.bpm
            keep = np.abs(pk / analysis_rate / bt - np.round(pk / analysis_rate / bt)) * bt < 0.06
            pk, h = pk[keep], h[keep]
        if len(h) == 0:
            return np.zeros(n)
        h = np.clip(h / np.percentile(h, 90), 0, 1.15)
        out = np.zeros(n)
        for p, a in zip(pk / analysis_rate, h):
            m = t >= p - 1e-6
            out[m] = np.maximum(out[m], a * np.exp(-(t[m] - p) * decay))
        return np.clip(out, 0, 1)

    _, on_lo = band_onset(0, 120)
    _, on_mid = band_onset(1500, 5000)

    bt = 60.0 / args.bpm
    ph = t / bt
    grid_kick = np.exp(-(ph - np.floor(ph)) * bt * 9.0) * np.where(np.floor(ph) % 4 == 0, 1.0, 0.62)
    kick = np.maximum(grid_kick * 0.85, impulses(on_lo, 9.0, 0.3, grid=True))
    snare = impulses(on_mid, 15.0, 0.18) * 0.9

    hop = sr // args.fps
    rms = np.sqrt((x[: len(x) // hop * hop].reshape(-1, hop) ** 2).mean(1))
    rms = np.interp(t, np.arange(len(rms)) * hop / sr, rms)
    p95 = np.percentile(rms, 95)
    rms = np.clip(rms / (p95 if p95 > 0 else 1.0), 0, 1)
    bar = 4.0 * 60.0 / args.bpm
    energy = np.exp(-((t % bar) / bar) * 3.2) * (0.55 + 0.45 * rms)

    data = {
        "bpm": args.bpm,
        "beats": args.beats,
        "fps": args.fps,
        "kick": np.round(kick, 3).tolist(),
        "snare": np.round(snare, 3).tolist(),
        "energy": np.round(energy, 3).tolist(),
    }
    content = json.dumps(data, separators=(",", ":"), allow_nan=False)
    if out_env.suffix.lower() == ".js":
        content = "window.__BGM_ENV = " + content + ";"
    out_audio.parent.mkdir(parents=True, exist_ok=True)
    out_env.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=out_audio.parent) as audio_dir, TemporaryDirectory(dir=out_env.parent) as env_dir:
        clip = Path(audio_dir) / "clip.m4a"
        envelope = Path(env_dir) / "envelope"
        envelope.write_text(content + "\n", encoding="utf-8")
        subprocess.run(source + ["-af", "afade=t=in:d=0.005", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", str(clip)], check=True)
        clip.replace(out_audio)
        envelope.replace(out_env)
    print(f"{out_audio} {dur:.3f}s · kick peaks {int((np.diff(kick) > 0.3).sum())} · envelope {n} frames")


if __name__ == "__main__":
    main()
