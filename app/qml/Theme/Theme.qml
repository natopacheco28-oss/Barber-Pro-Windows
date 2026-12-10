pragma Singleton
import QtQuick

QtObject {
    // Paleta Barber Pro
    readonly property color bg: "#F1F4F9"
    readonly property color surface: "#FFFFFF"
    readonly property color surfaceAlt: "#E9EDF5"
    readonly property color sidebar: "#16243E"
    readonly property color sidebarSoft: "#1F3154"
    readonly property color sidebarText: "#C4CFE4"
    readonly property color sidebarActive: "#4778E8"
    readonly property color accent: "#4778E8"
    readonly property color accentDark: "#2F5CC4"
    readonly property color accentSoft: "#E3EBFD"
    readonly property color gold: "#D6A84B"
    readonly property color goldSoft: "#F8ECD3"
    readonly property color text: "#1F2733"
    readonly property color textSecondary: "#6B7688"
    readonly property color border: "#E1E6EF"
    readonly property color success: "#1E9E6E"
    readonly property color successSoft: "#E2F5EC"
    readonly property color warning: "#E8930C"
    readonly property color warningSoft: "#FDEFD4"
    readonly property color danger: "#D84A57"
    readonly property color dangerSoft: "#FBE4E6"
    readonly property color infoSoft: "#E3EBFD"

    readonly property int radius: 14
    readonly property int radiusSmall: 10
    readonly property int spacing: 14

    readonly property int fontCaption: 11
    readonly property int fontBody: 13
    readonly property int fontBodyLarge: 15
    readonly property int fontTitle: 20
    readonly property int fontDisplay: 26

    function money(v) {
        var n = Number(v) || 0
        return "$" + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",")
    }

    function statusColor(status) {
        switch (status) {
        case "scheduled": return "#4778E8"
        case "confirmed": return "#1E9E6E"
        case "in_progress": return "#E8930C"
        case "completed": return "#6B7688"
        case "cancelled": return "#D84A57"
        case "no_show": return "#8B5CF6"
        default: return "#6B7688"
        }
    }

    function statusLabel(status) {
        switch (status) {
        case "scheduled": return "Pendiente"
        case "confirmed": return "Confirmada"
        case "in_progress": return "En curso"
        case "completed": return "Completada"
        case "cancelled": return "Cancelada"
        case "no_show": return "No asistió"
        default: return status
        }
    }
}
