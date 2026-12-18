# -*- coding: utf-8 -*-
"""Resident recovery & arming workers + stats persistence extracted from web_ui."""

from __future__ import annotations

import json
import os
import time
from datetime import datetime

import hs_logging


def read_resident_recovery_history(ui) -> dict:
    default = {"success_total": 0, "failure_total": 0, "events": []}
    path = ui.RESIDENT_RECOVERY_STATS_PATH
    try:
        if not path.is_file():
            return default
        data = json.loads(path.read_text(encoding="utf8"))
        if not isinstance(data, dict):
            return default
        return {
            "success_total": max(0, int(data.get("success_total") or 0)),
            "failure_total": max(0, int(data.get("failure_total") or 0)),
            "events": list(data.get("events") or [])[-50:],
        }
    except Exception:
        return default


def persist_resident_recovery_event(
    ui, ok: bool, reason: str = "", detail: str = ""
) -> dict:
    data = read_resident_recovery_history(ui)
    if ok:
        data["success_total"] = int(data.get("success_total") or 0) + 1
    else:
        data["failure_total"] = int(data.get("failure_total") or 0) + 1
    events = list(data.get("events") or [])
    events.append({
        "at": datetime.now().isoformat(timespec="seconds"),
        "ok": bool(ok),
        "reason": str(reason or ""),
        "detail": str(detail or "")[:200],
    })
    data["events"] = events[-50:]
    path = ui.RESIDENT_RECOVERY_STATS_PATH
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = path.with_suffix(".tmp")
        tmp_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf8")
        os.replace(tmp_path, path)
    except Exception:
        pass
    return data


def note_recovery_success(ui, reason: str = "", detail: str = "") -> int:
    with ui._RESIDENT_RECOVERY_COUNT_LOCK:
        ui._RESIDENT_RECOVERY_COUNT += 1
        persist_resident_recovery_event(ui, True, reason, detail)
        return ui._RESIDENT_RECOVERY_COUNT


def note_recovery_failure(ui, reason: str = "", detail: str = "") -> int:
    with ui._RESIDENT_RECOVERY_COUNT_LOCK:
        ui._RESIDENT_RECOVERY_FAIL_COUNT += 1
        persist_resident_recovery_event(ui, False, reason, detail)
        return ui._RESIDENT_RECOVERY_FAIL_COUNT


def resident_arm_worker(ui, cfg: dict) -> bool:
    with hs_logging.log_context(comp="RESIDENT"):
        return _resident_arm_worker_impl(ui, cfg)


def _resident_arm_worker_impl(ui, cfg: dict) -> bool:
    ok = False
    label = ui._resident_arm_label()
    try:
        import battle_entry

        battle_entry.clear_cancel()
        if not ui._hearthstone_window_ready():
            ui._log("SYS", f"{label}：炉石没在运行，先把它拉起来……")
            if not ui._resident_launch_hearthstone():
                ui._resident_alert(f"{label}失败：炉石没能自动启动；本次不启动自动化。")
                return False
        fsm = ui._resident_fsm()
        ui._resident_reset_log_reader(fsm)
        if ui._resident_log_in_game(fsm):
            if ui._resident_stop_reason():
                ui._log("WARN", f"{label}已中止：收到停止/急停请求，不会启动自动化。")
                return False
            ui._log("SYS", f"{label}：日志显示已在局内，直接续跑自动化。")
            ok = ui._resident_start_after_ready(label)
            return ok

        if ui._resident_stop_reason():
            ui._log("WARN", f"{label}已中止：收到停止/急停请求，不会进入对战。")
            return False
        ui._log("SYS", f"{label}：正在进入对战（主界面 → 选择套牌）……")
        result = battle_entry.enter_battle(
            deck_index=None,
            click_start=False,
            foreground=ui._focus_hearthstone_if_present,
            logger=lambda text: ui._log("SYS", text),
            should_abort=lambda: ui._resident_stop_reason() is not None,
        )
        if ui._resident_log_in_game(fsm):
            if ui._resident_stop_reason():
                ui._log("WARN", f"{label}已中止：收到停止/急停请求，不会启动自动化。")
                return False
            ui._log("SYS", f"{label}：进入对战时日志显示已在局内，跳过模式/卡组。")
            ok = ui._resident_start_after_ready(label)
            return ok
        if not result.get("ok"):
            message = result.get("message") or "自动进入对战未完成"
            if result.get("stage") == "aborted" or ui._resident_stop_reason():
                ui._log("WARN", f"{label}已取消：{message}；不会启动自动化。")
                return False
            ui._resident_alert(f"{label}失败：{message}；本次不启动自动化。")
            return False

        if ui._resident_stop_reason():
            ui._log("WARN", f"{label}已中止：收到停止/急停请求，不再切模式。")
            return False
        mode = str(cfg.get("mode") or "standard")
        ui._log("SYS", f"{label}：选择对战模式 {mode}……")
        picked = ui._resident_select_mode_with_retry(mode)
        if not picked.get("ok"):
            if ui._resident_stop_reason():
                ui._log("WARN", f"{label}已取消：收到停止/急停请求，不会启动自动化。")
                return False
            ui._resident_alert(
                f"{label}失败：切换模式「{mode}」未成功（{picked.get('error')}）；本次不启动自动化。"
            )
            return False

        deck_index = cfg.get("deck_index")
        if deck_index:
            if ui._resident_stop_reason():
                ui._log("WARN", f"{label}已中止：收到停止/急停请求，不再选卡组。")
                return False
            ui._log("SYS", f"{label}：选择第 {int(deck_index)} 个卡组……")
            picked_deck = ui._resident_select_deck_with_retry(int(deck_index))
            if not picked_deck.get("ok"):
                if ui._resident_stop_reason():
                    ui._log("WARN", f"{label}已取消：收到停止/急停请求，不会启动自动化。")
                    return False
                ui._resident_alert(
                    f"{label}失败：选第 {int(deck_index)} 个卡组未成功（{picked_deck.get('error')}）；本次不启动自动化。"
                )
                return False

        ok = ui._resident_start_after_ready(label)
        return ok
    except Exception as exc:
        hs_logging.log_exception("控制台未捕获异常", emit_fn=ui._log)
        ui._resident_alert(f"{label}异常：{exc}；本次不启动自动化。")
        return False
    finally:
        if not ok:
            ui._resident_request_pause(f"{label}失败")
        with ui._RESIDENT_ARM_LOCK:
            ui._RESIDENT_ARM_RUNNING = False


