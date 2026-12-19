#!/usr/bin/env python3
"""A local stand-in for Studionet, for rehearsing scripts/live_e2e.py before spending time on the network.

    pip install "genlayer-test[sim]==0.30.0"
    python tools/rehearsal_node.py                      # terminal 1
    RPC_URL=http://127.0.0.1:4000/api MIN_RPC_GAP_SECONDS=0 \
      QUICK_ANSWER_WINDOW=60 QUICK_APPEAL_WINDOW=60 python scripts/live_e2e.py   # terminal 2

It is `glsim` (five validators that really run the validator functions) with what glsim leaves out added on top:
attached value, GEN balances, outgoing transfers and a clock that moves. The model is a small rule-based stand-in and
web pages are canned, so a rehearsal proves the plumbing and the money, NOT how real models will judge.

Pinned to genlayer-test 0.30.0: it patches simulator internals."""

from __future__ import annotations

import argparse
import json
import re
from datetime import datetime, timezone

import glsim.engine as engine_module
import glsim.server as server
import glsim.tx_decoder as decoder
from glsim.consensus import ConsensusResult
from glsim.state import TxStatus
from glsim.tx_decoder import decode_genlayer_payload, decode_raw_transaction

EXHIBIT = "Apache License Version 2.0. Permission is hereby granted to use, reproduce and distribute the Work. " * 3


class Model:
    """Judges by keyword. `reverse_appeals` flips the verdict on appeal; `one_split` makes the first hearing end
    without consensus (no state change, status UNDETERMINED), so that the script's retry is exercised."""

    def __init__(self, reverse_appeals: bool, one_split: bool):
        self.reverse_appeals = reverse_appeals
        self.split = "armed" if one_split else "off"

    def reply(self, prompt: str) -> str:
        # genlayer-test parses a JSON string before the SDK does; encoding twice leaves the text the SDK expects
        return json.dumps(json.dumps(self.answer(prompt)))

    def answer(self, prompt: str) -> dict:
        if prompt.startswith("CASEBOOK DRAFTING REVIEW"):
            clash = "may ever vote" in prompt
            return {"coherent": not clash, "conflict": [1, 2] if clash else [], "why": "Rehearsal review."}
        if prompt.startswith("CASEBOOK CLERK"):
            return {"faithful": True, "why": "Rehearsal audit."}

        claim = re.search(r"<claim>(.*?)</claim>", prompt, re.S).group(1)
        verdict, article = ("DENIED", 2) if "second grant" in claim else ("UPHELD", 1)
        if "APPEAL bench" in prompt and self.reverse_appeals:
            verdict = "UPHELD" if verdict == "DENIED" else "DENIED"
        pleaded = {int(a) for g in re.findall(r'pleads="([\d,]+)"', prompt) for a in g.split(",")}
        decided = verdict != "UNSETTLED"
        rows = []
        for pid, old, arts in re.findall(r'<precedent id="(\d+)" verdict="(\w+)" articles="([\d,]*)">', prompt):
            live = decided and {int(a) for a in arts.split(",") if a} & (pleaded | {article})
            if not live:
                rows.append({"id": int(pid), "treatment": "NOT_APPLICABLE", "reason": ""})
            elif old == verdict:
                rows.append({"id": int(pid), "treatment": "FOLLOWED", "reason": ""})
            else:
                rows.append(
                    {"id": int(pid), "treatment": "DISTINGUISHED", "reason": "The facts differ in a material way."}
                )
        return {
            "verdict": verdict,
            "articles": [article] if decided else [],
            "precedents": rows,
            "holding": f"Article {article} decides claims of this kind on the licence and the grant record." if decided else "",
            "reasoning": "Rehearsal ruling.",
        }


