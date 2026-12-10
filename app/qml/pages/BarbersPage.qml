import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Theme
import "../components"

Item {
    id: root
    property var barbers: []

    function refresh() { barbers = BarbersCtl.stats() }
    Component.onCompleted: refresh()

    Dialog {
        id: editDialog
        modal: true
        width: 420
        title: editId.text === "" ? "Nuevo barbero" : "Editar barbero"
        standardButtons: Dialog.NoButton
        property string editId: ""
        property string errorText: ""

        function openFor(b) {
            editId = b && b.id ? String(b.id) : ""
            nameField.text = b ? b.name : ""
            phoneField.text = b ? (b.phone || "") : ""
            specialtyField.text = b ? (b.specialty || "") : ""
            commissionType.currentIndex = b && b.commission_type === "fixed" ? 1 : 0
            commissionValue.text = b ? String(b.commission_value || 0) : "10"
            colorField.text = b ? (b.color || "#4778E8") : "#4778E8"
            errorText = ""
            open()
        }

        contentItem: ColumnLayout {
            spacing: 10
            TextField { id: nameField; placeholderText: "Nombre *"; Layout.fillWidth: true }
            TextField { id: phoneField; placeholderText: "Teléfono"; Layout.fillWidth: true }
            TextField { id: specialtyField; placeholderText: "Especialidad (ej. cortes clásicos, barba)"; Layout.fillWidth: true }
            RowLayout {
                Layout.fillWidth: true
                spacing: 10
                ColumnLayout { Layout.fillWidth: true
                    Text { text: "Tipo de comisión"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                    Combo { id: commissionType; Layout.fillWidth: true; model: ["% del ticket", "$ fijo por corte"] }
                }
                ColumnLayout { Layout.fillWidth: true
                    Text { text: "Comisión"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                    TextField { id: commissionValue; Layout.fillWidth: true; inputMethodHints: Qt.ImhFormattedNumbersOnly }
                }
            }
            TextField { id: colorField; placeholderText: "Color identificador (#4778E8)"; Layout.fillWidth: true }
            Text { text: editDialog.errorText; color: Theme.danger; visible: editDialog.errorText !== ""; wrapMode: Text.WordWrap; Layout.fillWidth: true }
            RowLayout {
                Layout.alignment: Qt.AlignRight
                spacing: 8
                PrimaryButton { text: "Cancelar"; subtle: true; onClicked: editDialog.close() }
                PrimaryButton { text: "Guardar"; onClicked: {
                    var payload = {
                        name: nameField.text,
                        phone: phoneField.text,
                        specialty: specialtyField.text,
                        commission_type: commissionType.currentIndex === 1 ? "fixed" : "percent",
                        commission_value: parseFloat(commissionValue.text) || 0,
                        color: colorField.text
                    }
                    if (editDialog.editId !== "") payload.id = parseInt(editDialog.editId)
                    var r = BarbersCtl.save(payload)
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
            Text { text: "Barberos"; font.pixelSize: Theme.fontTitle; font.bold: true; color: Theme.text; Layout.fillWidth: true }
            PrimaryButton { text: "+ Nuevo barbero"; onClicked: editDialog.openFor(null) }
        }

        Text { text: "Productividad del mes en curso: cortes, ingresos y comisión estimada."; color: Theme.textSecondary }

        ScrollView {
            Layout.fillWidth: true
            Layout.fillHeight: true
            contentWidth: availableWidth
            GridView {
                width: parent.width
                cellWidth: Math.max(300, width / 3)
                cellHeight: 210
                clip: true
                model: root.barbers
                delegate: Item {
                    required property var modelData
                    width: GridView.view.cellWidth
                    height: GridView.view.cellHeight
                    Rectangle {
                        anchors.fill: parent
                        anchors.margins: 6
                        radius: Theme.radius
                        color: Theme.surface
                        border.color: Theme.border
                        opacity: modelData.active ? 1.0 : 0.55
                        ColumnLayout {
                            anchors.fill: parent
                            anchors.margins: 14
                            spacing: 6
                            RowLayout {
                                Layout.fillWidth: true
                                Rectangle {
                                    width: 44; height: 44; radius: 22
                                    color: modelData.color || Theme.accent
                                    Text { anchors.centerIn: parent; text: (modelData.name || "?").charAt(0).toUpperCase(); color: "white"; font.bold: true; font.pixelSize: 18 }
                                }
                                ColumnLayout {
                                    Layout.fillWidth: true
                                    spacing: 0
                                    Text { text: modelData.name; font.bold: true; font.pixelSize: Theme.fontBodyLarge; color: Theme.text; elide: Text.ElideRight; Layout.fillWidth: true }
                                    Text { text: modelData.specialty || "Barbero"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption; elide: Text.ElideRight; Layout.fillWidth: true }
                                }
                            }
                            RowLayout {
                                Layout.fillWidth: true
                                spacing: 16
                                ColumnLayout { spacing: 0
                                    Text { text: String(modelData.cuts_month); font.bold: true; font.pixelSize: 18; color: Theme.text }
                                    Text { text: "cortes (mes)"; font.pixelSize: Theme.fontCaption; color: Theme.textSecondary }
                                }
                                ColumnLayout { spacing: 0
                                    Text { text: Theme.money(modelData.revenue_month); font.bold: true; font.pixelSize: 18; color: Theme.success }
                                    Text { text: "ingresos (mes)"; font.pixelSize: Theme.fontCaption; color: Theme.textSecondary }
                                }
                                ColumnLayout { spacing: 0
                                    Text { text: Theme.money(modelData.commission_month); font.bold: true; font.pixelSize: 18; color: Theme.gold }
                                    Text { text: "comisión"; font.pixelSize: Theme.fontCaption; color: Theme.textSecondary }
                                }
                            }
                            Text { text: modelData.cuts_total + " cortes históricos"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                            RowLayout {
                                Layout.fillWidth: true
                                PrimaryButton { text: "Editar"; subtle: true; implicitHeight: 32; onClicked: editDialog.openFor(modelData) }
                                PrimaryButton { text: modelData.active ? "Desactivar" : "Activar"; subtle: true; implicitHeight: 32; onClicked: { BarbersCtl.setActive(modelData.id, !modelData.active); root.refresh() } }
                                PrimaryButton { text: "Eliminar"; danger: true; implicitHeight: 32; onClicked: deleteDialog.ask(modelData) }
                            }
                        }
                    }
                }
            }
        }
    }

    Dialog {
        id: deleteDialog
        modal: true
        title: "Eliminar barbero"
        standardButtons: Dialog.NoButton
        property var target: null
        function ask(b) { target = b; open() }
        contentItem: ColumnLayout {
            spacing: 12
            Text { text: "¿Eliminar a " + (deleteDialog.target ? deleteDialog.target.name : "") + "?\nSi tiene historial de citas o ventas solo se desactivará."; wrapMode: Text.WordWrap; Layout.preferredWidth: 380 }
            Text { id: deleteError; text: ""; color: Theme.warning; wrapMode: Text.WordWrap; Layout.fillWidth: true; visible: text !== "" }
            RowLayout {
                Layout.alignment: Qt.AlignRight
                PrimaryButton { text: "Cancelar"; subtle: true; onClicked: { deleteError.text = ""; deleteDialog.close() } }
                PrimaryButton { text: "Eliminar"; danger: true; onClicked: {
                    var r = BarbersCtl.remove(deleteDialog.target.id)
                    if (!r.ok) deleteError.text = r.error
                    else { deleteError.text = ""; deleteDialog.close() }
                    root.refresh()
                } }
            }
        }
    }
}
