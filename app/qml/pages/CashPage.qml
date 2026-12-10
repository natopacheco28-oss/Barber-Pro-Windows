import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Theme
import "../components"

Item {
    id: root
    property var session: ({})
    property var services: []
    property var cart: []
    property var clients: []
    property var history: []
    property var cut: ({})
    property string message: ""

    function refresh() {
        session = CashCtl.currentSession()
        services = ServicesCtl.list(false)
        clients = ClientsCtl.search("")
        barbers = BarbersCtl.list()
        history = CashCtl.salesHistory(30)
        cut = CashCtl.summary()
    }

    function cartTotal() {
        var t = 0
        for (var i = 0; i < cart.length; i++) t += cart[i].unit_price * cart[i].quantity
        var d = parseFloat(discountField.text) || 0
        return Math.max(0, t - d)
    }

    Component.onCompleted: refresh()
    // Datos frescos al entrar a Caja (barberos y clientes nuevos).
    onVisibleChanged: if (visible) refresh()

    ColumnLayout {
        anchors.fill: parent
        spacing: Theme.spacing

        RowLayout {
            Layout.fillWidth: true
            Text { text: "Caja"; font.pixelSize: Theme.fontTitle; font.bold: true; color: Theme.text; Layout.fillWidth: true }
            Rectangle {
                radius: 12
                height: 26
                implicitWidth: sessionLabel.implicitWidth + 20
                color: session.id ? Theme.successSoft : Theme.warningSoft
                Text { id: sessionLabel; anchors.centerIn: parent; text: session.id ? "CAJA ABIERTA" : "CAJA CERRADA"; color: session.id ? Theme.success : Theme.warning; font.bold: true; font.pixelSize: Theme.fontCaption }
            }
        }

        // ---------- Sin caja abierta ----------
        SectionCard {
            Layout.fillWidth: true
            visible: !root.session.id
            title: "Abrir caja"
            RowLayout {
                Layout.fillWidth: true
                spacing: 12
                Text { text: "Fondo inicial $"; color: Theme.textSecondary }
                TextField { id: fundField; text: "500"; Layout.preferredWidth: 120; inputMethodHints: Qt.ImhFormattedNumbersOnly }
                TextField { id: openedByField; placeholderText: "Responsable"; Layout.preferredWidth: 200 }
                PrimaryButton { text: "Abrir caja"; onClicked: {
                    var r = CashCtl.openSession(parseFloat(fundField.text) || 0, openedByField.text)
                    if (!r.ok) { msgBar.show(r.error, true); return }
                    msgBar.show("Caja abierta correctamente.", false)
                    root.refresh()
                } }
            }
        }

        // ---------- Con caja abierta ----------
        RowLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: Theme.spacing
            visible: !!root.session.id

            // POS: servicios + carrito
            ColumnLayout {
                Layout.preferredWidth: 400
                Layout.fillHeight: true
                spacing: 10
                Text { text: "Cobrar"; font.bold: true; color: Theme.text; font.pixelSize: Theme.fontBodyLarge }

                Rectangle {
                    Layout.fillWidth: true
                    Layout.fillHeight: true
                    radius: Theme.radius
                    color: Theme.surface
                    border.color: Theme.border
                    clip: true
                    ColumnLayout {
                        anchors.fill: parent
                        anchors.margins: 10
                        spacing: 6
                        Text { text: "Servicios"; font.bold: true; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                        ScrollView {
                            Layout.fillWidth: true
                            Layout.fillHeight: true
                            contentWidth: availableWidth
                            Flow {
                                width: parent.width
                                spacing: 6
                                Repeater {
                                    model: root.services
                                    delegate: Button {
                                        required property var modelData
                                        text: modelData.name + "\n" + Theme.money(modelData.price)
                                        font.pixelSize: Theme.fontCaption
                                        onClicked: {
                                            var items = root.cart.slice()
                                            items.push({ service_id: modelData.id, name: modelData.name, quantity: 1, unit_price: modelData.price, barber_id: barberCombo.currentIndex > 0 ? root.barbers[barberCombo.currentIndex - 1].id : null })
                                            root.cart = items
                                        }
                                        background: Rectangle { radius: 8; color: Theme.accentSoft; border.color: Theme.accent; border.width: 1 }
                                        contentItem: Text { text: parent.text; color: Theme.accentDark; font: parent.font; horizontalAlignment: Text.AlignHCenter; verticalAlignment: Text.AlignVCenter }
                                    }
                                }
                            }
                        }
                        Text { text: "Barbero (opcional)"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                        Combo {
                            id: barberCombo
                            Layout.fillWidth: true
                            model: ["— Sin barbero —"].concat(root.barbers.map(b => b.name + (b.specialty ? " · " + b.specialty : "")))
                        }
                        Text { text: "Cliente (opcional)"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                        Combo {
                            id: clientCombo
                            Layout.fillWidth: true
                            model: ["— Sin cliente —"].concat(root.clients.map(c => c.name))
                        }
                        Combo {
                            id: paymentCombo
                            Layout.fillWidth: true
                            model: ["Efectivo", "Tarjeta", "Transferencia"]
                        }
                    }
                }
            }

            // Carrito y cobro
            ColumnLayout {
                Layout.fillWidth: true
                Layout.fillHeight: true
                spacing: 10

                Rectangle {
                    Layout.fillWidth: true
                    Layout.fillHeight: true
                    radius: Theme.radius
                    color: Theme.surface
                    border.color: Theme.border
                    ColumnLayout {
                        anchors.fill: parent
                        anchors.margins: 12
                        spacing: 8
                        Text { text: "Ticket"; font.bold: true; font.pixelSize: Theme.fontBodyLarge; color: Theme.text }
                        ListView {
                            id: cartList
                            Layout.fillWidth: true
                            Layout.fillHeight: true
                            clip: true
                            spacing: 6
                            model: root.cart
                            delegate: Rectangle {
                                required property var modelData
                                required property int index
                                width: ListView.view.width
                                height: 52
                                radius: 8
                                color: Theme.bg
                                RowLayout {
                                    anchors.fill: parent
                                    anchors.margins: 8
                                    spacing: 8
                                    Text { text: modelData.name; color: Theme.text; Layout.fillWidth: true; elide: Text.ElideRight }
                                    Text { text: Theme.money(modelData.unit_price); color: Theme.textSecondary }
                                    Text { text: "× " + modelData.quantity; color: Theme.textSecondary }
                                    ToolButton { text: "✕"; onClicked: { var items = root.cart.slice(); items.splice(index, 1); root.cart = items } }
                                }
                            }
                        }
                        RowLayout {
                            Layout.fillWidth: true
                            Text { text: "Descuento $"; color: Theme.textSecondary }
                            TextField { id: discountField; text: "0"; Layout.preferredWidth: 90; inputMethodHints: Qt.ImhFormattedNumbersOnly; onTextChanged: {} }
                        }
                        RowLayout {
                            Layout.fillWidth: true
                            Text { text: "TOTAL"; font.bold: true; color: Theme.text; font.pixelSize: Theme.fontBodyLarge }
                            Item { Layout.fillWidth: true }
                            Text { text: Theme.money(root.cartTotal()); font.bold: true; font.pixelSize: 22; color: Theme.accent }
                        }
                        Text { id: cashHint; text: paymentCombo.currentIndex === 0 ? "Efectivo: ingresa el monto recibido al cobrar." : "Pago con tarjeta/transferencia"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                        PrimaryButton {
                            Layout.fillWidth: true
                            text: "Cobrar " + Theme.money(root.cartTotal())
                            enabled: root.cart.length > 0
                            onClicked: {
                                var payload = {
                                    items: root.cart,
                                    payment_method: ["cash", "card", "transfer"][paymentCombo.currentIndex],
                                    discount: parseFloat(discountField.text) || 0
                                }
                                if (clientCombo.currentIndex > 0) payload.client_id = root.clients[clientCombo.currentIndex - 1].id
                                if (barberCombo.currentIndex > 0 && root.barbers.length > 0) payload.barber_id = root.barbers[barberCombo.currentIndex - 1].id
                                var r = CashCtl.checkout(payload)
                                if (!r.ok) { msgBar.show(r.error, true); return }
                                // El cobro ya imprimió el ticket en el servidor.
                                if (r.printed === false)
                                    msgBar.show(r.print_message || "La venta se registró, pero no se imprimió el ticket.", true)
                                else
                                    msgBar.show("Venta registrada — folio #" + r.sale.folio + " · Ticket impreso", false)
                                root.cart = []
                                discountField.text = "0"
                                root.refresh()
                            }
                        }
                    }
                }
            }
        }

        // ---------- Resumen / corte ----------
        RowLayout {
            Layout.fillWidth: true
            spacing: Theme.spacing
            visible: !!root.session.id

            SectionCard {
                Layout.fillWidth: true
                title: "Corte de caja (sesión actual)"
                Text { text: "Fondo inicial: " + Theme.money(root.session.initial_fund); color: Theme.text }
                Text { text: "Entradas/salidas e ingresos en efectivo se calculan al cerrar."; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption; wrapMode: Text.WordWrap; Layout.fillWidth: true }
                RowLayout {
                    spacing: 10
                    TextField { id: countedField; placeholderText: "Efectivo contado $"; Layout.preferredWidth: 170; inputMethodHints: Qt.ImhFormattedNumbersOnly }
                    PrimaryButton { text: "Cerrar caja"; onClicked: {
                        var r = CashCtl.closeSession(parseFloat(countedField.text) || 0, "", "")
                        if (!r.ok) { msgBar.show(r.error, true); return }
                        var s = r.session
                        msgBar.show("Caja cerrada. Esperado: " + Theme.money(s.expected) + " · Diferencia: " + Theme.money(s.difference), false)
                        countedField.text = ""
                        root.refresh()
                    } }
                }
                RowLayout {
                    spacing: 10
                    TextField { id: movAmount; placeholderText: "Monto $"; Layout.preferredWidth: 110; inputMethodHints: Qt.ImhFormattedNumbersOnly }
                    TextField { id: movConcept; placeholderText: "Concepto (ej. compra de insumos)"; Layout.fillWidth: true }
                    PrimaryButton { text: "Entrada"; subtle: true; onClicked: { var r = CashCtl.addMovement("in", movConcept.text, parseFloat(movAmount.text) || 0, "cash"); if (!r.ok) msgBar.show(r.error, true); else { movAmount.text = ""; movConcept.text = ""; msgBar.show("Movimiento registrado", false) } } }
                    PrimaryButton { text: "Salida"; subtle: true; onClicked: { var r = CashCtl.addMovement("out", movConcept.text, parseFloat(movAmount.text) || 0, "cash"); if (!r.ok) msgBar.show(r.error, true); else { movAmount.text = ""; movConcept.text = ""; msgBar.show("Movimiento registrado", false) } } }
                }
            }
        }

        // ---------- Historial de ventas ----------
        SectionCard {
            Layout.fillWidth: true
            Layout.preferredHeight: 180
            title: "Ventas recientes"
            ListView {
                Layout.fillWidth: true
                Layout.fillHeight: true
                clip: true
                model: root.history
                delegate: RowLayout {
                    required property var modelData
                    width: ListView.view.width
                    Text { text: "#" + modelData.folio; color: Theme.textSecondary; Layout.preferredWidth: 60 }
                    Text { text: (modelData.created_at || "").substring(5, 16).replace("T", " "); color: Theme.textSecondary; Layout.preferredWidth: 110 }
                    Text { text: modelData.client_name || "Cliente general"; color: Theme.text; Layout.fillWidth: true; elide: Text.ElideRight }
                    Text { text: modelData.payment_method === "cash" ? "Efectivo" : modelData.payment_method === "card" ? "Tarjeta" : "Transferencia"; color: Theme.textSecondary; Layout.preferredWidth: 100 }
                    Text { text: Theme.money(modelData.total); font.bold: true; color: Theme.text; Layout.preferredWidth: 90; horizontalAlignment: Text.AlignRight }
                }
            }
        }

        // Barra de mensajes
        Rectangle {
            id: msgBar
            Layout.fillWidth: true
            height: msgLabel.implicitHeight + 12
            visible: msgLabel.text !== ""
            radius: 8
            color: msgBar.isError ? Theme.dangerSoft : Theme.successSoft
            property bool isError: false
            function show(msg, isError) { msgLabel.text = msg; msgBar.isError = isError; msgTimer.restart() }
            Text { id: msgLabel; anchors.centerIn: parent; width: parent.width - 20; wrapMode: Text.WordWrap; color: msgBar.isError ? Theme.danger : Theme.success; font.pixelSize: Theme.fontCaption }
            Timer { id: msgTimer; interval: 4000; onTriggered: msgLabel.text = "" }
        }
    }

    property var barbers: []
}
