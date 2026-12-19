#!/usr/bin/env python3
"""Imports the contract against the exact runner Studionet executes and writes its ABI schema.

`genvm-lint 0.11.0` cannot unpack the `.zip` runners of GenVM v0.4, so `genvm-lint validate` and `genvm-lint schema`
do not work for this contract. This does the same job with the SDK itself."""

import json
import os
import sys
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTRACT = ROOT / "contracts" / "casebook.py"
OUTPUT = ROOT / "abi" / "casebook.abi.json"
GENVM_VERSION = os.environ.get("GENVM_VERSION", "v0.6.0-rc16")


def main() -> int:
    from gltest.direct.sdk_loader import setup_sdk_paths

    setup_sdk_paths(CONTRACT, GENVM_VERSION)
    # The SDK imports the host functions at load time. Nothing calls them while a schema is being read.
    wasi = types.ModuleType("_genlayer_wasi")
    wasi.__getattr__ = lambda name: lambda *args, **kwargs: None
    sys.modules["_genlayer_wasi"] = wasi
    os.environ["GENERATING_DOCS"] = "true"

    import importlib.util

    from genlayer._internal.get_schema import get_schema

    spec = importlib.util.spec_from_file_location("casebook_contract", CONTRACT)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)

    schema = get_schema(module.Casebook)
    methods = schema["methods"]
    reads = sorted(n for n, m in methods.items() if m.get("readonly"))
    writes = sorted(n for n, m in methods.items() if not m.get("readonly"))
    payable = sorted(n for n, m in methods.items() if m.get("payable"))
    OUTPUT.parent.mkdir(exist_ok=True)
    OUTPUT.write_text(json.dumps(schema, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(f"schema ok: {len(methods)} methods ({len(reads)} view, {len(writes)} write, payable: {', '.join(payable)})")
    print(f"written to {OUTPUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
