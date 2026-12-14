import os, pathlib
def chromium():
    """Chromium do Playwright já instalado, seja qual for a versão."""
    base = pathlib.Path(os.environ['LOCALAPPDATA']) / 'ms-playwright'
    return str(sorted(base.glob('chromium-*/chrome-win*/chrome.exe'))[-1])
