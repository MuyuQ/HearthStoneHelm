from __future__ import annotations

import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("env_bootstrap", ROOT / "scripts" / "env_bootstrap.py")
assert SPEC and SPEC.loader
env_bootstrap = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(env_bootstrap)


def test_is_windows_store_alias():
    assert env_bootstrap._is_windows_store_alias(
        r"C:\Users\Demo\AppData\Local\Microsoft\WindowsApps\python.exe"
    )
    assert env_bootstrap._is_windows_store_alias(
        "c:/users/demo/appdata/local/microsoft/windowsapps/python3.exe"
    )
    assert not env_bootstrap._is_windows_store_alias(
        r"C:\Users\Demo\AppData\Local\Programs\Python\Python312\python.exe"
    )
    assert not env_bootstrap._is_windows_store_alias("/opt/homebrew/bin/python3")


def test_find_usable_python_prefers_real_executable_over_windowsapps(monkeypatch, tmp_path):
    fake_store = r"C:\Users\Demo\AppData\Local\Microsoft\WindowsApps\python3.exe"
    real_py = tmp_path / "python3"
    real_py.write_text("#!/bin/sh\n", encoding="utf-8")

    monkeypatch.setattr(env_bootstrap.sys, "executable", str(real_py))
    monkeypatch.setattr(env_bootstrap.shutil, "which", lambda name, path=None: fake_store)

    picked = env_bootstrap._find_usable_python({"PATH": ""})
    assert picked == str(real_py)


def test_find_usable_python_skips_windowsapps_when_sys_executable_is_alias(monkeypatch):
    fake_store = r"C:\Users\Demo\AppData\Local\Microsoft\WindowsApps\python.exe"
    monkeypatch.setattr(env_bootstrap.sys, "executable", fake_store)
    monkeypatch.setattr(env_bootstrap.shutil, "which", lambda name, path=None: fake_store)

    assert env_bootstrap._find_usable_python({"PATH": ""}) is None
