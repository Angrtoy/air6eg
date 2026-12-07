import os
from pathlib import Path
import subprocess
import tempfile
import unittest


START = Path(__file__).resolve().parents[1] / "webui/ota/runtime/start.sh"
NETWATCH = START.with_name("air6-netwatch")
RF_START = "# 3. Restore an explicit manual policy"
RF_END = 'log "registration=$reg"'
MOCK_MODEM = r"""
set -u
sleep() { :; }
log() { :; }
mipc_timed() { :; }
uci() {
    case "$3" in
        *.cell_lock_persist) printf '%s\n' "${PERSIST:-}" ;;
        *.imsi) printf '%s\n' "${PERSIST_SIM:-}" ;;
        *.cell_arfcn) printf '%s\n' "${PERSIST_ARFCN:-}" ;;
        *.cell_pci) printf '%s\n' "${PERSIST_PCI:-}" ;;
        *.cell_lock_type) printf '%s\n' "${PERSIST_MODE:-}" ;;
        *.cell_act) printf '%s\n' "${PERSIST_ACT:-}" ;;
        *.lock_source) printf '%s\n' "${PERSIST_SOURCE:-}" ;;
        *.auto_prefer_100m) printf '%s\n' "${OPT_IN:-}" ;;
    esac
}
at() {
    printf '%s\n' "$1" >>"$FIXTURE/commands"
    case "$1" in
        AT+EMMCHLCK\?)
            if [ -f "$FIXTURE/lock" ]; then
                cat "$FIXTURE/lock"
            else
                printf '%s\n' "${INITIAL_LOCK-+EMMCHLCK: 0}"
            fi ;;
        AT+EMMCHLCK=1,*)
            printf '%s\n' "${TRIAL_LOCK-+EMMCHLCK: ${1#AT+EMMCHLCK=}}" >"$FIXTURE/lock"
            : >"$FIXTURE/attempted"
            printf '%s\n' "${SET_ACK-OK}" ;;
        AT+EMMCHLCK=0)
            [ "${CLEAR_FAIL:-0}" = 1 ] && return 0
            printf '%s\n' '+EMMCHLCK: 0' >"$FIXTURE/lock" ;;
        AT+C5GREG\?)
            if [ ! -f "$FIXTURE/attempted" ] || [ "${CANDIDATE_REG:-1}" = 1 ]; then
                echo '+C5GREG: 2,1'
            fi ;;
        AT+CEREG\?) echo '+CEREG: 2,1' ;;
        AT+EPBSEH\?)
            printf '%s\n' "${MASK_REPLY-+EPBSEH: \"00000002\",\"00000080\",\"0800008500000300\",\"080000850000010000007000\"}" ;;
        AT+EDMFAPP=6,4)
            if [ -f "$FIXTURE/attempted" ]; then
                candidate="${CANDIDATE_PCC-+EDMFAPP: 6,4,\"NR PCC\",41,23,504990,11}"
                [ ! -f "$FIXTURE/candidate-signal" ] || candidate="${CANDIDATE_AFTER-$candidate}"
                printf '%s\n' "$candidate"
            else
                baseline="${BASELINE_PCC-+EDMFAPP: 6,4,\"NR PCC\",41,42,533070,8}"
                [ ! -f "$FIXTURE/baseline-signal" ] || baseline="${BASELINE_AFTER-$baseline}"
                printf '%s\n' "$baseline"
                printf '%s\n' "${SCC:-}"
            fi ;;
        AT+EDMFAPP=6,10)
            if [ -f "$FIXTURE/attempted" ]; then
                : >"$FIXTURE/candidate-signal"
                printf '%s\n' "${CANDIDATE_SIGNAL-+EDMFAPP: 6,10,\"NR PCC\",0,0,-95}"
            else
                : >"$FIXTURE/baseline-signal"
                printf '%s\n' "${BASELINE_SIGNAL-+EDMFAPP: 6,10,\"NR PCC\",0,0,-90}"
            fi ;;
    esac
}
carrier="${CARRIER:-CMCC}"
imsi=SIM_A
sim_changed="${SIM_CHANGED:-0}"
apn=""
worker="$FIXTURE/worker"
"""


