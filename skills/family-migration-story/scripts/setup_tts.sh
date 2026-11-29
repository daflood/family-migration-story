#!/bin/zsh
# One-time setup of the local speech tools in a durable venv (~/.cache/family-migration-story/venv):
#   yazgi-tts-1  Turkish TTS, Apache-2.0, ~81M params; weights (~1.2 GB) download from Hugging Face on first use
#   faster-whisper  local speech recognition, used to check every narrated line (asr_check.py); "small" is ~0.5 GB
# usage: zsh setup_tts.sh              Turkish TTS + speech check (needs uv: https://docs.astral.sh/uv/)
#        zsh setup_tts.sh --asr-only   speech check only: English/other narration with `say` or your own recordings
set -euo pipefail
V=~/.cache/family-migration-story/venv
mode=full; [[ ${1:-} == --asr-only ]] && mode=asr
mods="yazgi_tts, faster_whisper"; [[ $mode == asr ]] && mods="faster_whisper"
if [[ -x $V/bin/python ]] && $V/bin/python -c "import $mods" 2>/dev/null; then
  echo "already set up: $V"; exit 0
fi
command -v uv >/dev/null || { echo "uv is required (brew install uv)"; exit 1; }
mkdir -p ~/.cache/family-migration-story
[[ -x $V/bin/python ]] || uv venv --python 3.12 $V
pkgs=(soundfile faster-whisper numpy)
[[ $mode == full ]] && pkgs=("yazgi-tts[hub] @ https://huggingface.co/erkamk/yazgi-tts-1/resolve/main/dist/yazgi_tts-0.1.0-py3-none-any.whl" $pkgs)
uv pip install --python $V/bin/python $pkgs
$V/bin/python -c "import $mods; print('ok')"
echo "venv ready: $V   (the first synthesis or speech check downloads its model)"
