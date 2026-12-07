local entry = assert(io.open("webui/src_backend/air6-api.lua", "r"))
local source = entry:read("*a")
entry:close()

local function section(first, last)
	local start = assert(source:find(first, 1, true), first)
	local finish = assert(source:find(last, start + #first, true), last)
	return source:sub(start, finish - 1)
end

local function trim(value)
	return tostring(value or ""):match("^%s*(.-)%s*$")
end

local now = 1760000000
local frame = 1
local source_mask = '"00000002","00000080","00000000","080000000000000000004000"'
local cache, stored
local sim_ready = true
local commands = {}
local radio_frames = {
	{
		["AT+ECELL"] = '+ECELL: 1,11,"00000A001","0010",460,01,100,22,255,0,255,255,255,0,79,727000',
		["AT+EDMFAPP=6,4"] = '+EDMFAPP: 6,4,"NR PCC",79,100,727000,11',
	},
	{
		["AT+ECELL"] = '+ECELL: 1,11,"00000C001","0010",460,01,101,65,255,0,255,255,255,0,28,155600',
		["AT+EDMFAPP=6,4"] = '+EDMFAPP: 6,4,"NR PCC",28,101,155600,4',
	},
	{
		["AT+ECELL"] = '+ECELL: 1,11,"00000C001","0010",460,01,101,66,255,0,255,255,255,0,28,155600',
		["AT+EDMFAPP=6,4"] = '+EDMFAPP: 6,4,"NR PCC",28,101,155600,4\n+EDMFAPP: 6,4,"NR SCC1",1,0,79,201,727000,11',
	},
}

local approved_reads = {
	["AT+ECELL"] = true,
	["AT+EDMFAPP=6,4"] = true,
	["AT+EDMFAPP=6,9"] = true,
	["AT+EMMCHLCK?"] = true,
}

local env = setmetatable({
	trim = trim,
	os = { time = function() return now end, date = os.date },
	at_cmd = function(command)
		assert(approved_reads[command], "unexpected modem command: " .. command)
		commands[#commands + 1] = command
		return (radio_frames[frame] or {})[command] or ""
	end,
	sleep_ms = function() frame = frame + 1 end,
	RF_LOCK = {
		parse_emmchlck = function() return { locked = false, arfcn = 0 } end,
		read_uci = function() return {} end,
	},
	jsonc = { parse = function(return_value) return return_value end, stringify = function(obj) return obj end },
	read_file_str = function(path)
		if path == "/tmp/air6_cell_scan_cache.json" then return cache end
		if path == "/etc/air6-ca/cells" then return "727000 405\n" end
	end,
	write_file_atomic = function(path, data)
		assert(path == "/tmp/air6_cell_scan_cache.json")
		stored = data
	end,
	collect_modem_cached = function(force, passive)
		assert(force and passive)
		return { mccmnc = "46001", epbsehRaw = source_mask, simReady = sim_ready, radioOn = sim_ready, registered = false }
	end,
	air6_ipc_safe = function() return true end,
	build_carrier_ca_matrix = function() return {} end,
}, { __index = _G })

local chunks = {
	section("local function parse_hex_u53", "local function nr_band_freq_label"),
	section("local NR_BAND_DEFS =", "local function encode_nr_sa_epbseh"),
	section("function RF_LOCK.parse_ecell_serving", "local function "),
	section("local CELL_SCAN_CACHE_PATH =", "local function build_carrier_ca_matrix"),
	section("local function perform_cell_scan", "-- Fast real-time 5G NR PCC reader"),
	"return perform_cell_scan",
}
local scan = assert(setfenv(assert(loadstring(table.concat(chunks, "\n"))), env))()
local function cell(result, pci)
	for _, candidate in ipairs(result.cells) do
		if candidate.pci == pci then return candidate end
	end
	error("missing cell " .. pci)
end

cache = { version = 2, cells = {
	{ key = "727000:404", act = 11, band = "n79", bandNum = 79, arfcn = 727000, pci = 404,
		source = "live", isServing = true, isScc = true, rsrp = -115, seenAt = now - 121 },
	{ key = "727000:406", act = 11, band = "n79", bandNum = 79, arfcn = 727000, pci = 406,
		seenAt = now - 86401 },
} }
local result = scan("deep")
assert(result.simCarrierKey == "CU" and result.nrMaskKnown and #result.nrSelectableBands == 8)
assert(result.nrMaskBands[1] == "N28" and result.nrMaskBands[2] == "N79")
assert(result.totalCount == 5 and result.observedCount == 3 and result.historyCount == 1 and result.referenceCount == 1)
assert(cell(result, 101).isServing and cell(result, 101).band == "n28" and cell(result, 101).bwMhz == 25)
assert(cell(result, 100).rsrp == -134 and not cell(result, 100).isServing and cell(result, 100).role == "EARLIER_FRAME")
assert(cell(result, 100).rsrq == nil and cell(result, 100).sinr == nil)
assert(cell(result, 201).role == "SCC_CONFIGURED" and not cell(result, 201).isScc and cell(result, 201).rsrp == nil)
assert(cell(result, 201).gnbId == 0 and cell(result, 201).coSiteCaReady == nil)
assert(cell(result, 404).source == "cached" and not cell(result, 404).isServing and not cell(result, 404).isScc)
assert(cell(result, 405).source == "reference" and not cell(result, 405).seenAt and not cell(result, 405).rsrp)
assert(stored.version == 2 and #stored.cells == 4)
assert(result.intraCount == 0 and result.interCount == 0)

cache, source_mask = stored, '"00000002","00000080","00000000","08000000"'
result = scan("fast")
assert(result.nrMaskKnown and #result.nrMaskBands == 1 and result.nrMaskBands[1] == "N28")
assert(cell(result, 201).source == "live" and cell(result, 201).band == "n79")

cache, frame, source_mask = { cells = stored.cells }, 4, '"","","",""'
result = scan("fast")
assert(not result.nrMaskKnown and #result.nrMaskBands == 0 and result.referenceCount == 1)
assert(result.totalCount == 1 and result.observedCount == 0 and result.historyCount == 0)
assert(result.diagnosis.title == "本轮没有读到小区")

commands, sim_ready = {}, false
assert(scan("deep").observedCount == 0 and #commands == 0)
print("EG scan separates serving state, weak n79, history, reference and unknown mask")
