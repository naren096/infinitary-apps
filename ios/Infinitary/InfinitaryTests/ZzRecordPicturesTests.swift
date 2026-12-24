import SwiftUI
import XCTest
@testable import Infinitary
@testable import InfinitaryKit

// Evidence only, never committed: the task record's rows in each language, pictured.
private final class SpokenBundle: Bundle, @unchecked Sendable {
    nonisolated(unsafe) static var language = "en"
    override var preferredLocalizations: [String] { [Self.language] }
    override func localizedString(forKey key: String, value: String?, table: String?) -> String {
        guard let path = path(forResource: Self.language, ofType: "lproj"), let spoken = Bundle(path: path) else { return key }
        return spoken.localizedString(forKey: key, value: value, table: table)
    }
}

@MainActor final class ZzRecordPicturesTests: XCTestCase {
    private static func record(_ now: Double) -> [String: Any] {
        ["id": "t-1887", "key": "INF-1887", "projectId": "p-inf", "parentId": NSNull(), "kind": "work",
         "title": "Show the crewmate's checks on the phone", "goal": "The phone's summary lists each check with its state.",
         "priority": 0, "status": "active", "activity": "running", "workPosture": ["state": "active", "reason": "turn"],
         "flags": ["blocked": false, "held": false, "needsYou": false, "ready": false], "startPolicy": "when-ready",
         "blockedBy": ["INF-1802"], "blocks": ["INF-1911"], "children": ["total": 3, "closed": 1],
         "tags": [["id": "a", "name": "ios"]], "assignee": "crewmate 12", "model": "openai-codex/gpt-6.1-terra", "tier": "high",
         "repo": ["name": "infinitary", "branch": "inf/phone-checks", "into": "main"],
         "policies": ["delivery": ["value": "queue-pr", "source": "project"], "autonomy": ["value": false, "source": "project"],
                      "rigor": ["value": "standard", "source": "project"]],
         "runsOn": ["label": "Atlas", "source": "task", "reason": "It has the iPhone simulators."],
         "createdAt": now - 5 * 3_600_000, "updatedAt": now - 60_000, "startedAt": now - 4 * 3_600_000,
         "activityLog": [["id": 1, "at": now - 120_000, "kind": "progress", "text": "Reading the phone's task row."]],
         "said": ["at": now - 60_000, "text": "Drawing the sheet's fact strip."],
         "plan": ["at": now - 60_000, "items": [["label": "Port the facts", "short": "Port", "state": "done", "since": now - 1_200_000],
                                                 ["label": "Draw the sheet", "short": "Draw", "state": "current", "since": now - 600_000],
                                                 ["label": "Photograph it", "short": "Photograph", "state": "next"]]]]
    }

    func testRecordPictures() throws {
        let words = try XCTUnwrap(Bundle.allBundles.first { $0.bundlePath.hasSuffix("InfinitaryKit_InfinitaryKit.bundle") })
        object_setClass(words, SpokenBundle.self)
        defer { object_setClass(words, Bundle.self) }
        let task = try JSONDecoder().decode(PhoneTask.self, from: JSONSerialization.data(withJSONObject: Self.record(Date().timeIntervalSince1970 * 1000)))
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        for language in ["ar", "cs", "de", "en", "es", "fr", "ja", "ko", "pl", "pt-BR", "ru", "vi", "zh-Hans", "zh-Hant"] {
            SpokenBundle.language = language
            for (width, look) in [(393, ""), (393, "dark"), (375, ""), (393, "xxxl"), (393, "ax3")] {
                if look == "dark" && !["de", "fr", "en"].contains(language) { continue }
                let session = ReadOnlySession(mac: JoinedMac(addresses: [], pin: "labels", deviceID: "labels", name: "Mac"), phone: try PhoneIdentity.loadOrCreate())
                let host = UIHostingController(rootView: PhoneTaskRecord(session: session, initial: task, leave: {})
                    .environment(PhoneMessageContext()).font(PhoneFont.body)
                    .environment(\.locale, Locale(identifier: language))
                    .environment(\.layoutDirection, language == "ar" ? .rightToLeft : .leftToRight))
                let window = UIWindow(windowScene: scene)
                window.overrideUserInterfaceStyle = look == "dark" ? .dark : .light
                if look == "xxxl" { window.traitOverrides.preferredContentSizeCategory = .extraExtraExtraLarge }
                if look == "ax3" { window.traitOverrides.preferredContentSizeCategory = .accessibilityExtraLarge }
                window.frame = CGRect(x: 0, y: 0, width: CGFloat(width), height: look == "ax3" ? 3400 : look == "xxxl" ? 1800 : 1300)
                window.rootViewController = host
                window.makeKeyAndVisible()
                host.view.layoutIfNeeded()
                RunLoop.main.run(until: Date().addingTimeInterval(0.8))
                let format = UIGraphicsImageRendererFormat(); format.scale = 3
                let image = UIGraphicsImageRenderer(bounds: host.view.bounds, format: format).image { _ in host.view.drawHierarchy(in: host.view.bounds, afterScreenUpdates: true) }
                let picture = XCTAttachment(data: try XCTUnwrap(image.pngData()), uniformTypeIdentifier: "public.png")
                picture.name = "record-\(language)-\(width)\(look.isEmpty ? "" : "-" + look)"
                picture.lifetime = .keepAlways; add(picture)
                window.isHidden = true; window.rootViewController = nil
            }
        }
    }
}
