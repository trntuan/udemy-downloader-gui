#!/bin/zsh
set -eu
umask 077
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
cd "${0:A:h}"
export UDELER_DRIVE_STAGE="${UDELER_DRIVE_STAGE:-$HOME/Library/Application Support/Udeler/drive-stage}"
export GDRIVE_REMOTE="${GDRIVE_REMOTE:-udemypro}"
rclone lsd "$GDRIVE_REMOTE:Udemy/Courses" --max-depth 1 --log-level ERROR >/dev/null
mkdir -p "$UDELER_DRIVE_STAGE"
exec node_modules/.bin/electron .
