#!/bin/sh
set -eu
cd "$(dirname "$0")/../validation"
build=$(mktemp -d)
cp Dockerfile assemble.py extract.py check.py requirements.txt "$build/"
python3 -m pip download --no-cache-dir --only-binary=:all: --python-version 3.13 --require-hashes -r requirements.txt -d "$build/wheels"
for lang in eng ara; do
 gzip -dc "../node_modules/@tesseract.js-data/$lang/4.0.0/$lang.traineddata.gz" > "$build/$lang.traineddata"
done
docker build --network=none -t saq-validator:m4 "$build"
