"""Exercise EG production mask helpers with simulated modem responses."""
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BOOT = (ROOT / "webui/ota/runtime/start.sh").read_text()
API = (ROOT / "webui/src_backend/air6-api.lua").read_text()
BOOT_MASK = BOOT[
    BOOT.index("normalize_nr_epbseh() {"):BOOT.index("# Persistent modem NVRAM provisioning")
].replace("/etc/air6-ota/nr_epbseh", '"$MASK_FILE"')
API_MASK = API[
    API.index("function RF_LOCK.normalize_nr_mask"):API.index("local function perform_cell_scan")
]
LUA = os.environ.get("LUA5_1") or shutil.which("lua5.1") or shutil.which("lua")
ALL = "080000850000010000007000"
DEFAULT = "080000850000010000006000"
N28_N41_N79 = "080000000000010000004000"
N41 = "0000000000000100"


def reply(nr, lte="0000008100000300"):
    return f'+EPBSEH: "00000002", "00000080", "{lte}", "{nr.upper()}"\nOK'


class EgBootMask(unittest.TestCase):
    def run_boot(self, *, saved=None, capacity=ALL, before=N41, after=None):
        with tempfile.TemporaryDirectory() as directory:
            tmp = Path(directory)
            patch_path = tmp / "nr_epbseh"
            if saved is not None:
                patch_path.write_text(saved)
            env = dict(os.environ, CASE_DIR=directory, CAP=reply(capacity), BEFORE=reply(before),
                       AFTER=reply(after or N28_N41_N79), MASK_FILE=str(patch_path))
            test = f'''
{BOOT_MASK}
target_nr_epbseh={DEFAULT}
log() {{ printf '%s\n' "$*" >&2; }}
at() {{
    case "$1" in
        'AT+EPBSEH=?') printf '%s\n' "$CAP" ;;
        'AT+EPBSEH?')
            if [ -s "$CASE_DIR/set" ]; then printf '%s\n' "$AFTER"
            else printf '%s\n' "$BEFORE"; fi ;;
        AT+EPBSEH=*) printf '%s\n' "$1" >>"$CASE_DIR/set" ;;
        *) exit 99 ;;
    esac
}}
sync_post_nr_epbseh
'''
            result = subprocess.run(["/bin/sh", "-c", test], env=env, capture_output=True, text=True)
            setters = tmp / "set"
            return result, setters.read_text() if setters.exists() else "", (
                patch_path.read_text() if patch_path.exists() else None
            )

    def test_saved_n28_n41_n79_keeps_current_lte(self):
        saved = N28_N41_N79.upper() + "\n"
        result, setters, on_disk = self.run_boot(saved=saved)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(setters, f'AT+EPBSEH="00000002","00000080","0000008100000300","{N28_N41_N79}"\n')
        self.assertEqual(on_disk, saved)

    def test_current_shortened_mask_is_idempotent(self):
        result, setters, _ = self.run_boot(saved=N41 + "\n")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(setters, "")

    def test_unsupported_saved_band_keeps_current_mask(self):
        result, setters, _ = self.run_boot(saved=N28_N41_N79 + "\n", capacity=N41)
        self.assertEqual(result.returncode, 1, result.stderr)
        self.assertEqual(setters, "")

    def test_invalid_saved_mask_uses_supported_operator_default(self):
        result, setters, _ = self.run_boot(saved=N41 + "\n" + N41 + "\n",
                                           capacity=N28_N41_N79, after=N28_N41_N79)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn(N28_N41_N79, setters)
        self.assertIn("invalid saved NR mask", result.stderr)

    def test_zero_or_unknown_capability_skips_setter(self):
        for capability in ("00000000", "unsupported"):
            with self.subTest(capability=capability):
                result, setters, _ = self.run_boot(capacity=capability)
                self.assertEqual(result.returncode, 1, result.stderr)
                self.assertEqual(setters, "")

    def test_failed_readback_is_reported_without_changing_saved_mask(self):
        saved = N28_N41_N79 + "\n"
        result, setters, disk = self.run_boot(saved=saved, after=N41)
        self.assertEqual(result.returncode, 1)
        self.assertIn("not confirmed", result.stderr)
        self.assertIn(N28_N41_N79, setters)
        self.assertEqual(disk, saved)


