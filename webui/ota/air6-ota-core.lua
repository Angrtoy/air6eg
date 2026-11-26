#!/usr/bin/lua
-- ============================================================================
-- AirOS Pro Secure OTA Engine (Source maintained ONLY in private master repo)
-- Deployed to router as stripped binary Lua 5.1 bytecode: /usr/libexec/air6-ota-core
--
-- Security Architecture:
--   1. Zero Gitee URL or KDF constants exposed in frontend JS, CGI, or `strings`.
--   2. ECDSA P-256 (prime256v1) detached digital signature verified on BOTH
--      `version.json` manifest AND `.air6` binary envelope BEFORE decryption.
--   3. 256-bit decryption key derived dynamically at runtime from immutable
--      Golden eMMC partitions (qraw Set 8 + md1dsp V109.P23 + lk bootloader).
--   4. Atomic zero-drop hot-swap preserving all user Wi-Fi, APN, SMS & proxy configs.
-- ============================================================================

local nixio = require("nixio")
local fs = nixio.fs
local bit = nixio.bit
local jsonc = require("luci.jsonc")
local sys = require("luci.sys")

local VERSION_FILE = "/etc/air6-version.json"
local OTA_DIR = "/etc/air6-ota"
local PUBKEY_FILE = OTA_DIR .. "/ota_verify_public.pem"
local SLOT_ENC_FILE = OTA_DIR .. "/slot_guard.enc"
local SLOT_PUB_FILE = OTA_DIR .. "/slot_guard_pub.pem"
local SLOT_STATE_FILE = OTA_DIR .. "/.sg_state"
local VAULT_ENC_FILE = OTA_DIR .. "/runtime_vault.enc"
local VAULT_RAM_DIR = "/var/run/.air6_vlt"
local HW_SEAL_FLAG = VAULT_RAM_DIR .. "/.hw_ok"
local OWNER_RAM_FLAG = "/var/run/.air6_owner_ok"
local OWNER_CERT_FILE = "/data/.air6_owner_exempt"
local ENG_PID_FILE = "/var/run/dropbear_eng.pid"
local ENG_LOCK_FILE = "/var/run/dropbear_eng.unlocked"
local CONFIG_FILE = OTA_DIR .. "/config.json"
local LAST_UPGRADE_FILE = OTA_DIR .. "/last_upgrade.json"
local STATE_CACHE_FILE = "/tmp/air6_ota_state.json"
local LOCK_DIR = "/var/run/air6_ota.lock"

local S_DEFAULT_FEED = { 50, 21, 28, 31, 5, 71, 171, 164, 245, 240, 212, 194, 203, 155, 223, 172, 167, 254, 181, 190, 133, 148, 129, 148, 45, 104, 121, 101, 40, 8, 67, 71, 91, 110, 58, 46, 33, 114, 9, 10, 27, 23, 175, 241, 235, 231, 239, 202, 197, 223, 150, 213, 181, 162, 186 }
local S_P42 = { 117, 5, 13, 25, 89, 16, 233, 232, 240, 245, 203, 151, 222, 129, 142 }
local S_P16 = { 117, 5, 13, 25, 89, 16, 233, 232, 240, 245, 203, 151, 222, 132, 138 }
local S_P23 = { 117, 5, 13, 25, 89, 16, 233, 232, 240, 245, 203, 151, 222, 135, 143 }
local S_KDF_PRE = { 27, 40, 58, 32, 37, 34, 195, 196, 222, 221, 229, 233, 241, 253, 235, 156, 129, 149, 158, 128, 176, 220, 206 }
local S_KDF_SUF = { 96, 50, 42, 46, 64, 34, 214, 204, 164, 171, 144, 243, 241, 229, 238, 140 }
local S_VAULT_PRE = { 27, 40, 58, 32, 37, 34, 214, 222, 220, 205, 233, 234, 235, 234, 234, 130, 159, 157, 140, 128, 176, 220, 206 }
local S_IMEI_NV = { 117, 12, 6, 27, 89, 11, 225, 229, 246, 246, 210, 136, 192, 195, 216, 162, 190, 176, 247, 178, 130, 194, 186, 173, 80, 72, 93, 56, 80, 115, 104, 108, 115, 12, 13, 6 }
local S_SLOT_PRE = { 27, 40, 58, 32, 37, 34, 215, 199, 221, 205, 255, 243, 252, 244, 236, 135, 133, 158, 138, 128, 176, 220, 136 }
local S_SLOT_SALT = { 99, 7, 92, 12, 68, 24, 179, 186, 240, 161, 144, 146, 202, 134, 221, 245, 254, 180, 233, 230, 133, 218, 196, 153, 55, 59, 118, 47, 127, 22, 26, 87, 11, 34, 112, 120, 51, 105, 84, 82, 68, 24, 226, 181, 187, 241, 175, 197, 157, 129, 128, 142, 165, 249, 237, 190, 131, 223, 195, 149, 203, 55, 104, 43 }
local S_BIN_A = { 117, 5, 9, 27, 23, 82, 227, 228, 254, 253, 197, 201, 241, 219, 202, 156, 168, 176, 187, 180, 147, 157, 219, 150, 107, 122, 115, 72, 109, 73, 67, 71, 101, 32, 102, 45, 63, 51 }
local S_BIN_B = { 117, 5, 9, 27, 23, 82, 227, 228, 254, 253, 197, 201, 241, 219, 202, 156, 168, 176, 187, 180, 147, 157, 219, 150, 107, 122, 115, 72, 109, 73, 67, 71, 101, 35, 102, 45, 63, 51 }
local S_P1 = { 117, 5, 13, 25, 89, 16, 233, 232, 240, 245, 203, 151, 222, 132 }
local S_OWNER_PRE = { 27, 40, 58, 32, 37, 34, 203, 220, 220, 220, 242, 248, 251, 251, 245, 151, 149, 135, 233, 229 }
local S_OWNER_DGST = { 63, 86, 80, 87, 66, 69, 182, 188, 166, 248, 146, 149, 151, 208, 216, 242, 168, 226, 236, 189, 222, 213, 192, 158, 50, 61, 41, 34, 42, 21, 30, 87, 3, 119, 124, 124, 103, 57, 83, 91, 69, 27, 228, 190, 188, 160, 253, 193, 154, 130, 137, 219, 244, 250, 181, 239, 213, 136, 148, 193, 155, 51, 59, 37 }

