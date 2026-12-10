import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Theme
import "./components"
import "./pages"

ApplicationWindow {
    id: window
    visible: true
    width: 1440
    height: 900
    minimumWidth: 1100
    minimumHeight: 700
    title: "Barber Pro"
    color: Theme.bg
    font.pixelSize: Theme.fontBody

    // Estado
    property bool logged: false
    property bool firstRun: Auth.needsMasterSetup()
    property string currentPage: "dashboard"
    property int sidebarWidth: narrow ? (sidebarCompact ? 68 : 220) : 240
    property bool sidebarCompact: narrow ? !sidebarExpanded : userCompact
    property bool sidebarExpanded: false
    property bool narrow: width < 1100
    property bool userCompact: false
    property var navModel: [
        {key: "dashboard", label: "Resumen", icon: "📊"},
        {key: "agenda", label: "Agenda", icon: "📅"},
        {key: "clients", label: "Clientes", icon: "👥"},
        {key: "services", label: "Servicios", icon: "✂"},
        {key: "barbers", label: "Barberos", icon: "👨‍💼"},
        {key: "cash", label: "Caja", icon: "💰"},
        {key: "loyalty", label: "Fidelidad", icon: "⭐"},
        {key: "reports", label: "Reportes", icon: "📈"},
        {key: "notifications", label: "Notificaciones", icon: "🔔"},
        {key: "settings", label: "Ajustes", icon: "⚙"}
    ]

    // Atajos
    Shortcut { sequence: StandardKey.CtrlModifier + Qt.Key_M; onActivated: userDialog.open() }
    Shortcut { sequence: StandardKey.CtrlModifier + Qt.Key_P; onActivated: masterDialog.open() }

    function logout() {
        logged = false
        passwordField.text = ""
    }

    // ========== LOGIN ==========
    Rectangle {
        anchors.fill: parent
        color: Theme.bg
        visible: !window.logged && !window.firstRun

        ColumnLayout {
            anchors.centerIn: parent
            width: 380
            spacing: 16

            Rectangle {
                width: 80; height: 80; radius: 40
                color: Theme.accent
                Layout.alignment: Qt.AlignHCenter
                Text { anchors.centerIn: parent; text: "✂"; color: "white"; font.pixelSize: 36 }
            }
            Text { text: "BARBER PRO"; font.pixelSize: 28; font.bold: true; color: Theme.text; Layout.alignment: Qt.AlignHCenter }
            Text { text: "Administración profesional de barberías"; color: Theme.textSecondary; Layout.alignment: Qt.AlignHCenter }

            TextField { id: userField; Layout.fillWidth: true; placeholderText: "Usuario"; text: "nato" }
            TextField { id: passwordField; Layout.fillWidth: true; placeholderText: "Contraseña"; echoMode: TextField.Password; onAccepted: doLogin() }

            Text { id: loginError; text: ""; color: Theme.danger; font.pixelSize: Theme.fontCaption; visible: text !== ""; Layout.fillWidth: true; wrapMode: Text.WordWrap }

            PrimaryButton {
                Layout.fillWidth: true
                text: "Iniciar sesión"
                onClicked: doLogin()
            }
        }

        function doLogin() {
            if (Auth.login(userField.text, passwordField.text)) {
                window.logged = true
                loginError.text = ""
                passwordField.text = ""
            } else {
                loginError.text = "Usuario o contraseña incorrectos."
            }
        }
    }

    // ========== ASISTENTE INICIAL ==========
    Item {
        id: firstRunWizard
        visible: window.firstRun
        anchors.fill: parent

        Rectangle { anchors.fill: parent; color: Theme.bg; z: 1 }

        ColumnLayout {
            anchors.centerIn: parent
            width: 420
            spacing: 16
            z: 2

            Rectangle {
                width: 96; height: 96; radius: 48
                color: Theme.accent
                Layout.alignment: Qt.AlignHCenter
                Text { anchors.centerIn: parent; text: "✂"; color: "white"; font.pixelSize: 40 }
            }
            Text { text: "¡Bienvenido a Barber Pro!"; font.pixelSize: 24; font.bold: true; color: Theme.text; Layout.alignment: Qt.AlignHCenter }
            Text { text: "Configura tu negocio para empezar."; color: Theme.textSecondary; Layout.alignment: Qt.AlignHCenter; wrapMode: Text.WordWrap }

            TextField { id: bizName; placeholderText: "Nombre de la barbería *"; Layout.fillWidth: true }
            TextField { id: bizPhone; placeholderText: "Teléfono del negocio" }
            TextField { id: bizAddress; placeholderText: "Dirección" }
            TextField { id: wizardMasterPass; placeholderText: "Clave maestra (mín. 8 car.)"; echoMode: TextField.Password; Layout.fillWidth: true }
            TextField { id: wizardMasterConfirm; placeholderText: "Repetir clave maestra"; echoMode: TextField.Password; Layout.fillWidth: true }

            Text { id: wizardError; text: ""; color: Theme.danger; font.pixelSize: Theme.fontCaption; visible: text !== ""; wrapMode: Text.WordWrap }

            PrimaryButton {
                Layout.fillWidth: true
                text: "Crear negocio"
                onClicked: {
                    if (!bizName.text.trim()) { wizardError.text = "El nombre es obligatorio."; return }
                    if (wizardMasterPass.text !== wizardMasterConfirm.text) { wizardError.text = "Las claves no coinciden."; return }
                    if (wizardMasterPass.text.length < 8) { wizardError.text = "La clave maestra debe tener al menos 8 caracteres."; return }
                    var r = SettingsCtl.saveBusinessProfile({ name: bizName.text.trim(), phone: bizPhone.text, address: bizAddress.text })
                    if (!r.ok) { wizardError.text = r.error; return }
                    var m = Auth.configureMaster(wizardMasterPass.text, wizardMasterConfirm.text)
                    if (m) { wizardError.text = m; return }
                    window.firstRun = false
                    window.logged = true
                }
            }
        }
    }

    // ========== APP PRINCIPAL ==========
    RowLayout {
        anchors.fill: parent
        visible: window.logged && !window.firstRun
        spacing: 0

        // Sidebar
        Rectangle {
            Layout.preferredWidth: window.sidebarWidth
            Layout.fillHeight: true
            Layout.minimumWidth: window.narrow ? 68 : 68
            color: Theme.sidebar
            clip: true

            Behavior on Layout.preferredWidth { NumberAnimation { duration: 250; easing.type: Easing.OutCubic } }

            ColumnLayout {
                anchors.fill: parent
                anchors.margins: window.sidebarCompact ? 0 : 16
                spacing: 8

                RowLayout {
                    Layout.fillWidth: true
                    spacing: 10
                    visible: !window.sidebarCompact
                    Rectangle {
                        width: 40; height: 40; radius: 20
                        color: Theme.accent
                        Text { anchors.centerIn: parent; text: "✂"; color: "white"; font.pixelSize: 20 }
                    }
                    ColumnLayout {
                        Layout.fillWidth: true
                        spacing: 0
                        Text { text: "BARBER PRO"; color: "white"; font.pixelSize: 16; font.bold: true }
                        Text { text: "Gestión integral"; color: Theme.sidebarText; font.pixelSize: 10 }
                    }
                }

                ToolButton {
                    visible: window.sidebarCompact
                    text: "≡"
                    onClicked: window.sidebarExpanded = !window.sidebarExpanded
                    anchors.horizontalCenter: parent.horizontalCenter
                    Layout.alignment: Qt.AlignHCenter
                }

                Repeater {
                    model: window.navModel
                    delegate: Button {
                        id: navBtn
                        required property var modelData
                        Layout.fillWidth: true
                        Layout.preferredHeight: 44
                        checkable: true
                        checked: window.currentPage === modelData.key
                        text: window.sidebarCompact ? modelData.icon : modelData.icon + "  " + modelData.label
                        font.pixelSize: Theme.fontBody
                        contentItem: Text {
                            text: parent.text
                            color: parent.checked ? "white" : Theme.sidebarText
                            font: parent.font
                            horizontalAlignment: window.sidebarCompact ? Text.AlignHCenter : Text.AlignLeft
                            verticalAlignment: Text.AlignVCenter
                        }
                        background: Rectangle {
                            radius: 10
                            color: parent.checked ? Theme.accent : (parent.hovered ? Theme.sidebarSoft : "transparent")
                        }
                        onClicked: window.currentPage = modelData.key
                    }
                }

                Item { Layout.fillHeight: true }

                Text {
                    visible: !window.sidebarCompact
                    text: "Ctrl+M · Usuarios\nCtrl+P · Seguridad"
                    color: Theme.sidebarText
                    font.pixelSize: 10
                    wrapMode: Text.WordWrap
                }
            }

            // Overlay lateral cuando expandido en modo estrecho
            MouseArea {
                anchors.fill: parent
                visible: window.narrow && window.sidebarExpanded
                hoverEnabled: true
                onClicked: window.sidebarExpanded = false
            }
        }

        // Contenido principal
        ColumnLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: 0

            // Topbar
            Rectangle {
                Layout.fillWidth: true
                Layout.preferredHeight: 68
                color: Theme.surface
                border.color: Theme.border
                RowLayout {
                    anchors.fill: parent
                    anchors.leftMargin: 24
                    anchors.rightMargin: 24
                    spacing: 16

                    Text {
                        id: pageTitle
                        text: (function() { for (var i = 0; i < window.navModel.length; i++) if (window.navModel[i].key === window.currentPage) return window.navModel[i].label; return window.currentPage })()
                        font.pixelSize: 22
                        font.bold: true
                        color: Theme.text
                    }

                    Item { Layout.fillWidth: true }

                    ToolButton {
                        text: "⏻"
                        onClicked: window.logout()
                    }
                }
            }

            // Páginas
            StackLayout {
                Layout.fillWidth: true
                Layout.fillHeight: true
                currentIndex: (function() { for (var i = 0; i < window.navModel.length; i++) if (window.navModel[i].key === window.currentPage) return i; return 0 })()

                DashboardPage { id: pageDashboard }
                AgendaPage { id: pageAgenda }
                ClientsPage { id: pageClients }
                ServicesPage { id: pageServices }
                BarbersPage { id: pageBarbers }
                CashPage { id: pageCash }
                LoyaltyPage { id: pageLoyalty }
                ReportsPage { id: pageReports }
                NotificationsPage { id: pageNotifications }
                SettingsPage { id: pageSettings }
            }
        }
    }

    // ========== DIALOGO USUARIO (Ctrl+M) ==========
    Dialog {
        id: userDialog
        title: "Cambiar usuario y contraseña"
        modal: true
        width: 380
        standardButtons: Dialog.Ok | Dialog.Cancel
        onAccepted: {
            var r = Auth.changeCredentials(newUser.text, newPass.text, newPassConfirm.text)
            if (r) {
                userError.text = r
            } else {
                userError.text = ""
                newUser.text = ""
                newPass.text = ""
                newPassConfirm.text = ""
                close()
            }
        }

        contentItem: ColumnLayout {
            spacing: 12
            TextField { id: newUser; placeholderText: "Nuevo usuario"; Layout.fillWidth: true }
            TextField { id: newPass; placeholderText: "Nueva contraseña"; echoMode: TextField.Password; Layout.fillWidth: true }
            TextField { id: newPassConfirm; placeholderText: "Repetir contraseña"; echoMode: TextField.Password; Layout.fillWidth: true }
            Text { id: userError; text: ""; color: Theme.danger; visible: text !== ""; wrapMode: Text.WordWrap }
        }
    }

    // ========== DIALOGO MANTENIMIENTO (Ctrl+P) ==========
    Dialog {
        id: masterDialog
        title: "Mantenimiento protegido"
        modal: true
        width: 420
        standardButtons: Dialog.NoButton

        property string step: Auth.needsMasterSetup() ? "setup" : "verify"
        property string errorText: ""

        function open() {
            step = Auth.needsMasterSetup() ? "setup" : "verify"
            errorText = ""
            masterPass.text = ""
            masterConfirm.text = ""
            confirmText.text = ""
            open()
        }

        contentItem: ColumnLayout {
            spacing: 12
            Text {
                text: masterDialog.step === "setup"
                    ? "Configura la clave maestra inicial (mínimo 8 caracteres)."
                    : "Introduce la clave maestra para acceder al menú de mantenimiento."
                color: Theme.textSecondary
                wrapMode: Text.WordWrap
            }

            TextField {
                id: masterPass
                placeholderText: masterDialog.step === "setup" ? "Nueva clave maestra" : "Clave maestra"
                echoMode: TextField.Password
                Layout.fillWidth: true
            }

            TextField {
                id: masterConfirm
                visible: masterDialog.step === "setup"
                placeholderText: "Repetir clave maestra"
                echoMode: TextField.Password
                Layout.fillWidth: true
            }

            TextField {
                id: confirmText
                visible: masterDialog.step === "verify"
                placeholderText: "Escribe REINICIAR o BORRAR para confirmar"
                Layout.fillWidth: true
            }

            Text { text: masterDialog.errorText; color: Theme.danger; visible: text !== ""; wrapMode: Text.WordWrap }

            RowLayout {
                Layout.fillWidth: true
                spacing: 8
                PrimaryButton {
                    text: "Cancelar"
                    subtle: true
                    onClicked: masterDialog.close()
                }
                PrimaryButton {
                    text: masterDialog.step === "setup" ? "Crear clave" : "Acceder"
                    onClicked: {
                        if (masterDialog.step === "setup") {
                            var r = Auth.configureMaster(masterPass.text, masterConfirm.text)
                            if (r) masterDialog.errorText = r
                            else { masterDialog.step = "verify"; masterPass.text = ""; masterConfirm.text = "" }
                        } else if (masterDialog.step === "verify") {
                            if (Auth.verifyMaster(masterPass.text)) {
                                // Abrir sub-diálogo de mantenimiento
                                maintenanceDialog.open()
                                masterDialog.close()
                            } else {
                                masterDialog.errorText = "Clave incorrecta."
                            }
                        }
                    }
                }
            }
        }
    }

    // Sub-diálogo de mantenimiento
    Dialog {
        id: maintenanceDialog
        title: "Mantenimiento"
        modal: true
        width: 420
        standardButtons: Dialog.NoButton

        property string action: ""
        property string errorText: ""

        function open() {
            action = ""
            errorText = ""
            open()
        }

        contentItem: ColumnLayout {
            spacing: 10
            Text { text: "⚠️ Operaciones destructivas. Se crea un respaldo automático antes de cada acción."; color: Theme.warning; wrapMode: Text.WordWrap; Layout.fillWidth: true }

            PrimaryButton {
                text: "Respaldar ahora…"
                onClicked: {
                    var r = Maintenance.backupNow("manual")
                    if (r.ok) maintenanceDialog.errorText = "Respaldo creado: " + r.name
                    else maintenanceDialog.errorText = r.error
                }
            }
            PrimaryButton {
                text: "Ver respaldos"
                subtle: true
                onClicked: backupsDialog.open()
            }

            Rectangle { height: 1; color: Theme.border; Layout.fillWidth: true }

            PrimaryButton {
                text: "Restablecer datos operativos (conserva negocio, catálogo y clientes)"
                subtle: true
                onClicked: {
                    action = "partial"
                    partialConfirmDialog.open()
                }
            }
            PrimaryButton {
                text: "Restablecer TODO (vuelve al asistente inicial)"
                danger: true
                onClicked: {
                    action = "full"
                    fullConfirmDialog.open()
                }
            }

            Text { text: maintenanceDialog.errorText; color: Theme.danger; visible: text !== ""; wrapMode: Text.WordWrap }
            PrimaryButton { text: "Cerrar"; subtle: true; Layout.alignment: Qt.AlignRight; onClicked: maintenanceDialog.close() }
        }
    }

    Dialog {
        id: partialConfirmDialog
        title: "Confirmar restablecimiento parcial"
        modal: true
        width: 400
        standardButtons: Dialog.NoButton
        contentItem: ColumnLayout {
            spacing: 12
            Text { text: "Se borrarán: citas, ventas, caja, movimientos, puntos y notificaciones.\nSe CONSERVARÁN: negocio, catálogo, barberos y clientes.\n\nEscribe BORRAR para confirmar."; color: Theme.text; wrapMode: Text.WordWrap; Layout.fillWidth: true }
            TextField { id: confirmInput; placeholderText: "BORRAR"; Layout.fillWidth: true }
            Text { text: partialConfirmDialog.errorText; color: Theme.danger; visible: text !== "" }
            RowLayout {
                Layout.alignment: Qt.AlignRight
                PrimaryButton { text: "Cancelar"; subtle: true; onClicked: partialConfirmDialog.close() }
                PrimaryButton { text: "Borrar"; danger: true; onClicked: {
                    var r = Maintenance.resetOperational(confirmInput.text)
                    if (r.ok) {
                        maintenanceDialog.errorText = r.message
                        partialConfirmDialog.close()
                        maintenanceDialog.close()
                    } else {
                        partialConfirmDialog.errorText = r.error
                    }
                } }
            }
        }
    }

    Dialog {
        id: fullConfirmDialog
        title: "Confirmar restablecimiento TOTAL"
        modal: true
        width: 400
        standardButtons: Dialog.NoButton
        contentItem: ColumnLayout {
            spacing: 12
            Text { text: "SE BORRARÁ TODO: clientes, barberos, servicios, citas, ventas, caja, puntos, notificaciones, configuración y la clave maestra.\nVolverás al asistente inicial con credenciales nato / 1208.\n\nEscribe REINICIAR para confirmar."; color: Theme.text; wrapMode: Text.WordWrap; Layout.fillWidth: true }
            TextField { id: confirmInputFull; placeholderText: "REINICIAR"; Layout.fillWidth: true }
            Text { text: fullConfirmDialog.errorText; color: Theme.danger; visible: text !== "" }
            RowLayout {
                Layout.alignment: Qt.AlignRight
                PrimaryButton { text: "Cancelar"; subtle: true; onClicked: fullConfirmDialog.close() }
                PrimaryButton { text: "Reiniciar"; danger: true; onClicked: {
                    var r = Maintenance.resetEverything(confirmInputFull.text)
                    if (r.ok) {
                        maintenanceDialog.errorText = r.message
                        fullConfirmDialog.close()
                        maintenanceDialog.close()
                        window.logout()
                    } else {
                        fullConfirmDialog.errorText = r.error
                    }
                } }
            }
        }
    }

    Dialog {
        id: backupsDialog
        title: "Respaldos disponibles"
        modal: true
        width: 500
        height: 400
        standardButtons: Dialog.Close
        property var list: []

        function open() {
            list = Maintenance.listBackups()
            open()
        }

        contentItem: ColumnLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: 10
            Repeater {
                model: backupsDialog.list
                delegate: Rectangle {
                    required property var modelData
                    Layout.fillWidth: true
                    height: 48
                    radius: 8
                    color: Theme.surface
                    border.color: Theme.border
                    RowLayout {
                        anchors.fill: parent
                        anchors.margins: 12
                        spacing: 12
                        ColumnLayout {
                            Layout.fillWidth: true
                            spacing: 0
                            Text { text: modelData.name; color: Theme.text }
                            Text { text: modelData.modified + " · " + modelData.size_kb + " KB"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                        }
                        PrimaryButton {
                            text: "Restaurar"
                            subtle: true
                            implicitHeight: 32
                            onClicked: {
                                var r = Maintenance.restoreBackup(modelData.path)
                                if (r.ok) {
                                    backupsDialog.errorText = "Restaurado. Reinicia el programa."
                                } else {
                                    backupsDialog.errorText = r.error
                                }
                            }
                        }
                    }
                }
            }
            Text { text: backupsDialog.errorText; color: Theme.danger; visible: text !== ""; wrapMode: Text.WordWrap; Layout.fillWidth: true }
        }
    }
}
