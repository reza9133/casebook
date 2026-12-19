"""Shared fixtures for the Direct Mode suite.

Direct Mode runs the real contract against the real GenVM v0.4 SDK in this process. Web pages and model replies are
mocked, and the validator function captured from each non-deterministic block can be replayed with `vm.run_validator()`.
"""

import json
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

import pytest

GENVM_VERSION = os.environ.get("GENVM_VERSION", "v0.6.0-rc16")
CONTRACT = str(Path(__file__).resolve().parents[2] / "contracts" / "casebook.py")
MODULE = "_contract_casebook"

GEN = 10**18
STAKE = GEN // 100  # 0.01 GEN
BOND = STAKE * 2
FEE = STAKE * 500 // 10_000

DRAFT, IN_FORCE = "DRAFT", "IN_FORCE"
UP, DOWN, OPEN_Q = "UPHELD", "DENIED", "UNSETTLED"

T0 = int(datetime(2026, 12, 14, 12, 0, 0, tzinfo=timezone.utc).timestamp())
DAY = 86400
HOUR = 3600

ARTICLES = (
    "Only projects released under an open source licence may receive a grant.",
    "A project may receive at most one grant in each season.",
    "Work that is paid for by an employer is not eligible for a grant.",
)
CLAIM = "The mapping library is eligible for a grant this season."
FACTS = "The library has been public for a year and ships an MIT licence file in its repository."
STATEMENT = "The licence file was added yesterday; for the whole season the code was all rights reserved."
GROUNDS = "The bench overlooked the date on which the licence file was added to the repository."
HOLDING = "A project counts as open source when a licence file in its repository grants open rights."
OTHER_HOLDING = "A licence added after the season ends does not make the earlier work open source."


def hx(a) -> str:
    if isinstance(a, str):
        return a.lower()
    if hasattr(a, "as_hex"):
        return str(a.as_hex).lower()
    return "0x" + bytes(a).hex()


def module():
    return sys.modules[MODULE]


def reply(obj) -> str:
    """A model reply for `response_format="json"`.

    The v0.4 SDK expects the raw JSON *text* from the host, while genlayer-test 0.30.0 parses a mocked JSON string
    into an object first. Encoding twice leaves exactly the text the SDK expects."""
    return json.dumps(obj if isinstance(obj, str) else json.dumps(obj))


def ruling(verdict=UP, articles=(1,), holding=HOLDING, precedents=(), reasoning="The licence file decides it."):
    return {
        "verdict": verdict,
        "articles": list(articles),
        "precedents": [dict(p) for p in precedents],
        "holding": "" if verdict == OPEN_Q else holding,
        "reasoning": reasoning,
    }


def followed(pid):
    return {"id": pid, "treatment": "FOLLOWED", "reason": ""}


def distinguished(pid, reason="Here the licence file was added only after the season had ended."):
    return {"id": pid, "treatment": "DISTINGUISHED", "reason": reason}


def overruled(pid, reason="It read article one as if the date of the licence did not matter."):
    return {"id": pid, "treatment": "OVERRULED", "reason": reason}


