"""Render only public Korean practice text with a locally downloaded Supertonic 3 model."""

import argparse
import io
import json
from pathlib import Path
import re
import subprocess

import numpy as np
import soundfile as sf
from supertonic import TTS

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "public/audio/ko-v1"
MANIFEST = ROOT / "data/ko-speech-clips.json"

def public_prompts():
    script = """
    import entries from './data/ko.entries.json' with { type: 'json' };
    import letters from './data/writing-index.json' with { type: 'json' };
    import blocks from './data/hangul-block-qa.json' with { type: 'json' };
    import { entrySpeechText } from './src/speech.mjs';
    import { buildQuestions } from './src/quiz-model.mjs';
    console.log(JSON.stringify([
      '안녕하세요',
      ...entries.map(entrySpeechText),
      ...buildQuestions(entries, 'ko').questions.map(q => q.answer),
      ...letters.characters.filter(c => c.language === 'ko').map(c => c.reading),
      ...blocks.characters.filter(c => c.technicalStatus === 'passed').map(c => c.display),
    ]));
    """
    result = subprocess.check_output(
        ["node", "--input-type=module", "-e", script], cwd=ROOT, encoding="utf-8"
    )
    return sorted({text for text in json.loads(result) if re.search("[가-힣]", text)})

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model_dir", type=Path)
    args = parser.parse_args()
    ASSETS.mkdir(parents=True, exist_ok=True)
    manifest = {}
    tts = TTS(model_dir=args.model_dir, auto_download=False, intra_op_num_threads=2)
    voice = tts.get_voice_style("F1")
    for text in public_prompts():
        clip = "-".join(f"{ord(char):x}" for char in text)
        output = ASSETS / f"{clip}.mp3"
        if not output.exists():
            waveform, duration = tts.synthesize(text, voice, lang="ko", speed=1.0)
            samples = waveform.flatten()[:round(float(duration.item()) * tts.sample_rate)]
            if len(samples) < tts.sample_rate / 10 or np.max(np.abs(samples)) < 0.02:
                raise ValueError(f"No usable signal for {text!r}")
            wav = io.BytesIO()
            sf.write(wav, samples, tts.sample_rate, format="WAV")
            subprocess.run(
                ["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", "pipe:0",
                 "-ar", "24000", "-ac", "1", "-b:a", "48k", str(output)],
                input=wav.getvalue(), check=True,
            )
        manifest[text] = clip
        if len(manifest) % 30 == 0:
            print(len(manifest), flush=True)
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(manifest)} Korean pronunciation clips", flush=True)

if __name__ == "__main__":
    main()
