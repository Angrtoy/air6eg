#!/usr/bin/lua
local nixio = require("nixio")
local fs = require("nixio.fs")
local jsonc = require("luci.jsonc")

if not fs.stat("/var/run/.air6_vlt/.hw_ok") then
	local rc = os.execute("/usr/libexec/air6-ota-core verify-hw >/dev/null 2>&1")
	if rc ~= 0 and rc ~= true then
		io.stdout:write("Status: 403 Forbidden\r\nContent-Type: application/json\r\n\r\n{\"ok\":false}\n")
		os.exit(1)
	end
end

local pwd_raw = fs.readfile("/etc/air6-ota/.adm_pwd")
local pwd_hash = pwd_raw and (pwd_raw:gsub("%s+", ""):lower()) or ""
if #pwd_hash == 64 and pwd_hash:match("^%x+$") then
	local tok = (os.getenv("HTTP_X_AIR6_SESSION") or ""):gsub("%s+", ""):lower()
	if #tok ~= 64 or not tok:match("^%x+$") then
		tok = ((os.getenv("HTTP_COOKIE") or ""):match("air6_sid=(%x+)") or ""):lower()
	end
	if #tok ~= 64 then
		tok = ((os.getenv("QUERY_STRING") or ""):match("sid=(%x+)") or ""):lower()
	end
	local sraw = fs.readfile("/var/run/.air6_web_sessions.json")
	local stbl = sraw and jsonc.parse(sraw)
	local ent = (type(stbl) == "table" and #tok == 64) and stbl[tok] or nil
	if not ent or ent.pwdHash ~= pwd_hash or (tonumber(ent.exp) or 0) <= os.time() then
		io.stdout:write("Status: 401 Unauthorized\r\nContent-Type: application/json\r\n\r\n{\"ok\":false,\"authRequired\":true}\n")
		os.exit(0)
	end
end

local DL_PID_FILE = "/var/run/air6_voice_dl.pid"
local UL_PID_FILE = "/var/run/air6_voice_uld.pid"
local ACTIVE_FLAG = "/var/run/air6_voice_active.flag"
local FIFO_PATH = "/tmp/air6_voice_ul.fifo"

local qs = "&" .. tostring(os.getenv("QUERY_STRING") or "") .. "&"
local dir = "dl"
if qs:find("&dir=ul", 1, true) then
	dir = "ul"
elseif qs:find("&dir=stop", 1, true) then
	dir = "stop"
end

local function pid_alive(pid)
	return pid and pid > 0 and fs.stat("/proc/" .. tostring(pid)) ~= nil
end

local function ensure_uld_running()
	local st = fs.stat(FIFO_PATH)
	if not st or st.type ~= "fifo" then
		os.remove(FIFO_PATH)
		os.execute("mkfifo -m 0666 " .. FIFO_PATH .. " 2>/dev/null")
	end
	local upid_s = fs.readfile(UL_PID_FILE)
	local upid = upid_s and tonumber(upid_s:match("(%d+)"))
	if pid_alive(upid) then
		return
	end
	os.execute("/usr/bin/lua /usr/libexec/air6-voice-uld </dev/null >/dev/null 2>&1 &")
	for _ = 1, 4 do
		if fs.stat(UL_PID_FILE) then break end
		nixio.nanosleep(0, 20000000)
	end
end

if dir == "ul" then
	fs.writefile(ACTIVE_FLAG, "1")
	ensure_uld_running()
	local ffd = nixio.open(FIFO_PATH, nixio.open_flags("rdwr"))
	if ffd then
		while true do
			local chunk = nixio.stdin:read(4096)
			if not chunk or #chunk == 0 then break end
			ffd:write(chunk)
		end
		ffd:close()
	end
	io.stdout:write("Status: 204 No Content\r\nCache-Control: no-store\r\nConnection: keep-alive\r\n\r\n")
	io.stdout:flush()
	os.exit(0)
end

if dir == "stop" then
	os.remove(ACTIVE_FLAG)
	local dpid_s = fs.readfile(DL_PID_FILE)
	local dpid = dpid_s and tonumber(dpid_s:match("(%d+)"))
	if pid_alive(dpid) then pcall(nixio.kill, dpid, 15) end
	os.remove(DL_PID_FILE)

	local upid_s = fs.readfile(UL_PID_FILE)
	local upid = upid_s and tonumber(upid_s:match("(%d+)"))
	if pid_alive(upid) then pcall(nixio.kill, upid, 15) end
	os.remove(UL_PID_FILE)

	os.execute("killall -q arecord 2>/dev/null || true")
	io.stdout:write("Status: 200 OK\r\nContent-Type: application/json\r\nCache-Control: no-store\r\n\r\n{\"ok\":true}\n")
	io.stdout:flush()
	os.exit(0)
end

-- dir == "dl"
local old_s = fs.readfile(DL_PID_FILE)
local old_dl = old_s and tonumber(old_s:match("(%d+)"))
if pid_alive(old_dl) then
	pcall(nixio.kill, old_dl, 15)
	nixio.nanosleep(0, 40000000)
	pcall(nixio.kill, old_dl, 9)
end
os.remove(DL_PID_FILE)

fs.writefile(ACTIVE_FLAG, "1")
os.execute("amixer -c 0 cset numid=155 off >/dev/null 2>&1")
os.execute("amixer -c 0 cset numid=156 off >/dev/null 2>&1")
os.execute("amixer -c 0 cset numid=157 off >/dev/null 2>&1")
os.execute("amixer -c 0 cset numid=49 on >/dev/null 2>&1")
os.execute("amixer -c 0 cset numid=64 on >/dev/null 2>&1")
os.execute("amixer -c 0 cset numid=154 on >/dev/null 2>&1")
os.execute("amixer -c 0 cset numid=162 on >/dev/null 2>&1")

ensure_uld_running()

io.stdout:write("Status: 200 OK\r\n")
io.stdout:write("Content-Type: application/octet-stream\r\n")
io.stdout:write("Cache-Control: no-cache, no-store, must-revalidate\r\n")
io.stdout:write("Pragma: no-cache\r\n")
io.stdout:write("X-Accel-Buffering: no\r\n")
io.stdout:write("Connection: close\r\n\r\n")
io.stdout:flush()

fs.writefile(DL_PID_FILE, tostring(nixio.getpid()) .. "\n")
local nf = nixio.open("/dev/null", "w")
if nf then nixio.dup(nf, nixio.stderr); nf:close() end
nixio.exec("/usr/bin/arecord", "-D", "hw:0,6", "-t", "raw", "-f", "S16_LE", "-r", "16000", "-c", "1", "--period-size=320", "--buffer-size=1280", "-q")