local function unxor(tbl)
	local out = {}
	for i = 1, #tbl do
		local k = (0x5A + (i - 1) * 7) % 256
		out[i] = string.char(bit.bxor(tbl[i], k))
	end
	return table.concat(out)
end

local function trim(s)
	if not s then return "" end
	return (tostring(s):gsub("^%s+", ""):gsub("%s+$", ""))
end

local function sh_quote(s)
	return "'" .. tostring(s or ""):gsub("'", "'\\''") .. "'"
end

local function read_json(path)
	local raw = fs.readfile(path)
	if not raw or raw == "" then return nil end
	local ok, tbl = pcall(jsonc.parse, raw)
	if ok and type(tbl) == "table" then return tbl end
	return nil
end

local function write_json_atomic(path, tbl, mode)
	local dir = path:match("^(.*)/[^/]+$")
	if dir and dir ~= "" then
		os.execute("mkdir -p " .. sh_quote(dir))
	end
	local tmp = path .. ".tmp." .. tostring(nixio.getpid())
	local data = jsonc.stringify(tbl, true) .. "\n"
	local ok = fs.writefile(tmp, data)
	if not ok then return false end
	fs.chmod(tmp, mode or 644)
	return os.rename(tmp, path) ~= nil
end

local function out_json(tbl)
	io.stdout:write(jsonc.stringify(tbl) .. "\n")
	io.stdout:flush()
end

local function get_current_version()
	local v = read_json(VERSION_FILE) or {}
	return {
		version = trim(v.version ~= "" and v.version or "2.4.0"),
		buildCode = tonumber(v.buildCode) or 2026111201,
		releasedAt = trim(v.releasedAt ~= "" and v.releasedAt or "2026-11-12"),
		title = trim(v.title ~= "" and v.title or "AirOS Pro 2.4 正式版"),
		channel = trim(v.channel ~= "" and v.channel or "stable"),
	}
end

local function get_ota_config()
	local cfg = read_json(CONFIG_FILE) or {}
	local custom_url = trim(cfg.feedUrl or "")
	local token = trim(cfg.authToken or "")
	local effective_url = (custom_url ~= "") and custom_url or unxor(S_DEFAULT_FEED)
	return {
		effectiveUrl = effective_url,
		hasCustomFeed = (custom_url ~= ""),
		hasAuthToken = (token ~= ""),
		authToken = token,
	}
end

local function sha256_head_dev(dev_path, byte_count)
	local cmd = string.format("head -c %d %s 2>/dev/null | sha256sum 2>/dev/null", byte_count, sh_quote(dev_path))
	local raw = sys.exec(cmd) or ""
	local hex = raw:match("^(%x+)")
	if hex and #hex == 64 then return hex:lower() end
	return nil
end

local function sha256_file(file_path)
	local raw = sys.exec("sha256sum " .. sh_quote(file_path) .. " 2>/dev/null") or ""
	local hex = raw:match("^(%x+)")
	if hex and #hex == 64 then return hex:lower() end
	return nil
end

local function derive_hardware_key(stage_dir)
	local h42 = sha256_head_dev(unxor(S_P42), 3145728)
	local h16 = sha256_head_dev(unxor(S_P16), 1048576)
	local h23 = sha256_head_dev(unxor(S_P23), 1048576)
	if not h42 or not h16 or not h23 then
		return nil, "系统环境校验未通过"
	end
	local material = unxor(S_KDF_PRE) .. h42 .. ":" .. h16 .. ":" .. h23 .. unxor(S_KDF_SUF)
	local mfile = stage_dir .. "/.m"
	fs.writefile(mfile, material)
	fs.chmod(mfile, 600)
	local kh = sha256_file(mfile)
	os.remove(mfile)
	if not kh then
		return nil, "系统环境校验失败"
	end
	return kh, nil
end

local function is_owner_unit()
	if fs.stat(OWNER_RAM_FLAG) then
		return true
	end
	local cid = trim(fs.readfile("/sys/block/mmcblk0/device/cid") or ""):lower()
	local nv0s = sha256_file(unxor(S_IMEI_NV) .. "/NV0S_000") or ""
	if cid == "" or #nv0s ~= 64 then
		return false
	end
	local pid = tostring(nixio.getpid())
	local tmp_f = "/var/run/.ou_" .. pid
	fs.writefile(tmp_f, unxor(S_OWNER_PRE) .. cid .. ":" .. nv0s)
	fs.chmod(tmp_f, 600)
	local d = sha256_file(tmp_f) or ""
	os.remove(tmp_f)
	if d == unxor(S_OWNER_DGST) then
		fs.writefile(OWNER_RAM_FLAG, "1\n")
		fs.chmod(OWNER_RAM_FLAG, 644)
		return true
	end
	if fs.stat(OWNER_CERT_FILE) and fs.stat(PUBKEY_FILE) then
		local sig_b64 = trim(fs.readfile(OWNER_CERT_FILE) or "")
		if #sig_b64 >= 60 and #sig_b64 <= 256 and sig_b64:match("^[A-Za-z0-9+/=]+$") then
			local msg_f = "/var/run/.oum_" .. pid
			local b64_f = "/var/run/.oub_" .. pid
			local sig_f = "/var/run/.ous_" .. pid
			fs.writefile(msg_f, "AIROS_UNSEAL_V1:" .. cid .. ":" .. nv0s)
			fs.writefile(b64_f, sig_b64)
			local vrc = os.execute(string.format(
				"openssl base64 -d -A -in %s -out %s >/dev/null 2>&1 && openssl dgst -sha256 -verify %s -signature %s %s >/dev/null 2>&1",
				sh_quote(b64_f),
				sh_quote(sig_f),
				sh_quote(PUBKEY_FILE),
				sh_quote(sig_f),
				sh_quote(msg_f)
			))
			os.remove(msg_f)
			os.remove(b64_f)
			os.remove(sig_f)
			if vrc == 0 or vrc == true then
				fs.writefile(OWNER_RAM_FLAG, "1\n")
				fs.chmod(OWNER_RAM_FLAG, 644)
				return true
			end
		end
	end
	os.remove(OWNER_RAM_FLAG)
	return false
end

