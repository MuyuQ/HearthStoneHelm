# 兼容「只装 requirements.txt、没装项目包」的旧式部署：把仓库内 src/ 加进 sys.path，
# 这样 click.py / FSM_action.py 里的 `from hslegend...` 也能导入（等价 pip install -e .）。
import _srcpath  # noqa: F401

import sys
from time import sleep
from FSM_action import system_exit, AutoHS_automata
from config import strategy_label
from print_info import print_info_init
from FSM_action import init

import constants.constants


if __name__ == "__main__":
    print("炉石窗口可放桌面任意位置，客户区保持 16:9（全屏或 16:9 窗口；macOS 16:10 自动居中适配）")
    print(f"推荐来源：{strategy_label()}")
    print("按 Ctrl+Q 可随时停止自动化并退出程序")

    MY_NAME = constants.constants.YOUR_NAME
    print("你好" + MY_NAME)
    sleep(2)
    print_info_init()
    init()
    if sys.platform == "win32":
        import keyboard

        keyboard.add_hotkey("ctrl+q", system_exit)
    else:
        from hslegend.adapters.platform.macos import register_global_hotkey

        register_global_hotkey("ctrl+q", system_exit)
    try:
        AutoHS_automata()
    except KeyboardInterrupt:
        # Ctrl+Q interrupts the main thread even while it is blocked in input().
        pass

