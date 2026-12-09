"""Narration with Kokoro-82M (ONNX, local, free). Usage:
    python tts.py <models_dir> <segments.json>
segments.json: {"voice": "af_heart", "speed": 1.0, "lang": "en-us", "segments": [{"id", "text", "out"}]}
A segment is re-synthesised only when its text, voice or speed changed (sidecar <out>.key)."""
import json
import os
import sys

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro


def main():
    models, spec_path = sys.argv[1], sys.argv[2]
    with open(spec_path, encoding="utf-8") as fh:
        spec = json.load(fh)
    voice, speed, lang = spec["voice"], float(spec["speed"]), spec.get("lang", "en-us")
    kokoro = None
    for seg in spec["segments"]:
        key = f"{voice}|{speed}|{lang}|{seg['text']}"
        keyfile = seg["out"] + ".key"
        if os.path.exists(seg["out"]) and os.path.exists(keyfile):
            with open(keyfile, encoding="utf-8") as fh:
                if fh.read() == key:
                    print(f"cached {seg['id']}", flush=True)
                    continue
        if kokoro is None:
            kokoro = Kokoro(os.path.join(models, "kokoro-v1.0.onnx"), os.path.join(models, "voices-v1.0.bin"))
        samples, sr = kokoro.create(seg["say"] if seg.get("say") else seg["text"], voice=voice, speed=speed, lang=lang)
        # Trim leading/trailing near-silence so timing follows the speech itself.
        a = np.abs(samples)
        idx = np.where(a > 0.01)[0]
        if len(idx):
            samples = samples[max(0, idx[0] - int(0.03 * sr)): min(len(samples), idx[-1] + int(0.08 * sr))]
        sf.write(seg["out"], samples, sr, subtype="PCM_16")
        with open(keyfile, "w", encoding="utf-8") as fh:
            fh.write(key)
        print(f"tts {seg['id']}: {len(samples) / sr:.2f} s", flush=True)


if __name__ == "__main__":
    main()
