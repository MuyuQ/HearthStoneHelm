# HearthStoneHelm (炉石星舵) Build & Release Makefile
# Separates Local macOS (persistent Apple Development signing so TCC permissions survive rebuilds),
# Remote / CI macOS Release (dedicated release identity + optional CI keychain),
# and Windows packaging (NSIS + Portable).

APP_NAME := HearthStoneHelm
BUNDLE_ID := com.hearthstonehelm.desktop
INSTALL_DIR := /Applications/$(APP_NAME).app
DESKTOP_DIR := desktop
FRONTEND_DIR := frontend
RELEASE_MAC_DIR := $(DESKTOP_DIR)/release/mac-arm64
MAC_APP_BUNDLE := $(RELEASE_MAC_DIR)/$(APP_NAME).app
DIST_DIR := dist
DIST_MAC_DIR := $(DIST_DIR)/mac
DIST_WIN_DIR := $(DIST_DIR)/win
LSREGISTER := /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister

# --- Signing Configuration (mirrors voice-input-method-mac convention) ---
# Local builds auto-detect your machine's "Apple Development" certificate so macOS
# Accessibility & Screen Recording permissions stay valid across rebuilds.
DETECTED_DEVELOPMENT_CODE_SIGN_IDENTITY := $(shell security find-identity -v -p codesigning 2>/dev/null | awk -F\" '/Apple Development/ { print $$2; exit }')
DEVELOPMENT_CODE_SIGN_IDENTITY ?= $(if $(DETECTED_DEVELOPMENT_CODE_SIGN_IDENTITY),$(DETECTED_DEVELOPMENT_CODE_SIGN_IDENTITY),-)

# Remote / CI release builds require an explicit release signing identity
# (e.g. "Developer ID Application: ..." or "HearthStoneHelm Release Signing"),
# unless ALLOW_ADHOC_RELEASE=1 is passed explicitly.
RELEASE_CODE_SIGN_IDENTITY ?= HearthStoneHelm Release Signing
RELEASE_KEYCHAIN_PATH ?=
ALLOW_ADHOC_RELEASE ?= 0
CODE_SIGN_IDENTITY ?= $(DEVELOPMENT_CODE_SIGN_IDENTITY)

LOCAL_ENV_FILE ?= .env.local
ifneq ($(wildcard $(LOCAL_ENV_FILE)),)
include $(LOCAL_ENV_FILE)
endif

.PHONY: help test test-py web signing-info \
	build-mac-local install-mac run-mac dmg-mac-local reset-mac-tcc \
	require-release-signing-identity release-mac ci-mac \
	build-win-local release-win ci-win \
	clean

help:
	@echo "HearthStoneHelm (炉石星舵) Makefile Targets"
	@echo ""
	@echo "  开发与测试:"
	@echo "    make test               运行全部 Python 单测 + 前端 TypeScript 构建检查"
	@echo "    make web                构建前端并同步到 desktop/web-dist"
	@echo "    make signing-info       查看本机检测到的签名证书与已安装 App 签名信息"
	@echo ""
	@echo "  本地 macOS（固定 Apple Development 签名，重打包不掉辅助功能/录屏权限）:"
	@echo "    make build-mac-local    快速打包本地签名版 .app（跳过 DMG 压缩）"
	@echo "    make install-mac        本地签名打包 + ditto 安装到 /Applications/HearthStoneHelm.app"
	@echo "    make run-mac            install-mac 并启动炉石星舵"
	@echo "    make dmg-mac-local      本地签名打包 .dmg + .zip（含 sha256）"
	@echo "    make reset-mac-tcc      重置本机 HearthStoneHelm 的辅助功能/录屏权限（测新手引导用）"
	@echo ""
	@echo "  远端 / CI 流水线 macOS（与本地签名隔离）:"
	@echo "    make release-mac        使用 RELEASE_CODE_SIGN_IDENTITY 打包发布版 macOS DMG/ZIP + sha256"
	@echo "    make ci-mac             CI 流水线入口：先跑测试再打包发布版 macOS（支持 RELEASE_KEYCHAIN_PATH）"
	@echo ""
	@echo "  Windows 端（本地或 CI Windows Runner）:"
	@echo "    make build-win-local    打包 Windows NSIS 安装包 + Portable 便携版"
	@echo "    make release-win        打包 Windows 发布产物并汇总到 dist/win/（含 sha256）"
	@echo "    make ci-win             CI 流水线入口：校验前端并打包 Windows 发布产物"
	@echo ""
	@echo "  清理:"
	@echo "    make clean              清理 frontend/dist、desktop/web-dist、desktop/release、dist"

# ----------------------------------------------------------------------
# Testing & Web Build
# ----------------------------------------------------------------------
test-py:
	@echo "🧪 Running Python unit tests..."
	uv run pytest -q

web:
	@echo "🎨 Building React WebUI & syncing to $(DESKTOP_DIR)/web-dist..."
	pnpm --dir $(DESKTOP_DIR) run build:web

test: test-py web
	@echo "✅ All checks passed."

signing-info:
	@echo "Detected local Apple Development identity : $(DEVELOPMENT_CODE_SIGN_IDENTITY)"
	@echo "Active CODE_SIGN_IDENTITY                 : $(CODE_SIGN_IDENTITY)"
	@echo "Configured RELEASE_CODE_SIGN_IDENTITY     : $(RELEASE_CODE_SIGN_IDENTITY)"
	@echo "Configured RELEASE_KEYCHAIN_PATH          : $(if $(RELEASE_KEYCHAIN_PATH),$(RELEASE_KEYCHAIN_PATH),(default login keychain))"
	@echo ""
	@if [ -d "$(INSTALL_DIR)" ]; then \
		echo "Installed app signature ($(INSTALL_DIR)):"; \
		codesign -dv --verbose=2 "$(INSTALL_DIR)" 2>&1 | grep -E "Authority=|Identifier=|TeamIdentifier=|Signature=|CDHash=|Designated" || true; \
		codesign -d -r- "$(INSTALL_DIR)" 2>&1 || true; \
	else \
		echo "Installed app not found at $(INSTALL_DIR)"; \
	fi

# ----------------------------------------------------------------------
# Local macOS Packaging (Persistent Apple Development Cert)
# ----------------------------------------------------------------------
build-mac-local:
	@echo "🔏 [Local macOS] Signing with: $(DEVELOPMENT_CODE_SIGN_IDENTITY)"
	@CODE_SIGN_IDENTITY="$(DEVELOPMENT_CODE_SIGN_IDENTITY)" \
		pnpm --dir $(DESKTOP_DIR) run pack:mac
	@codesign --verify --deep --strict "$(MAC_APP_BUNDLE)"
	@echo "✅ Local macOS app ready: $(MAC_APP_BUNDLE)"

install-mac: build-mac-local
	@echo "📥 Installing $(APP_NAME).app to $(INSTALL_DIR)..."
	@osascript -e 'quit app "$(APP_NAME)"' 2>/dev/null || true
	@pkill -x "$(APP_NAME)" 2>/dev/null || true
	@sleep 0.5
	@rm -rf "$(INSTALL_DIR)"
	@ditto "$(MAC_APP_BUNDLE)" "$(INSTALL_DIR)"
	@codesign --verify --deep --strict "$(INSTALL_DIR)"
	@"$(LSREGISTER)" -f "$(INSTALL_DIR)" >/dev/null 2>&1 || true
	@echo "✅ Installed & verified: $(INSTALL_DIR)"

run-mac: install-mac
	@echo "🚀 Launching $(INSTALL_DIR)..."
	@open -a "$(INSTALL_DIR)"

dmg-mac-local:
	@echo "💿 [Local macOS DMG] Signing with: $(DEVELOPMENT_CODE_SIGN_IDENTITY)"
	@CODE_SIGN_IDENTITY="$(DEVELOPMENT_CODE_SIGN_IDENTITY)" \
		pnpm --dir $(DESKTOP_DIR) run dist:mac
	@mkdir -p "$(DIST_MAC_DIR)"
	@cp -f "$(DESKTOP_DIR)"/release/$(APP_NAME)-*-arm64.dmg "$(DIST_MAC_DIR)/"
	@cp -f "$(DESKTOP_DIR)"/release/$(APP_NAME)-*-arm64-mac.zip "$(DIST_MAC_DIR)/"
	@cd "$(DIST_MAC_DIR)" && shasum -a 256 $(APP_NAME)-*-arm64.dmg $(APP_NAME)-*-arm64-mac.zip > SHA256SUMS.txt
	@echo "✅ Local macOS DMG/ZIP ready in $(DIST_MAC_DIR)/"

reset-mac-tcc:
	@echo "🧹 Resetting macOS TCC permissions for $(BUNDLE_ID)..."
	@tccutil reset Accessibility "$(BUNDLE_ID)" || true
	@tccutil reset ScreenCapture "$(BUNDLE_ID)" || true
	@tccutil reset AppleEvents "$(BUNDLE_ID)" || true
	@echo "✅ TCC permissions reset."

# ----------------------------------------------------------------------
# Remote / CI macOS Release Packaging (Isolated Release Identity)
# ----------------------------------------------------------------------
require-release-signing-identity:
	@if [ "$(ALLOW_ADHOC_RELEASE)" = "1" ]; then \
		echo "⚠️  ALLOW_ADHOC_RELEASE=1 enabled: allowing ad-hoc signing for CI preview build."; \
	else \
		test -n "$(RELEASE_CODE_SIGN_IDENTITY)" || (echo "❌ RELEASE_CODE_SIGN_IDENTITY is required for release packaging" && exit 2); \
		test "$(RELEASE_CODE_SIGN_IDENTITY)" != "-" || (echo "❌ Ad-hoc signing (-) is forbidden for release packaging (set ALLOW_ADHOC_RELEASE=1 to override)" && exit 2); \
		if [ -n "$(RELEASE_KEYCHAIN_PATH)" ]; then \
			test -f "$(RELEASE_KEYCHAIN_PATH)" || (echo "❌ Release keychain not found: $(RELEASE_KEYCHAIN_PATH)" && exit 2); \
			security find-identity -v -p codesigning "$(RELEASE_KEYCHAIN_PATH)" 2>/dev/null | grep -F -- "$(RELEASE_CODE_SIGN_IDENTITY)" >/dev/null || (echo "❌ Release identity not found in $(RELEASE_KEYCHAIN_PATH): $(RELEASE_CODE_SIGN_IDENTITY)" && exit 2); \
		else \
			security find-identity -v -p codesigning 2>/dev/null | grep -F -- "$(RELEASE_CODE_SIGN_IDENTITY)" >/dev/null || (echo "❌ Release identity not found in keychain: $(RELEASE_CODE_SIGN_IDENTITY)" && exit 2); \
		fi; \
	fi

release-mac: require-release-signing-identity
	@echo "📦 [Release macOS] Building DMG + ZIP with identity: $(if $(filter 1,$(ALLOW_ADHOC_RELEASE)),-,$(RELEASE_CODE_SIGN_IDENTITY))"
	@CODE_SIGN_IDENTITY="$(if $(filter 1,$(ALLOW_ADHOC_RELEASE)),-,$(RELEASE_CODE_SIGN_IDENTITY))" \
		RELEASE_KEYCHAIN_PATH="$(RELEASE_KEYCHAIN_PATH)" \
		pnpm --dir $(DESKTOP_DIR) run dist:mac
	@codesign --verify --deep --strict "$(MAC_APP_BUNDLE)"
	@mkdir -p "$(DIST_MAC_DIR)"
	@cp -f "$(DESKTOP_DIR)"/release/$(APP_NAME)-*-arm64.dmg "$(DIST_MAC_DIR)/"
	@cp -f "$(DESKTOP_DIR)"/release/$(APP_NAME)-*-arm64-mac.zip "$(DIST_MAC_DIR)/"
	@cd "$(DIST_MAC_DIR)" && shasum -a 256 $(APP_NAME)-*-arm64.dmg $(APP_NAME)-*-arm64-mac.zip > SHA256SUMS.txt
	@echo "✅ Release macOS artifacts ready in $(DIST_MAC_DIR)/"

ci-mac: test-py release-mac
	@echo "✅ CI macOS pipeline complete."

# ----------------------------------------------------------------------
# Windows Packaging (NSIS Installer + Portable EXE)
# ----------------------------------------------------------------------
build-win-local:
	@echo "🪟 [Windows] Building NSIS installer & Portable EXE..."
	pnpm --dir $(DESKTOP_DIR) run dist:win
	@echo "✅ Windows artifacts built in $(DESKTOP_DIR)/release/"

release-win: build-win-local
	@mkdir -p "$(DIST_WIN_DIR)"
	@cp -f "$(DESKTOP_DIR)"/release/$(APP_NAME)-*-x64*.exe "$(DIST_WIN_DIR)/"
	@cd "$(DIST_WIN_DIR)" && shasum -a 256 *.exe > SHA256SUMS.txt
	@echo "✅ Release Windows artifacts ready in $(DIST_WIN_DIR)/"

ci-win: web release-win
	@echo "✅ CI Windows pipeline complete."

# ----------------------------------------------------------------------
# Cleanup
# ----------------------------------------------------------------------
clean:
	@echo "🧹 Cleaning build outputs..."
	rm -rf "$(FRONTEND_DIR)/dist" "$(DESKTOP_DIR)/web-dist" "$(DESKTOP_DIR)/release" "$(DIST_DIR)"
	@echo "✅ Clean complete."
