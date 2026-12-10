import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Theme
import "../components"

Item {
    id: root
    property var services: []

    function refresh() { services = ServicesCtl.list(true) }
    Component.onCompleted: refresh()

    Dialog {
        id: editDialog
        modal: true
        width: 420
        title: editId.text === "" ? "Nuevo servicio" : "Editar servicio"
        standardButtons: Dialog.NoButton
        property string editId: ""
        property string errorText: ""

        function openFor(svc) {
            editId = svc && svc.id ? String(svc.id) : ""
            nameField.text = svc ? svc.name : ""
            descField.text = svc ? svc.description : ""
            priceField.text = svc ? String(svc.price) : ""
            durationField.text = svc ? String(svc.duration_min) : "30"
            errorText = ""
            open()
        }

        contentItem: ColumnLayout {
            spacing: 10
            TextField { id: nameField; placeholderText: "Nombre del servicio *"; Layout.fillWidth: true }
            TextField { id: descField; placeholderText: "Descripción (opcional)"; Layout.fillWidth: true }
            RowLayout {
                Layout.fillWidth: true
                spacing: 10
                ColumnLayout { Layout.fillWidth: true
                    Text { text: "Precio ($)"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                    TextField { id: priceField; placeholderText: "0.00"; Layout.fillWidth: true; inputMethodHints: Qt.ImhFormattedNumbersOnly }
                }
                ColumnLayout { Layout.fillWidth: true
                    Text { text: "Duración (min)"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                    TextField { id: durationField; placeholderText: "30"; Layout.fillWidth: true; inputMethodHints: Qt.ImhDigitsOnly }
                }
            }
            Text { text: editDialog.errorText; color: Theme.danger; visible: editDialog.errorText !== ""; wrapMode: Text.WordWrap; Layout.fillWidth: true }
            RowLayout {
                Layout.alignment: Qt.AlignRight
                spacing: 8
                PrimaryButton { text: "Cancelar"; subtle: true; onClicked: editDialog.close() }
                PrimaryButton { text: "Guardar"; onClicked: {
                    var payload = { name: nameField.text, description: descField.text, price: priceField.text, duration_min: durationField.text }
                    if (editDialog.editId !== "") payload.id = parseInt(editDialog.editId)
                    var r = ServicesCtl.save(payload)
                    if (!r.ok) { editDialog.errorText = r.error; return }
                    editDialog.close(); root.refresh()
                } }
            }
        }
    }

    ColumnLayout {
        anchors.fill: parent
        spacing: Theme.spacing

        RowLayout {
            Layout.fillWidth: true
            Text { text: "Servicios"; font.pixelSize: Theme.fontTitle; font.bold: true; color: Theme.text; Layout.fillWidth: true }
            PrimaryButton { text: "+ Nuevo servicio"; onClicked: editDialog.openFor(null) }
        }

        Rectangle {
            Layout.fillWidth: true
            Layout.fillHeight: true
            radius: Theme.radius
            color: Theme.surface
            border.color: Theme.border
            clip: true

            ScrollView {
                anchors.fill: parent
                anchors.margins: 4
                contentWidth: availableWidth
                ColumnLayout {
                    width: parent.width
                    spacing: 0
                    // Encabezado de tabla
                    RowLayout {
                        Layout.fillWidth: true
                        Layout.margins: 12
                        Text { text: "SERVICIO"; font.bold: true; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption; Layout.fillWidth: true }
                        Text { text: "DURACIÓN"; font.bold: true; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption; Layout.preferredWidth: 90 }
                        Text { text: "PRECIO"; font.bold: true; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption; Layout.preferredWidth: 100 }
                        Text { text: "ESTADO"; font.bold: true; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption; Layout.preferredWidth: 90 }
                        Text { text: ""; Layout.preferredWidth: 150 }
                    }
                    Repeater {
                        model: root.services
                        delegate: Rectangle {
                            required property var modelData
                            required property int index
                            Layout.fillWidth: true
                            Layout.preferredHeight: 54
                            color: index % 2 === 0 ? Theme.surface : Theme.bg
                            RowLayout {
                                anchors.fill: parent
                                anchors.leftMargin: 12
                                anchors.rightMargin: 12
                                spacing: 8
                                ColumnLayout {
                                    Layout.fillWidth: true
                                    spacing: 0
                                    Text { text: modelData.name; font.bold: true; color: modelData.active ? Theme.text : Theme.textSecondary }
                                    Text { text: modelData.description; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption; elide: Text.ElideRight; Layout.fillWidth: true; visible: modelData.description !== "" }
                                }
                                Text { text: modelData.duration_min + " min"; color: Theme.text; Layout.preferredWidth: 90 }
                                Text { text: Theme.money(modelData.price); color: Theme.text; Layout.preferredWidth: 100 }
                                Rectangle {
                                    Layout.preferredWidth: 90
                                    height: 24
                                    radius: 12
                                    color: modelData.active ? Theme.successSoft : Theme.surfaceAlt
                                    Text { anchors.centerIn: parent; text: modelData.active ? "Activo" : "Inactivo"; font.pixelSize: Theme.fontCaption; color: modelData.active ? Theme.success : Theme.textSecondary }
                                }
                                RowLayout {
                                    Layout.preferredWidth: 150
                                    PrimaryButton { text: "Editar"; subtle: true; implicitHeight: 32; onClicked: editDialog.openFor(modelData) }
                                    PrimaryButton { text: modelData.active ? "Pausar" : "Activar"; subtle: true; implicitHeight: 32; onClicked: { ServicesCtl.setActive(modelData.id, !modelData.active); root.refresh() } }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
