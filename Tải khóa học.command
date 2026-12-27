#!/bin/zsh
set -eu
# Always open the course picker, even from a shell configured for batch mode.
unset UDELER_COURSE_TITLE UDELER_COURSE_FOLDER UDELER_ORGANIZATION
exec "${0:A:h}/Udeler Drive.command"
