-- Run with Lua 5.1+ or LuaJIT. No UCI, root privileges or network required.
local base = arg[0]:match("^(.*/)") or "./"
local m = assert(loadfile(base .. "air6-native-ipv6"))("__test")
local function copy(t)
	if type(t) ~= "table" then return t end
	local c = {}; for k, v in pairs(t) do c[k] = copy(v) end; return c
end
local function eq(a, b)
	if type(a) ~= "table" or type(b) ~= "table" then return a == b end
	for k, v in pairs(a) do if not eq(v, b[k]) then return false end end
	for k in pairs(b) do if a[k] == nil then return false end end
	return true
end
local function fixture()
	local e = {writes=0, reloads=0, db={
		network={lan={proto="static",ip6assign="60"},wan={proto="ql_datacall",iptype="3"}},
		dhcp={lan={interface="lan",ra="disabled",dhcpv6="disabled"},dnsmasq={filter_aaaa="1"}},
		openclash={config={ipv6_enable="0"}},
	}}
	e.orig = copy(e.db)
	e.wan = {proto="ql_datacall",up=true,route={{target="::",mask=0}},
		["ipv6-prefix"]={{class="wan",mask=64,address="2001:db8:1::",assigned={}}}}
	e.p = e.wan["ipv6-prefix"][1]
	e.lan = {up=true,["ipv6-prefix-assignment"]={}}
	e.cursor = function()
		local staged = copy(e.db)
		return {
			get=function(_, c, s, k) return staged[c][s][k] end,
			changes=function() return e.pending and {other={}} or {} end,
			set=function(_, c, s, k, v) staged[c][s][k]=v; return true end,
			delete=function(_, c, s, k) staged[c][s][k]=nil; return true end,
			commit=function(_, c)
				if e.fail == c then e.fail=nil; return false end
				e.writes=e.writes+1; e.db[c]=staged[c]; return true
			end,
		}
	end
	e.status = function(n) return e[n] end
	e.daemon = function() return not e.daemonDown end
	e.load = function() return copy(e.backup) end
	e.save = function(x) if e.full then return false end; e.backup=copy(x); return true end
	e.clear = function() e.backup=nil; return true end
	e.sleep = function() end
	e.reload = function()
		e.reloads=e.reloads+1
		if e.fail == "reload" then e.fail=nil; return false end
		if not e.timeout and e.db.network.lan.ip6assign=="64" then
			e.p.assigned.lan={mask=64,address=e.p.address}
			e.lan["ipv6-prefix-assignment"]={copy(e.p.assigned.lan)}
		end
		return true
	end
	return e
end
local n=0
local function test(label, fn)
	local ok, err=pcall(fn, fixture())
	assert(ok, label .. ": " .. tostring(err)); n=n+1
end
local function blocked(label, change)
	test(label,function(e)
		change(e)
		local before=copy(e.db)
		assert(not pcall(m.run,e,"apply"))
		assert(eq(e.db,before) and not e.backup and e.writes==0 and e.reloads==0)
	end)
end
blocked("no prefix",function(e) e.wan["ipv6-prefix"]={} end)
blocked("ULA only",function(e) e.p.address="fd00:1::" end)
blocked("different class",function(e) e.p.class="wan6" end)
blocked("no default",function(e) e.wan.route={} end)
blocked("WAN down",function(e) e.wan.up=false end)
blocked("expired",function(e) e.p.preferred=0 end)
blocked("different length",function(e) e.p.mask=56 end)
blocked("ambiguous prefixes",function(e) e.wan["ipv6-prefix"][2]=copy(e.p) end)
blocked("assigned to guest",function(e) e.p.assigned.guest={mask=64} end)
blocked("IPv4 only",function(e) e.db.network.wan.iptype="1" end)
blocked("disabled delegation",function(e) e.db.network.wan.delegate="0" end)
blocked("foreign protocol",function(e) e.db.network.wan.proto="dhcp" end)
blocked("relay",function(e) e.db.dhcp.lan.ra="relay" end)
blocked("custom prefix class",function(e) e.db.network.lan.ip6class={"local","wan"} end)
blocked("custom SLAAC",function(e) e.db.dhcp.lan.ra_slaac="0" end)
blocked("custom subnet",function(e) e.db.network.lan.ip6hint="a" end)
blocked("pending UCI",function(e) e.pending=true end)
blocked("no snapshot space",function(e) e.full=true end)
test("read-only operations",function(e)
	assert(m.run(e,"plan"):match("ip6class"))
	assert(not pcall(m.run,e,"check"))
	assert(not e.backup and e.writes==0 and e.reloads==0)
end)
test("apply, reapply, roll back",function(e)
	m.run(e,"apply")
	assert(eq(e.db.network.lan.ip6class,{"wan"}) and e.db.network.lan.ip6assign=="64")
	assert(e.db.dhcp.lan.ra_slaac=="1" and e.db.dhcp.lan.ra=="server" and e.db.dhcp.lan.dhcpv6=="server")
	assert(eq(e.db.network.wan,e.orig.network.wan))
	assert(eq(e.db.openclash,e.orig.openclash) and eq(e.db.dhcp.dnsmasq,e.orig.dhcp.dnsmasq))
	m.run(e,"check"); m.run(e,"apply")
	assert(e.writes==2 and e.reloads==1)
	e.db.network.lan.mtu="1500"; e.orig.network.lan.mtu="1500"
	m.run(e,"rollback")
	assert(eq(e.db,e.orig) and e.backup==nil)
end)
test("drift",function(e)
	m.run(e,"apply"); e.db.dhcp.lan.ra="relay"
	local current=copy(e.db); assert(not pcall(m.run,e,"rollback"))
	assert(e.backup and eq(e.db,current))
end)
test("unknown saved keys",function(e)
	m.run(e,"apply"); e.backup.changes[1].key="dns"
	assert(not pcall(m.run,e,"rollback") and e.writes==2)
end)
test("renumber without hard-coding",function(e)
	m.run(e,"apply"); e.p.address="2001:db8:2::"
	assert(not m.ready(e.wan,e.lan)); e.reload()
	assert(m.ready(e.wan,e.lan) and e.writes==2)
end)
for _, phase in ipairs({"network","dhcp","reload","timeout","daemonDown"}) do
	test(phase .. " failure restores previous keys",function(e)
		e.fail=phase
		e.timeout=phase=="timeout"; e.daemonDown=phase=="daemonDown"
		assert(not pcall(m.run,e,"apply"))
		assert(eq(e.db,e.orig) and not e.backup)
	end)
end
print("PASS: " .. n .. " native IPv6 cases")
