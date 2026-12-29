#!/bin/bash
# Quiet Blender: ./run.sh SCRIPT args...   (stops after 110 s so nothing can hang; LIMIT=300 for more)
cd "$(dirname "$0")"; export PYTHONUNBUFFERED=1; perl -e 'alarm shift; exec @ARGV' "${LIMIT:-110}" blender -b --python "$1" -- "${@:2}" 2>&1 | grep --line-buffered -vE "^Fra|Saved|^$|Time:|^Blender|Baking|^Info"
