import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import Theme
import "../components"

Item {
    id: root
    property var stats: ({})
    property var todayList: []
    property var upcoming: []

    function refresh() {
        stats = ReportsCtl.dashboard()
        var today = new Date()
        var iso = Qt.formatDate(today, "yyyy-MM-dd")
        todayList = AppointmentsCtl.listDay(iso)
        upcoming = AppointmentsCtl.upcoming(6)
    }

    Component.onCompleted: refresh()

    ScrollView {
        anchors.fill: parent
        contentWidth: availableWidth
        clip: true

        ColumnLayout {
            width: parent.width
            spacing: Theme.spacing

            RowLayout {
                Layout.fillWidth: true
                spacing: Theme.spacing
                StatCard { Layout.fillWidth: true; title: "Citas de hoy"; value: String(root.stats.today_total || 0); icon: "📅"; accent: Theme.accent; subtitle: (root.stats.pending || 0) + " pendientes" }
                StatCard { Layout.fillWidth: true; title: "Ingresos de hoy"; value: Theme.money(root.stats.income_today || 0); icon: "💵"; accent: Theme.success; subtitle: "Semana: " + Theme.money(root.stats.income_week || 0) }
                StatCard { Layout.fillWidth: true; title: "Clientes registrados"; value: String(root.stats.clients || 0); icon: "👤"; accent: Theme.gold }
                StatCard { Layout.fillWidth: true; title: "Cortes de hoy"; value: String(root.stats.cuts_today || 0); icon: "✂"; accent: "#8B5CF6" }
            }

            RowLayout {
                Layout.fillWidth: true
                Layout.fillHeight: true
                spacing: Theme.spacing

                SectionCard {
                    Layout.fillWidth: true
                    Layout.fillHeight: true
                    title: "Agenda de hoy"

                    Repeater {
                        model: root.todayList
                        delegate: Rectangle {
                            width: parent.width
                            height: 54
                            radius: 10
                            color: Theme.bg

                            RowLayout {
                                anchors.fill: parent
                                anchors.leftMargin: 12
                                anchors.rightMargin: 12
                                spacing: 12
                                Text {
                                    text: (modelData.starts_at || "").substring(11, 16)
                                    font.bold: true
                                    font.pixelSize: Theme.fontBodyLarge
                                    color: Theme.accent
                                    Layout.preferredWidth: 46
                                }
                                ColumnLayout {
                                    spacing: 0
                                    Layout.fillWidth: true
                                    Text { text: modelData.client_name || "Cliente"; font.bold: true; color: Theme.text; font.pixelSize: Theme.fontBody }
                                    Text { text: (modelData.services || "") + " · " + (modelData.barber_name || ""); color: Theme.textSecondary; font.pixelSize: Theme.fontCaption; elide: Text.ElideRight; Layout.fillWidth: true }
                                }
                                StatusBadge { status: modelData.status }
                            }
                        }
                    }
                    Text {
                        visible: root.todayList.length === 0
                        text: "Sin citas para hoy. ¡Buen momento para promocionarte!"
                        color: Theme.textSecondary
                    }
                }

                SectionCard {
                    Layout.preferredWidth: 340
                    Layout.fillHeight: true
                    title: "Próximas citas"

                    Repeater {
                        model: root.upcoming
                        delegate: RowLayout {
                            width: parent.width
                            spacing: 10
                            ColumnLayout {
                                spacing: 0
                                Text { text: (modelData.starts_at || "").substring(5, 10); color: Theme.textSecondary; font.pixelSize: Theme.fontCaption }
                                Text { text: (modelData.starts_at || "").substring(11, 16); font.bold: true; color: Theme.text }
                            }
                            ColumnLayout {
                                spacing: 0
                                Layout.fillWidth: true
                                Text { text: modelData.client_name || "Cliente"; font.pixelSize: Theme.fontBody; color: Theme.text; elide: Text.ElideRight; Layout.fillWidth: true }
                                Text { text: modelData.services || ""; color: Theme.textSecondary; font.pixelSize: Theme.fontCaption; elide: Text.ElideRight; Layout.fillWidth: true }
                            }
                        }
                    }
                    Text {
                        visible: root.upcoming.length === 0
                        text: "No hay citas próximas."
                        color: Theme.textSecondary
                    }
                }
            }
        }
    }
}