def resident_recover_worker(ui, cfg: dict, reason: str) -> bool:
    with hs_logging.log_context(comp="RESIDENT"):
        return _resident_recover_worker_impl(ui, cfg, reason)


def _resident_recover_worker_impl(ui, cfg: dict, reason: str) -> bool:
    reason = str(reason or "resident")
    ui._log("SYS", f"常驻：检测到异常（{reason}），开始自动恢复……")
    try:
        import battle_entry

        battle_entry.clear_cancel()
        stop = ui._resident_stop_reason()
        if stop:
            return ui._resident_abort_recovery(stop, "常驻恢复开始前已是停止状态。")

        ui._restart_stage("restarting")
        if not ui._restart_hearthstone_steps(
            should_abort=lambda: ui._resident_stop_reason() is not None
        ):
            fail_count = ui._resident_note_recovery_failure("restart_failed", "重启炉石没成功")
            ui._resident_alert(
                f"常驻恢复失败（累计失败 {fail_count} 次）：重启炉石没成功；已停在安全状态，不会再点任何坐标。"
            )
            ui._resident_finish_recovery(False)
            ui._restart_finish("restart_failed", False, "常驻恢复：重启炉石失败（见日志）")
            return False

        stop = ui._resident_stop_reason()
        if stop:
            return ui._resident_abort_recovery(stop, "重启炉石期间收到停止/取消请求。")

        ui._restart_stage("waiting_session")
        fsm = ui._resident_fsm()
        ui._resident_reset_log_reader(fsm)

        in_game = False
        cancelled_early = False
        deadline = time.monotonic() + max(0.0, float(ui.RESIDENT_RECONNECT_PROBE_SECONDS))
        while True:
            if ui._resident_log_in_game(fsm):
                in_game = True
                break
            if battle_entry.is_cancelled():
                cancelled_early = True
                break
            if time.monotonic() >= deadline:
                break
            time.sleep(max(0.0, float(ui.RESIDENT_RECONNECT_PROBE_INTERVAL)))

        if cancelled_early:
            return ui._resident_abort_recovery("cancelled", "常驻恢复已取消：收到手动急停请求。")
        stop = ui._resident_stop_reason()
        if stop:
            return ui._resident_abort_recovery(stop, "常驻恢复在探测阶段被停止。")

        if not in_game:
            ui._restart_stage("entering")
            ui._log("SYS", "常驻恢复：日志还没显示在局内，尝试进入对战……")
            result = battle_entry.enter_battle(
                deck_index=None,
                click_start=False,
                foreground=ui._focus_hearthstone_if_present,
                logger=lambda text: ui._log("SYS", text),
                should_abort=lambda: battle_entry.is_cancelled() or ui._resident_log_in_game(fsm),
            )
            in_game = ui._resident_log_in_game(fsm)
            if not result.get("ok") and not in_game:
                if result.get("stage") == "aborted" or ui._resident_stop_reason():
                    return ui._resident_abort_recovery("cancelled", "常驻恢复已取消：收到手动急停请求。")
                message = result.get("message") or "自动进入对战未完成"
                fail_count = ui._resident_note_recovery_failure("enter_battle_failed", message)
                ui._resident_alert(
                    f"常驻恢复失败（累计失败 {fail_count} 次）：{message}；不会启动自动化，等待人工处理。"
                )
                ui._resident_finish_recovery(False)
                ui._restart_finish("recover_failed", False, f"常驻恢复：进入对战失败（{message}）")
                return False

        stop = ui._resident_stop_reason()
        if stop:
            return ui._resident_abort_recovery(stop, "常驻恢复在进入对战后被停止。")

        if in_game:
            ui._log("SYS", "常驻恢复：日志显示已在局内（重连成功），直接续跑自动化。")
        else:
            mode = str(cfg.get("mode") or "standard")
            ui._restart_stage("selecting_mode")
            stop = ui._resident_stop_reason()
            if stop:
                return ui._resident_abort_recovery(stop, "常驻恢复在切模式前被停止。")
            ui._log("SYS", f"常驻恢复：选择对战模式 {mode}……")
            picked = ui._resident_select_mode_with_retry(mode)
            if not picked.get("ok"):
                if ui._resident_stop_reason():
                    return ui._resident_abort_recovery("cancelled", "常驻恢复已取消：收到停止/急停请求。")
                return ui._resident_select_failed(
                    f"常驻恢复失败：切换模式「{mode}」未成功（{picked.get('error')}）；不会启动自动化。"
                )
            stop = ui._resident_stop_reason()
            if stop:
                return ui._resident_abort_recovery(stop, "常驻恢复在选模式后被停止。")
            deck_index = cfg.get("deck_index")
            if deck_index:
                ui._restart_stage("selecting_deck")
                stop = ui._resident_stop_reason()
                if stop:
                    return ui._resident_abort_recovery(stop, "常驻恢复在选卡组前被停止。")
                ui._log("SYS", f"常驻恢复：选择第 {int(deck_index)} 个卡组……")
                picked_deck = ui._resident_select_deck_with_retry(int(deck_index))
                if not picked_deck.get("ok"):
                    if ui._resident_stop_reason():
                        return ui._resident_abort_recovery("cancelled", "常驻恢复已取消：收到停止/急停请求。")
                    return ui._resident_select_failed(
                        f"常驻恢复失败：选第 {int(deck_index)} 个卡组未成功（{picked_deck.get('error')}）；不会启动自动化。"
                    )

        ui._restart_stage("starting")
        stop = ui._resident_stop_reason()
        if stop:
            return ui._resident_abort_recovery(stop, "常驻恢复在启动自动化前被停止。")
        if not ui._resident_enabled():
            ui._log("WARN", "常驻已被关闭：本次恢复不启动自动化。")
            ui._resident_finish_recovery(False)
            ui._resident_disable()
            ui._restart_finish("cancelled", False, "守护已关闭")
            return False
        box_ok, box_err = ui._resident_ensure_box_ready()
        if not box_ok:
            fail_count = ui._resident_note_recovery_failure("box_not_ready", box_err)
            ui._resident_alert(
                f"常驻恢复失败（累计失败 {fail_count} 次）：炉石盒子未就绪：{box_err}"
            )
            ui._resident_finish_recovery(False)
            ui._restart_finish("recover_failed", False, f"常驻恢复：炉石盒子未就绪（{box_err}）")
            return False
        started = ui.api_start({"keep_score": True, "keep_schedule": True})
        if not (started or {}).get("ok"):
            message = (started or {}).get("error") or "未知原因"
            fail_count = ui._resident_note_recovery_failure("start_failed", message)
            ui._resident_alert(
                f"常驻恢复失败（累计失败 {fail_count} 次）：重新开始自动化失败：{message}"
            )
            ui._resident_finish_recovery(False)
            ui._restart_finish("recover_failed", False, f"常驻恢复：重新开始自动化失败：{message}")
            return False

        count = ui._resident_note_recovery_success(reason, "自动化已重新开始")
        note = (
            f"常驻第 {count} 次恢复成功（本次运行累计：成功 {count} / "
            f"失败 {ui._RESIDENT_RECOVERY_FAIL_COUNT}）：自动化已重新开始，继续挂机。"
        )
        ui._log("SYS", f"✅ {note}")
        ui._restart_finish("recovered", True, "常驻恢复：已重启并继续挂机")
        ui._resident_finish_recovery(True, note)
        return True
    except Exception as exc:
        hs_logging.log_exception("控制台未捕获异常", emit_fn=ui._log)
        fail_count = ui._resident_note_recovery_failure("exception", str(exc))
        ui._resident_alert(f"常驻恢复异常（累计失败 {fail_count} 次）：{exc}")
        ui._resident_finish_recovery(False)
        ui._restart_finish("exception", False, f"常驻恢复异常：{exc}")
        return False
    finally:
        with ui._restart_lock:
            ui._RESTART_STATE["running"] = False
