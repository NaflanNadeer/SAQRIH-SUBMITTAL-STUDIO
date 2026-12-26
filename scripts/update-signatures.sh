#!/bin/sh
set -eu
# Only the updater has network access. No document or application mount.
docker run --rm --user 100:101 --cap-drop ALL --security-opt no-new-privileges \
  --mount type=volume,source=saq-m4-signatures,target=/var/lib/clamav \
  --entrypoint freshclam clamav/clamav:stable --stdout