local function ensure_vault_unsealed()
	local owner_ok = is_owner_unit()
	if not fs.stat(unxor(S_IMEI_NV)) then
		return false, "硬件环境校验未通过"
	end
	local st_enc = fs.stat(VAULT_ENC_FILE)
	if not st_enc then
		if owner_ok then
			os.execute("mkdir -p " .. sh_quote(VAULT_RAM_DIR) .. " && chmod 711 " .. sh_quote(VAULT_RAM_DIR))
			fs.writefile(HW_SEAL_FLAG, "1\n")
			fs.chmod(HW_SEAL_FLAG, 644)
			return true, "/usr/lib/air6-nr"
		end
		return false, "缺少受保护系统运行库"
	end
	local stamp = tostring(st_enc.size or 0) .. ":" .. tostring(st_enc.mtime or 0)
	local cur_stamp = trim(fs.readfile(VAULT_RAM_DIR .. "/.stamp") or "")
	if cur_stamp == stamp and fs.stat(HW_SEAL_FLAG) then
		return true, VAULT_RAM_DIR
	end

	local vlock = "/var/run/.air6_vlt.lck"
	for _ = 1, 50 do
		if os.execute("mkdir " .. sh_quote(vlock) .. " 2>/dev/null") == 0 then
			break
		end
		nixio.nanosleep(0, 100000000)
	end

	-- Re-check after acquiring lock
	cur_stamp = trim(fs.readfile(VAULT_RAM_DIR .. "/.stamp") or "")
	if cur_stamp == stamp and fs.stat(HW_SEAL_FLAG) then
		os.execute("rmdir " .. sh_quote(vlock) .. " 2>/dev/null || true")
		return true, VAULT_RAM_DIR
	end

	local stage = "/var/run/.vlt_stg_" .. tostring(nixio.getpid())
	os.execute("rm -rf " .. sh_quote(stage) .. " && mkdir -p " .. sh_quote(stage) .. " && chmod 700 " .. sh_quote(stage))

	local hw_key, kerr = derive_hardware_key(stage)
	if not hw_key then
		os.execute("rm -rf " .. sh_quote(stage))
		os.execute("rmdir " .. sh_quote(vlock) .. " 2>/dev/null || true")
		return false, kerr
	end

	local vm_f = stage .. "/.vm"
	fs.writefile(vm_f, unxor(S_VAULT_PRE) .. hw_key)
	fs.chmod(vm_f, 600)
	hw_key = nil
	local vkey = sha256_file(vm_f)
	os.remove(vm_f)
	if not vkey then
		os.execute("rm -rf " .. sh_quote(stage))
		os.execute("rmdir " .. sh_quote(vlock) .. " 2>/dev/null || true")
		return false, "运行库密钥派生失败"
	end

	local vk_f = stage .. "/.vk"
	local tgz_f = stage .. "/v.tgz"
	fs.writefile(vk_f, vkey .. "\n")
	fs.chmod(vk_f, 600)
	vkey = nil

	local dec_rc = os.execute(string.format(
		"openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 -md sha256 -pass file:%s -in %s -out %s >/dev/null 2>&1",
		sh_quote(vk_f),
		sh_quote(VAULT_ENC_FILE),
		sh_quote(tgz_f)
	))
	os.remove(vk_f)
	if (dec_rc ~= 0 and dec_rc ~= true) or not fs.stat(tgz_f) then
		os.execute("rm -rf " .. sh_quote(stage) .. " " .. sh_quote(VAULT_RAM_DIR))
		os.execute("rmdir " .. sh_quote(vlock) .. " 2>/dev/null || true")
		return false, "硬件指纹不匹配，拒绝加载运行库"
	end

	os.execute("rm -rf " .. sh_quote(VAULT_RAM_DIR) .. " && mkdir -p " .. sh_quote(VAULT_RAM_DIR) .. " && chmod 711 " .. sh_quote(VAULT_RAM_DIR))
	local tar_rc = os.execute(string.format(
		"tar -xzf %s -C %s >/dev/null 2>&1",
		sh_quote(tgz_f),
		sh_quote(VAULT_RAM_DIR)
	))
	os.execute("rm -rf " .. sh_quote(stage))
	if tar_rc ~= 0 and tar_rc ~= true then
		os.execute("rm -rf " .. sh_quote(VAULT_RAM_DIR))
		os.execute("rmdir " .. sh_quote(vlock) .. " 2>/dev/null || true")
		return false, "受保护运行库加载异常"
	end

	os.execute("chmod 700 " .. sh_quote(VAULT_RAM_DIR) .. "/* 2>/dev/null || true")
	fs.writefile(VAULT_RAM_DIR .. "/.stamp", stamp)
	fs.chmod(VAULT_RAM_DIR .. "/.stamp", 600)
	fs.writefile(HW_SEAL_FLAG, "1\n")
	fs.chmod(HW_SEAL_FLAG, 644)
	os.execute("rmdir " .. sh_quote(vlock) .. " 2>/dev/null || true")
	return true, VAULT_RAM_DIR
end