@unittest.skipUnless(LUA, "Lua interpreter unavailable")
class EgApiMask(unittest.TestCase):
    def exercise(self, asserts):
        script = '''
local RF_LOCK = {}
local function trim(s) return s:match("^%s*(.-)%s*$") end
local writes, saved, make_dir = {}, nil, 0
local locked, persist_failure, reject, partial, reject_restore = false, false, false, false, false
local cur, caps = "0000000000000100", "080000850000010000007000"
local lte = "0000008100000300"
local function reply(mask)
    return ('+EPBSEH: "00000002", "00000080", "%s", "%s"\\nOK'):format(lte, mask)
end
local duplicate
local function at_cmd(command)
    if command == "AT+EPBSEH?" then
        if duplicate then return reply(cur) .. "\\n" .. reply(cur) end
        return reply(cur)
    end
    if command == "AT+EPBSEH=?" then return reply(caps) end
    local mask = command:match(',"([%da-f]+)"$')
    assert(mask, command)
    writes[#writes + 1] = command
    if partial and #writes == 1 then cur = "08000000"
    elseif not reject and not reject_restore then cur = mask end
    return ""
end
local function read_file_str() return saved end
local function write_file_atomic(path, contents)
    assert(path == "/etc/air6-ota/nr_epbseh")
    if persist_failure then return false end
    saved = contents
    return true
end
os.execute = function() make_dir = make_dir + 1; return 0 end
local nixio = { fs = { stat = function() return locked and {} or nil end } }
local function sleep_ms() error("unexpected registration delay") end
local function ensure_registration_and_wan() error("unexpected registration write") end
''' + API_MASK + asserts
        result = subprocess.run([LUA, "-"], input=script, text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_idempotent_for_short_readback_and_keeps_other_rats(self):
        self.exercise(f'''
local ok, changed = write_epbseh_fullband("{N41}", "trial")
assert(ok and not changed and #writes == 0 and saved == nil)
ok, changed = write_epbseh_fullband("{N28_N41_N79}")
assert(ok and changed and #writes == 1)
assert(writes[1] == 'AT+EPBSEH="00000002","00000080","0000008100000300","{N28_N41_N79}"')
assert(saved == "{N28_N41_N79}\\n")
''')

    def test_unsupported_and_malformed_masks_issue_no_at_setter(self):
        self.exercise(f'''
caps = cur
for _, bad in ipairs({{"{N28_N41_N79}", "ABCDEF1", "00000000"}}) do
    assert(not write_epbseh_fullband(bad))
end
duplicate, caps = true, "{ALL}"
assert(not write_epbseh_fullband("{N28_N41_N79}"))
duplicate, locked = false, true
assert(not write_epbseh_fullband("{N28_N41_N79}"))
assert(#writes == 0 and saved == nil and make_dir == 0)
''')

    def test_operator_default_uses_only_supported_bands(self):
        self.exercise(f'''
caps = "{N28_N41_N79}"
assert(write_epbseh_fullband("{DEFAULT}", "default_trial"))
assert(cur == caps and saved == nil and #writes == 1)
''')

    def test_failed_confirmation_keeps_prior_disk_state(self):
        self.exercise(f'''
saved, reject = "prior\\n", true
assert(not write_epbseh_fullband("{N28_N41_N79}"))
assert(saved == "prior\\n" and #writes == 1)
''')

    def test_partial_write_and_persistence_failure_attempt_rollback(self):
        self.exercise(f'''
saved, partial = "prior\\n", true
assert(not write_epbseh_fullband("{N28_N41_N79}"))
assert(saved == "prior\\n" and #writes == 2 and cur == "{N41}00000000")
writes, partial, persist_failure = {{}}, false, true
assert(not write_epbseh_fullband("{N28_N41_N79}"))
assert(saved == "prior\\n" and #writes == 2 and cur == "{N41}00000000")
''')

    def test_failed_rollback_is_reported(self):
        self.exercise(f'''
partial, reject_restore = true, true
local ok, _, _, outcome = write_epbseh_fullband("{N28_N41_N79}")
assert(not ok and outcome.recovery == "unconfirmed" and #writes == 2 and saved == nil)
''')

    def test_unsupported_or_unknown_capability_keeps_manual_lock(self):
        self.exercise('''
RF_LOCK.read_lock = function() return { locked = true } end
RF_LOCK.unlock = function() error("unexpected unlock") end
function default_nr_sa_epbseh_for_sim() return "080000850000010000006000" end
caps = "unsupported"
local ok = RF_LOCK.restore_defaults({ mccmnc = "46001", simReady = true, radioOn = true })
assert(not ok and #writes == 0 and saved == nil)
''')

    def test_band_trial_and_rollback_keep_saved_policy(self):
        self.exercise(f'''
saved = "prior\\n"
local ok, changed, previous = write_epbseh_fullband("{N28_N41_N79}", "trial")
assert(ok and changed and previous == "{N41}00000000" and saved == "prior\\n")
assert(write_epbseh_fullband(previous, "restore"))
assert(cur == previous and saved == "prior\\n")
''')


if __name__ == "__main__":
    unittest.main()
