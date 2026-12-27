# Build a file tree for an OpenWrt image, or run the command directly with Lua.
LUA ?= lua
DESTDIR ?=
.PHONY: check install
check:
	$(LUA) test.lua
install:
	install -d "$(DESTDIR)/usr/sbin"
	install -m 0755 air6-native-ipv6 "$(DESTDIR)/usr/sbin/air6-native-ipv6"
