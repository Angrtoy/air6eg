#!/usr/bin/lua
local nixio = require("nixio")
local fs = require("nixio.fs")

if not fs.stat("/var/run/.air6_vlt/.hw_ok") then
	local rc = os.execute("/usr/libexec/air6-ota-core verify-hw >/dev/null 2>&1")
	if rc ~= 0 and rc ~= true then
		os.exit(1)
	end
end

local FIFO_PATH = "/tmp/air6_voice_ul.fifo"
local PID_PATH = "/var/run/air6_voice_uld.pid"
local ACTIVE_FLAG = "/var/run/air6_voice_active.flag"

local FRAME_BYTES = 640
local MAX_BUF_BYTES = 4480
local SILENCE_FRAME = string.rep("\0", FRAME_BYTES)

local old_pid_s = fs.readfile(PID_PATH)
local old_pid = old_pid_s and tonumber(old_pid_s:match("(%d+)"))
if old_pid and old_pid ~= nixio.getpid() then
	pcall(nixio.kill, old_pid, 15)
	nixio.nanosleep(0, 40000000)
	pcall(nixio.kill, old_pid, 9)
end
fs.writefile(PID_PATH, tostring(nixio.getpid()) .. "\n")

local st = fs.stat(FIFO_PATH)
if not st or st.type ~= "fifo" then
	os.remove(FIFO_PATH)
	os.execute("mkfifo -m 0666 " .. FIFO_PATH .. " >/dev/null 2>&1")
end

local fifo_fd = nixio.open(FIFO_PATH, nixio.open_flags("rdwr", "nonblock"))
if not fifo_fd then
	os.remove(PID_PATH)
	os.exit(1)
end

os.execute("amixer -c 0 cset numid=155 off >/dev/null 2>&1")
os.execute("amixer -c 0 cset numid=156 off >/dev/null 2>&1")
os.execute("amixer -c 0 cset numid=157 off >/dev/null 2>&1")
os.execute("amixer -c 0 cset numid=154 on >/dev/null 2>&1")
os.execute("amixer -c 0 cset numid=162 on >/dev/null 2>&1")

local aplay = io.popen("aplay -D hw:0,2 -t raw -f S16_LE -r 16000 -c 1 --period-size=320 --buffer-size=1280 -q 2>/dev/null", "w")
if not aplay then
	fifo_fd:close()
	os.remove(PID_PATH)
	os.exit(1)
end

local ring = ""
local idle_ticks = 0

while true do
	idle_ticks = idle_ticks + 1
	if idle_ticks >= 50 then
		idle_ticks = 0
		if not fs.stat(ACTIVE_FLAG) then
			break
		end
	end

	while true do
		local chunk = fifo_fd:read(2560)
		if chunk and #chunk > 0 then
			ring = ring .. chunk
			if #ring > MAX_BUF_BYTES then
				local keep = MAX_BUF_BYTES
				local cut = #ring - keep
				if cut % 2 == 1 then cut = cut + 1 end
				ring = ring:sub(cut + 1)
			end
		else
			break
		end
	end

	local frame
	if #ring >= FRAME_BYTES then
		frame = ring:sub(1, FRAME_BYTES)
		ring = ring:sub(FRAME_BYTES + 1)
	else
		frame = SILENCE_FRAME
	end

	local ok = pcall(function()
		aplay:write(frame)
		aplay:flush()
	end)
	if not ok then
		break
	end

	nixio.nanosleep(0, 18500000)
end

pcall(function() aplay:close() end)
pcall(function() fifo_fd:close() end)
local cur_pid_s = fs.readfile(PID_PATH)
if cur_pid_s and tonumber(cur_pid_s:match("(%d+)")) == nixio.getpid() then
	os.remove(PID_PATH)
end
