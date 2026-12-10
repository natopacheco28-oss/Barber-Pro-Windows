import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Theme
import "../components"

Item {
    id: root
    property var clients: []
    property var selected: null
    property var detail: ({})

    function refresh() {
        clients = ClientsCtl.search(searchField.text)
        if (selected) {
            var d = ClientsCtl.detail(selected.id)
            if (d.ok) detail = d
        }
    }

    function select(client) {
        selected = client
        var d = ClientsCtl.detail(client.id)
        if (d.ok) detail = d
    }

    function newClient() {
        editDialog.openFor(null)
    }

    Component.onCompleted: refresh()

    Dialog {
        id: editDialog
        modal: true
        anchors.centerIn: Overlay.overlay
        width: 420
        title: editId === "" ? "Nuevo cliente" : "Editar cliente"
        standardButtons: Dialog.NoButton
        property string editId: ""
        property string errorText: ""

        function openFor(client) {
            editId = client && client.id ? String(client.id) : ""
            nameField.text = client ? client.name : ""
            phoneField.text = client ? client.phone : ""
            notesArea.text = client ? client.notes : ""
            errorText = ""
            open()
        }

        contentItem: ColumnLayout {
            spacing: 10
            TextField { id: nameField; placeholderText: "Nombre *"; Layout.fillWidth: true }
            TextField { id: phoneField; placeholderText: "Teléfono (WhatsApp)"; Layout.fillWidth: true }
            TextArea {
                id: notesArea
                placeholderText: "Notas"
                Layout.fillWidth: true
                Layout.preferredHeight: 70
                wrapMode: TextEdit.Wrap
                background: Rectangle {
                    radius: Theme.radiusSmall
                    color: Theme.surface
                    border.width: 1
                    border.color: notesArea.activeFocus ? Theme.accent : Theme.border
                }
            }
            Text { text: editDialog.errorText; color: Theme.danger; visible: editDialog.errorText !== ""; wrapMode: Text.WordWrap; Layout.fillWidth: true }
            RowLayout {
                Layout.alignment: Qt.AlignRight
                spacing: 8
                PrimaryButton { text: "Cancelar"; subtle: true; onClicked: editDialog.close() }
                PrimaryButton {
                    text: "Guardar"
                    onClicked: {
                        var payload = { name: nameField.text, phone: phoneField.text, notes: notesArea.text }
                        if (editDialog.editId !== "") payload.id = parseInt(editDialog.editId)
                        var r = ClientsCtl.save(payload)
                        if (!r.ok) { editDialog.errorText = r.error; return }
                        editDialog.close()
                        root.refresh()
                    }
                }
            }
        }
    }

    RowLayout {
        anchors.fill: parent
        spacing: Theme.spacing

        // Lista de clientes
        ColumnLayout {
            Layout.preferredWidth: 400
            Layout.fillHeight: true
            spacing: 10

            RowLayout {
                Layout.fillWidth: true
                Text { text: "Clientes"; font.pixelSize: Theme.fontTitle; font.bold: true; color: Theme.text; Layout.fillWidth: true }
                PrimaryButton { text: "+ Nuevo"; onClicked: editDialog.openFor(null) }
            }
            TextField {
                id: searchField
                Layout.fillWidth: true
                placeholderText: "Buscar por nombre o teléfono…"
                onTextChanged: root.refresh()
            }
            ListView {
                Layout.fillWidth: true
                Layout.fillHeight: true
                clip: true
                spacing: 6
                model: root.clients
                delegate: Rectangle {
                    required property var modelData
                    width: ListView.view.width
                    height: 64
                    radius: 10
                    color: root.selected && root.selected.id === modelData.id ? Theme.accentSoft : Theme.surface
                    border.color: Theme.border
                    RowLayout {
                        anchors.fill: parent
                        anchors.margins: 10
                        spacing: 10
                        Rectangle {
                            width: 40; height: 40; radius: 20
                            color: Theme.accent
                            Text { anchors.centerIn: parent; text: (modelData.name || "?").charAt(0).toUpperCase(); color: "white"; font.bold: true }
                        }
                        ColumnLayout {
                            Layout.fillWidth: true
                            spacing: 1
                            Text { text: modelData.name; font.bold: true; color: Theme.text }
                            Text { text: (modelData.phone || "sin teléfono") + "  ·  " + modelData.points + " pts"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                        }
                        Text { text: modelData.visits + " visitas"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                    }
                    TapHandler { onTapped: root.select(modelData) }
                }
            }
        }

        // Detalle
        Rectangle {
            Layout.fillWidth: true
            Layout.fillHeight: true
            radius: Theme.radius
            color: Theme.surface
            border.color: Theme.border

            ColumnLayout {
                anchors.fill: parent
                anchors.margins: 18
                spacing: 12
                visible: root.selected !== null

                RowLayout {
                    Layout.fillWidth: true
                    ColumnLayout {
                        Layout.fillWidth: true
                        Text { text: root.detail.name || ""; font.pixelSize: Theme.fontTitle; font.bold: true; color: Theme.text }
                        Text { text: root.detail.phone || "Sin teléfono"; color: Theme.textSecondary }
                    }
                    PrimaryButton { text: "Editar"; subtle: true; onClicked: editDialog.openFor(root.selected) }
                    PrimaryButton { text: "WhatsApp"; subtle: true; onClicked: WhatsAppCtl.openChat(root.detail.phone || "", "Hola " + (root.detail.name || "")) }
                }

                RowLayout {
                    spacing: 18
                    Repeater {
                        model: [
                            { label: "Visitas", value: String(root.detail.visits || 0) },
                            { label: "Total gastado", value: Theme.money(root.detail.total_spent || 0) },
                            { label: "Puntos", value: String(root.detail.points || 0) }
                        ]
                        delegate: ColumnLayout {
                            Text { text: modelData.value; font.pixelSize: 22; font.bold: true; color: Theme.accent }
                            Text { text: modelData.label; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                        }
                    }
                }

                Text { text: "Historial de visitas"; font.bold: true; color: Theme.text }
                ListView {
                    Layout.fillWidth: true
                    Layout.fillHeight: true
                    clip: true
                    spacing: 6
                    model: root.detail.history || []
                    delegate: Rectangle {
                        required property var modelData
                        width: ListView.view.width
                        height: 54
                        radius: 8
                        color: Theme.bg
                        RowLayout {
                            anchors.fill: parent
                            anchors.margins: 8
                            ColumnLayout {
                                Layout.fillWidth: true
                                spacing: 0
                                Text { text: (modelData.starts_at || "").substring(0, 16).replace("T", " "); font.bold: true; color: Theme.text; font.pixelSize: Theme.fontCaption }
                                Text { text: modelData.services || ""; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption; elide: Text.ElideRight; Layout.fillWidth: true }
                            }
                            Text { text: modelData.barber || ""; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                        }
                    }
                    Text { anchors.centerIn: parent; visible: (root.detail.history || []).length === 0; text: "Aún no hay visitas registradas."; color: Theme.textSecondary }
                }

                PrimaryButton {
                    text: "Eliminar cliente"
                    danger: true
                    onClicked: { deleteDialog.open() }
                }
            }

            Text {
                visible: root.selected === null
                anchors.centerIn: parent
                text: "Selecciona un cliente para ver su detalle"
                color: Theme.textSecondary
            }
        }
    }

    Dialog {
        id: deleteDialog
        modal: true
        title: "Eliminar cliente"
        standardButtons: Dialog.NoButton
        contentItem: ColumnLayout {
            spacing: 12
            Text { text: "¿Eliminar a " + (root.selected ? root.selected.name : "") + "?\nSe borrará su historial de puntos y se desvinculará de sus citas y ventas."; wrapMode: Text.WordWrap; Layout.preferredWidth: 360 }
            RowLayout {
                Layout.alignment: Qt.AlignRight
                PrimaryButton { text: "Cancelar"; subtle: true; onClicked: deleteDialog.close() }
                PrimaryButton { text: "Eliminar"; danger: true; onClicked: {
                    var r = ClientsCtl.remove(root.selected.id)
                    deleteDialog.close()
                    if (r.ok) { root.selected = null; root.detail = {}; root.refresh() }
                } }
            }
        }
    }
}
