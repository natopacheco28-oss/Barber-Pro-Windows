# -*- mode: python ; coding: utf-8 -*-

block_cipher = None

# Explicitly include the PySide6 modules that hooks miss
pyside6_binaries = [
    (r'C:\Users\ABCell\ia-relay-work\Barber-Pro-Windows\.venv\Lib\site-packages\PySide6\QtNetwork.pyd', 'PySide6'),
    (r'C:\Users\ABCell\ia-relay-work\Barber-Pro-Windows\.venv\Lib\site-packages\PySide6\QtPrintSupport.pyd', 'PySide6'),
    (r'C:\Users\ABCell\ia-relay-work\Barber-Pro-Windows\.venv\Lib\site-packages\PySide6\QtSvg.pyd', 'PySide6'),
]

a = Analysis(
    ['main.py'],
    pathex=[],
    binaries=pyside6_binaries,
    datas=[
        ('app/qml', 'app/qml'),
        ('app/printing', 'app/printing'),
        ('assets', 'assets'),
    ],
    hiddenimports=[
        'PySide6.QtQuick',
        'PySide6.QtQuick.Controls',
        'PySide6.QtQuick.Layouts',
        'PySide6.QtQuickControls2',
        'PySide6.QtQml',
        'PySide6.QtNetwork',
        'PySide6.QtPrintSupport',
        'PySide6.QtSvg',
        'PySide6.QtSql',
        'shiboken6',
        'win32print',
        'win32api',
        'PIL',
        'PIL.Image',
        'PIL.ImageOps',
        'sqlite3',
        'json',
        'pathlib',
        'datetime',
        'decimal',
        'threading',
        'shutil',
        'tempfile',
        'base64',
        'hashlib',
        'secrets',
        'hmac',
        're',
        'textwrap',
        'urllib.parse',
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[
        'tkinter', 'matplotlib', 'numpy', 'pandas', 'pytest',
        'PySide6.QtWebEngine', 'PySide6.QtWebSockets',
        'PySide6.QtNetwork', 'PySide6.QtSql',
        'PySide6.QtTest', 'PySide6.QtXml',
    ],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name='BarberPro',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,  # sin ventana negra de CMD al abrir el programa
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon='assets/icon.ico' if __import__('os').path.exists('assets/icon.ico') else None,
    manifest='app.manifest',  # nitidez: dibuja en píxeles reales de la pantalla
)

coll = COLLECT(
    exe,
    a.binaries,
    a.zipfiles,
    a.datas,
    strip=False,
    upx=True,
    upx_exclude=[],
    name='BarberPro',
)