def install(model: Model) -> None:
    pending = {"value": 0}

    def clock(engine, state, sim_config=None):
        engine.vm.warp(datetime.now(timezone.utc).isoformat())

    server._apply_time_context = clock

    # GenVM v0.4 (and genlayer-py 0.19) put the method name under the key ""; glsim 0.30 still reads "method".
    read_calldata = decoder.decode_calldata_bytes

    def read_v04_calldata(raw):
        out = read_calldata(raw)
        first = (out.get("args") or [None])[0] if out.get("method") is None else None
        if isinstance(first, dict) and "" in first:
            return {"method": first[""], "args": first.get("args", []), "kwargs": first.get("kwargs", {})}
        if "" in out:
            return {"method": out[""], "args": out.get("args", []), "kwargs": out.get("kwargs", {})}
        return out

    for module in (decoder, server, engine_module):
        if hasattr(module, "decode_calldata_bytes"):
            module.decode_calldata_bytes = read_v04_calldata

    original_create = server.SimEngine.__init__

    def create(self, *args, **kwargs):
        original_create(self, *args, **kwargs)
        engine = self
        vm = engine.vm
        vm._match_llm_mock = model.reply
        vm._match_web_mock = lambda url, method="GET": {"method": "GET", "status": 200, "body": EXHIBIT}
        run_call = engine.call_from_calldata

        def call_with_value(address, calldata_bytes, sender=None):
            vm.value = pending["value"]
            vm.check_pickling = True
            engine.paid_out = []
            inner_hook = vm._gl_call_hook

            def hook(vm_, request):
                message = request.get("EmitExternalMessage")
                if message is not None:
                    engine.paid_out.append((address, message["address"], int(message["value"])))
                    return {"ok": None}
                return inner_hook(vm_, request) if inner_hook else None

            vm._gl_call_hook = hook
            try:
                return run_call(address, calldata_bytes, sender)
            finally:
                vm._gl_call_hook = inner_hook
                vm.value = 0

        engine.call_from_calldata = call_with_value

    server.SimEngine.__init__ = create

    send = server.RPC_METHODS["eth_sendRawTransaction"]

    def send_with_money(state, engine, params):
        raw = server._positional(params, 0)
        eth_tx = decode_raw_transaction(raw)
        payload = decode_genlayer_payload(eth_tx["data"])
        value = payload.get("user_value")
        value = eth_tx["value"] if value is None else value
        sender, recipient = payload["sender"], payload["recipient"]
        pending["value"] = value
        engine.paid_out = []
        method = ""
        if payload["tx_type"] != "deploy":
            call = payload["decoded_tx_data"].get("call_data") or {}
            method = call.get("method") or call.get("")
        if model.split == "armed" and method == "hear":
            model.split = "splitting"
        try:
            tx_hash = send(state, engine, params)
        finally:
            pending["value"] = 0
        tx = state.get_tx_by_eth_hash(tx_hash)
        final = str(getattr(tx.status, "value", tx.status)).upper().endswith("FINALIZED")
        if final and value:
            # Worst case, as reported on live networks: value stays with the contract even if execution failed.
            state.get_or_create_account(sender).balance -= value
            state.get_or_create_account(recipient).balance += value
        if final and not tx.error:
            for source, target, amount in engine.paid_out:
                target_hex = getattr(target, "as_hex", None) or "0x" + bytes(target).hex()
                state.get_or_create_account(source).balance -= amount
                state.get_or_create_account(target_hex).balance += amount
        return tx_hash

    server.RPC_METHODS["eth_sendRawTransaction"] = send_with_money

    # glsim keeps the effects of a transaction whose validators disagreed; a real network applies none of them. The
    # split is therefore modelled where it happens: the transaction ends UNDETERMINED and nothing is executed.
    run = server.run_consensus

    def run_or_split(engine, execute_fn, num_validators, max_rotations):
        if model.split == "splitting":
            model.split = "off"
            return ConsensusResult(
                status=TxStatus.UNDETERMINED, result=None, error="No consensus after max rotations",
                result_bytes=b"", votes=["disagree"] * num_validators, rotation=max_rotations - 1,
            )
        return run(engine, execute_fn, num_validators, max_rotations)

    server.run_consensus = run_or_split

    # On a real network the EVM transaction that carries a GenLayer transaction succeeds even when the validators
    # end up UNDETERMINED; glsim reports it as reverted, which web3 turns into an exception.
    receipt = server.RPC_METHODS["eth_getTransactionReceipt"]

    def receipt_succeeds(state, engine, params):
        out = receipt(state, engine, params)
        if isinstance(out, dict):
            out["status"] = "0x1"
        return out

    server.RPC_METHODS["eth_getTransactionReceipt"] = receipt_succeeds

    fund = server.RPC_METHODS["sim_fundAccount"]

    def fund_like_studio(state, engine, params):
        fund(state, engine, params)
        return "0x" + "11" * 32  # Studio answers with a transaction hash

    server.RPC_METHODS["sim_fundAccount"] = fund_like_studio


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--port", type=int, default=4000)
    parser.add_argument("--reverse-appeals", action="store_true", help="the appeal bench reaches the other verdict")
    parser.add_argument("--one-split", action="store_true", help="the first hearing fails to reach consensus once")
    args = parser.parse_args()
    install(Model(args.reverse_appeals, args.one_split))
    app = server.create_app(num_validators=5, max_rotations=3, chain_id=61999, use_browser=False)
    server.run_server(app, host="127.0.0.1", port=args.port)


if __name__ == "__main__":
    main()