class Court:
    """A deployed contract plus the controls a test needs."""

    def __init__(self, vm, contract, people):
        self.vm = vm
        self.c = contract
        self.founder, self.alice, self.bob, self.carol = people
        self.sent = []  # (recipient, amount) of every transfer the contract emitted
        vm.check_pickling = True
        vm._gl_call_hook = self._hook
        self.at(0)

    def _hook(self, vm, request):
        msg = request.get("EmitExternalMessage")
        if msg is None:
            return None
        self.sent.append((hx(msg["address"]), int(msg["value"])))
        return {"ok": None}

    # -- chain controls --------------------------------------------------------

    def at(self, offset: int):
        self.vm.warp(datetime.fromtimestamp(T0 + offset, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"))

    def by(self, who, value: int = 0):
        self.vm.sender = who
        self.vm.value = value
        return self.c

    # -- model and web ---------------------------------------------------------

    def model(self, bench=None, clerk=True, review=None):
        """Replaces the mocked model. `bench` is a ruling dict (or raw text), `clerk` the audit answer."""
        self.vm._llm_mocks.clear()
        self.vm._llm_mocks_hit.clear()
        if bench is not None:
            self.vm.mock_llm("CASEBOOK BENCH", reply(bench))
        self.vm.mock_llm(
            "CASEBOOK CLERK", reply(clerk if isinstance(clerk, (dict, str)) else {"faithful": clerk, "why": "checked"})
        )
        if review is None:
            review = {"coherent": True, "conflict": [], "why": "No two articles clash."}
        self.vm.mock_llm("CASEBOOK DRAFTING REVIEW", reply(review))

    def web(self, pages: dict):
        """{url: (status, body)}"""
        self.vm._web_mocks.clear()
        self.vm._web_mocks_hit.clear()
        for url, (status, body) in pages.items():
            self.vm.mock_web("^" + re.escape(url) + "$", {"method": "GET", "status": status, "body": body})

    def capture_prompts(self):
        """Records every prompt sent to the model from now on."""
        seen = []
        original = self.vm._match_llm_mock

        def spy(prompt):
            seen.append(prompt)
            return original(prompt)

        self.vm._match_llm_mock = spy
        return seen

    # -- reading ---------------------------------------------------------------

    def case(self, i=0) -> dict:
        return json.loads(self.c.get_case(i))

    def charter(self, i=0) -> dict:
        return json.loads(self.c.get_charter(i))

    def credit(self, who) -> int:
        return int(self.c.credit_of(hx(who)))

    def stats(self) -> dict:
        return json.loads(self.c.stats())

    def docket(self, charter_id=0, articles="1") -> list:
        return json.loads(self.c.docket_for(charter_id, articles))

    def books(self) -> dict:
        """The ledger, checked: balanced, and consistent with every case and every credit."""
        s = json.loads(self.c.solvency())
        assert s["balanced"], s
        cases = [json.loads(self.c.get_case(i)) for i in range(self.stats()["cases"])]
        held = sum(int(c["escrow"]) for c in cases)
        assert held == int(s["locked"]), (held, s)
        for c in cases:
            if c["state"] in ("FINAL", "VOID"):
                assert int(c["escrow"]) == 0, c
        owed = sum(self.credit(p) for p in (self.founder, self.alice, self.bob, self.carol))
        assert owed == int(s["owed"]), (owed, s)
        assert sum(v for _, v in self.sent) == int(s["paid"]), (self.sent, s)
        return s

    # -- shortcuts -------------------------------------------------------------

    def charter_in_force(self, articles=ARTICLES, answer_window=HOUR, appeal_window=HOUR, stake=STAKE) -> int:
        cid = self.by(self.founder).found_charter("Open Source Grants", stake, answer_window, appeal_window)
        for text in articles:
            self.c.add_article(cid, text)
        self.model()
        assert json.loads(self.c.ratify(cid))["ratified"]
        return cid

    def file(self, cid=0, who=None, claim=CLAIM, facts=FACTS, articles="1", url="", against="", value=None) -> dict:
        who = self.alice if who is None else who
        value = self.stake_of(cid) if value is None else value
        out = json.loads(self.by(who, value).file_case(cid, claim, facts, articles, url, against))
        self.by(who)
        return out

    def answer(self, case_id, who=None, statement=STATEMENT, articles="1", url="", value=None) -> dict:
        who = self.bob if who is None else who
        if value is None:
            value = self.stake_of(self.case(case_id)["charter"])
        out = json.loads(self.by(who, value).answer_case(case_id, statement, articles, url))
        self.by(who)
        return out

    def stake_of(self, cid) -> int:
        return int(self.charter(cid)["stake"])

    def contested(self, cid=0, **kw) -> int:
        out = self.file(cid, **kw)
        assert out["ok"], out
        assert self.answer(out["case"])["ok"]
        return out["case"]

    def hear(self, case_id, bench=None, clerk=True, who=None) -> int:
        self.model(bench=ruling() if bench is None else bench, clerk=clerk)
        return self.by(self.carol if who is None else who).hear(case_id)

    def appeal(self, case_id, who, grounds=GROUNDS, value=None) -> dict:
        if value is None:
            value = self.stake_of(self.case(case_id)["charter"]) * 2
        out = json.loads(self.by(who, value).appeal(case_id, grounds))
        self.by(who)
        return out

    def hear_appeal(self, case_id, bench, clerk=True) -> int:
        self.model(bench=bench, clerk=clerk)
        return self.by(self.carol).hear_appeal(case_id)

    def precedent(self, cid=0, verdict=UP, articles="1", holding=HOLDING) -> int:
        """Runs one contested case to a final, binding ruling and returns its id."""
        case_id = self.contested(cid, articles=articles)
        live = self.docket(cid, articles)
        answers = [
            followed(p["id"]) if ("UPHELD", "DENIED")[p["verdict"] - 1] == verdict else distinguished(p["id"])
            for p in live
        ]
        cited = tuple(int(a) for a in articles.split(","))
        self.hear(case_id, ruling(verdict, cited, holding, answers))
        now = self.case(case_id)["appeal_by"] - T0
        self.at(now + 1)
        self.by(self.carol).finalize(case_id)
        assert self.case(case_id)["precedent"] == "BINDING"
        return case_id


@pytest.fixture
def court(direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie):
    contract = direct_deploy(CONTRACT, sdk_version=GENVM_VERSION)
    return Court(direct_vm, contract, (direct_owner, direct_alice, direct_bob, direct_charlie))


@pytest.fixture
def ready(court):
    """A court with one charter already in force (id 0)."""
    court.charter_in_force()
    return court
