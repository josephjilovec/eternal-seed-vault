"""Independent reader checks plus actual Node-to-Python data exchange."""
import hashlib
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("legacy_reader", ROOT / "scripts/legacy_reader.py")
reader = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(reader)


class LegacyReaderTests(unittest.TestCase):
    def test_known_empty(self):
        digest = hashlib.sha256(b"").hexdigest().upper()
        self.assertEqual(reader.decode(f"ESV100000000{digest}    \n".encode()), b"")

    def test_invalid_header(self):
        with self.assertRaises(ValueError):
            reader.decode(b"ESV1\n")

    def test_cross_runtime_roundtrip(self):
        with tempfile.TemporaryDirectory(prefix="esv interoperability ") as folder:
            folder = Path(folder)
            original = folder / "binary sample.bin"
            original.write_bytes(bytes(range(256)) * 3)
            archive, records, output = [folder / n for n in ("archive.json", "records.txt", "restored.bin")]
            subprocess.run(["node", str(ROOT / "dist/cli.js"), "create", str(archive), str(original)], check=True, capture_output=True)
            subprocess.run(["node", str(ROOT / "dist/cli.js"), "export-legacy", str(archive), original.name, str(records)], check=True, capture_output=True)
            result = subprocess.run([sys.executable, str(ROOT / "scripts/legacy_reader.py"), str(records), "--output", str(output)], check=True, capture_output=True, text=True)
            self.assertEqual(output.read_bytes(), original.read_bytes())
            self.assertEqual(json.loads(result.stdout)["sha256"], hashlib.sha256(original.read_bytes()).hexdigest())
            self.assertNotEqual(subprocess.run([sys.executable, str(ROOT / "scripts/legacy_reader.py"), str(records), "--output", str(output)], capture_output=True).returncode, 0)
            invalid = bytearray(records.read_bytes())
            invalid[90] = ord("F") if invalid[90] != ord("F") else ord("0")
            with self.assertRaises(ValueError):
                reader.decode(invalid)


if __name__ == "__main__":
    unittest.main()
