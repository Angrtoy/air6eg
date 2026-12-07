local path = arg[1] or "webui/src_backend/air6-api.lua"
local file = assert(io.open(path, "r"))
local source = file:read("*a")
file:close()

local function extract(first, last)
    local from = assert(source:find(first, 1, true))
    local to = assert(source:find(last, from + #first, true))
    return source:sub(from, to - 1)
end

local save_source = extract("function RF_LOCK.save_auto_preference(", "\nend") .. "\nend"
local route_source = extract('elseif action == "optimize_cellular" then', '\nelseif action == "ota_action" then')
route_source = route_source:gsub("^elseif ", "if ", 1) .. "\nend"

local function fixture(options)
    local calls = {}
    local responses = {}
    local uci = {}
    local exit_signal = {}
    local env = {
        RF_LOCK = {},
        uci_mod = { cursor = function() return uci end },
        action = "optimize_cellular",
        body = { preset = "prefer_100m", enabled = options.enabled, arfcn = 516000 },
        tostring = tostring,
        collect_modem_cached = function(fresh)
            assert(fresh == false)
            return { mccmnc = "46000" }
        end,
        default_nr_sa_epbseh_for_sim = function(plmn)
            assert(plmn == "46000")
            return "080000850000010000007000"
        end,
        perform_cell_scan = function(mode)
            assert(mode == "fast")
            return { modem = { cellLocked = true, arfcn = 533070, pci = 24 } }
        end,
        os = { exit = function() error(exit_signal) end },
        send_json = function(status, data)
            responses[#responses + 1] = { status = status, data = data }
        end,
    }
    setmetatable(env, {
        __index = function(_, key) error("unexpected dependency during preference save " .. key) end,
    })
    function uci:get(config, section)
        assert(config == "network" and section == "rf_lock")
        return options.has_section and "rf_lock" or nil
    end
    function uci:set(config, section, key, value)
        assert(config == "network" and section == "rf_lock")
        calls[#calls + 1] = value and { key, value } or { key }
        return key ~= options.fail_key
    end
    function uci:commit(config)
        assert(config == "network")
        calls[#calls + 1] = { "commit" }
        return not options.fail_commit
    end
    setfenv(assert(loadstring(save_source)), env)()
    local route = setfenv(assert(loadstring(route_source)), env)
    local ok, err = pcall(route)
    assert(ok or err == exit_signal, tostring(err))
    assert(#responses == 1, "route must send a single response")
    return calls, responses[1]
end

local calls, reply = fixture({ has_section = true })
assert(#calls == 2 and calls[1][1] == "auto_prefer_100m" and calls[1][2] == "1")
assert(calls[2][1] == "commit")
assert(reply.status == 200 and reply.data.ok == true)
assert(reply.data.scan.modem.autoPrefer100m == true)
assert(reply.data.scan.modem.cellLocked == true and reply.data.scan.modem.arfcn == 533070)

calls, reply = fixture({})
assert(#calls == 3 and #calls[1] == 1 and calls[1][1] == "rf_lock")
assert(calls[2][1] == "auto_prefer_100m" and calls[2][2] == "1")
assert(calls[3][1] == "commit" and reply.data.ok == true)

calls, reply = fixture({ has_section = true, enabled = false })
assert(#calls == 2 and calls[1][1] == "auto_prefer_100m" and calls[1][2] == "0")
assert(reply.status == 200 and reply.data.scan.modem.autoPrefer100m == false)
assert(reply.data.scan.modem.cellLocked == true and reply.data.scan.modem.pci == 24)

calls, reply = fixture({ has_section = true, fail_key = "auto_prefer_100m" })
assert(#calls == 1 and reply.status >= 400 and reply.data.ok == false)
calls, reply = fixture({ fail_key = "rf_lock" })
assert(#calls == 1 and reply.status >= 400 and reply.data.ok == false)
calls, reply = fixture({ has_section = true, fail_commit = true })
assert(#calls == 2 and reply.status >= 400 and reply.data.ok == false)
print("EG preference-only API fixture passed")
