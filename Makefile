.PHONY: install dev dev-release optimize-assets build-web build-web-debug build-web-release build-linux build-windows build-go build build-all build-debug build-release package package-linux package-windows package-windows-installer package-macos release test-go install-linux uninstall-linux android-sync android-apk-debug android-apk-release android-apk android-install android-install-only android-install-release android-uninstall android-clean run clean

GO_BIN := $(shell command -v go || echo /usr/local/go/bin/go)
MODE ?= release

install:
	npm install

dev:
	npm run dev

dev-release:
	npm run dev:release

optimize-assets:
	./scripts/optimize-assets.sh

build-web:
	O3R_BUILD_MODE=$(MODE) ./scripts/build-web.sh $(MODE)

build-web-debug:
	O3R_BUILD_MODE=debug ./scripts/build-web.sh debug

build-web-release:
	O3R_BUILD_MODE=release ./scripts/build-web.sh release

build-linux: build-web
	./scripts/build-go.sh linux

build-windows: build-web
	./scripts/build-go.sh windows

build-go:
	./scripts/build-go.sh all

build: build-all

build-all:
	O3R_BUILD_MODE=$(MODE) ./scripts/build-all.sh all --$(MODE)

build-debug:
	$(MAKE) build-all MODE=debug

build-release:
	$(MAKE) build-all MODE=release

package:
	./scripts/package-releases.sh all

package-linux:
	./scripts/package-releases.sh linux

package-windows:
	./scripts/package-releases.sh windows

package-windows-installer:
	./scripts/package-windows-installer.sh

package-macos:
	./scripts/package-releases.sh macos

release:
	@if [ -z "$(TAG)" ]; then \
		echo "Uso: make release TAG=v0.1.0 [MSG=\"mensagem de commit\"]"; \
		exit 1; \
	fi
	./scripts/release.sh "$(TAG)" $(if $(MSG),-m "$(MSG)",)

test-go: build-web
	$(GO_BIN) test -v ./...

install-linux: build-linux
	./scripts/install-linux.sh

uninstall-linux:
	./scripts/uninstall-linux.sh

android-sync:
	npm run android:sync

android-apk-debug:
	./scripts/build-android.sh --debug

android-apk-release:
	./scripts/build-android.sh --release

android-apk:
	./scripts/build-android.sh --all

android-install:
	./scripts/install-android.sh --debug

android-install-only:
	./scripts/install-android.sh --debug --skip-build

android-install-release:
	./scripts/install-android.sh --release

android-uninstall:
	./scripts/uninstall-android.sh

android-clean:
	cd android && ./gradlew clean

run: build-linux
	./o3r

clean:
	rm -rf dist dist-release dist-android o3r o3r.exe o3r-linux-* o3r-windows-* rsrc_windows_amd64.syso
