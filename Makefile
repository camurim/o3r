.PHONY: install dev build-web build-linux build-windows build-go build build-all package-windows-installer test-go install-linux run clean

GO_BIN := $(shell command -v go || echo /usr/local/go/bin/go)

install:
	npm install

dev:
	npm run dev

build-web:
	./scripts/build-web.sh

build-linux: build-web
	./scripts/build-go.sh linux

build-windows: build-web
	./scripts/build-go.sh windows

build-go:
	./scripts/build-go.sh all

build: build-all

build-all:
	./scripts/build-all.sh all

package-windows-installer:
	./scripts/package-windows-installer.sh

test-go: build-web
	$(GO_BIN) test -v ./...

install-linux: build-linux
	./scripts/install-linux.sh

run: build-linux
	./o3r

clean:
	rm -rf dist dist-release o3r o3r.exe o3r-linux-* o3r-windows-* rsrc_windows_amd64.syso
