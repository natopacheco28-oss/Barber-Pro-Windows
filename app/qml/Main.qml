import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Theme
import "./components"
import "./pages"

Rectangle {
    id: window
    // QQuickView dibuja este elemento y adapta su tamaño a la ventana.
    width: 1320
    height: 760
    color: Theme.bg

    // Estado
    property bool logged: false
    property bool firstRun: false
    property string currentPage: "dashboard"
    property string businessName: ""
    property var pagesModel: [
        {key: "dashboard", label: "Inicio"},
        {key: "agenda", label: "Agenda"},
        {key: "clients", label: "Clientes"},
        {key: "services", label: "Servicios"},
        {key: "barbers", label: "Barberos"},
        {key: "cash", label: "Caja"},
        {key: "loyalty", label: "Fidelidad"},
        {key: "reports", label: "Reportes"},
        {key: "notifications", label: "Notificaciones"},
        {key: "settings", label: "Ajustes"}
    ]
    property var sidebarModel: [
        {key: "dashboard", label: "Inicio", icon: "🏠"},
        {key: "agenda", label: "Agenda", icon: "📅"},
        {key: "clients", label: "Clientes", icon: "👥"},
        {key: "services", label: "Servicios", icon: "✂️"},
        {key: "more", label: "Más", icon: "☰"}
    ]

    function loadBusinessName() {
        var p = SettingsCtl.businessProfile()
        businessName = (p && p.name) ? p.name : "Barber tizimin"
    }

    // Atajos
            Shortcut { sequence: "Ctrl+M"; onActivated: userDialog.open(); context: Qt.ApplicationShortcut }
    Shortcut { sequence: "Ctrl+P"; onActivated: masterDialog.open(); context: Qt.ApplicationShortcut }

    function logout() {
        logged = false
        firstRun = false
        passwordField.text = ""
        userField.text = "nato"
    }

    Component.onCompleted: {
        console.log("=== Window completed ===")
        console.log("Auth:", typeof Auth)
        console.log("SettingsCtl:", typeof SettingsCtl)
    }

    // ========== LOGIN ==========
    Rectangle {
        id: loginScreen
        anchors.fill: parent
        color: Theme.bg
        visible: !window.logged
        Component.onCompleted: passwordField.forceActiveFocus()

        ColumnLayout {
            anchors.centerIn: parent
            width: 380
            spacing: 16

            Image {
                source: Qt.resolvedUrl("../../assets/logo.png")
                sourceSize.width: 160; sourceSize.height: 160
                width: 96; height: 96
                fillMode: Image.PreserveAspectFit
                smooth: true
                Layout.alignment: Qt.AlignHCenter
            }
            Text { text: "BARBER PRO"; font.pixelSize: 28; font.bold: true; color: Theme.text; Layout.alignment: Qt.AlignHCenter }
            Text { text: "Administración profesional de barberías"; color: Theme.textSecondary; Layout.alignment: Qt.AlignHCenter }

            TextField { id: userField; Layout.fillWidth: true; placeholderText: "Usuario"; text: "nato" }
            TextField { id: passwordField; Layout.fillWidth: true; placeholderText: "Contraseña"; echoMode: TextField.Password; onAccepted: loginScreen.doLogin() }

            Text { id: loginError; text: ""; color: Theme.danger; font.pixelSize: Theme.fontCaption; visible: text !== ""; Layout.fillWidth: true; wrapMode: Text.WordWrap }

            PrimaryButton {
                Layout.fillWidth: true
                text: "Iniciar sesión"
                onClicked: loginScreen.doLogin()
            }
        }

        function doLogin() {
            if (Auth.login(userField.text, passwordField.text)) {
                window.logged = true
                // Tras un restablecimiento TOTAL, la configuración volvió a
                // fábrica: el asistente inicial debe salir sin reabrir la app.
                window.firstRun = SettingsCtl.getValue("business.configured") !== true
                loginError.text = ""
                passwordField.text = ""
                window.loadBusinessName()
            } else {
                loginError.text = "Usuario o contraseña incorrectos."
            }
        }
    }

    // ========== ASISTENTE INICIAL ==========
    Item {
        id: firstRunWizard
        visible: window.logged && window.firstRun
        anchors.fill: parent

        Rectangle { anchors.fill: parent; color: Theme.bg; z: 1 }

        ColumnLayout {
            anchors.centerIn: parent
            width: 420
            spacing: 16
            z: 2

            Image {
                source: Qt.resolvedUrl("../../assets/logo.png")
                sourceSize.width: 160; sourceSize.height: 160
                width: 104; height: 104
                fillMode: Image.PreserveAspectFit
                smooth: true
                Layout.alignment: Qt.AlignHCenter
            }
            Text { text: "¡Bienvenido a Barber Pro!"; font.pixelSize: 24; font.bold: true; color: Theme.text; Layout.alignment: Qt.AlignHCenter }
            Text { text: "Configura tu negocio para empezar."; color: Theme.textSecondary; Layout.alignment: Qt.AlignHCenter; wrapMode: Text.WordWrap }

            TextField { id: bizName; placeholderText: "Nombre de la barbería *"; Layout.fillWidth: true }
            TextField { id: bizPhone; placeholderText: "Teléfono del negocio" }
            TextField { id: bizAddress; placeholderText: "Dirección" }

            Text { id: wizardError; text: ""; color: Theme.danger; font.pixelSize: Theme.fontCaption; visible: text !== ""; wrapMode: Text.WordWrap }

            PrimaryButton {
                Layout.fillWidth: true
                text: "Crear negocio"
                onClicked: {
                    if (!bizName.text.trim()) { wizardError.text = "El nombre es obligatorio."; return }
                    var r = SettingsCtl.saveBusinessProfile({ name: bizName.text.trim(), phone: bizPhone.text, address: bizAddress.text })
                    if (!r.ok) { wizardError.text = r.error; return }
                    window.firstRun = false
                    window.logged = true
                    window.loadBusinessName()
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
            Layout.preferredWidth: 84
            Layout.fillHeight: true
            color: "#ffffff"

            Rectangle {
                width: 1
                anchors.right: parent.right
                anchors.top: parent.top
                anchors.bottom: parent.bottom
                color: "#e6e9ef"
            }

            Column {
                anchors.top: parent.top
                anchors.topMargin: 10
                anchors.horizontalCenter: parent.horizontalCenter
                spacing: 12

                Repeater {
                    model: window.sidebarModel
                    delegate: Item {
                        id: navItem
                        required property var modelData
                        width: 76
                        height: 58

                        property bool active: modelData.key === "more"
                            ? ["barbers", "cash", "loyalty", "reports", "notifications", "settings"].indexOf(window.currentPage) >= 0
                            : window.currentPage === modelData.key

                        Column {
                            anchors.centerIn: parent
                            spacing: 4

                            Rectangle {
                                width: 42; height: 42; radius: 12
                                anchors.horizontalCenter: parent.horizontalCenter
                                color: navItem.active ? "#d7f3e4" : (navMouse.containsMouse ? "#f4f6f9" : "transparent")
                                Text {
                                    anchors.centerIn: parent
                                    text: navItem.modelData.icon
                                    font.pixelSize: 17
                                    color: navItem.active ? "#0f5132" : "#111827"
                                }
                            }
                            Text {
                                anchors.horizontalCenter: parent.horizontalCenter
                                text: navItem.modelData.label
                                font.pixelSize: 11
                                font.bold: navItem.active
                                color: navItem.active ? "#0f5132" : "#6b7280"
                            }
                        }

                        MouseArea {
                            id: navMouse
                            anchors.fill: parent
                            hoverEnabled: true
                            cursorShape: Qt.PointingHandCursor
                            onClicked: {
                                if (navItem.modelData.key === "more") morePanel.openPanel()
                                else window.currentPage = navItem.modelData.key
                            }
                        }
                    }
                }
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
                Layout.preferredHeight: 52
                color: "#f8fafc"

                Rectangle {
                    height: 1
                    anchors.left: parent.left
                    anchors.right: parent.right
                    anchors.bottom: parent.bottom
                    color: "#e6e9ef"
                }

                RowLayout {
                    anchors.fill: parent
                    anchors.leftMargin: 24
                    anchors.rightMargin: 24
                    spacing: 16

                    Text {
                        text: window.businessName !== "" ? window.businessName : "Barber tizimin"
                        color: "#111827"
                        font.pixelSize: 16
                        font.bold: true
                    }

                    Item { Layout.fillWidth: true }

                    Item {
                        width: 24; height: 24
                        Text { anchors.centerIn: parent; text: "🔔"; font.pixelSize: 18; color: "#4b5563" }
                        MouseArea {
                            anchors.fill: parent
                            cursorShape: Qt.PointingHandCursor
                            onClicked: window.currentPage = "notifications"
                        }
                    }

                    Item {
                        width: 24; height: 24
                        Text { anchors.centerIn: parent; text: "⚙️"; font.pixelSize: 18; color: "#4b5563" }
                        MouseArea {
                            anchors.fill: parent
                            cursorShape: Qt.PointingHandCursor
                            onClicked: window.currentPage = "settings"
                        }
                    }
                }
            }

            // Páginas
            StackLayout {
                Layout.fillWidth: true
                Layout.fillHeight: true
                currentIndex: (function() { for (var i = 0; i < window.pagesModel.length; i++) if (window.pagesModel[i].key === window.currentPage) return i; return 0 })()

                DashboardPage {
                    id: pageDashboard
                    onNewAppointmentClicked: {
                        window.currentPage = "agenda"
                        pageAgenda.newAppointment()
                    }
                    onNewClientClicked: {
                        window.currentPage = "clients"
                        pageClients.newClient()
                    }
                    onOpenAgendaClicked: window.currentPage = "agenda"
                    onOpenReportsClicked: window.currentPage = "reports"
                }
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

    // ========== VENTANA "MÁS" (cuadrícula de opciones) ==========
    Rectangle {
        id: morePanel
        anchors.fill: parent
        z: 80
        visible: false
        color: "#66000000"

        function openPanel() { visible = true }
        function closePanel() { visible = false }

        MouseArea { anchors.fill: parent; onClicked: morePanel.closePanel() }

        Rectangle {
            anchors.centerIn: parent
            width: Math.min(640, morePanel.width - 80)
            height: Math.min(470, morePanel.height - 80)
            radius: 18
            color: "#ffffff"
            border.color: "#e6e9ef"
            border.width: 1

            MouseArea { anchors.fill: parent }

            ColumnLayout {
                anchors.fill: parent
                anchors.margins: 22
                spacing: 16

                RowLayout {
                    Layout.fillWidth: true
                    Text {
                        text: "Más"
                        color: "#111827"
                        font.pixelSize: 20
                        font.bold: true
                        Layout.fillWidth: true
                    }
                    Item {
                        width: 30; height: 30
                        Rectangle {
                            anchors.fill: parent
                            radius: 15
                            color: closeMouse.containsMouse ? "#f4f6f9" : "#ffffff"
                            border.color: "#e6e9ef"
                            Text { anchors.centerIn: parent; text: "✕"; color: "#111827"; font.pixelSize: 12 }
                        }
                        MouseArea {
                            id: closeMouse
                            anchors.fill: parent
                            hoverEnabled: true
                            cursorShape: Qt.PointingHandCursor
                            onClicked: morePanel.closePanel()
                        }
                    }
                }

                Grid {
                    id: moreGrid
                    Layout.fillWidth: true
                    Layout.fillHeight: true
                    columns: 3
                    spacing: 14

                    Repeater {
                        model: [
                            { title: "Barberos", icon: "💈", bg: "#dbeafe", fg: "#2563eb", key: "barbers" },
                            { title: "Caja", icon: "💵", bg: "#dcfce7", fg: "#16a34a", key: "cash" },
                            { title: "Fidelidad", icon: "⭐", bg: "#fef3c7", fg: "#d97706", key: "loyalty" },
                            { title: "Reportes", icon: "📊", bg: "#e2e8f0", fg: "#475569", key: "reports" },
                            { title: "Notificaciones", icon: "🔔", bg: "#fef3c7", fg: "#d97706", key: "notifications" },
                            { title: "Ajustes", icon: "⚙️", bg: "#e2e8f0", fg: "#475569", key: "settings" },
                            { title: "Cerrar sesión", icon: "⏻", bg: "#fee2e2", fg: "#dc2626", key: "logout" },
                            { title: "Nueva cita", icon: "+", bg: "#dbeafe", fg: "#2563eb", key: "newAppointment" },
                            { title: "Cobrar", icon: "🧾", bg: "#d1fae5", fg: "#059669", key: "charge" }
                        ]
                        delegate: Rectangle {
                            id: moreTile
                            required property var modelData
                            width: (moreGrid.width - moreGrid.spacing * 2) / 3
                            height: (moreGrid.height - moreGrid.spacing * 2) / 3
                            radius: 14
                            color: "#ffffff"
                            border.color: tileMouse.containsMouse ? "#cbd5e1" : "#e6e9ef"
                            border.width: 1

                            ColumnLayout {
                                anchors.centerIn: parent
                                width: parent.width - 24
                                spacing: 8
                                Rectangle {
                                    width: 40; height: 40; radius: 20
                                    color: moreTile.modelData.bg
                                    Layout.alignment: Qt.AlignHCenter
                                    Text {
                                        anchors.centerIn: parent
                                        text: moreTile.modelData.icon
                                        color: moreTile.modelData.fg
                                        font.pixelSize: 17
                                        font.bold: true
                                    }
                                }
                                Text {
                                    text: moreTile.modelData.title
                                    color: "#111827"
                                    font.pixelSize: 12
                                    Layout.alignment: Qt.AlignHCenter
                                }
                            }

                            MouseArea {
                                id: tileMouse
                                anchors.fill: parent
                                hoverEnabled: true
                                cursorShape: Qt.PointingHandCursor
                                onClicked: {
                                    morePanel.closePanel()
                                    if (moreTile.modelData.key === "logout") window.logout()
                                    else if (moreTile.modelData.key === "newAppointment") {
                                        window.currentPage = "agenda"
                                        pageAgenda.newAppointment()
                                    } else if (moreTile.modelData.key === "charge") {
                                        window.currentPage = "cash"
                                    } else {
                                        window.currentPage = moreTile.modelData.key
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // ========== DIALOGO USUARIO (Ctrl+M) ==========
    Dialog {
        id: userDialog
        title: "Cambiar usuario y contraseña"
        modal: true
        anchors.centerIn: Overlay.overlay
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
    // Un SOLO dialogo con pasos internos. Sin dialogos anidados: abrir un
    // Dialog modal desde otro dejaba la confirmacion detras o sin foco y
    // el boton rojo parecia no hacer nada.
    Dialog {
        id: masterDialog
        title: "Mantenimiento"
        modal: true
        anchors.centerIn: Overlay.overlay
        width: 480
        standardButtons: Dialog.NoButton

        property string step: "verify"   // verify | menu | partial | full
        property string errorText: ""
        property string okText: ""

        onAboutToShow: {
            step = Auth.needsMasterSetup() ? "setup" : "verify"
            errorText = ""
            okText = ""
            masterPass.text = ""
            masterConfirm.text = ""
            confirmInput.text = ""
            confirmInputFull.text = ""
        }
        onOpened: masterPass.forceActiveFocus()

        function submit() {
            if (step === "setup") {
                var r = Auth.configureMaster(masterPass.text, masterConfirm.text)
                if (r) {
                    errorText = r
                } else {
                    step = "verify"
                    errorText = ""
                    masterPass.text = ""
                    masterConfirm.text = ""
                    masterPass.forceActiveFocus()
                }
            } else if (step === "verify") {
                if (Auth.verifyMaster(masterPass.text)) {
                    errorText = ""
                    okText = ""
                    masterPass.text = ""
                    step = "menu"
                } else {
                    errorText = "Clave incorrecta."
                }
            }
        }

        function doFullReset() {
            var r2 = Maintenance.resetEverything(confirmInputFull.text)
            if (r2.ok) {
                okText = "Todo borrado. " + r2.message
                errorText = ""
                confirmInputFull.text = ""
                step = "verify"
                masterDialog.close()
                window.logout()
            } else {
                errorText = r2.error
                confirmInputFull.text = ""
                confirmInputFull.forceActiveFocus()
            }
        }

        contentItem: ColumnLayout {
            spacing: 12
            Layout.preferredWidth: 400

            // ---- PASO 1: clave maestra ----
            ColumnLayout {
                visible: masterDialog.step === "verify" || masterDialog.step === "setup"
                Layout.fillWidth: true
                spacing: 12
                Text {
                    text: masterDialog.step === "setup"
                        ? "Configura la clave maestra inicial (mínimo 4 caracteres)."
                        : "Introduce la clave maestra para acceder al menú de mantenimiento."
                    color: Theme.textSecondary
                    wrapMode: Text.WordWrap
                    Layout.fillWidth: true
                }
                TextField {
                    id: masterPass
                    placeholderText: masterDialog.step === "setup" ? "Nueva clave maestra" : "Clave maestra"
                    echoMode: TextField.Password
                    Layout.fillWidth: true
                    onAccepted: masterDialog.submit()
                }
                TextField {
                    id: masterConfirm
                    visible: masterDialog.step === "setup"
                    placeholderText: "Repetir clave maestra"
                    echoMode: TextField.Password
                    Layout.fillWidth: true
                    onAccepted: masterDialog.submit()
                }
                RowLayout {
                    Layout.fillWidth: true
                    spacing: 8
                    PrimaryButton { text: "Cancelar"; subtle: true; onClicked: masterDialog.close() }
                    PrimaryButton {
                        text: masterDialog.step === "setup" ? "Crear clave" : "Acceder"
                        onClicked: masterDialog.submit()
                    }
                }
            }

            // ---- PASO 2: menu de mantenimiento ----
            ColumnLayout {
                visible: masterDialog.step === "menu"
                Layout.fillWidth: true
                spacing: 10
                Text {
                    text: "Operaciones destructivas: se crea un respaldo automático antes de cada acción."
                    color: Theme.warning
                    wrapMode: Text.WordWrap
                    Layout.fillWidth: true
                }
                PrimaryButton {
                    text: "Respaldar ahora…"
                    Layout.fillWidth: true
                    onClicked: {
                        var r = Maintenance.backupNow("manual")
                        if (r.ok) { okText = "Respaldo creado: " + r.name; errorText = "" }
                        else { errorText = r.error; okText = "" }
                    }
                }
                PrimaryButton {
                    text: "Ver respaldos"
                    subtle: true
                    Layout.fillWidth: true
                    onClicked: backupsDialog.open()
                }
                Rectangle { height: 1; color: Theme.border; Layout.fillWidth: true }
                PrimaryButton {
                    text: "Cambiar clave maestra"
                    subtle: true
                    Layout.fillWidth: true
                    onClicked: changeMasterDialog.open()
                }
                Text {
                    text: "Borra citas, ventas y caja. Conserva negocio, catálogo, barberos y clientes. Escribe BORRAR y luego presiona el botón."
                    color: Theme.textSecondary
                    font.pixelSize: Theme.fontCaption
                    wrapMode: Text.WordWrap
                    Layout.fillWidth: true
                }
                TextField { id: confirmInput; placeholderText: "Escribe BORRAR"; Layout.fillWidth: true }
                PrimaryButton {
                    text: "Restablecer datos operativos"
                    subtle: true
                    Layout.fillWidth: true
                    enabled: confirmInput.text.trim().toUpperCase() === "BORRAR"
                    onClicked: {
                        var rr = Maintenance.resetOperational(confirmInput.text)
                        if (rr.ok) {
                            okText = rr.message
                            errorText = ""
                            confirmInput.text = ""
                        } else {
                            errorText = rr.error
                            okText = ""
                            confirmInput.text = ""
                            confirmInput.forceActiveFocus()
                        }
                    }
                }
                Text {
                    text: "Borra TODO: clientes, barberos, servicios, citas, ventas, caja, puntos, configuración y clave maestra. Escribe REINICIAR y luego presiona el botón rojo."
                    color: Theme.textSecondary
                    font.pixelSize: Theme.fontCaption
                    wrapMode: Text.WordWrap
                    Layout.fillWidth: true
                }
                TextField { id: confirmInputFull; placeholderText: "Escribe REINICIAR"; Layout.fillWidth: true }
                PrimaryButton {
                    id: fullResetButton
                    text: "Borrar TODA la información"
                    danger: true
                    Layout.fillWidth: true
                    enabled: confirmInputFull.text.trim().toUpperCase() === "REINICIAR"
                    onClicked: masterDialog.doFullReset()
                }
                Text {
                    text: "Borra la base de datos: clientes, citas, ventas, caja, servicios, barberos, datos del local y la clave maestra."
                    color: Theme.textSecondary
                    font.pixelSize: Theme.fontCaption
                    wrapMode: Text.WordWrap
                    Layout.fillWidth: true
                }
                PrimaryButton { text: "Cerrar"; subtle: true; Layout.alignment: Qt.AlignRight; onClicked: masterDialog.close() }
            }

            Text { text: masterDialog.errorText; color: Theme.danger; visible: text !== ""; wrapMode: Text.WordWrap; Layout.fillWidth: true }
            Text { text: masterDialog.okText; color: Theme.success; visible: text !== ""; wrapMode: Text.WordWrap; Layout.fillWidth: true }
        }
    }



    Dialog {
        id: changeMasterDialog
        title: "Cambiar clave maestra"
        modal: true
        anchors.centerIn: Overlay.overlay
        width: 400
        standardButtons: Dialog.NoButton

        property string errorText: ""
        property string okText: ""

        onAboutToShow: {
            errorText = ""
            okText = ""
            currentMaster.text = ""
            newMaster.text = ""
            newMasterConfirm.text = ""
        }

        contentItem: ColumnLayout {
            spacing: 10
            Text {
                text: "La clave maestra protege el menú de mantenimiento (Ctrl+P)."
                color: Theme.textSecondary
                wrapMode: Text.WordWrap
                Layout.fillWidth: true
            }
            TextField {
                id: currentMaster
                placeholderText: "Clave maestra actual"
                echoMode: TextField.Password
                Layout.fillWidth: true
            }
            TextField {
                id: newMaster
                placeholderText: "Nueva clave maestra (mínimo 4 caracteres)"
                echoMode: TextField.Password
                Layout.fillWidth: true
            }
            TextField {
                id: newMasterConfirm
                placeholderText: "Repetir nueva clave maestra"
                echoMode: TextField.Password
                Layout.fillWidth: true
            }
            Text {
                text: changeMasterDialog.errorText
                color: Theme.danger
                visible: text !== ""
                wrapMode: Text.WordWrap
                Layout.fillWidth: true
            }
            Text {
                text: changeMasterDialog.okText
                color: Theme.success
                visible: text !== ""
                wrapMode: Text.WordWrap
                Layout.fillWidth: true
            }
            RowLayout {
                Layout.alignment: Qt.AlignRight
                spacing: 8
                PrimaryButton { text: "Cancelar"; subtle: true; onClicked: changeMasterDialog.close() }
                PrimaryButton {
                    text: "Guardar clave"
                    onClicked: {
                        var r = Auth.changeMaster(currentMaster.text, newMaster.text, newMasterConfirm.text)
                        if (r) {
                            changeMasterDialog.errorText = r
                            changeMasterDialog.okText = ""
                        } else {
                            changeMasterDialog.errorText = ""
                            changeMasterDialog.okText = "Clave maestra actualizada."
                            currentMaster.text = ""
                            newMaster.text = ""
                            newMasterConfirm.text = ""
                        }
                    }
                }
            }
        }
    }

    Dialog {
        id: backupsDialog
        title: "Respaldos disponibles"
        modal: true
        anchors.centerIn: Overlay.overlay
        width: 500
        height: 400
        standardButtons: Dialog.Close
        property var list: []
        property string errorText: ""

        onAboutToShow: list = Maintenance.listBackups()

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