// GENERADO por scripts/make-ios-icons.mjs a partir de public/js/dom.js y public/js/icons.js. No editar a mano.
/// Los iconos de la app, con el nombre que tienen en ICON (PWA).
public enum Icon: String, CaseIterable, Sendable {
    case edit
    case trash
    case plus
    case minus
    case check
    case info
    case alert
    case chevron
    case forward
    case card
    case applePay
    case gear
    case home
    case list
    case bars
    case sliders
    case categories
    case faceId
    case contrast
    case bell
    case clock
    case calendar
    case store
    case keyDelete
    case close
    case times
    case divide
    case refund
    case shared
    case cash
    case back
    case mail
    case lock
    case key
    case search
    case `repeat`
    case download
    case user
}

/// Iconos de categoría (datos que elige cada uno).
public enum CategoryIcon {
    public static let keys = ["sup", "com", "tra", "oci", "rop", "sus", "cas", "sal", "gim", "via", "reg", "mas", "edu", "caf", "gas", "mov", "fac", "aho", "mus", "cin", "jue", "bel", "trb", "fie", "tec", "coc"]
}

extension Icon {
    static let specs: [Icon: IconSpec] = [
        .edit: IconSpec(size: 20, stroke: 2.2, elements: [.path("M4 20h4L19 9l-4-4L4 16z", filled: false), .path("M13 7l4 4", filled: false)]),
        .trash: IconSpec(size: 20, stroke: 2.2, elements: [.path("M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3", filled: false)]),
        .plus: IconSpec(size: 22, stroke: 2.6, elements: [.path("M12 5v14M5 12h14", filled: false)]),
        .minus: IconSpec(size: 22, stroke: 2.6, elements: [.path("M5 12h14", filled: false)]),
        .check: IconSpec(size: 20, stroke: 2.6, elements: [.path("M5 12.5l4.5 4.5L19 7.5", filled: false)]),
        .info: IconSpec(size: 20, stroke: 2.2, elements: [.circle(cx: 12, cy: 12, r: 9, filled: false), .path("M12 11v5M12 8h.01", filled: false)]),
        .alert: IconSpec(size: 20, stroke: 2.2, elements: [.circle(cx: 12, cy: 12, r: 9, filled: false), .path("M12 7v6M12 16.5h.01", filled: false)]),
        .chevron: IconSpec(size: 20, stroke: 2.4, elements: [.path("M9 5l7 7-7 7", filled: false)]),
        .forward: IconSpec(size: 22, stroke: 2.6, elements: [.path("M9 5l7 7-7 7", filled: false)]),
        .card: IconSpec(size: 20, stroke: 2.2, elements: [.rect(x: 3, y: 6, w: 18, h: 13, rx: 3, filled: false), .path("M3 10h18M7 15h4", filled: false)]),
        .applePay: IconSpec(size: 20, stroke: 2.2, elements: [.rect(x: 6, y: 3, w: 10, h: 18, rx: 2.5, filled: false), .path("M19 9.5a4 4 0 0 1 0 5M21.5 7.5a7 7 0 0 1 0 9", filled: false)]),
        .gear: IconSpec(size: 20, stroke: 2.2, elements: [.circle(cx: 12, cy: 12, r: 3, filled: false), .path("M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z", filled: false)]),
        .home: IconSpec(size: 22, stroke: 2.2, elements: [.path("M4 11l8-7 8 7v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z", filled: false)]),
        .list: IconSpec(size: 22, stroke: 2.2, elements: [.path("M9.5 6H20M9.5 12H20M9.5 18H20M4.5 6h.01M4.5 12h.01M4.5 18h.01", filled: false)]),
        .bars: IconSpec(size: 22, stroke: 2.2, elements: [.rect(x: 4, y: 11, w: 4, h: 9, rx: 2, filled: false), .rect(x: 10, y: 4, w: 4, h: 16, rx: 2, filled: false), .rect(x: 16, y: 8, w: 4, h: 12, rx: 2, filled: false)]),
        .sliders: IconSpec(size: 22, stroke: 2.2, elements: [.path("M4 7h10M18 7h2M4 17h2M10 17h10", filled: false), .circle(cx: 16, cy: 7, r: 2, filled: false), .circle(cx: 8, cy: 17, r: 2, filled: false)]),
        .categories: IconSpec(size: 20, stroke: 2.2, elements: [.rect(x: 4, y: 4, w: 7, h: 7, rx: 2, filled: false), .rect(x: 13, y: 4, w: 7, h: 7, rx: 2, filled: false), .rect(x: 4, y: 13, w: 7, h: 7, rx: 2, filled: false), .rect(x: 13, y: 13, w: 7, h: 7, rx: 2, filled: false)]),
        .faceId: IconSpec(size: 20, stroke: 2.2, elements: [.path("M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2", filled: false), .path("M9 9.5v1M15 9.5v1M12 9.5v3.5h-1M9.5 15.5c1.4 1 3.6 1 5 0", filled: false)]),
        .contrast: IconSpec(size: 20, stroke: 2.2, elements: [.circle(cx: 12, cy: 12, r: 9, filled: false), .path("M12 3a9 9 0 0 1 0 18z", filled: true)]),
        .bell: IconSpec(size: 20, stroke: 2.2, elements: [.path("M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z", filled: false), .path("M10 21a2 2 0 0 0 4 0", filled: false)]),
        .clock: IconSpec(size: 22, stroke: 2.2, elements: [.circle(cx: 12, cy: 12, r: 9, filled: false), .path("M12 7v5l3 2", filled: false)]),
        .calendar: IconSpec(size: 16, stroke: 2.4, elements: [.rect(x: 4, y: 5, w: 16, h: 15, rx: 3, filled: false), .path("M4 10h16M9 3v4M15 3v4", filled: false)]),
        .store: IconSpec(size: 20, stroke: 2.2, elements: [.path("M4 9l1.5-4h13L20 9", filled: false), .path("M5 9v10h14V9", filled: false), .path("M9 19v-5h6v5", filled: false)]),
        .keyDelete: IconSpec(size: 24, stroke: 2.2, elements: [.path("M9 6h11v12H9l-5-6z", filled: false), .path("M13 10l4 4M17 10l-4 4", filled: false)]),
        .close: IconSpec(size: 24, stroke: 2.6, elements: [.path("M6 6l12 12M18 6L6 18", filled: false)]),
        .times: IconSpec(size: 22, stroke: 2.6, elements: [.path("M7 7l10 10M17 7L7 17", filled: false)]),
        .divide: IconSpec(size: 22, stroke: 2.6, elements: [.path("M5 12h14M12 6h.01M12 18h.01", filled: false)]),
        .refund: IconSpec(size: 20, stroke: 2.2, elements: [.path("M8 5L4 9l4 4", filled: false), .path("M4 9h10a5.5 5.5 0 0 1 0 11H9", filled: false)]),
        .shared: IconSpec(size: 20, stroke: 2.2, elements: [.circle(cx: 9, cy: 8, r: 3.5, filled: false), .path("M2.5 20c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5", filled: false), .path("M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 15c1.8.8 3 2.5 3.5 5", filled: false)]),
        .cash: IconSpec(size: 22, stroke: 2.2, elements: [.rect(x: 3, y: 6, w: 18, h: 12, rx: 3, filled: false), .circle(cx: 12, cy: 12, r: 2.5, filled: false)]),
        .back: IconSpec(size: 22, stroke: 2.6, elements: [.path("M15 5l-7 7 7 7", filled: false)]),
        .mail: IconSpec(size: 20, stroke: 2, elements: [.rect(x: 3, y: 5, w: 18, h: 14, rx: 3, filled: false), .path("M4 7l8 6 8-6", filled: false)]),
        .lock: IconSpec(size: 20, stroke: 2, elements: [.rect(x: 5, y: 11, w: 14, h: 9, rx: 3, filled: false), .path("M8 11V8a4 4 0 0 1 8 0v3", filled: false)]),
        .key: IconSpec(size: 20, stroke: 2, elements: [.circle(cx: 8, cy: 15, r: 4.5, filled: false), .path("M11.5 11.5L20 3M16 7l3 3", filled: false)]),
        .search: IconSpec(size: 20, stroke: 2.2, elements: [.circle(cx: 11, cy: 11, r: 6.5, filled: false), .path("M16 16l4.5 4.5", filled: false)]),
        .repeat: IconSpec(size: 20, stroke: 2.2, elements: [.path("M17 3l3.5 3.5L17 10", filled: false), .path("M20 6.5H8a4.5 4.5 0 0 0-4.5 4.5M7 21l-3.5-3.5L7 14", filled: false), .path("M4 17.5h12a4.5 4.5 0 0 0 4.5-4.5", filled: false)]),
        .download: IconSpec(size: 20, stroke: 2.2, elements: [.path("M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14", filled: false)]),
        .user: IconSpec(size: 20, stroke: 2, elements: [.circle(cx: 12, cy: 8, r: 4, filled: false), .path("M4 20c1-4 4-6 8-6s7 2 8 6", filled: false)]),
    ]
}

