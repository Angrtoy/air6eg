-- Cold-start each source in a separate environment. Real files, modem,
-- mixers, processes and sockets are never passed to either entry point.
local compiled = arg[1] == "--compiled"
local root = (arg[0]:match("^(.*/)") or "./") .. "../webui/"
root = root .. (compiled and "cgi-bin/" or "src_backend/")
local function run(name, has_hw)
	local reads, writes, imports, output = 0, 0, 0, ""
	local fs = {stat=function() return has_hw end}
	local n = {fs=fs, getpid=function() return 73 end}
	local function fake_require(module)
		if module=="nixio" then return n end
		if module=="luci.jsonc" then return {} end
		assert(module=="nixio.fs", module)
		imports=imports+1
		function fs.readfile(path)
			reads=reads+1
			if name=="air6-voice-stream" and reads==1 then
				assert(path=="/etc/air6-ota/.adm_pwd")
				return string.rep("b",64)
			end
			return nil
		end
		function fs.writefile(path)
			assert(name=="air6-voice-uld" and path=="/var/run/air6_voice_uld.pid")
			writes=writes+1; error("reached-pid-write",0)
		end
		return fs
	end
	local env = {
		require=fake_require, io={stdout={write=function(_,s) output=output..s end}},
		os={exit=function(code) error("exit-"..code,0) end, getenv=function()return nil end,
			execute=function()
				assert(not has_hw, "unexpected command")
				return 1
			end},
		pcall=pcall, tostring=tostring, tonumber=tonumber, type=type, string=string,
	}
	local path=root..name..(compiled and "" or ".lua")
	local chunk
	if setfenv then chunk=setfenv(assert(loadfile(path)),env)
	else chunk=assert(loadfile(path,compiled and "b" or "t",env)) end
	local ok, reason=pcall(chunk)
	assert(not ok and imports==1,tostring(reason))
	if not has_hw then
		assert(reason=="exit-1" and reads==0 and writes==0)
		if name=="air6-voice-stream" then assert(output:match("^Status: 403")) end
	elseif name=="air6-voice-stream" then
		assert(reason=="exit-0" and output:match("^Status: 401") and reads==2 and writes==0,tostring(reason))
	else
		assert(reason=="reached-pid-write" and reads==1 and writes==1,tostring(reason))
	end
end
for _, name in ipairs({"air6-voice-stream","air6-voice-uld"}) do
	run(name, true)
	run(name, false)
end
print("PASS: voice CGI and uplink load nixio.fs in isolation and retain their startup guards")
