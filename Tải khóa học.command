#!/bin/zsh
set -eu
# Always open the course picker, even from a shell configured for batch mode.
unset UDELER_COURSE_TITLE UDELER_COURSE_FOLDER UDELER_ORGANIZATION
if [[ -x "$HOME/.local/bin/udemy" && -f "$HOME/Library/LaunchAgents/local.udeler.queue.plist" ]]; then
  exec "$HOME/.local/bin/udemy" ui
fi
exec "${0:A:h}/Udeler Drive.command"
