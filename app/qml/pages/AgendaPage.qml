import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Theme
import "../components"

Item {
    id: root
    property date currentMonth: new Date()
    property string selectedDay: Qt.formatDate(new Date(), "yyyy-MM-dd")
    property var dayAppointments: []
    property var monthCounts: ({})
    property var selectedAppointment: null

    function refresh() {
        dayAppointments = AppointmentsCtl.listDay(selectedDay)
        monthCounts = AppointmentsCtl.monthCounts(currentMonth.getFullYear(), currentMonth.getMonth() + 1)
    }

    function monthLabel() {
        var months = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"]
        return months[currentMonth.getMonth()] + " " + currentMonth.getFullYear()
    }

    function newAppointment() {
        appointmentDialog.openNew()
    }

    Component.onCompleted: refresh()

    AppointmentDialog {
        id: appointmentDialog
        onSaved: refresh()
    }

    Dialog {
        id: detailDialog
        modal: true
        width: 480
        padding: 20
        title: "Cita"
        standardButtons: Dialog.NoButton
        property var appt: null

        contentItem: ColumnLayout {
            spacing: 8
            Text { text: detailDialog.appt ? (detailDialog.appt.client_name || "Cliente") : ""; font.pixelSize: Theme.fontTitle; font.bold: true; color: Theme.text }
            Text { text: detailDialog.appt ? (detailDialog.appt.services || "") : ""; color: Theme.textSecondary; wrapMode: Text.WordWrap; Layout.fillWidth: true }
            GridLayout {
                columns: 2
                columnSpacing: 16
                rowSpacing: 4
                Text { text: "Fecha:"; color: Theme.textSecondary }
                Text { text: detailDialog.appt ? detailDialog.appt.starts_at.substring(0, 16).replace("T", " ") : ""; color: Theme.text }
                Text { text: "Barbero:"; color: Theme.textSecondary }
                Text { text: detailDialog.appt ? (detailDialog.appt.barber_name || "—") : ""; color: Theme.text }
                Text { text: "Teléfono:"; color: Theme.textSecondary }
                Text { text: detailDialog.appt ? (detailDialog.appt.client_phone || "—") : ""; color: Theme.text }
                Text { text: "Total:"; color: Theme.textSecondary }
                Text { text: detailDialog.appt ? Theme.money(detailDialog.appt.price - detailDialog.appt.discount) : ""; color: Theme.text; font.bold: true }
            }
            StatusBadge { status: detailDialog.appt ? detailDialog.appt.status : "scheduled" }
            Text { text: detailDialog.appt && detailDialog.appt.notes ? "Notas: " + detailDialog.appt.notes : ""; wrapMode: Text.WordWrap; Layout.fillWidth: true; visible: detailDialog.appt && detailDialog.appt.notes }

            RowLayout {
                Layout.fillWidth: true
                spacing: 8
                PrimaryButton { text: "Confirmar"; subtle: true; visible: detailDialog.appt && detailDialog.appt.status === "scheduled"; onClicked: { AppointmentsCtl.setStatus(detailDialog.appt.id, "confirmed"); detailDialog.close(); root.refresh() } }
                PrimaryButton { text: "Iniciar"; subtle: true; visible: detailDialog.appt && detailDialog.appt.status === "confirmed"; onClicked: { AppointmentsCtl.setStatus(detailDialog.appt.id, "in_progress"); detailDialog.close(); root.refresh() } }
                PrimaryButton { text: "Finalizar"; visible: detailDialog.appt && (detailDialog.appt.status === "in_progress" || detailDialog.appt.status === "confirmed"); onClicked: { AppointmentsCtl.setStatus(detailDialog.appt.id, "completed"); detailDialog.close(); root.refresh() } }
            }
            RowLayout {
                Layout.fillWidth: true
                spacing: 8
                PrimaryButton { text: "WhatsApp"; subtle: true; onClicked: whatsappMenu.popup() }
                PrimaryButton { text: "Cancelar cita"; danger: true; visible: detailDialog.appt && ["scheduled","confirmed","in_progress"].indexOf(detailDialog.appt.status) >= 0; onClicked: { AppointmentsCtl.setStatus(detailDialog.appt.id, "cancelled"); detailDialog.close(); root.refresh() } }
                PrimaryButton { text: "No asistió"; subtle: true; visible: detailDialog.appt && ["scheduled","confirmed"].indexOf(detailDialog.appt.status) >= 0; onClicked: { AppointmentsCtl.setStatus(detailDialog.appt.id, "no_show"); detailDialog.close(); root.refresh() } }
                Item { Layout.fillWidth: true }
                PrimaryButton { text: "Cerrar"; onClicked: detailDialog.close() }
            }
        }
    }

    Menu {
        id: whatsappMenu
        MenuItem { text: "Enviar confirmación"; onTriggered: root.sendWhatsApp("confirm") }
        MenuItem { text: "Enviar recordatorio"; onTriggered: root.sendWhatsApp("reminder") }
    }

    function sendWhatsApp(kind) {
        if (!detailDialog.appt) return
        var msg = WhatsAppCtl.appointmentMessage(String(detailDialog.appt.id), kind, detailDialog.appt.client_phone || "")
        var ok = WhatsAppCtl.openChat(detailDialog.appt.client_phone || "", msg)
        if (!ok) toast.show("El cliente no tiene un teléfono válido.")
    }

    // Toast simple
    Rectangle {
        id: toastBg
        visible: opacity > 0
        opacity: 0
        anchors.bottom: parent.bottom
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.bottomMargin: 24
        radius: 8
        color: Theme.text
        width: toastText.implicitWidth + 32
        height: 40
        z: 100
        Text { id: toastText; anchors.centerIn: parent; color: "white"; font.pixelSize: Theme.fontBody }
        Behavior on opacity { NumberAnimation { duration: 200 } }
        Timer { id: toastTimer; interval: 3000; onTriggered: toastBg.opacity = 0 }
    }
    QtObject {
        id: toast
        function show(msg) { toastText.text = msg; toastBg.opacity = 1; toastTimer.restart() }
    }

    RowLayout {
        anchors.fill: parent
        spacing: Theme.spacing

        // ---------- Panel izquierdo: calendario + navegación ----------
        ColumnLayout {
            Layout.preferredWidth: 372
            Layout.fillHeight: true
            spacing: Theme.spacing

            SectionCard {
                Layout.fillWidth: true
                RowLayout {
                    Layout.fillWidth: true
                    ToolButton { text: "‹"; onClicked: { var d = new Date(root.currentMonth); d.setMonth(d.getMonth() - 1); root.currentMonth = d; root.refresh() } }
                    Text { text: root.monthLabel(); font.bold: true; font.pixelSize: Theme.fontBodyLarge; color: Theme.text; Layout.fillWidth: true; horizontalAlignment: Text.AlignHCenter }
                    ToolButton { text: "›"; onClicked: { var d = new Date(root.currentMonth); d.setMonth(d.getMonth() + 1); root.currentMonth = d; root.refresh() } }
                }
                GridLayout {
                    columns: 7
                    columnSpacing: 4
                    rowSpacing: 4
                    Layout.fillWidth: true
                    Repeater { model: ["L","M","M","J","V","S","D"]; delegate: Text { text: modelData; horizontalAlignment: Text.AlignHCenter; color: Theme.textSecondary; font.pixelSize: 11; font.bold: true; Layout.fillWidth: true } }
                    Repeater {
                        model: {
                            var year = root.currentMonth.getFullYear()
                            var month = root.currentMonth.getMonth()
                            var first = new Date(year, month, 1)
                            var offset = (first.getDay() + 6) % 7  // lunes primero
                            var days = new Date(year, month + 1, 0).getDate()
                            var cells = []
                            for (var i = 0; i < offset; i++) cells.push(null)
                            for (var d = 1; d <= days; d++) cells.push(d)
                            return cells
                        }
                        delegate: Item {
                            property int day: modelData ? modelData : 0
                            Layout.fillWidth: true
                            Layout.preferredHeight: 38
                            Rectangle {
                                anchors.fill: parent
                                radius: 8
                                color: {
                                    if (!modelData) return "transparent"
                                    var iso = Qt.formatDate(new Date(root.currentMonth.getFullYear(), root.currentMonth.getMonth(), modelData), "yyyy-MM-dd")
                                    return iso === root.selectedDay ? Theme.accent : "transparent"
                                }
                                Text {
                                    anchors.centerIn: parent
                                    text: modelData ? modelData : ""
                                    font.pixelSize: 13
                                    color: {
                                        if (!modelData) return "transparent"
                                        var iso = Qt.formatDate(new Date(root.currentMonth.getFullYear(), root.currentMonth.getMonth(), modelData), "yyyy-MM-dd")
                                        return iso === root.selectedDay ? "white" : Theme.text
                                    }
                                    font.bold: modelData !== null && Qt.formatDate(new Date(), "yyyy-MM-dd") === Qt.formatDate(new Date(root.currentMonth.getFullYear(), root.currentMonth.getMonth(), modelData), "yyyy-MM-dd")
                                }
                                Rectangle {
                                    visible: modelData !== null && (root.monthCounts[Qt.formatDate(new Date(root.currentMonth.getFullYear(), root.currentMonth.getMonth(), modelData), "yyyy-MM-dd")] || 0) > 0
                                    width: 6; height: 6; radius: 3
                                    color: Theme.gold
                                    anchors.bottom: parent.bottom
                                    anchors.bottomMargin: 3
                                    anchors.horizontalCenter: parent.horizontalCenter
                                }
                                TapHandler {
                                    enabled: modelData !== null
                                    onTapped: {
                                        root.selectedDay = Qt.formatDate(new Date(root.currentMonth.getFullYear(), root.currentMonth.getMonth(), modelData), "yyyy-MM-dd")
                                        root.refresh()
                                    }
                                }
                            }
                        }
                    }
                }
                PrimaryButton { text: "Hoy"; subtle: true; onClicked: { root.currentMonth = new Date(); root.selectedDay = Qt.formatDate(new Date(), "yyyy-MM-dd"); root.refresh() } }
            }
        }

        // ---------- Panel derecho: citas del día ----------
        ColumnLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: Theme.spacing

            RowLayout {
                Layout.fillWidth: true
                Text { text: "Citas del " + root.selectedDay; font.pixelSize: Theme.fontTitle; font.bold: true; color: Theme.text; Layout.fillWidth: true }
                PrimaryButton { text: "+ Nueva cita"; onClicked: appointmentDialog.openNew() }
            }

            ScrollView {
                Layout.fillWidth: true
                Layout.fillHeight: true
                contentWidth: availableWidth
                ColumnLayout {
                    width: parent.width
                    spacing: 10
                    Repeater {
                        model: root.dayAppointments
                        delegate: Rectangle {
                            required property var modelData
                            Layout.fillWidth: true
                            implicitHeight: 74
                            radius: Theme.radius
                            color: Theme.surface
                            border.color: Theme.border
                            RowLayout {
                                anchors.fill: parent
                                anchors.margins: 12
                                spacing: 14
                                Text {
                                    text: modelData.starts_at.substring(11, 16)
                                    font.pixelSize: 20
                                    font.bold: true
                                    color: Theme.accent
                                    Layout.preferredWidth: 64
                                }
                                ColumnLayout {
                                    Layout.fillWidth: true
                                    spacing: 2
                                    Text { text: modelData.client_name || "Cliente"; font.bold: true; color: Theme.text; font.pixelSize: Theme.fontBodyLarge }
                                    Text { text: (modelData.services || ""); color: Theme.textSecondary; font.pixelSize: Theme.fontCaption; elide: Text.ElideRight; Layout.fillWidth: true }
                                    Text { text: (modelData.barber_name || "Sin barbero") + "  ·  " + Theme.money(modelData.price - modelData.discount); color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                                }
                                StatusBadge { status: modelData.status }
                                PrimaryButton { text: "Ver"; subtle: true; onClicked: { detailDialog.appt = modelData; detailDialog.open() } }
                            }
                        }
                    }
                    Text {
                        visible: root.dayAppointments.length === 0
                        text: "Sin citas este día. Toca «+ Nueva cita» para agendar una."
                        color: Theme.textSecondary
                    }
                }
            }
        }
    }
}
