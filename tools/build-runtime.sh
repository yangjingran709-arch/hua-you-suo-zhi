#!/bin/sh
# 仅供后续开发者重建服务器。老师运行作品不需要 Go。
set -eu
cd "$(dirname "$0")/.."
for target in windows/amd64 windows/arm64 darwin/amd64 darwin/arm64 linux/amd64; do
 platform=${target%/*}; arch=${target#*/}; output="runtime/$platform-$arch/huayou-server"
 [ "$platform" != windows ] || output="$output.exe"
 mkdir -p "runtime/$platform-$arch"
 CGO_ENABLED=0 GOOS="$platform" GOARCH="$arch" go build -trimpath -ldflags='-s -w' -o "$output" tools/launcher.go
done