extension Icon {
    public static let allNames = ["edit", "trash", "plus", "minus", "check", "info", "alert", "chevron", "forward", "card", "applePay", "gear", "home", "list", "bars", "sliders", "categories", "faceId", "contrast", "bell", "clock", "calendar", "store", "keyDelete", "close", "times", "divide", "refund", "shared", "cash", "back", "mail", "lock", "key", "search", "repeat", "download", "user"]
}

extension CategoryIcon {
    static let elements: [String: [IconElement]] = [
        "sup": [.path("M3 4h2l2.2 10.2a1 1 0 0 0 1 .8h8.6a1 1 0 0 0 1-.8L19.5 8H6.2", filled: false), .circle(cx: 9, cy: 19, r: 1.4, filled: false), .circle(cx: 17, cy: 19, r: 1.4, filled: false)],
        "com": [.path("M4 11h16a8 8 0 0 1-16 0z", filled: false), .path("M8 7c0-1.5 1-1.5 1-3M12 7c0-1.5 1-1.5 1-3M16 7c0-1.5 1-1.5 1-3", filled: false)],
        "tra": [.rect(x: 4, y: 5, w: 16, h: 12, rx: 3, filled: false), .path("M4 12h16", filled: false), .circle(cx: 8, cy: 19, r: 1.3, filled: false), .circle(cx: 16, cy: 19, r: 1.3, filled: false)],
        "oci": [.path("M4 15v-3a8 8 0 0 1 16 0v3", filled: false), .rect(x: 3, y: 14, w: 4, h: 6, rx: 1.5, filled: false), .rect(x: 17, y: 14, w: 4, h: 6, rx: 1.5, filled: false)],
        "rop": [.path("M8 4 3.5 7l2 3.5L8 9.5V20h8V9.5l2.5 1L20.5 7 16 4a4 4 0 0 1-8 0z", filled: false)],
        "sus": [.path("M4 12a8 8 0 0 1 13.5-5.8L20 8.5", filled: false), .path("M20 4v4.5h-4.5", filled: false), .path("M20 12a8 8 0 0 1-13.5 5.8L4 15.5", filled: false), .path("M4 20v-4.5h4.5", filled: false)],
        "cas": [.path("M4 11l8-7 8 7", filled: false), .path("M6 10v9a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-9", filled: false), .path("M10 20v-5h4v5", filled: false)],
        "sal": [.path("M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z", filled: false)],
        "gim": [.path("M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11", filled: false)],
        "via": [.path("M21 3L3 10.5l7 3 3 7z", filled: false), .path("M10 13.5L21 3", filled: false)],
        "reg": [.rect(x: 4, y: 9, w: 16, h: 11, rx: 2, filled: false), .path("M4 13h16M12 9v11", filled: false), .path("M12 9C10 5 6.5 5.5 7.5 8c.3.8 2.5 1 4.5 1zM12 9c2-4 5.5-3.5 4.5-1-.3.8-2.5 1-4.5 1z", filled: false)],
        "mas": [.circle(cx: 7, cy: 10, r: 1.6, filled: false), .circle(cx: 10.5, cy: 6.5, r: 1.6, filled: false), .circle(cx: 14, cy: 6.5, r: 1.6, filled: false), .circle(cx: 17.5, cy: 10, r: 1.6, filled: false), .path("M12 12c-2.6 0-5 3-5 5.3 0 1.8 1.6 2.2 3 1.8.8-.2 1.3-.4 2-.4s1.2.2 2 .4c1.4.4 3 0 3-1.8 0-2.3-2.4-5.3-5-5.3z", filled: false)],
        "edu": [.path("M12 6C10 4.5 7 4 4 4.5V18c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V4.5C17 4 14 4.5 12 6z", filled: false), .path("M12 6v13.5", filled: false)],
        "caf": [.path("M5 9h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z", filled: false), .path("M17 10h1.5a2.5 2.5 0 0 1 0 5H17", filled: false), .path("M8 3v3M12 3v3", filled: false)],
        "gas": [.path("M5 20V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v14", filled: false), .path("M3 20h14", filled: false), .path("M5 10h10", filled: false), .path("M15 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V9l-2.5-2.5", filled: false)],
        "mov": [.rect(x: 7, y: 3, w: 10, h: 18, rx: 2.5, filled: false), .path("M11 18h2", filled: false)],
        "fac": [.path("M6 3h12v18l-3-2-3 2-3-2-3 2z", filled: false), .path("M9 8h6M9 12h6", filled: false)],
        "aho": [.circle(cx: 12, cy: 12, r: 8.5, filled: false), .path("M15 9a4 4 0 1 0 0 6M8 11h5M8 13h5", filled: false)],
        "mus": [.path("M9 18V6l10-2v12", filled: false), .circle(cx: 7, cy: 18, r: 2.5, filled: false), .circle(cx: 17, cy: 16, r: 2.5, filled: false)],
        "cin": [.rect(x: 4, y: 7, w: 16, h: 13, rx: 2, filled: false), .path("M4 11h16M8 7l2-4M13 7l2-4", filled: false)],
        "jue": [.path("M7 8h10a4 4 0 0 1 4 4.5l-.7 3.5a2.2 2.2 0 0 1-4 .6L15 15H9l-1.3 1.6a2.2 2.2 0 0 1-4-.6L3 12.5A4 4 0 0 1 7 8z", filled: false), .path("M8.5 10.5v3M7 12h3M16 11.5h.01M18 13h.01", filled: false)],
        "bel": [.path("M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z", filled: false), .path("M19 16l.7 2 2 .7-2 .7L19 21l-.7-1.6-2-.7 2-.7z", filled: false)],
        "trb": [.rect(x: 4, y: 8, w: 16, h: 12, rx: 2, filled: false), .path("M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M4 13h16", filled: false)],
        "fie": [.path("M5 4h14l-7 8z", filled: false), .path("M12 12v8M8 20h8", filled: false)],
        "tec": [.rect(x: 5, y: 5, w: 14, h: 10, rx: 1.5, filled: false), .path("M3 19h18", filled: false)],
        "coc": [.path("M5 17v-5l2-5h10l2 5v5", filled: false), .path("M3 12h18", filled: false), .path("M5 17v2M19 17v2", filled: false), .circle(cx: 8, cy: 14.5, r: 1, filled: false), .circle(cx: 16, cy: 14.5, r: 1, filled: false)],
    ]
}
