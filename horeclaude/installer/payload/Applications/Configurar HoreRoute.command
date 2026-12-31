#!/bin/sh
set -eu
base='/Library/Application Support/HoreRoute'
exec "$base/hore-route-python" "$base/setup.py" --configure
