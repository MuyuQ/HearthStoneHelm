"""Report the Windows box's process and window status."""

import time

import psutil

_sample = (float("-inf"), "missing")


def box_health(*, force=False):
    global _sample
    now = time.monotonic()
    if not force and now - _sample[0] < 1.0:
        return _sample[1]
    pids = {
        p.info["pid"] for p in psutil.process_iter(["pid", "name"])
        if (p.info["name"] or "").lower() == "hsang.exe"
    }
    state = window_state(pids)
    if state == "starting":
        state = "running"  # A running box can be minimized to the tray.
    _sample = (now, state)
    return state


def window_state(pids):
    """Uncached startup probe scoped to the selected installation's processes."""
    if not pids:
        return "missing"
    import ctypes
    from ctypes import wintypes

    import win32gui
    import win32process

    is_hung = ctypes.windll.user32.IsHungAppWindow
    is_hung.argtypes = [wintypes.HWND]
    is_hung.restype = wintypes.BOOL
    windows = []

    def collect(hwnd, _):
        try:
            if (win32gui.IsWindowVisible(hwnd)
                    and win32process.GetWindowThreadProcessId(hwnd)[1] in pids):
                windows.append(bool(is_hung(hwnd)))
        except win32gui.error:
            pass
        return True

    win32gui.EnumWindows(collect, None)
    if not windows:
        return "starting"
    return "hung" if all(windows) else "running"


def box_health_error(state):
    return {
        "missing": "炉石盒子未运行，请手动打开盒子后再开始。",
        "hung": "炉石盒子无响应，请手动重开盒子后再开始。",
    }.get(state, "")