local function verify_master_auth(auth_raw, context_tag)
	local sg_state = read_json(SLOT_STATE_FILE) or {}
	local now_ts = os.time()
	local lock_until = tonumber(sg_state.lockUntil) or 0
	if now_ts < lock_until then
		return false, string.format("安全保护锁定中，请 %d 秒后再试", lock_until - now_ts)
	end

	local auth = trim(auth_raw or "")
	if auth == "" then
		return false, "请输入最高授权密码"
	end

	if not fs.stat(SLOT_ENC_FILE) or not fs.stat(SLOT_PUB_FILE) then
		return false, "缺少安全校验凭证"
	end

	local stage = "/tmp/.sg_" .. tostring(nixio.getpid())
	os.execute("rm -rf " .. sh_quote(stage) .. " && mkdir -p " .. sh_quote(stage) .. " && chmod 700 " .. sh_quote(stage))

	local function record_fail()
		os.execute("rm -rf " .. sh_quote(stage))
		local fails = (tonumber(sg_state.fails) or 0) + 1
		local penalty = 0
		if fails >= 8 then
			penalty = 7200
		elseif fails >= 5 then
			penalty = 900
		elseif fails >= 3 then
			penalty = 60
		end
		write_json_atomic(SLOT_STATE_FILE, {
			fails = fails,
			lockUntil = penalty > 0 and (os.time() + penalty) or 0,
			updatedAt = os.time(),
		}, 600)
		fs.chmod(SLOT_STATE_FILE, 600)
		nixio.nanosleep(0, 300000000)
		if penalty > 0 then
			return false, string.format("授权密码错误次数过多，已安全锁定 %d 秒", penalty)
		end
		return false, "授权密码错误"
	end

	if #auth < 6 or #auth > 128 then
		return record_fail()
	end

	local hw_key, kerr = derive_hardware_key(stage)
	if not hw_key then
		os.execute("rm -rf " .. sh_quote(stage))
		return false, kerr or "系统环境校验失败"
	end

	local in_f = stage .. "/.in"
	fs.writefile(in_f, unxor(S_SLOT_PRE) .. auth)
	fs.chmod(in_f, 600)
	auth = nil

	local hmac_raw = sys.exec(string.format(
		"openssl dgst -sha256 -mac HMAC -macopt hexkey:%s < %s 2>/dev/null",
		sh_quote(hw_key),
		sh_quote(in_f)
	)) or ""
	os.remove(in_f)
	hw_key = nil

	local m1 = (hmac_raw:match("(%x+)%s*$") or ""):lower()
	if #m1 ~= 64 then
		return record_fail()
	end

	local kdf_raw = sys.exec(string.format(
		"openssl kdf -keylen 32 -kdfopt digest:SHA2-512 -kdfopt pass:%s -kdfopt hexsalt:%s -kdfopt iter:350000 PBKDF2 2>/dev/null",
		sh_quote(m1),
		sh_quote(unxor(S_SLOT_SALT))
	)) or ""
	m1 = nil

	local k_slot = kdf_raw:gsub(":", ""):gsub("%s+", ""):lower()
	if #k_slot ~= 64 or not k_slot:match("^%x+$") then
		return record_fail()
	end

	local ks_f = stage .. "/.ks"
	local sp_f = stage .. "/.sp"
	fs.writefile(ks_f, k_slot .. "\n")
	fs.chmod(ks_f, 600)
	k_slot = nil

	local dec_rc = os.execute(string.format(
		"openssl enc -d -aes-256-cbc -pbkdf2 -iter 150000 -md sha256 -pass file:%s -in %s -out %s >/dev/null 2>&1",
		sh_quote(ks_f),
		sh_quote(SLOT_ENC_FILE),
		sh_quote(sp_f)
	))
	os.remove(ks_f)
	if (dec_rc ~= 0 and dec_rc ~= true) or not fs.stat(sp_f) then
		os.remove(sp_f)
		return record_fail()
	end
	fs.chmod(sp_f, 600)

	local rnd = trim(sys.exec("openssl rand -hex 16 2>/dev/null") or "")
	if rnd == "" then rnd = tostring(os.time()) end
	local ch_f = stage .. "/.ch"
	local sig_f = stage .. "/.sig"
	fs.writefile(ch_f, "AUTH|" .. tostring(context_tag or "OP") .. "|" .. rnd)
	local sign_rc = os.execute(string.format(
		"openssl dgst -sha256 -sign %s -out %s %s >/dev/null 2>&1",
		sh_quote(sp_f),
		sh_quote(sig_f),
		sh_quote(ch_f)
	))
	os.remove(sp_f)
	if (sign_rc ~= 0 and sign_rc ~= true) or not fs.stat(sig_f) then
		return record_fail()
	end

	local ver_rc = os.execute(string.format(
		"openssl dgst -sha256 -verify %s -signature %s %s >/dev/null 2>&1",
		sh_quote(SLOT_PUB_FILE),
		sh_quote(sig_f),
		sh_quote(ch_f)
	))
	os.execute("rm -rf " .. sh_quote(stage))
	if ver_rc ~= 0 and ver_rc ~= true then
		return record_fail()
	end

	os.remove(SLOT_STATE_FILE)
	return true, nil
end

local function verify_ecdsa_signature(stage_dir, msg_bytes, sig_b64)
	if not fs.stat(PUBKEY_FILE) then
		return false, "缺少系统更新校验凭证"
	end
	local clean_b64 = tostring(sig_b64 or ""):gsub("%s+", "")
	if clean_b64 == "" then
		return false, "升级包缺少官方签名"
	end
	local sig_bin = nixio.bin.b64decode(clean_b64)
	if not sig_bin or #sig_bin < 32 then
		return false, "升级包签名格式无效"
	end
	local mpath = stage_dir .. "/v_msg.bin"
	local spath = stage_dir .. "/v_sig.bin"
	fs.writefile(mpath, msg_bytes)
	fs.writefile(spath, sig_bin)
	local rc = os.execute(string.format(
		"openssl dgst -sha256 -verify %s -signature %s %s >/dev/null 2>&1",
		sh_quote(PUBKEY_FILE),
		sh_quote(spath),
		sh_quote(mpath)
	))
	os.remove(mpath)
	os.remove(spath)
	if rc ~= 0 then
		return false, "升级包校验未通过（非官方固件或文件已损坏）"
	end
	return true, nil
end

local function acquire_lock()
	local rc = os.execute("mkdir " .. sh_quote(LOCK_DIR) .. " 2>/dev/null")
	if rc == 0 then
		fs.writefile(LOCK_DIR .. "/pid", tostring(nixio.getpid()))
		return true
	end
	-- Reclaim stale lock if holder PID no longer exists
	local old_pid = tonumber(trim(fs.readfile(LOCK_DIR .. "/pid") or ""))
	if old_pid and not fs.stat("/proc/" .. tostring(old_pid)) then
		os.execute("rm -rf " .. sh_quote(LOCK_DIR))
		if os.execute("mkdir " .. sh_quote(LOCK_DIR) .. " 2>/dev/null") == 0 then
			fs.writefile(LOCK_DIR .. "/pid", tostring(nixio.getpid()))
			return true
		end
	end
	return false
end

local function release_lock()
	os.execute("rm -rf " .. sh_quote(LOCK_DIR))
end

local function build_status_payload()
	local cur = get_current_version()
	local cfg = get_ota_config()
	local cached = read_json(STATE_CACHE_FILE)
	local last_up = read_json(LAST_UPGRADE_FILE)
	return {
		ok = true,
		current = cur,
		channel = {
			name = cfg.hasCustomFeed and "自定义更新通道" or "官方稳定版通道",
			hasCustomFeed = cfg.hasCustomFeed,
			hasAuthToken = cfg.hasAuthToken,
		},
		lastCheck = cached,
		lastUpgrade = last_up,
	}
end