class BootAnchorTests(unittest.TestCase):
    def boot(self, marker=None, **options):
        source = START.read_text()
        code = source[source.index(RF_START) : source.index(RF_END)]
        masks = source[source.index("normalize_nr_epbseh()") : source.index("intersect_nr_epbseh()")]
        code = code.replace(
            "auto_anchor_file=/tmp/air6-auto-100m.active",
            'auto_anchor_file="$FIXTURE/anchor"',
        )
        with tempfile.TemporaryDirectory() as temp:
            fixture = Path(temp)
            stamp = fixture / "anchor"
            if marker is not None:
                stamp.write_text(marker + "\n")
            result = subprocess.run(
                ["sh", "-s"],
                input=MOCK_MODEM + "\n" + masks + code + '\nprintf "%s\\n" "$reg"\n',
                env={**os.environ, "FIXTURE": temp, **options},
                capture_output=True,
                text=True,
                check=True,
                timeout=10,
            )
            self.assertEqual(result.stderr, "")
            commands = (fixture / "commands").read_text().splitlines()
            return commands, stamp.read_text().strip() if stamp.exists() else None, result.stdout.strip()

    def test_only_confirmed_sim_change_invalidates_band_mask(self):
        source = START.read_text()
        code = source[source.index('last=$(cat "$state/last_imsi"') : source.index('log "SIM ready')]
        code = code.replace("/etc/air6-ota/nr_epbseh", '"$state/nr_epbseh"')
        for previous, current, keep_mask in (("", "SIM_A", True), ("SIM_A", "SIM_A", True),
                                             ("SIM_A", "", True), ("SIM_A", "SIM_B", False)):
            with self.subTest(previous=previous, current=current), tempfile.TemporaryDirectory() as temp:
                fixture = Path(temp)
                last = fixture / "last_imsi"
                mask = fixture / "nr_epbseh"
                if previous:
                    last.write_text(previous)
                mask.write_text("080000850000010000007000")
                result = subprocess.run(
                    ["sh", "-s"], input='set -u\nlog() { printf "%s\\n" "$*"; }\n' + code,
                    env={**os.environ, "state": temp, "imsi": current, "carrier": "CMCC", "plmn": "46000"},
                    capture_output=True, text=True, check=True, timeout=10,
                )
                self.assertNotIn("SIM_A", result.stdout)
                self.assertNotIn("SIM_B", result.stdout)
                self.assertEqual(mask.exists(), keep_mask)
                self.assertEqual(last.read_text().strip(), current or previous)

    def test_opt_in_is_exact(self):
        for setting in ("", "0", "true"):
            with self.subTest(setting=setting):
                commands, marker, registered = self.boot(OPT_IN=setting)
                self.assertEqual(registered, "1")
                self.assertNotIn("AT+EDMFAPP=6,4", commands)
                self.assertFalse(any(cmd.startswith("AT+EMMCHLCK=") for cmd in commands))
                self.assertIsNone(marker)

    def test_confirmed_target_accepts_lost_ack_and_different_bandwidth_code(self):
        commands, marker, registered = self.boot(
            OPT_IN="1", SET_ACK="", CANDIDATE_PCC='+EDMFAPP: 6,4,"NR PCC",41,23,504990,12'
        )
        self.assertEqual((marker, registered), ("504990", "1"))
        self.assertIn("AT+EMMCHLCK=1,11,0,504990,,2", commands)
        self.assertNotIn("AT+EMMCHLCK=0", commands)

    def test_six_db_and_absolute_thresholds_are_inclusive(self):
        for baseline, candidate, accepted in ((-90, -96, True), (-90, -97, False),
                                                (-105, -108, True), (-105, -109, False), (-70, -91, False)):
            with self.subTest(baseline=baseline, candidate=candidate):
                commands, marker, registered = self.boot(
                    OPT_IN="1",
                    BASELINE_SIGNAL=f'+EDMFAPP: 6,10,"NR PCC",0,0,{baseline}',
                    CANDIDATE_SIGNAL=f'+EDMFAPP: 6,10,"NR PCC",0,0,{candidate}',
                )
                self.assertEqual(registered, "1")
                self.assertEqual(marker, "504990" if accepted else None)
                self.assertEqual("AT+EMMCHLCK=0" in commands, not accepted)

    def test_candidate_registration_requires_target_identity_bandwidth_and_signal(self):
        for option in (
            {"CANDIDATE_REG": "0"},
            {"CANDIDATE_PCC": ""},
            {"CANDIDATE_PCC": '+EDMFAPP: 6,4,"NR PCC",78,23,504990,11'},
            {"CANDIDATE_PCC": '+EDMFAPP: 6,4,"NR PCC",41,23,533070,11'},
            {"CANDIDATE_PCC": '+EDMFAPP: 6,4,"NR PCC",41,23,504990,10'},
            {"CANDIDATE_SIGNAL": ""},
            {"CANDIDATE_SIGNAL": '+EDMFAPP: 6,10,"NR PCC",0,0,-200'},
            {"CANDIDATE_AFTER": '+EDMFAPP: 6,4,"NR PCC",41,24,504990,11'},
        ):
            with self.subTest(option=option):
                commands, marker, registered = self.boot(OPT_IN="1", **option)
                self.assertIsNone(marker)
                self.assertEqual(registered, "1")
                self.assertIn("AT+EMMCHLCK=0", commands)
                self.assertEqual(commands.count("AT+CFUN=4"), 2)
                self.assertNotIn("AT+ECELL", commands)

    def test_no_authoritative_baseline_or_active_ca_preserves_selection(self):
        for option in (
            {"BASELINE_PCC": ""},
            {"BASELINE_PCC": '+EDMFAPP: 6,4,"NR PCC",41,42,533070,255'},
            {"BASELINE_PCC": '+EDMFAPP: 6,4,"NR PCC",41,42,533070,12'},
            {"BASELINE_PCC": '+EDMFAPP: 6,4,"NR PCC",41,42,504990,8'},
            {"BASELINE_SIGNAL": ""},
            {"BASELINE_AFTER": '+EDMFAPP: 6,4,"NR PCC",41,43,533070,8'},
            {"SCC": '+EDMFAPP: 6,4,"NR SCC 0",2,1,41,23,504990,11,0,0,0,0,0,10'},
            {"MASK_REPLY": ""},
            {"MASK_REPLY": '+EPBSEH: "00000002","00000080","00000000","000000000000010zz"'},
            {"MASK_REPLY": '+EPBSEH: "00000002","00000080","00000000","0000000000000000"'},
        ):
            with self.subTest(option=option):
                commands, marker, registered = self.boot(OPT_IN="1", **option)
                self.assertEqual((marker, registered), (None, "1"))
                self.assertFalse(any(cmd.startswith("AT+EMMCHLCK=") for cmd in commands))

    def test_short_valid_mask_still_allows_n41(self):
        commands, marker, registered = self.boot(
            OPT_IN="1", MASK_REPLY='+EPBSEH: "00000002","00000080","00000000","0000000000000100"'
        )
        self.assertEqual((marker, registered), ("504990", "1"))
        self.assertIn("AT+EMMCHLCK=1,11,0,504990,,2", commands)

    def test_default_recovers_only_authoritatively_owned_automatic_lock(self):
        for live, cleared, marker_expected in (
            ("+EMMCHLCK: 1,11,41,504990,-1,2", True, None),
            ("+EMMCHLCK: 1,11,41,504990,24,2", False, None),
            ("+EMMCHLCK: 1,11,41,504990,", False, "504990"),
            ("", False, "504990"),
            ("+EMMCHLCK: 0", False, None),
        ):
            with self.subTest(live=live):
                commands, marker, _ = self.boot(marker="504990", INITIAL_LOCK=live)
                self.assertEqual("AT+EMMCHLCK=0" in commands, cleared)
                self.assertEqual(marker, marker_expected)

    def test_manual_lock_is_restored_only_for_owned_sim_on_known_unlocked_modem(self):
        manual = dict(
            PERSIST="1", PERSIST_SIM="SIM_A", PERSIST_ARFCN="533070",
            PERSIST_PCI="0", PERSIST_MODE="0", PERSIST_SOURCE="manual", OPT_IN="1",
        )
        commands, marker, registered = self.boot(**manual)
        self.assertIn("AT+EMMCHLCK=1,11,0,533070,0,0", commands)
        self.assertNotIn("AT+EMMCHLCK=0", commands)
        self.assertIsNone(marker)
        self.assertEqual(registered, "1")
        for live in ("", "+EMMCHLCK: 1,11,41,504990,-1,2"):
            with self.subTest(live=live):
                commands, marker, _ = self.boot(INITIAL_LOCK=live, **manual)
                self.assertFalse(any(cmd.startswith("AT+EMMCHLCK=") for cmd in commands))
                self.assertIsNone(marker)
        manual.update(PERSIST_SIM="SIM_B", OPT_IN="0")
        commands, _, _ = self.boot(**manual)
        self.assertFalse(any(cmd.startswith("AT+EMMCHLCK=") for cmd in commands))

    def test_arbitrary_automatic_target_is_preserved_without_guessing_band(self):
        commands, marker, registered = self.boot(
            OPT_IN="1", PERSIST="1", PERSIST_SIM="SIM_A", PERSIST_ARFCN="516000", PERSIST_SOURCE="auto_100m"
        )
        self.assertEqual((marker, registered), (None, "1"))
        self.assertFalse(any(cmd.startswith("AT+EMMCHLCK=") for cmd in commands))

    def test_confirmed_legacy_automatic_lock_yields_to_saved_manual(self):
        commands, marker, registered = self.boot(
            marker="504990", INITIAL_LOCK="+EMMCHLCK: 1,11,41,504990,-1,2", OPT_IN="1",
            PERSIST="1", PERSIST_SIM="SIM_A", PERSIST_ARFCN="533070", PERSIST_SOURCE="manual",
        )
        self.assertEqual((marker, registered), (None, "1"))
        self.assertLess(commands.index("AT+EMMCHLCK=0"), commands.index("AT+EMMCHLCK=1,11,0,533070,,2"))

    def test_explicit_opt_in_without_a_saved_lock_evaluates_operator_target(self):
        commands, marker, registered = self.boot(
            OPT_IN="1", CARRIER="CU", CANDIDATE_PCC='+EDMFAPP: 6,4,"NR PCC",78,23,633984,11',
        )
        self.assertEqual((marker, registered), ("633984", "1"))
        self.assertIn("AT+EMMCHLCK=1,11,0,633984,,2", commands)

    def test_n77_signal_does_not_authorize_an_n78_target(self):
        commands, marker, registered = self.boot(
            OPT_IN="1", CARRIER="CU", CANDIDATE_PCC='+EDMFAPP: 6,4,"NR PCC",77,23,633984,11',
        )
        self.assertEqual((marker, registered), (None, "1"))
        self.assertIn("AT+EMMCHLCK=0", commands)

    def test_failed_release_retains_recovery_marker_without_claiming_registration(self):
        for live_after_set, cleared in (
            ("+EMMCHLCK: 1,11,41,504990,,2", True),
            ("+EMMCHLCK: 1,11,41,504990,", False),
            ("", False),
        ):
            with self.subTest(live_after_set=live_after_set):
                commands, marker, registered = self.boot(
                    OPT_IN="1", CLEAR_FAIL="1", CANDIDATE_SIGNAL="", TRIAL_LOCK=live_after_set
                )
                self.assertEqual((marker, registered), ("504990", "0"))
                self.assertEqual("AT+EMMCHLCK=0" in commands, cleared)


