import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Theme
import "../components"

Item {
    id: root
    property var stats: ({})
    property var todayList: []
    property var clients: []
    property var services: []
    property var barbers: []

    signal newAppointmentClicked()
    signal openAgendaClicked()
    signal openReportsClicked()
    signal newClientClicked()

    function refresh() {
        stats = ReportsCtl.dashboard()
        var iso = Qt.formatDate(new Date(), "yyyy-MM-dd")
        todayList = AppointmentsCtl.listDay(iso)
        clients = ClientsCtl.search("")
        services = ServicesCtl.list(false)
        barbers = BarbersCtl.list()
    }

    function countFor(key) {
        var n = 0
        for (var i = 0; i < root.todayList.length; i++)
            if ((root.todayList[i].status || "") === key) n++
        return n
    }

    function statValue(key) {
        if (key === "today") return root.todayList.length
        if (key === "clients") return root.stats.clients || 0
        return root.countFor(key)
    }

    function todayLabel() {
        var days = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"]
        var months = ["enero", "febrero", "marzo", "abril", "mayo", "junio",
            "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
        var d = new Date()
        return days[d.getDay()] + " " + d.getDate() + " de " + months[d.getMonth()] +
            ", " + d.getFullYear()
    }

    Component.onCompleted: refresh()
    // Al volver a Inicio se recargan barberos y clientes recién registrados.
    onVisibleChanged: if (visible) refresh()

    // ================= ATENCIÓN RÁPIDA =================
    Dialog {
        id: quickDialog
        title: "Atención rápida"
        modal: true
        anchors.centerIn: Overlay.overlay
        width: 520
        background: Rectangle {
            color: "#ffffff"
            radius: 14
            border.color: "#e6e9ef"
        }
        standardButtons: Dialog.NoButton

        property var chosenServices: []
        property string message: ""
        property bool done: false

        onAboutToShow: {
            // Datos frescos: si registraste un barbero o un cliente hace un
            // momento, deben aparecer en las listas.
            root.refresh()
            chosenServices = []
            message = ""
            done = false
            quickDiscount.text = "0"
            quickPayment.currentIndex = 0
            quickClientCombo.currentIndex = 0
            quickBarberCombo.currentIndex = 0
        }

        function total() {
            var t = 0
            for (var i = 0; i < root.services.length; i++) {
                if (chosenServices.indexOf(root.services[i].id) >= 0)
                    t += root.services[i].price
            }
            return Math.max(0, t - (parseFloat(quickDiscount.text) || 0))
        }

        function toggleService(id) {
            var list = chosenServices.slice()
            var idx = list.indexOf(id)
            if (idx >= 0) list.splice(idx, 1)
            else list.push(id)
            chosenServices = list
        }

        function save() {
            message = ""
            if (chosenServices.length === 0) {
                message = "Selecciona al menos un servicio."
                return
            }
            var items = []
            // Barbero opcional: índice 0 = "Sin barbero" → null.
            var barberId = quickBarberCombo.currentIndex > 0 && root.barbers.length > 0
                ? root.barbers[quickBarberCombo.currentIndex - 1].id : null
            for (var i = 0; i < root.services.length; i++) {
                if (chosenServices.indexOf(root.services[i].id) >= 0) {
                    items.push({
                        service_id: root.services[i].id,
                        name: root.services[i].name,
                        quantity: 1,
                        unit_price: root.services[i].price,
                        barber_id: barberId
                    })
                }
            }

            var payload = {
                items: items,
                payment_method: ["cash", "card", "transfer"][quickPayment.currentIndex],
                discount: parseFloat(quickDiscount.text) || 0
            }

            // Cliente opcional: sin selección se cobra sin cliente.
            // No se pide nombre ni se registra nadie.
            if (quickClientCombo.currentIndex > 0)
                payload.client_id = root.clients[quickClientCombo.currentIndex - 1].id

            var r = CashCtl.checkout(payload)
            if (!r.ok) {
                message = r.error
                return
            }
            // El cobro ya imprimió el ticket en el servidor.
            if (r.printed === false)
                message = (r.print_message || "La venta se registró, pero no se imprimió el ticket.") + " — folio #" + r.sale.folio
            else
                message = "Venta registrada — folio #" + r.sale.folio + " · " + Theme.money(r.sale.total) + " · Ticket impreso"
            done = true
            root.refresh()
        }

        contentItem: ColumnLayout {
            spacing: 10

            Text {
                text: "Corte sin cita. El nombre del cliente no es obligatorio."
                color: Theme.textSecondary
                wrapMode: Text.WordWrap
                Layout.fillWidth: true
                Layout.preferredWidth: 440
            }

            Text { text: "Servicios"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
            Flow {
                Layout.fillWidth: true
                spacing: 6
                Repeater {
                    model: root.services
                    delegate: Button {
                        id: serviceBtn
                        required property var modelData
                        checkable: true
                        checked: quickDialog.chosenServices.indexOf(modelData.id) >= 0
                        implicitHeight: 34
                        text: modelData.name + " · " + Theme.money(modelData.price)
                        font.pixelSize: Theme.fontCaption
                        contentItem: Text {
                            text: serviceBtn.text
                            color: serviceBtn.checked ? "white" : Theme.text
                            font: serviceBtn.font
                            horizontalAlignment: Text.AlignHCenter
                            verticalAlignment: Text.AlignVCenter
                        }
                        background: Rectangle {
                            radius: 8
                            color: serviceBtn.checked ? Theme.accent : Theme.surfaceAlt
                            border.color: serviceBtn.checked ? Theme.accent : Theme.border
                        }
                        onClicked: quickDialog.toggleService(modelData.id)
                    }
                }
            }

            ColumnLayout {
                Layout.fillWidth: true
                Text { text: "Barbero (opcional)"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                Combo {
                    id: quickBarberCombo
                    Layout.fillWidth: true
                    model: ["— Sin barbero —"].concat(root.barbers.map(b => b.name))
                }
            }

            ColumnLayout {
                Layout.fillWidth: true
                spacing: 4
                Text { text: "Cliente (opcional)"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                Combo {
                    id: quickClientCombo
                    Layout.fillWidth: true
                    model: ["— Sin cliente —"].concat(root.clients.map(c => c.name))
                }
            }

            RowLayout {
                Layout.fillWidth: true
                spacing: 10
                ColumnLayout {
                    Text { text: "Pago"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                    Combo { id: quickPayment; model: ["Efectivo", "Tarjeta", "Transferencia"]; Layout.preferredWidth: 150 }
                }
                ColumnLayout {
                    Text { text: "Descuento $"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                    TextField { id: quickDiscount; text: "0"; Layout.preferredWidth: 90 }
                }
                Item { Layout.fillWidth: true }
                ColumnLayout {
                    Text { text: "Total"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                    Text { text: Theme.money(quickDialog.total()); font.bold: true; font.pixelSize: 20; color: Theme.accent }
                }
            }

            Text {
                text: quickDialog.message
                color: quickDialog.done ? Theme.success : Theme.danger
                visible: text !== ""
                wrapMode: Text.WordWrap
                Layout.fillWidth: true
            }

            RowLayout {
                Layout.alignment: Qt.AlignRight
                spacing: 8
                PrimaryButton { text: "Cerrar"; subtle: true; onClicked: quickDialog.close() }
                PrimaryButton {
                    text: "Cobrar " + Theme.money(quickDialog.total())
                    visible: !quickDialog.done
                    onClicked: quickDialog.save()
                }
            }
        }
    }

    // ================= COBRO RÁPIDO =================
    Dialog {
        id: chargeDialog
        title: "Cobro rápido"
        modal: true
        anchors.centerIn: Overlay.overlay
        width: 400
        background: Rectangle {
            color: "#ffffff"
            radius: 14
            border.color: "#e6e9ef"
        }
        standardButtons: Dialog.NoButton

        property string message: ""
        property bool done: false

        onAboutToShow: {
            root.refresh()
            chargeAmount.text = ""
            chargeConcept.text = ""
            chargePayment.currentIndex = 0
            message = ""
            done = false
            chargeAmount.forceActiveFocus()
        }

        function save() {
            var amount = parseFloat(chargeAmount.text) || 0
            if (amount <= 0) {
                message = "Escribe el costo a cobrar."
                return
            }
            var concept = chargeConcept.text.trim() || "Cobro"
            var r = CashCtl.checkout({
                items: [{ name: concept, quantity: 1, unit_price: amount }],
                payment_method: ["cash", "card", "transfer"][chargePayment.currentIndex]
            })
            if (!r.ok) {
                message = r.error
                return
            }
            // El cobro ya imprimió el ticket en el servidor.
            if (r.printed === false)
                message = (r.print_message || "La venta se registró, pero no se imprimió el ticket.") + " — folio #" + r.sale.folio
            else
                message = "Cobro registrado — folio #" + r.sale.folio + " · " + Theme.money(r.sale.total) + " · Ticket impreso"
            done = true
            root.refresh()
        }

        contentItem: ColumnLayout {
            spacing: 10
            Text {
                text: "Cobra solo el importe. No hace falta cliente ni cita."
                color: Theme.textSecondary
                wrapMode: Text.WordWrap
                Layout.fillWidth: true
            }
            ColumnLayout {
                Layout.fillWidth: true
                Text { text: "Costo $"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                TextField {
                    id: chargeAmount
                    Layout.fillWidth: true
                    placeholderText: "0.00"
                    inputMethodHints: Qt.ImhFormattedNumbersOnly
                    onAccepted: chargeDialog.save()
                }
            }
            ColumnLayout {
                Layout.fillWidth: true
                Text { text: "Concepto (opcional)"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                TextField { id: chargeConcept; Layout.fillWidth: true; placeholderText: "Cobro" }
            }
            ColumnLayout {
                Layout.fillWidth: true
                Text { text: "Pago"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                Combo { id: chargePayment; Layout.fillWidth: true; model: ["Efectivo", "Tarjeta", "Transferencia"] }
            }
            Text {
                text: chargeDialog.message
                color: chargeDialog.done ? Theme.success : Theme.danger
                visible: text !== ""
                wrapMode: Text.WordWrap
                Layout.fillWidth: true
            }
            RowLayout {
                Layout.alignment: Qt.AlignRight
                spacing: 8
                PrimaryButton { text: "Cerrar"; subtle: true; onClicked: chargeDialog.close() }
                PrimaryButton { text: "Cobrar"; visible: !chargeDialog.done; onClicked: chargeDialog.save() }
            }
        }
    }

    ScrollView {
        anchors.fill: parent
        contentWidth: availableWidth
        clip: true

        ColumnLayout {
            x: 24
            width: parent.width - 48
            spacing: 14

            // ---- Saludo ----
            RowLayout {
                Layout.fillWidth: true
                spacing: 10
                Layout.topMargin: 12

                Rectangle {
                    width: 36; height: 36; radius: 18
                    color: "#182234"
                    border.color: "#cbd5e1"
                    border.width: 2
                    Text {
                        anchors.centerIn: parent
                        text: "BP"
                        color: "#facc15"
                        font.pixelSize: 11
                        font.bold: true
                    }
                }

                ColumnLayout {
                    Layout.fillWidth: true
                    spacing: 2
                    Text {
                        text: "Buenos días"
                        color: "#374151"
                        font.pixelSize: 12
                    }
                    Text {
                        text: root.todayLabel()
                        color: "#111827"
                        font.pixelSize: 15
                        font.bold: true
                    }
                }
            }

            // ---- Ingresos de hoy ----
            Rectangle {
                Layout.fillWidth: true
                implicitHeight: 86
                radius: 14
                gradient: Gradient {
                    orientation: Gradient.Horizontal
                    GradientStop { position: 0.0; color: "#1d5fd6" }
                    GradientStop { position: 1.0; color: "#3874e8" }
                }

                ColumnLayout {
                    anchors.fill: parent
                    anchors.leftMargin: 20
                    anchors.rightMargin: 20
                    anchors.topMargin: 14
                    anchors.bottomMargin: 14
                    spacing: 6

                    RowLayout {
                        spacing: 7
                        Text { text: "💵"; font.pixelSize: 13 }
                        Text {
                            text: "Ingresos de hoy"
                            color: "#ffffff"
                            font.pixelSize: 12
                            font.bold: true
                        }
                    }
                    Text {
                        text: Theme.money(root.stats.income_today || 0)
                        color: "#ffffff"
                        font.pixelSize: 26
                        font.bold: true
                    }
                }
            }

            // ---- Métricas ----
            Grid {
                id: statsGrid
                Layout.fillWidth: true
                columns: 3
                spacing: 14

                Repeater {
                    model: [
                        { key: "today", label: "Citas hoy", icon: "📅", bg: "#dbeafe", fg: "#2563eb" },
                        { key: "scheduled", label: "Pendientes", icon: "⏳", bg: "#fef3c7", fg: "#d97706" },
                        { key: "confirmed", label: "Confirmadas", icon: "✓", bg: "#dcfce7", fg: "#16a34a" },
                        { key: "completed", label: "Finalizadas", icon: "✔", bg: "#d1fae5", fg: "#059669" },
                        { key: "cancelled", label: "Canceladas", icon: "✕", bg: "#fee2e2", fg: "#ef4444" },
                        { key: "clients", label: "Clientes", icon: "👥", bg: "#fef3c7", fg: "#d97706" }
                    ]
                    delegate: Rectangle {
                        id: statCard
                        required property var modelData
                        width: (statsGrid.width - statsGrid.spacing * 2) / 3
                        height: 88
                        radius: 14
                        color: "#ffffff"
                        border.color: "#e6e9ef"
                        border.width: 1

                        ColumnLayout {
                            anchors.fill: parent
                            anchors.leftMargin: 16
                            anchors.rightMargin: 16
                            anchors.topMargin: 12
                            anchors.bottomMargin: 12
                            spacing: 5

                            Rectangle {
                                width: 28; height: 28; radius: 14
                                color: statCard.modelData.bg
                                Text {
                                    anchors.centerIn: parent
                                    text: statCard.modelData.icon
                                    color: statCard.modelData.fg
                                    font.pixelSize: 13
                                    font.bold: true
                                }
                            }
                            Text {
                                text: String(root.statValue(statCard.modelData.key))
                                color: "#111827"
                                font.pixelSize: 17
                                font.bold: true
                            }
                            Text {
                                text: statCard.modelData.label
                                color: "#374151"
                                font.pixelSize: 11
                            }
                        }
                    }
                }
            }

            // ---- Accesos rápidos ----
            Text {
                text: "Accesos rápidos"
                color: "#111827"
                font.pixelSize: 14
                font.bold: true
                Layout.topMargin: 2
            }

            Grid {
                id: quickGrid
                Layout.fillWidth: true
                columns: 4
                spacing: 14

                Repeater {
                    model: [
                        { title: "Nueva cita", icon: "+", bg: "#dbeafe", fg: "#2563eb", action: "appointment" },
                        { title: "Atención rápida", icon: "⚡", bg: "#fef3c7", fg: "#d97706", action: "quick" },
                        { title: "Cliente", icon: "👤+", bg: "#d1fae5", fg: "#059669", action: "client" },
                        { title: "Cobrar", icon: "🧾", bg: "#d1fae5", fg: "#059669", action: "charge" },
                        { title: "Agenda", icon: "📅", bg: "#e2e8f0", fg: "#475569", action: "agenda" },
                        { title: "Reportes", icon: "📊", bg: "#fef3c7", fg: "#d97706", action: "reports" }
                    ]
                    delegate: Rectangle {
                        id: quickCard
                        required property var modelData
                        width: (quickGrid.width - quickGrid.spacing * 3) / 4
                        height: 80
                        radius: 14
                        color: "#ffffff"
                        border.color: quickMouse.containsMouse ? "#cbd5e1" : "#e6e9ef"
                        border.width: 1

                        function run() {
                            switch (modelData.action) {
                            case "appointment": root.newAppointmentClicked(); break
                            case "quick": quickDialog.open(); break
                            case "client": root.newClientClicked(); break
                            case "charge": chargeDialog.open(); break
                            case "agenda": root.openAgendaClicked(); break
                            case "reports": root.openReportsClicked(); break
                            }
                        }

                        ColumnLayout {
                            anchors.centerIn: parent
                            width: parent.width - 28
                            spacing: 6

                            Rectangle {
                                width: 34; height: 34; radius: 17
                                color: quickCard.modelData.bg
                                Layout.alignment: Qt.AlignHCenter
                                Text {
                                    anchors.centerIn: parent
                                    text: quickCard.modelData.icon
                                    color: quickCard.modelData.fg
                                    font.pixelSize: 15
                                    font.bold: true
                                }
                            }
                            Text {
                                text: quickCard.modelData.title
                                color: "#111827"
                                font.pixelSize: 12
                                Layout.alignment: Qt.AlignHCenter
                            }
                        }

                        MouseArea {
                            id: quickMouse
                            anchors.fill: parent
                            hoverEnabled: true
                            cursorShape: Qt.PointingHandCursor
                            onClicked: quickCard.run()
                        }
                    }
                }
            }

            Item { Layout.preferredHeight: 8 }
        }
    }
}
