#!/usr/bin/lua
local nixio = require("nixio")
local fs = nixio.fs
local sys = require("luci.sys")
local jsonc = require("luci.jsonc")

local method = os.getenv("REQUEST_METHOD") or ""
local req_origin = os.getenv("HTTP_ORIGIN")
local cors_origin = (req_origin and req_origin ~= "") and req_origin or "*"

if method == "OPTIONS" then
	io.stdout:write("Status: 204 No Content\r\nAccess-Control-Allow-Origin: " .. cors_origin .. "\r\n")
	if req_origin and req_origin ~= "" then
		io.stdout:write("Access-Control-Allow-Credentials: true\r\nVary: Origin\r\n")
	end
	io.stdout:write("Access-Control-Allow-Methods: POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, X-Filename, X-Air6-Session\r\n\r\n")
	io.stdout:flush()
	os.exit(0)
end

local function send_err(msg, code)
	local st_line = (code == 401) and "401 Unauthorized" or "400 Bad Request"
	io.stdout:write("Status: " .. st_line .. "\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\nAccess-Control-Allow-Origin: " .. cors_origin .. "\r\n")
	if req_origin and req_origin ~= "" then
		io.stdout:write("Access-Control-Allow-Credentials: true\r\nVary: Origin\r\n")
	end
	io.stdout:write("\r\n")
	local auth_flag = (code == 401) and ',"authRequired":true' or ""
	io.stdout:write('{"ok":false' .. auth_flag .. ',"error":"' .. tostring(msg):gsub('"', '\\"') .. '"}\n')
	io.stdout:flush()
	os.exit(0)
end

local pwd_raw = fs.readfile("/etc/air6-ota/.adm_pwd")
local pwd_hash = pwd_raw and (pwd_raw:gsub("%s+", ""):lower()) or ""
if #pwd_hash == 64 and pwd_hash:match("^%x+$") then
	local tok = (os.getenv("HTTP_X_AIR6_SESSION") or ""):gsub("%s+", ""):lower()
	if #tok ~= 64 or not tok:match("^%x+$") then
		tok = ((os.getenv("HTTP_COOKIE") or ""):match("air6_sid=(%x+)") or ""):lower()
	end
	local sraw = fs.readfile("/var/run/.air6_web_sessions.json")
	local stbl = sraw and jsonc.parse(sraw)
	local ent = (type(stbl) == "table" and #tok == 64) and stbl[tok] or nil
	if not ent or ent.pwdHash ~= pwd_hash or (tonumber(ent.exp) or 0) <= os.time() then
		send_err("请先输入管理员密码登录控制台", 401)
	end
end

if not fs.stat("/var/run/.air6_vlt/.hw_ok") then
	local rc = os.execute("/usr/libexec/air6-ota-core verify-hw >/dev/null 2>&1")
	if rc ~= 0 and rc ~= true then
		send_err("系统环境校验未通过")
	end
end

if method ~= "POST" then
	send_err("仅支持 POST 上传固件升级包")
end

local len = tonumber((os.getenv("CONTENT_LENGTH") or "0"):match("(%d+)")) or 0
if len < 128 then
	send_err("上传的升级包为空或体积异常")
end
if len > 52428800 then
	send_err("升级包超过 50MB 安全上限")
end

local tmp_pkg = "/tmp/air6_ota_up_" .. tostring(nixio.getpid()) .. ".air6"
local out_fd = nixio.open(tmp_pkg, "w", 600)
if not out_fd then
	send_err("创建升级缓存文件失败")
end

local rem = len
while rem > 0 do
	local chunk = nixio.stdin:read(math.min(65536, rem))
	if not chunk or #chunk == 0 then break end
	out_fd:write(chunk)
	rem = rem - #chunk
end
out_fd:close()

if rem ~= 0 then
	os.remove(tmp_pkg)
	send_err("上传中断：接收字节数不完整")
end

local out = sys.exec("/usr/libexec/air6-ota-core install-file '" .. tmp_pkg .. "' 2>/dev/null") or ""
os.remove(tmp_pkg)

if out == "" then
	send_err("固件升级服务未返回有效响应")
end

io.stdout:write("Status: 200 OK\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\n\r\n")
io.stdout:write(out)
if not out:match("\n$") then io.stdout:write("\n") end
io.stdout:flush()