class WatchdogAnchorTests(unittest.TestCase):
    def recover(self, marker="504990", **options):
        source = NETWATCH.read_text()
        code = source[source.index("auto_anchor_readback()") : source.index("heal_detached_modem()")]
        code = code.replace("/tmp/air6-auto-100m.active", '$FIXTURE/anchor')
        code = code.replace("/tmp/air6-nr-worker.lock", '"$FIXTURE/worker"')
        with tempfile.TemporaryDirectory() as temp:
            fixture = Path(temp)
            stamp = fixture / "anchor"
            if marker is not None:
                stamp.write_text(marker + "\n")
            result = subprocess.run(
                ["sh", "-s"],
                input=MOCK_MODEM + "\n" + code + '\nrelease_owned_auto_anchor\n',
                env={**os.environ, "FIXTURE": temp, **options},
                capture_output=True,
                text=True,
                timeout=10,
            )
            self.assertEqual(result.stderr, "")
            command_log = fixture / "commands"
            commands = command_log.read_text().splitlines() if command_log.exists() else []
            return commands, stamp.read_text().strip() if stamp.exists() else None, result.returncode

    def test_watchdog_releases_only_current_verified_mode_2(self):
        for marker, live, expected in (
            (None, "+EMMCHLCK: 1,11,41,504990,,2", False),
            ("invalid", "+EMMCHLCK: 1,11,41,504990,,2", False),
            ("504990", "+EMMCHLCK: 1,11,41,504990,,2", True),
            ("504990", "+EMMCHLCK: 1,11,41,504990,-1,2", True),
            ("504990", "+EMMCHLCK: 1,11,41,504990,,0", False),
            ("504990", "+EMMCHLCK: 1,11,41,504990,23,2", False),
            ("504990", "+EMMCHLCK: 1,11,41,504990,", False),
            ("504990", "+EMMCHLCK: 1,11,41,533070,,2", False),
            ("504990", "+EMMCHLCK: 1,11,41,504990,,2\n+CME ERROR: 3", False),
            ("504990", "", False),
        ):
            with self.subTest(marker=marker, live=live):
                commands, recorded, code = self.recover(marker, INITIAL_LOCK=live)
                self.assertEqual("AT+EMMCHLCK=0" in commands, expected)
                self.assertEqual(code, 0 if expected else 1)
                self.assertEqual(recorded, None if expected else marker)

    def test_watchdog_keeps_saved_manual_policy_with_exact_same_live_identity(self):
        commands, marker, code = self.recover(
            INITIAL_LOCK="+EMMCHLCK: 1,11,41,504990,,2", PERSIST="1", PERSIST_SOURCE="manual",
        )
        self.assertEqual((commands, marker, code), ([], "504990", 1))

    def test_watchdog_requires_unlocked_readback_to_drop_recovery_record(self):
        commands, marker, code = self.recover(
            INITIAL_LOCK="+EMMCHLCK: 1,11,41,504990,,2", CLEAR_FAIL="1",
        )
        self.assertIn("AT+EMMCHLCK=0", commands)
        self.assertEqual((marker, code), ("504990", 1))


if __name__ == "__main__":
    unittest.main()
