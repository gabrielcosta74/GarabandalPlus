#!/bin/zsh
# Fotografa emails já gerados por email-contact-sheet.ts, no Chromium do Playwright.
# Uso: zsh scripts/email-shots.sh <pasta-html> <pasta-png> <largura 700|390> <id> [<id>...]
C=$(ls ~/Library/Caches/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell | tail -1)
src=${1:A}; mkdir -p $2; out=${2:A}; w=$3; shift 3
printf '%s\n' $@ | xargs -P 4 -I{} $C --headless --allow-file-access-from-files --hide-scrollbars --timeout=8000 --user-data-dir=${TMPDIR:-/tmp}/email-shots-{} --window-size=$w,2600 --screenshot=$out/{}-$w.png file://$src/{}.html >/dev/null 2>&1
