import QtQuick
import QtQuick.Layouts
import Theme

Rectangle {
    id: root
    property string title: ""
    default property alias content: body.data

    radius: Theme.radius
    color: Theme.surface
    border.color: Theme.border
    border.width: 1
    implicitHeight: column.implicitHeight + 32

    ColumnLayout {
        id: column
        anchors.fill: parent
        anchors.margins: 16
        spacing: 12

        Text {
            visible: root.title !== ""
            text: root.title
            color: Theme.text
            font.pixelSize: Theme.fontBodyLarge
            font.bold: true
        }
        ColumnLayout {
            id: body
            Layout.fillWidth: true
            spacing: 10
        }
    }
}