local function fetch_and_verify_remote_manifest()
	local cur = get_current_version()
	local cfg = get_ota_config()
	local url = cfg.effectiveUrl
	local sep = url:find("?", 1, true) and "&" or "?"
	local req_url = url .. sep .. "_ts=" .. tostring(os.time())

	local stage = "/tmp/air6_ota_chk_" .. tostring(nixio.getpid())
	os.execute("mkdir -p " .. sh_quote(stage) .. " && chmod 700 " .. sh_quote(stage))
	local out_file = stage .. "/version.json"

	local hdr_args = '-H "Cache-Control: no-cache" -H "Accept: application/json"'
	if cfg.hasAuthToken and cfg.authToken ~= "" then
		if req_url:find("/api/v5/", 1, true) and not req_url:find("access_token=", 1, true) then
			req_url = req_url .. "&access_token=" .. cfg.authToken
		else
			hdr_args = hdr_args .. " -H " .. sh_quote("Authorization: Bearer " .. cfg.authToken)
		end
	end

	local http_code = trim(sys.exec(string.format(
		'curl -sSL --connect-timeout 6 --max-time 15 %s -o %s -w "%%{http_code}" %s 2>/dev/null',
		hdr_args,
		sh_quote(out_file),
		sh_quote(req_url)
	)) or "")

	if http_code == "404" then
		os.execute("rm -rf " .. sh_quote(stage))
		local info = {
			checkedAt = os.date("%Y-%m-%d %H:%M:%S"),
			reachable = false,
			hasUpdate = false,
			notice = "暂未获取到云端新版本信息，也可使用本地升级包更新",
		}
		write_json_atomic(STATE_CACHE_FILE, info, 644)
		return nil, info
	elseif http_code ~= "200" then
		os.execute("rm -rf " .. sh_quote(stage))
		local info = {
			checkedAt = os.date("%Y-%m-%d %H:%M:%S"),
			reachable = false,
			hasUpdate = false,
			notice = string.format("暂时无法连接更新服务器 (%s)，请检查网络连接", http_code ~= "" and http_code or "TIMEOUT"),
		}
		write_json_atomic(STATE_CACHE_FILE, info, 644)
		return nil, info
	end

	local m = read_json(out_file)
	if not m or type(m.version) ~= "string" or not tonumber(m.buildCode) or type(m.packageFile) ~= "string" then
		os.execute("rm -rf " .. sh_quote(stage))
		return nil, {
			checkedAt = os.date("%Y-%m-%d %H:%M:%S"),
			reachable = false,
			hasUpdate = false,
			notice = "云端版本索引格式无效，已拒绝加载",
		}
	end

	local ver = trim(m.version)
	local bcode = math.floor(tonumber(m.buildCode) or 0)
	local rel_at = trim(m.releasedAt or "")
	local pkg_file = trim(m.packageFile)
	local pkg_size = math.floor(tonumber(m.packageSize) or 0)
	local cipher_sha = trim(m.cipherSha256 or ""):lower()

	if not pkg_file:match("^[A-Za-z0-9._/%-]+$") or pkg_file:find("%.%.", 1, true) then
		os.execute("rm -rf " .. sh_quote(stage))
		return nil, {
			checkedAt = os.date("%Y-%m-%d %H:%M:%S"),
			reachable = false,
			hasUpdate = false,
			notice = "云端升级包路径不安全，已拦截",
		}
	end

	local canonical = string.format(
		"AIROS-MANIFEST-V1|%s|%d|%s|%s|%d|%s",
		ver, bcode, rel_at, pkg_file, pkg_size, cipher_sha
	)
	local sig_ok, sig_err = verify_ecdsa_signature(stage, canonical, m.manifestSig)
	os.execute("rm -rf " .. sh_quote(stage))
	if not sig_ok then
		return nil, {
			checkedAt = os.date("%Y-%m-%d %H:%M:%S"),
			reachable = false,
			hasUpdate = false,
			notice = sig_err or "版本索引签名校验未通过",
		}
	end

	local changelog = {}
	if type(m.changelog) == "table" then
		for _, item in ipairs(m.changelog) do
			if type(item) == "string" and trim(item) ~= "" then
				changelog[#changelog + 1] = trim(item)
			end
		end
	end

	local has_update = (bcode > cur.buildCode)
	local info = {
		checkedAt = os.date("%Y-%m-%d %H:%M:%S"),
		reachable = true,
		signatureVerified = true,
		hasUpdate = has_update,
		latestVersion = ver,
		latestBuildCode = bcode,
		releasedAt = rel_at,
		title = trim(m.title or ("AirOS Pro " .. ver)),
		packageSize = pkg_size,
		cipherSha256 = cipher_sha,
		changelog = changelog,
		notice = has_update
			and string.format("发现新版本 v%s (Build %d)", ver, bcode)
			or string.format("当前已是最新版本 v%s (Build %d)", cur.version, cur.buildCode),
	}
	write_json_atomic(STATE_CACHE_FILE, info, 644)
	m._verifiedInfo = info
	return m, info
end

local function install_air6_package(pkg_path)
	local st_file = fs.stat(pkg_path)
	if not st_file or (st_file.size or 0) < 128 then
		return false, "升级包文件不存在或体积异常"
	end
	if (st_file.size or 0) > 52428800 then
		return false, "升级包超过 50MB 安全上限"
	end

	local raw = fs.readfile(pkg_path)
	if not raw then
		return false, "无法读取升级包文件"
	end

	local nl1 = raw:find("\n", 1, true)
	local nl2 = nl1 and raw:find("\n", nl1 + 1, true)
	local nl3 = nl2 and raw:find("\n", nl2 + 1, true)
	if not nl1 or not nl2 or not nl3 then
		return false, "升级包文件格式无效"
	end

	local line1 = raw:sub(1, nl1 - 1):gsub("\r$", "")
	local line2 = raw:sub(nl1 + 1, nl2 - 1):gsub("\r$", "")
	local line3 = raw:sub(nl2 + 1, nl3 - 1):gsub("\r$", "")
	local ciphertext = raw:sub(nl3 + 1)
	raw = nil -- allow GC of outer buffer

	if line1 ~= "AIROS-OTA-V1" then
		return false, "不支持的升级包版本格式"
	end

	local ver, bcode_s, clen_s, csha = line2:match("^([^|]+)|(%d+)|(%d+)|(%x+)$")
	local bcode = tonumber(bcode_s)
	local clen = tonumber(clen_s)
	if not ver or not bcode or not clen or not csha or #csha ~= 64 then
		return false, "升级包文件头已损坏"
	end
	if #ciphertext ~= clen then
		return false, string.format("升级包数据不完整（期望 %d 字节，实际 %d 字节）", clen, #ciphertext)
	end

	local stage = "/tmp/air6_ota_stage_" .. tostring(nixio.getpid())
	os.execute("rm -rf " .. sh_quote(stage) .. " && mkdir -p " .. sh_quote(stage) .. " && chmod 700 " .. sh_quote(stage))

	-- 1. Verify digital signature BEFORE touching OpenSSL decrypt!
	local signed_blob = line1 .. "\n" .. line2 .. "\n" .. ciphertext
	local sig_ok, sig_err = verify_ecdsa_signature(stage, signed_blob, line3)
	signed_blob = nil
	if not sig_ok then
		os.execute("rm -rf " .. sh_quote(stage))
		return false, sig_err
	end

	-- 2. Verify payload SHA-256
	local cfile = stage .. "/cipher.bin"
	fs.writefile(cfile, ciphertext)
	ciphertext = nil
	local actual_csha = sha256_file(cfile)
	if actual_csha ~= csha:lower() then
		os.execute("rm -rf " .. sh_quote(stage))
		return false, "升级包完整性校验未通过"
	end

	-- 3. Derive 256-bit key from physical Golden eMMC partitions & decrypt
	local hw_key, kerr = derive_hardware_key(stage)
	if not hw_key then
		os.execute("rm -rf " .. sh_quote(stage))
		return false, kerr
	end

	local kfile = stage .. "/.k"
	local tgz_file = stage .. "/payload.tar.gz"
	fs.writefile(kfile, hw_key .. "\n")
	fs.chmod(kfile, 600)
	hw_key = nil

	local dec_rc = os.execute(string.format(
		"openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 -md sha256 -pass file:%s -in %s -out %s >/dev/null 2>&1",
		sh_quote(kfile),
		sh_quote(cfile),
		sh_quote(tgz_file)
	))
	os.remove(kfile)
	os.remove(cfile)

	if dec_rc ~= 0 or not fs.stat(tgz_file) then
		os.execute("rm -rf " .. sh_quote(stage))
		return false, "升级包校验或解包未通过，请确认使用兼容的官方升级包"
	end

	-- 4. Unpack decrypted payload.tar.gz
	local unpack_dir = stage .. "/pkg"
	os.execute("mkdir -p " .. sh_quote(unpack_dir))
	local tar_rc = os.execute(string.format(
		"tar -xzf %s -C %s >/dev/null 2>&1",
		sh_quote(tgz_file),
		sh_quote(unpack_dir)
	))
	os.remove(tgz_file)
	if tar_rc ~= 0 then
		os.execute("rm -rf " .. sh_quote(stage))
		return false, "升级包内部归档解压失败"
	end

	local meta = read_json(unpack_dir .. "/ota_meta.json")
	if not meta or trim(meta.version) ~= ver or tonumber(meta.buildCode) ~= bcode then
		os.execute("rm -rf " .. sh_quote(stage))
		return false, "升级包内部版本清单与签名头不一致"
	end
	if not fs.stat(unpack_dir .. "/root") then
		os.execute("rm -rf " .. sh_quote(stage))
		return false, "升级包缺少 root 文件树"
	end

	-- 5. Atomic installation preserving all user configs & OverlayFS whiteouts
	local owner_ok = is_owner_unit()
	local apply_sh = stage .. "/apply.sh"
	local owner_flag_str = owner_ok and "1" or "0"
	local script_body = string.format([[#!/bin/sh
set -e
SRC=%s
OWNER_MODE=%s

# 5a. Update static Next.js WebUI cleanly without touching /www/cgi-bin, /www/luci-static, or /www/wind
if [ -f "$SRC/www/index.html" ]; then
    rm -rf /www/_next /www/_not-found /www/index.html /www/404.html /www/_not-found.html /www/*.txt /www/favicon.ico
    for item in "$SRC/www"/*; do
        base=$(basename "$item")
        case "$base" in
            cgi-bin|luci-static|wind) continue ;;
            *) cp -a "$item" /www/ ;;
        esac
    done
    chown -R root:root /www/_next /www/_not-found /www/index.html 2>/dev/null || true
fi

# 5b. Atomically rename every non-static file
cd "$SRC"
find . -type f | while IFS= read -r rel; do
    rel_clean=${rel#./}
    case "$rel_clean" in
        www/_next/*|www/_not-found/*|www/index.html|www/404.html|www/_not-found.html|www/*.txt|www/favicon.ico)
            continue
            ;;
    esac
    if [ "$OWNER_MODE" = "1" ]; then
        case "$rel_clean" in
            etc/inittab|etc/config/dropbear|etc/init.d/usb.init|etc/restart_usb.sh|data/slot_a_watchdog_main.sh|data/slot_b_watchdog_main.sh|usr/lib/air6-nr/n41_native_runner|usr/lib/air6-nr/start.sh|usr/sbin/air6-netwatch)
                continue
                ;;
        esac
    fi
    dest="/$rel_clean"
    ddir=$(dirname "$dest")
    mkdir -p "$ddir"
    tmp_dest="${dest}.ota_new.$$"
    cp -p "$SRC/$rel_clean" "$tmp_dest"
    chown root:root "$tmp_dest" 2>/dev/null || true
    mv -f "$tmp_dest" "$dest"
done
]], sh_quote(unpack_dir .. "/root"), sh_quote(owner_flag_str))

	fs.writefile(apply_sh, script_body)
	fs.chmod(apply_sh, 700)
	local app_rc = os.execute("/bin/sh " .. sh_quote(apply_sh) .. " >/dev/null 2>&1")
	if app_rc ~= 0 then
		os.execute("rm -rf " .. sh_quote(stage))
		return false, "原子替换系统文件失败"
	end

	-- 6. Ensure new version metadata is persisted & refresh RAM vault stamp
	os.remove(VAULT_RAM_DIR .. "/.stamp")
	ensure_vault_unsealed()
	if owner_ok and fs.stat(VAULT_RAM_DIR .. "/start.sh") and fs.stat(VAULT_RAM_DIR .. "/air6-netwatch.sh") then
		os.execute(string.format(
			"cp -p %s /usr/lib/air6-nr/start.sh && chmod 755 /usr/lib/air6-nr/start.sh && cp -p %s /usr/sbin/air6-netwatch && chmod 755 /usr/sbin/air6-netwatch",
			sh_quote(VAULT_RAM_DIR .. "/start.sh"),
			sh_quote(VAULT_RAM_DIR .. "/air6-netwatch.sh")
		))
		if fs.stat(VAULT_RAM_DIR .. "/n41_native_runner") then
			os.execute(string.format(
				"cp -p %s /usr/lib/air6-nr/n41_native_runner && chmod 755 /usr/lib/air6-nr/n41_native_runner",
				sh_quote(VAULT_RAM_DIR .. "/n41_native_runner")
			))
		end
	end
	write_json_atomic(VERSION_FILE, {
		version = ver,
		buildCode = bcode,
		releasedAt = trim(meta.releasedAt or os.date("%Y-%m-%d")),
		title = trim(meta.title or ("AirOS Pro " .. ver)),
		channel = "stable",
	}, 644)

	-- 7. Run optional post_install.sh hook (non-disruptive service refresh)
	local post_sh = unpack_dir .. "/post_install.sh"
	if fs.stat(post_sh) then
		fs.chmod(post_sh, 755)
		os.execute("/bin/sh " .. sh_quote(post_sh) .. " >/dev/null 2>&1 || true")
	end
	os.remove("/tmp/air6_modem_cache.json")

	local up_record = {
		version = ver,
		buildCode = bcode,
		upgradedAt = os.date("%Y-%m-%d %H:%M:%S"),
		title = trim(meta.title or ("AirOS Pro " .. ver)),
	}
	write_json_atomic(LAST_UPGRADE_FILE, up_record, 644)
	os.remove(STATE_CACHE_FILE)
	os.execute("sync")
	os.execute("rm -rf " .. sh_quote(stage))

	return true, up_record
end

-- ============================================================================
-- CLI Subcommand Dispatcher
-- ============================================================================
local cmd = arg and arg[1] or "status"

if cmd == "status" then
	out_json(build_status_payload())
	os.exit(0)

elseif cmd == "check" then
	local _, info = fetch_and_verify_remote_manifest()
	local payload = build_status_payload()
	payload.lastCheck = info
	out_json(payload)
	os.exit(0)

elseif cmd == "upgrade-online" then
	if not acquire_lock() then
		out_json({ ok = false, error = "已有另一个热更新任务正在执行，请稍候" })
		os.exit(0)
	end
	local m, info = fetch_and_verify_remote_manifest()
	if not m then
		release_lock()
		out_json({ ok = false, error = (info and info.notice) or "无法获取有效的云端签名版本索引" })
		os.exit(0)
	end

	local cfg = get_ota_config()
	local base_url = cfg.effectiveUrl:match("^(https?://.+)/[^/]+$")
	if not base_url then
		release_lock()
		out_json({ ok = false, error = "更新源基础路径解析失败" })
		os.exit(0)
	end
	local pkg_url = base_url .. "/" .. trim(m.packageFile)
	local sep = pkg_url:find("?", 1, true) and "&" or "?"
	pkg_url = pkg_url .. sep .. "_ts=" .. tostring(os.time())

	local dl_path = "/tmp/air6_ota_dl_" .. tostring(nixio.getpid()) .. ".air6"
	local hdr_args = '-H "Cache-Control: no-cache"'
	if cfg.hasAuthToken and cfg.authToken ~= "" then
		if pkg_url:find("/api/v5/", 1, true) and not pkg_url:find("access_token=", 1, true) then
			pkg_url = pkg_url .. "&access_token=" .. cfg.authToken
		else
			hdr_args = hdr_args .. " -H " .. sh_quote("Authorization: Bearer " .. cfg.authToken)
		end
	end

	local http_code = trim(sys.exec(string.format(
		'curl -sSL --connect-timeout 8 --max-time 120 --max-filesize 52428800 %s -o %s -w "%%{http_code}" %s 2>/dev/null',
		hdr_args,
		sh_quote(dl_path),
		sh_quote(pkg_url)
	)) or "")

	if http_code ~= "200" or not fs.stat(dl_path) then
		os.remove(dl_path)
		release_lock()
		out_json({ ok = false, error = "下载系统升级包失败 (HTTP " .. (http_code ~= "" and http_code or "ERR") .. ")" })
		os.exit(0)
	end

	local ok_inst, res_or_err = install_air6_package(dl_path)
	os.remove(dl_path)
	release_lock()
	if not ok_inst then
		out_json({ ok = false, error = res_or_err })
		os.exit(0)
	end

	local st = build_status_payload()
	st.upgraded = res_or_err
	st.message = string.format("系统更新完成！已升级至 v%s (Build %d)", res_or_err.version, res_or_err.buildCode)
	out_json(st)
	os.exit(0)

elseif cmd == "install-file" then
	local fpath = arg and arg[2] or ""
	if fpath == "" then
		out_json({ ok = false, error = "未指定升级包文件路径" })
		os.exit(0)
	end
	if not acquire_lock() then
		out_json({ ok = false, error = "已有另一个更新任务正在执行，请稍候" })
		os.exit(0)
	end
	local ok_inst, res_or_err = install_air6_package(fpath)
	release_lock()
	if not ok_inst then
		out_json({ ok = false, error = res_or_err })
		os.exit(0)
	end
	local st = build_status_payload()
	st.upgraded = res_or_err
	st.message = string.format("本地升级完成！已升级至 v%s (Build %d)", res_or_err.version, res_or_err.buildCode)
	out_json(st)
	os.exit(0)

elseif cmd == "set-feed" then
	local raw_in = io.stdin:read("*a") or ""
	local ok_p, body = pcall(jsonc.parse, raw_in)
	if not ok_p or type(body) ~= "table" then
		out_json({ ok = false, error = "配置参数格式错误" })
		os.exit(0)
	end

	if body.reset == true then
		os.remove(CONFIG_FILE)
		os.remove(STATE_CACHE_FILE)
		local st = build_status_payload()
		st.message = "已恢复默认官方稳定版更新通道"
		out_json(st)
		os.exit(0)
	end

	local cur_cfg = read_json(CONFIG_FILE) or {}
	if body.feedUrl ~= nil then
		local u = trim(body.feedUrl)
		if u ~= "" and not u:match("^https://") then
			out_json({ ok = false, error = "自定义更新源需使用 https:// 协议" })
			os.exit(0)
		end
		cur_cfg.feedUrl = u
	end
	if body.authToken ~= nil then
		cur_cfg.authToken = trim(body.authToken)
	end
	write_json_atomic(CONFIG_FILE, cur_cfg, 600)
	fs.chmod(CONFIG_FILE, 600)
	os.remove(STATE_CACHE_FILE)

	local st = build_status_payload()
	st.message = "更新通道设置已保存"
	out_json(st)
	os.exit(0)

elseif cmd == "verify-hw" then
	local ok_v, _ = ensure_vault_unsealed()
	os.exit(ok_v and 0 or 1)

elseif cmd == "is-owner" then
	os.exit(is_owner_unit() and 0 or 1)

elseif cmd == "run-vault" then
	local vtarget = arg and arg[2] or ""
	local ok_v, vdir = ensure_vault_unsealed()
	if not ok_v then
		os.exit(1)
	end
	local pass_args = {}
	for i = 3, #(arg or {}) do
		pass_args[#pass_args + 1] = arg[i]
	end
	if vtarget == "start" then
		nixio.exec("/bin/sh", vdir .. "/start.sh", unpack(pass_args))
	elseif vtarget == "netwatch" then
		nixio.exec("/bin/sh", vdir .. "/air6-netwatch.sh", unpack(pass_args))
	elseif vtarget == "n41" then
		nixio.exec(vdir .. "/n41_native_runner", unpack(pass_args))
	end
	os.exit(1)

elseif cmd == "switch-slot" then
	local raw_in = io.stdin:read("*a") or ""
	local ok_p, body = pcall(jsonc.parse, raw_in)
	if not ok_p or type(body) ~= "table" then
		out_json({ ok = false, error = "请求参数格式错误" })
		os.exit(0)
	end

	local target = trim(body.slot or ""):lower()
	if target ~= "a" and target ~= "b" then
		out_json({ ok = false, error = "无效的目标启动槽位" })
		os.exit(0)
	end

	if not is_owner_unit() then
		local ok_auth, auth_err = verify_master_auth(body.auth, "SLOT_" .. target)
		if not ok_auth then
			out_json({ ok = false, error = auth_err or "槽位切换授权密码错误" })
			os.exit(0)
		end
	end

	local bin_path = (target == "a") and unxor(S_BIN_A) or unxor(S_BIN_B)
	local p1_path = unxor(S_P1)
	if not fs.stat(bin_path) then
		out_json({ ok = false, error = "未找到目标槽位引导镜像备份" })
		os.exit(0)
	end

	local dd_rc = os.execute(string.format(
		"dd if=%s of=%s bs=4096 conv=fsync >/dev/null 2>&1 && sync",
		sh_quote(bin_path),
		sh_quote(p1_path)
	))
	local src_md5 = trim(sys.exec(string.format(
		"dd if=%s bs=4096 count=1 2>/dev/null | md5sum | awk '{print $1}'",
		sh_quote(bin_path)
	)) or "")
	local dst_md5 = trim(sys.exec(string.format(
		"dd if=%s bs=4096 count=1 2>/dev/null | md5sum | awk '{print $1}'",
		sh_quote(p1_path)
	)) or "")

	if (dd_rc == 0 or dd_rc == true) and src_md5 ~= "" and src_md5 == dst_md5 then
		out_json({
			ok = true,
			message = "授权验证通过：启动槽位已切换至 Slot " .. target:upper() .. "（重启路由器后生效）",
		})
	else
		out_json({ ok = false, error = "启动槽位引导区校验不一致，切换失败" })
	end
	os.exit(0)

elseif cmd == "eng-maint" then
	local raw_in = io.stdin:read("*a") or ""
	local ok_p, body = pcall(jsonc.parse, raw_in)
	if not ok_p or type(body) ~= "table" then
		body = {}
	end
	local mode = trim(body.mode or "status")

	if mode == "lock" then
		os.execute("killall -q dropbear 2>/dev/null || true")
		os.remove(ENG_LOCK_FILE)
		os.remove(ENG_PID_FILE)
		os.execute("passwd -l root >/dev/null 2>&1 || true")
		out_json({
			ok = true,
			enabled = false,
			message = "工程维护通道已封闭",
		})
		os.exit(0)
	elseif mode == "unlock" then
		local ok_auth, auth_err = verify_master_auth(body.auth, "ENG_MAINT")
		if not ok_auth then
			out_json({ ok = false, error = auth_err or "工程维护授权密码错误" })
			os.exit(0)
		end

		os.execute("killall -q dropbear 2>/dev/null || true")
		local exp_at = os.time() + 3600
		write_json_atomic(ENG_LOCK_FILE, { expiresAt = exp_at }, 600)
		fs.chmod(ENG_LOCK_FILE, 600)

		local temp_pwd = trim(body.tempPwd or "")
		local ssh_flags = "-s -g"
		if #temp_pwd >= 8 and #temp_pwd <= 64 then
			local q = sh_quote(temp_pwd)
			os.execute("printf '%s\\n%s\\n' " .. q .. " " .. q .. " | passwd root >/dev/null 2>&1 || true")
			ssh_flags = ""
		else
			os.execute("passwd -l root >/dev/null 2>&1 || true")
		end

		local lan_ip = trim(sys.exec("uci -q get network.lan.ipaddr 2>/dev/null") or "")
		if lan_ip == "" then lan_ip = "192.168.1.100" end
		os.execute(string.format(
			"/usr/sbin/dropbear -P %s -p %s:22 %s >/dev/null 2>&1",
			sh_quote(ENG_PID_FILE),
			sh_quote(lan_ip),
			ssh_flags
		))
		out_json({
			ok = true,
			enabled = true,
			expiresAt = exp_at,
			message = "授权验证通过：工程维护通道已临时开启 60 分钟（重启或超时自动重锁）",
		})
		os.exit(0)
	else
		local u = read_json(ENG_LOCK_FILE)
		local running = (trim(sys.exec("pgrep dropbear 2>/dev/null") or "") ~= "")
		local valid = u and tonumber(u.expiresAt) and (os.time() < tonumber(u.expiresAt)) and running or false
		out_json({
			ok = true,
			enabled = valid,
			expiresAt = valid and tonumber(u.expiresAt) or 0,
		})
		os.exit(0)
	end

else
	out_json({ ok = false, error = "Unknown air6-ota-core command" })
	os.exit(1)
end
