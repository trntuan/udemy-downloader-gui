#!/bin/zsh
set -eu
umask 077
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export UDELER_DIRECT=1 GDRIVE_REMOTE="${GDRIVE_REMOTE:-udemypro}"
unset UDELER_DRIVE_STAGE
cd "${0:A:h}"
rclone lsd "$GDRIVE_REMOTE:Udemy/Courses" --max-depth 1 --log-level ERROR >/dev/null
exec node_modules/.bin/electron .
