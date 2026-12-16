#!/bin/bash
cd -- "$(dirname -- "$0")" || exit 1
case "$(/usr/bin/uname -m)" in
 arm64) launcher="./runtime/darwin-arm64/huayou-server" ;;
 x86_64) launcher="./runtime/darwin-amd64/huayou-server" ;;
 *) printf '此处理器不在离线包支持范围内。\n'; read -r; exit 1 ;;
esac
if [ ! -x "$launcher" ]; then /bin/chmod u+x "$launcher" || exit 1; fi
exec "$launcher" --root "$PWD"
