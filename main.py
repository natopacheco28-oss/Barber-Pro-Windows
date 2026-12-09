import sys
from PySide6.QtGui import QGuiApplication
from PySide6.QtQml import QQmlApplicationEngine
from PySide6.QtCore import QUrl
from app.core.database import initialize_database
from app.core.paths import APP_DIR
from app.core.security import SecurityService
from app.bridge.auth_bridge import AuthBridge

def main():
    initialize_database()
    security = SecurityService()
    app = QGuiApplication(sys.argv)
    app.setApplicationName("Barber Pro")
    engine = QQmlApplicationEngine()
    engine.rootContext().setContextProperty("authBridge", AuthBridge(security))
    engine.load(QUrl.fromLocalFile(str(APP_DIR / "app" / "qml" / "Main.qml")))
    if not engine.rootObjects():
        return 1
    return app.exec()

if __name__ == "__main__":
    raise SystemExit(main())
