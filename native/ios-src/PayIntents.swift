// 💳 결제 기록 — 앱을 설치하면 '단축어' 앱에 MyPlanner 동작이 저절로 생긴다.
//   install.sh 가 이 내용을 AppDelegate.swift 뒤에 붙인다 (Xcode 프로젝트 파일을 고치지 않으려고).
//   · Apple Pay 결제 기록 : 자동화 '거래'(지갑) 의 금액·판매자를 넣는다
//   · 결제 문자 기록      : 자동화 '메시지' 의 내용을 넣는다. Siri 에게 말로 해도 된다
//   · 카드 앱 알림 기록   : 자동화 '알림'(iOS 27) 의 알림을 넣는다. 광고·송금·대화는 서버가 거른다
//   · 화면에서 결제 기록  : '스크린샷 찍기' 결과를 넣는다. 글자는 폰 안에서만 읽고 사진은 보내지 않는다
import AppIntents
import Foundation
import Security
import Vision

// 서버 주소(전용 토큰 포함)는 비밀번호와 같으므로 키체인에 둔다. 폰이 잠겨 있어도 자동화가 읽을 수 있어야 한다.
enum PayLink {
    private static let query: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "myplanner.pay",
        kSecAttrAccount as String: "relay-url",
    ]

    static func save(_ url: String) -> Bool {
        SecItemDelete(query as CFDictionary)
        var item = query
        item[kSecValueData as String] = Data(url.utf8)
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        return SecItemAdd(item as CFDictionary, nil) == errSecSuccess
    }

    static func load() -> URL? {
        var q = query
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess,
              let data = out as? Data, let text = String(data: data, encoding: .utf8) else { return nil }
        return URL(string: text)
    }

    static func clear() { SecItemDelete(query as CFDictionary) }

    @available(iOS 16.4, *)
    static func send(_ body: [String: String]) async throws -> String {
        guard let url = load() else { throw PayError.notLinked }
        var req = URLRequest(url: url, timeoutInterval: 20)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, res) = try await URLSession.shared.data(for: req)
        let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
        guard (res as? HTTPURLResponse)?.statusCode == 200 else {
            throw PayError.server((json?["error"] as? String) ?? "서버가 받지 못했어요")
        }
        if let skipped = json?["skipped"] as? String, !skipped.isEmpty { return "기록하지 않음: \(skipped)" }
        guard json?["recorded"] as? Bool == true else { return "받았어요. 앱을 열면 확인해요" }
        let states = ((json?["results"] as? [[String: Any]]) ?? []).compactMap { $0["state"] as? String }
        if states.contains("failed") { return "일부를 기록하지 못했어요" }
        if states.contains("pending") { return "앱에서 승인하면 기록돼요" }
        return states.contains("added") ? "가계부에 기록했어요" : "이미 기록된 결제예요"
    }
}

@available(iOS 16.4, *)
enum PayError: Error, CustomLocalizedStringResourceConvertible {
    case notLinked, noText, server(String)
    var localizedStringResource: LocalizedStringResource {
        switch self {
        case .notLinked: return "MyPlanner 앱 → 가계부 → 결제 자동 기록에서 먼저 연결해 주세요"
        case .noText: return "화면에서 글자를 못 읽었어요"
        case .server(let why): return "\(why)"
        }
    }
}

@available(iOS 16.4, *)
struct RecordWalletPaymentIntent: AppIntent {
    static var title: LocalizedStringResource = "Apple Pay 결제 기록"
    static var description = IntentDescription("자동화 '거래'의 금액과 판매자를 가계부에 기록합니다.")
    static var openAppWhenRun = false

    @Parameter(title: "금액") var amount: String
    @Parameter(title: "판매자") var merchant: String?

    static var parameterSummary: some ParameterSummary { Summary("\(\.$merchant)에서 \(\.$amount) 결제 기록") }

    func perform() async throws -> some IntentResult & ReturnsValue<String> {
        .result(value: try await PayLink.send(["via": "wallet", "amount": amount, "store": merchant ?? ""]))
    }
}

@available(iOS 16.4, *)
struct RecordPaymentTextIntent: AppIntent {
    static var title: LocalizedStringResource = "결제 문자 기록"
    static var description = IntentDescription("카드 문자나 '스타벅스 5600원' 같은 말을 가계부에 기록합니다.")
    static var openAppWhenRun = false

    @Parameter(title: "내용", requestValueDialog: "어디에서 얼마를 쓰셨어요?") var text: String

    static var parameterSummary: some ParameterSummary { Summary("\(\.$text) 결제 기록") }

    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let message = try await PayLink.send(["text": text])
        return .result(value: message, dialog: "\(message)")
    }
}

@available(iOS 16.4, *)
struct RecordPaymentNotificationIntent: AppIntent {
    static var title: LocalizedStringResource = "카드 앱 알림 기록"
    static var description = IntentDescription("카드·토스·카카오톡 결제 알림을 가계부에 기록합니다. 광고와 송금 알림은 적지 않습니다.")
    static var openAppWhenRun = false

    // 앞 단계(자동화가 받은 알림)를 저절로 연결한다
    @Parameter(title: "알림", inputConnectionBehavior: .connectToPreviousIntentResult) var text: String

    static var parameterSummary: some ParameterSummary { Summary("\(\.$text)에서 결제 기록") }

    func perform() async throws -> some IntentResult & ReturnsValue<String> {
        .result(value: try await PayLink.send(["src": "noti", "text": text]))
    }
}

@available(iOS 16.4, *)
struct RecordPaymentScreenIntent: AppIntent {
    static var title: LocalizedStringResource = "화면에서 결제 기록"
    static var description = IntentDescription("스크린샷 속 결제 알림을 읽어 가계부에 기록합니다. 사진은 폰 밖으로 나가지 않습니다.")
    static var openAppWhenRun = false

    @Parameter(title: "스크린샷") var image: IntentFile

    static var parameterSummary: some ParameterSummary { Summary("\(\.$image)에서 결제 기록") }

    func perform() async throws -> some IntentResult & ReturnsValue<String> {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages = ["ko-KR", "en-US"]
        try VNImageRequestHandler(data: image.data).perform([request])
        let lines = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
        guard !lines.isEmpty else { throw PayError.noText }
        return .result(value: try await PayLink.send(["src": "shot", "text": lines.joined(separator: "\n")]))
    }
}

@available(iOS 16.4, *)
struct MyPlannerShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: RecordPaymentTextIntent(),
                    phrases: ["\(.applicationName) 결제 기록", "\(.applicationName)에 결제 기록해 줘"],
                    shortTitle: "결제 기록", systemImageName: "creditcard")
    }
}

// 앱 화면(웹)이 전용 주소를 넘겨주는 다리: Capacitor.Plugins.PayLink
@objc(PayLinkPlugin)
class PayLinkPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "PayLinkPlugin"
    let jsName = "PayLink"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "link", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unlink", returnType: CAPPluginReturnPromise),
    ]

    @objc func link(_ call: CAPPluginCall) {
        guard let text = call.getString("url"), let url = URL(string: text), url.scheme == "https",
              url.path.hasSuffix("/relay/expense") else { call.reject("주소가 이상해요"); return }
        PayLink.save(text) ? call.resolve() : call.reject("폰에 저장하지 못했어요")
    }

    @objc func status(_ call: CAPPluginCall) { call.resolve(["linked": PayLink.load() != nil]) }

    @objc func unlink(_ call: CAPPluginCall) { PayLink.clear(); call.resolve() }
}

class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() { bridge?.registerPluginInstance(PayLinkPlugin()) }
}
