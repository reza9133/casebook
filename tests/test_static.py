"""Guards that need no VM: properties of the source that must not drift."""

import ast
from pathlib import Path

SOURCE = (Path(__file__).resolve().parents[1] / "contracts" / "casebook.py").read_text(encoding="utf-8")
TREE = ast.parse(SOURCE)
CONTRACT = next(n for n in TREE.body if isinstance(n, ast.ClassDef) and n.name == "Casebook")


def _decorators(fn):
    return [ast.unparse(d) for d in fn.decorator_list]


def _public():
    return {
        fn.name: fn
        for fn in CONTRACT.body
        if isinstance(fn, ast.FunctionDef) and any(d.startswith("gl.public") for d in _decorators(fn))
    }


def test_runner_header():
    first, second = SOURCE.splitlines()[:2]
    assert first == "# v0.4.0"
    assert second == '# { "Depends": "py-genlayer:kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0" }'


def test_only_the_three_filing_methods_take_money():
    payable = {n for n, fn in _public().items() if "gl.public.write.payable" in _decorators(fn)}
    assert payable == {"file_case", "answer_case", "appeal"}


def test_payable_methods_never_revert_directly():
    """A revert could strand the attached value, so every refusal has to go through `_refuse`."""
    for name in ("file_case", "answer_case", "appeal"):
        fn = _public()[name]
        assert not [n for n in ast.walk(fn) if isinstance(n, ast.Raise)], name
        called = {ast.unparse(n.func) for n in ast.walk(fn) if isinstance(n, ast.Call)}
        assert "self._refuse" in called, name
        assert not called & {"self._case", "self._charter", "self._address", "self._own_draft"}, name


def test_model_calls_never_share_a_transaction_with_money():
    for name, fn in _public().items():
        called = {ast.unparse(n.func) for n in ast.walk(fn) if isinstance(n, ast.Call)}
        if called & {"_judge", "_review"}:
            assert "gl.public.write.payable" not in _decorators(fn), name


def test_nondeterministic_code_cannot_touch_storage():
    for fn in TREE.body:
        if isinstance(fn, ast.FunctionDef):
            names = {n.id for n in ast.walk(fn) if isinstance(n, ast.Name)}
            assert "self" not in names, fn.name


def test_v04_rules():
    assert "run_nondet_unsafe" not in SOURCE and "__receive__" not in SOURCE and "salt_nonce" not in SOURCE
    init = next(fn for fn in CONTRACT.body if isinstance(fn, ast.FunctionDef) and fn.name == "__init__")
    assert not init.decorator_list


def test_public_methods_are_fully_annotated():
    for name, fn in _public().items():
        assert fn.returns is not None, name
        assert all(a.annotation is not None for a in fn.args.args[1:]), name
