import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Theme
import "../components"

Item {
    id: root
    property var notifications: []
    property bool unreadOnly: false

    function refresh() {
        notifications = NotificationsCtl.list(unreadOnly)
    }

    Component.onCompleted: refresh()

    ColumnLayout {
        anchors.fill: parent
        spacing: Theme.spacing

        RowLayout {
            Layout.fillWidth: true
            Text { text: "Notificaciones"; font.pixelSize: Theme.fontTitle; font.bold: true; color: Theme.text; Layout.fillWidth: true }
            Switch {
                id: filterSwitch
                text: "Solo sin leer"
                onToggled: { root.unreadOnly = checked; root.refresh() }
            }
            PrimaryButton { text: "Marcar todas como leídas"; subtle: true; onClicked: { NotificationsCtl.markAllRead(); root.refresh() } }
            PrimaryButton { text: "Borrar leídas"; subtle: true; onClicked: { NotificationsCtl.clearRead(); root.refresh() } }
        }

        ScrollView {
            Layout.fillWidth: true
            Layout.fillHeight: true
            contentWidth: availableWidth
            clip: true
            ListView {
                width: parent.width
                spacing: 8
                model: root.notifications
                delegate: Rectangle {
                    required property var modelData
                    width: ListView.view.width
                    height: 72
                    radius: 10
                    color: modelData.read ? Theme.surface : Theme.accentSoft
                    border.color: Theme.border
                    RowLayout {
                        anchors.fill: parent
                        anchors.margins: 12
                        spacing: 12
                        Rectangle {
                            width: 10; height: 10; radius: 5
                            color: modelData.read ? Theme.border : Theme.accent
                        }
                        ColumnLayout {
                            Layout.fillWidth: true
                            spacing: 2
                            Text { text: modelData.title; font.bold: true; color: Theme.text; elide: Text.ElideRight; Layout.fillWidth: true }
                            Text { text: modelData.body; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption; elide: Text.ElideRight; Layout.fillWidth: true }
                            Text { text: (modelData.created_at || "").substring(0, 16).replace("T", " "); color: Theme.textSecondary; font.pixelSize: 10 }
                        }
                        PrimaryButton {
                            text: modelData.read ? "✓" : "Leída"
                            subtle: true
                            implicitHeight: 32
                            onClicked: { NotificationsCtl.markRead(modelData.id); root.refresh() }
                        }
                    }
                }
                Text {
                    anchors.centerIn: parent
                    visible: root.notifications.length === 0
                    text: "Sin notificaciones. Las citas próximas generarán recordatorios automáticos."
                    color: Theme.textSecondary
                }
            }
        }
    }
}
