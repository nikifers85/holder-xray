"""Narration with Kokoro-82M (ONNX, local, free). Usage:
    python tts.py <models_dir> <segments.json> <phonemes.txt>
segments.json: {"voice": "af_heart", "speed": 1.0, "lang": "en-us", "segments": [{"id", "text", "say", "out"}]}
`say` is the spoken form (numbers already in words, run.mjs); `text` is the subtitle. Each segment is
phonemized once, the phonemes are written to <phonemes.txt> and the audio is synthesised from exactly
those phonemes. A segment is re-synthesised only when its phonemes, voice or speed changed (<out>.key)."""
import json
import os
import re
import sys

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro


FIXED = re.compile(r"\[([^\]]+)\]\(/([^/]+)/\)")


def phonemize(kokoro, say, lang):
    """`say` may carry fixed pronunciations as [word](/ipa/) (homographs, set in script.mjs): those IPA strings
    are used as given; the text between them goes through the phonemizer."""
    out, pos = [], 0
    for m in FIXED.finditer(say):
        chunk = say[pos:m.start()]
        if chunk.strip():
            out.append(kokoro.tokenizer.phonemize(chunk, lang).strip())
        out.append(m.group(2))
        pos = m.end()
    tail = say[pos:]
    if tail.strip():
        ph = kokoro.tokenizer.phonemize(tail, lang).strip()
        # a tail that starts with punctuation attaches to the fixed word ("live, at" -> "lˈaɪv, æt")
        if out and tail[:1] in ",.;:!?":
            out[-1] += ph if ph[:1] in ",.;:!?" else tail[:1] + " " + ph
        else:
            out.append(ph)
    return " ".join(out)


def main():
    models, spec_path, phon_path = sys.argv[1], sys.argv[2], sys.argv[3]
    with open(spec_path, encoding="utf-8") as fh:
        spec = json.load(fh)
    voice, speed, lang = spec["voice"], float(spec["speed"]), spec.get("lang", "en-us")
    kokoro = Kokoro(os.path.join(models, "kokoro-v1.0.onnx"), os.path.join(models, "voices-v1.0.bin"))
    dump = []
    for seg in spec["segments"]:
        say = seg.get("say") or seg["text"]
        if re.search(r"[0-9]", say):  # run.mjs checks too; never let espeak read digits
            sys.exit(f"FAIL: digits reach the TTS in {seg['id']}: {say}")
        phonemes = phonemize(kokoro, say, lang)
        dump.append(f"[{seg['id']}]\ntext: {seg['text']}\nsay:  {say}\nipa:  {phonemes}\n")
        key = f"{voice}|{speed}|{lang}|{phonemes}"
        keyfile = seg["out"] + ".key"
        if os.path.exists(seg["out"]) and os.path.exists(keyfile):
            with open(keyfile, encoding="utf-8") as fh:
                if fh.read() == key:
                    print(f"cached {seg['id']}", flush=True)
                    continue
        samples, sr = kokoro.create(phonemes, voice=voice, speed=speed, lang=lang, is_phonemes=True)
        # Trim leading/trailing near-silence so timing follows the speech itself.
        a = np.abs(samples)
        idx = np.where(a > 0.01)[0]
        if len(idx):
            samples = samples[max(0, idx[0] - int(0.03 * sr)): min(len(samples), idx[-1] + int(0.08 * sr))]
        sf.write(seg["out"], samples, sr, subtype="PCM_16")
        with open(keyfile, "w", encoding="utf-8") as fh:
            fh.write(key)
        print(f"tts {seg['id']}: {len(samples) / sr:.2f} s", flush=True)
    with open(phon_path, "w", encoding="utf-8") as fh:
        fh.write(f"# Kokoro-82M {voice}, {lang}: phonemes actually synthesised, per segment\n\n" + "\n".join(dump))


if __name__ == "__main__":
    main()
