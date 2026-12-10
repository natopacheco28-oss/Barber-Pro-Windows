import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Theme
import "../components"

Dialog {
    id: root
    modal: true
    anchors.centerIn: Overlay.overlay
    title: "Nueva cita"
    standardButtons: Dialog.NoButton
    width: 560
    padding: 20

    property var clients: []
    property var barbers: []
    property var services: []
    property var selectedServiceIds: []
    property string initialDate: Qt.formatDate(new Date(), "yyyy-MM-dd")
    property string initialTime: Qt.formatTime(new Date(), "HH:mm")
    property string errorText: ""

    signal saved()

    function openNew() {
        clients = ClientsCtl.search("")
        barbers = BarbersCtl.list()
        services = ServicesCtl.list(false)
        root.selectedServiceIds = []
        clientCombo.currentIndex = clients.length > 0 ? 0 : -1
        newClientName.text = ""
        newClientPhone.text = ""
        dateField.text = Qt.formatDate(new Date(), "yyyy-MM-dd")
        var now = new Date()
        timeField.text = ("0" + (now.getHours() + 1)).slice(-2) + ":00"
        notesArea.text = ""
        discountField.text = "0"
        errorText = ""
        open()
    }

    function selectedDuration() {
        var total = 0
        for (var i = 0; i < services.length; i++) {
            if (selectedServiceIds.indexOf(services[i].id) >= 0)
                total += services[i].duration_min
        }
        return total
    }

    function selectedTotal() {
        var total = 0
        for (var i = 0; i < services.length; i++) {
            if (selectedServiceIds.indexOf(services[i].id) >= 0)
                total += services[i].price
        }
        return total
    }

    function toggleService(id) {
        var idx = selectedServiceIds.indexOf(id)
        var list = selectedServiceIds.slice()
        if (idx >= 0) list.splice(idx, 1)
        else list.push(id)
        selectedServiceIds = list
    }

    function save() {
        var isNewClient = clientCombo.currentIndex === 0
        var payload = {
            barber_id: barbers.length > 0 ? barbers[barberCombo.currentIndex].id : null,
            service_ids: selectedServiceIds,
            date: dateField.text.trim(),
            time: timeField.text.trim(),
            notes: notesArea.text,
            discount: parseFloat(discountField.text) || 0
        }
        if (isNewClient) {
            payload.new_client_name = newClientName.text.trim()
            payload.new_client_phone = newClientPhone.text.trim()
            if (!payload.new_client_name) {
                errorText = "Escribe el nombre del cliente nuevo."
                return
            }
        } else {
            var client = clients[clientCombo.currentIndex - 1]
            if (!client) { errorText = "Selecciona un cliente."; return }
            payload.client_id = client.id
        }
        if (barberCombo.currentIndex < 0) { errorText = "Selecciona un barbero."; return }
        if (selectedServiceIds.length === 0) { errorText = "Selecciona al menos un servicio."; return }

        var result = AppointmentsCtl.create(payload)
        if (!result.ok) { errorText = result.error || "No se pudo crear la cita."; return }
        close()
        saved()
    }

    contentItem: ColumnLayout {
        spacing: 10

        Text { text: "Nueva cita"; font.pixelSize: Theme.fontTitle; font.bold: true; color: Theme.text }

        RowLayout {
            Layout.fillWidth: true
            spacing: 10
            ColumnLayout {
                Layout.fillWidth: true
                Text { text: "Cliente"; font.pixelSize: Theme.fontCaption; color: Theme.textSecondary }
                Combo {
                    id: clientCombo
                    Layout.fillWidth: true
                    model: ["➕ Cliente nuevo…"].concat(root.clients.map(c => c.name + (c.phone ? " · " + c.phone : "")))
                }
            }
        }

        RowLayout {
            visible: clientCombo.currentIndex === 0
            Layout.fillWidth: true
            spacing: 10
            TextField { id: newClientName; placeholderText: "Nombre del cliente nuevo"; Layout.fillWidth: true }
            TextField { id: newClientPhone; placeholderText: "Teléfono (WhatsApp)"; Layout.preferredWidth: 170 }
        }

        RowLayout {
            Layout.fillWidth: true
            spacing: 10
            ColumnLayout {
                Layout.fillWidth: true
                Text { text: "Barbero"; font.pixelSize: Theme.fontCaption; color: Theme.textSecondary }
                Combo { id: barberCombo; Layout.fillWidth: true; model: root.barbers.map(b => b.name + (b.specialty ? " · " + b.specialty : "")) }
            }
        }

        Text { text: "Servicios"; font.pixelSize: Theme.fontCaption; color: Theme.textSecondary }
        Rectangle {
            Layout.fillWidth: true
            Layout.preferredHeight: 150
            radius: Theme.radiusSmall
            border.color: Theme.border
            color: Theme.surface
            clip: true
            ScrollView {
                anchors.fill: parent
                anchors.margins: 6
                ListView {
                    model: root.services
                    delegate: ItemDelegate {
                        width: ListView.view.width
                        contentItem: RowLayout {
                            spacing: 8
                            CheckBox {
                                checked: root.selectedServiceIds.indexOf(modelData.id) >= 0
                                onToggled: root.toggleService(modelData.id)
                            }
                            Text { text: modelData.name; color: Theme.text; Layout.fillWidth: true }
                            Text { text: modelData.duration_min + " min · " + Theme.money(modelData.price); color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                        }
                    }
                }
            }
        }
        Text {
            text: "Duración: " + root.selectedDuration() + " min  ·  Total: " + Theme.money(root.selectedTotal())
            color: Theme.textSecondary
            font.pixelSize: Theme.fontCaption
        }

        RowLayout {
            Layout.fillWidth: true
            spacing: 10
            ColumnLayout { Text { text: "Fecha"; font.pixelSize: Theme.fontCaption; color: Theme.textSecondary } TextField { id: dateField; placeholderText: "AAAA-MM-DD"; Layout.preferredWidth: 130 } }
            ColumnLayout { Text { text: "Hora"; font.pixelSize: Theme.fontCaption; color: Theme.textSecondary } TextField { id: timeField; placeholderText: "HH:MM"; Layout.preferredWidth: 90 } }
            ColumnLayout { Text { text: "Descuento $"; font.pixelSize: Theme.fontCaption; color: Theme.textSecondary } TextField { id: discountField; text: "0"; Layout.preferredWidth: 80 } }
        }

        TextArea {
            id: notesArea
            Layout.fillWidth: true
            Layout.preferredHeight: 56
            placeholderText: "Notas (opcional)"
            wrapMode: TextEdit.Wrap
        }

        Text { visible: root.errorText !== ""; text: root.errorText; color: Theme.danger; wrapMode: Text.WordWrap; Layout.fillWidth: true }

        RowLayout {
            Layout.alignment: Qt.AlignRight
            spacing: 10
            PrimaryButton { text: "Cancelar"; subtle: true; onClicked: root.close() }
            PrimaryButton { text: "Crear cita"; onClicked: root.save() }
        }
    }
}
