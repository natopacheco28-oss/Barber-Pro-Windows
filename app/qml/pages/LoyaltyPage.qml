import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Theme
import "../components"

Item {
    id: root
    property var rewards: []
    property var topClients: []
    property var config: ({})

    function refresh() {
        config = LoyaltyCtl.config()
        rewards = LoyaltyCtl.rewards(true)
        topClients = LoyaltyCtl.topClients()
        enabledSwitch.checked = config.enabled
        pesosField.text = String(config.pesos_per_point)
        visitField.text = String(config.points_per_visit)
        valueField.text = String(config.point_value)
        minRedeemField.text = String(config.min_redeem)
    }

    Component.onCompleted: refresh()

    Dialog {
        id: rewardDialog
        modal: true
        width: 420
        title: "Recompensa"
        standardButtons: Dialog.NoButton
        property string editId: ""
        property string errorText: ""

        function openNew() {
            editId = ""
            nameField.text = ""; descField.text = ""; costField.text = "100"
            valueField2.text = "50"; typeCombo.currentIndex = 0
            errorText = ""
            open()
        }
        function openEdit(r) {
            editId = String(r.id)
            nameField.text = r.name; descField.text = r.description || ""
            costField.text = String(r.points_cost); valueField2.text = String(r.value)
            typeCombo.currentIndex = r.reward_type === "free_service" ? 1 : 0
            errorText = ""
            open()
        }

        contentItem: ColumnLayout {
            spacing: 10
            TextField { id: nameField; placeholderText: "Nombre (ej. Corte gratis)"; Layout.fillWidth: true }
            TextField { id: descField; placeholderText: "Descripción (opcional)"; Layout.fillWidth: true }
            RowLayout {
                Layout.fillWidth: true
                Combo { id: typeCombo; Layout.fillWidth: true; model: ["Descuento $", "Servicio gratis"] }
                TextField { id: valueField2; Layout.preferredWidth: 110; placeholderText: "Valor $"; inputMethodHints: Qt.ImhFormattedNumbersOnly }
            }
            TextField { id: costField; placeholderText: "Costo en puntos"; Layout.fillWidth: true; inputMethodHints: Qt.ImhDigitsOnly }
            Text { text: rewardDialog.errorText; color: Theme.danger; visible: rewardDialog.errorText !== ""; wrapMode: Text.WordWrap; Layout.fillWidth: true }
            RowLayout {
                Layout.alignment: Qt.AlignRight
                PrimaryButton { text: "Cancelar"; subtle: true; onClicked: rewardDialog.close() }
                PrimaryButton { text: "Guardar"; onClicked: {
                    var payload = {
                        name: nameField.text,
                        description: descField.text,
                        points_cost: parseInt(costField.text) || 0,
                        value: parseFloat(valueField2.text) || 0,
                        reward_type: typeCombo.currentIndex === 1 ? "free_service" : "discount"
                    }
                    if (rewardDialog.editId !== "") payload.id = parseInt(rewardDialog.editId)
                    var r = LoyaltyCtl.saveReward(payload)
                    if (!r.ok) { rewardDialog.errorText = r.error; return }
                    rewardDialog.close(); root.refresh()
                } }
            }
        }
    }

    ScrollView {
        anchors.fill: parent
        contentWidth: availableWidth
        clip: true

        ColumnLayout {
            width: parent.width
            spacing: Theme.spacing

            Text { text: "Fidelidad y recompensas"; font.pixelSize: Theme.fontTitle; font.bold: true; color: Theme.text }

            RowLayout {
                Layout.fillWidth: true
                spacing: Theme.spacing

                SectionCard {
                    Layout.preferredWidth: 420
                    title: "Configuración del programa"
                    RowLayout {
                        Layout.fillWidth: true
                        Text { text: "Programa activo"; color: Theme.text; Layout.fillWidth: true }
                        Switch { id: enabledSwitch }
                    }
                    GridLayout {
                        columns: 2
                        columnSpacing: 12
                        rowSpacing: 8
                        Layout.fillWidth: true
                        Text { text: "Pesos por punto"; color: Theme.textSecondary }
                        TextField { id: pesosField; Layout.fillWidth: true; inputMethodHints: Qt.ImhFormattedNumbersOnly }
                        Text { text: "Puntos por visita"; color: Theme.textSecondary }
                        TextField { id: visitField; Layout.fillWidth: true; inputMethodHints: Qt.ImhDigitsOnly }
                        Text { text: "Valor de 1 punto ($)"; color: Theme.textSecondary }
                        TextField { id: valueField; Layout.fillWidth: true; inputMethodHints: Qt.ImhFormattedNumbersOnly }
                        Text { text: "Mínimo para canjear"; color: Theme.textSecondary }
                        TextField { id: minRedeemField; Layout.fillWidth: true; inputMethodHints: Qt.ImhDigitsOnly }
                    }
                    PrimaryButton {
                        text: "Guardar configuración"
                        onClicked: {
                            LoyaltyCtl.saveConfig({
                                enabled: enabledSwitch.checked,
                                pesos_per_point: parseFloat(pesosField.text) || 100,
                                points_per_visit: parseFloat(visitField.text) || 1,
                                point_value: parseFloat(valueField.text) || 1,
                                min_redeem: parseInt(minRedeemField.text) || 0
                            })
                            savedLabel.visible = true
                            savedTimer.restart()
                        }
                    }
                    Text { id: savedLabel; text: "Guardado ✓"; color: Theme.success; visible: false }
                    Timer { id: savedTimer; interval: 2500; onTriggered: savedLabel.visible = false }
                }

                SectionCard {
                    Layout.fillWidth: true
                    title: "Clientes con más puntos"
                    Repeater {
                        model: root.topClients
                        delegate: RowLayout {
                            required property var modelData
                            Layout.fillWidth: true
                            Text { text: (modelData.name || ""); color: Theme.text; Layout.fillWidth: true; elide: Text.ElideRight }
                            Text { text: modelData.points + " pts"; font.bold: true; color: Theme.gold }
                        }
                    }
                    Text { visible: root.topClients.length === 0; text: "Aún no hay puntos acumulados."; color: Theme.textSecondary }
                }
            }

            SectionCard {
                Layout.fillWidth: true
                title: "Catálogo de recompensas"
                RowLayout {
                    Layout.fillWidth: true
                    Item { Layout.fillWidth: true }
                    PrimaryButton { text: "+ Nueva recompensa"; onClicked: rewardDialog.openNew() }
                }
                Repeater {
                    model: root.rewards
                    delegate: Rectangle {
                        required property var modelData
                        Layout.fillWidth: true
                        Layout.preferredHeight: 56
                        radius: 10
                        color: Theme.bg
                        opacity: modelData.active ? 1.0 : 0.55
                        RowLayout {
                            anchors.fill: parent
                            anchors.margins: 10
                            spacing: 12
                            ColumnLayout {
                                Layout.fillWidth: true
                                spacing: 0
                                Text { text: modelData.name; font.bold: true; color: Theme.text }
                                Text { text: (modelData.reward_type === "free_service" ? "Servicio gratis · " : "Descuento de " + Theme.money(modelData.value) + " · ") + modelData.points_cost + " puntos"; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                            }
                            PrimaryButton { text: "Editar"; subtle: true; implicitHeight: 32; onClicked: rewardDialog.openEdit(modelData) }
                            PrimaryButton { text: modelData.active ? "Pausar" : "Activar"; subtle: true; implicitHeight: 32; onClicked: { LoyaltyCtl.setRewardActive(modelData.id, !modelData.active); root.refresh() } }
                            PrimaryButton { text: "✕"; danger: true; implicitHeight: 32; implicitWidth: 40; onClicked: { LoyaltyCtl.deleteReward(modelData.id); root.refresh() } }
                        }
                    }
                }
                Text { visible: root.rewards.length === 0; text: "Sin recompensas. Crea la primera para fidelizar clientes."; color: Theme.textSecondary }
            }
        }
    }
}
