import UIKit
import Capacitor
import Vision
import VisionKit
import LocalAuthentication
import CryptoKit
import CommonCrypto

/// Native iOS-Bruecke fuer Fristenlotse: Dokumentscanner (VisionKit), Texterkennung (Vision OCR),
/// Face ID / Touch ID (LocalAuthentication), Sichtschutz und AES-256-GCM-Backup (FLENC3-Format,
/// kompatibel mit Fristenlotse Android). 100 % offline, kein Netzwerkzugriff.
@objc(FristenNative)
public class FristenNative: CAPPlugin, CAPBridgedPlugin, VNDocumentCameraViewControllerDelegate {
    public let identifier = "FristenNative"
    public let jsName = "FristenNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "features", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scanDocument", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "recognize", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "authenticate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "seal", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPrivacy", returnType: CAPPluginReturnPromise),
    ]
    static let privacyKey = "fristenlotse.privacy"
    private var pending: CAPPluginCall?

    @objc func features(_ call: CAPPluginCall) {
        DispatchQueue.global(qos: .userInitiated).async {
            let ctx = LAContext()
            let bio = ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
            let name = bio ? (ctx.biometryType == .faceID ? "Face ID" : "Touch ID") : ""
            DispatchQueue.main.async {
                call.resolve([
                    "documents": VNDocumentCameraViewController.isSupported,
                    "biometry": name,
                ])
            }
        }
    }

    // MARK: Dokumentscanner

    @objc func scanDocument(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard VNDocumentCameraViewController.isSupported, self.pending == nil else {
                call.reject("unavailable")
                return
            }
            self.pending = call
            let vc = VNDocumentCameraViewController()
            vc.delegate = self
            self.bridge?.viewController?.present(vc, animated: true)
        }
    }

    private func finish(_ data: [String: Any]?, _ error: String? = nil) {
        let call = pending
        pending = nil
        if let data { call?.resolve(data) } else { call?.reject(error ?? "cancelled") }
    }

    public func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
        controller.dismiss(animated: true)
        let images = (0..<min(scan.pageCount, 12)).map { scan.imageOfPage(at: $0) }
        DispatchQueue.global(qos: .userInitiated).async {
            let pages = images.compactMap { $0.jpegData(compressionQuality: 0.85)?.base64EncodedString() }
            DispatchQueue.main.async { self.finish(["pages": pages]) }
        }
    }

    public func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
        controller.dismiss(animated: true)
        finish(nil)
    }

    public func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) {
        controller.dismiss(animated: true)
        finish(nil, "camera")
    }

    // MARK: Texterkennung (Vision OCR, Deutsch/Englisch)

    @objc func recognize(_ call: CAPPluginCall) {
        guard let b64 = call.getString("data"),
              let data = Data(base64Encoded: b64),
              let image = UIImage(data: data)?.cgImage else {
            call.reject("image")
            return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            let req = VNRecognizeTextRequest()
            req.recognitionLevel = .accurate
            req.usesLanguageCorrection = true
            req.recognitionLanguages = ["de-DE", "en-US"]
            let handler = VNImageRequestHandler(cgImage: image, options: [:])
            do { try handler.perform([req]) } catch { call.reject("ocr"); return }
            let lines: [String] = (req.results ?? []).compactMap { $0.topCandidates(1).first?.string }
            call.resolve(["text": lines.joined(separator: "\n"), "lines": lines])
        }
    }

    // MARK: Biometrie und Sichtschutz

    @objc func authenticate(_ call: CAPPluginCall) {
        let ctx = LAContext()
        ctx.localizedFallbackTitle = "PIN verwenden"
        ctx.evaluatePolicy(
            .deviceOwnerAuthenticationWithBiometrics,
            localizedReason: call.getString("reason") ?? "Fristenlotse entsperren"
        ) { ok, _ in
            call.resolve(["ok": ok])
        }
    }

    @objc func setPrivacy(_ call: CAPPluginCall) {
        UserDefaults.standard.set(call.getBool("on") ?? false, forKey: Self.privacyKey)
        call.resolve()
    }

    // MARK: Verschluesselung (PBKDF2-HMAC-SHA256 100.000 Iterationen + AES-256-GCM, FLENC3-Format)

    private static let magic = Data("FLENC3".utf8)

    private static func derive(_ password: String, _ salt: Data) -> Data? {
        var out = [UInt8](repeating: 0, count: 32)
        let bytes = [UInt8](salt)
        let status = CCKeyDerivationPBKDF(
            CCPBKDFAlgorithm(kCCPBKDF2),
            password,
            password.utf8.count,
            bytes,
            bytes.count,
            CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
            100_000,
            &out,
            out.count
        )
        return status == kCCSuccess ? Data(out) : nil
    }

    private static func random(_ count: Int) -> Data {
        SymmetricKey(size: SymmetricKeySize(bitCount: count * 8)).withUnsafeBytes { Data($0) }
    }

    @objc func seal(_ call: CAPPluginCall) {
        guard let pw = call.getString("password"), pw.count >= 4,
              let b64 = call.getString("data"),
              let plain = Data(base64Encoded: b64) else {
            call.reject("input")
            return
        }
        let salt = Self.random(16)
        guard let key = Self.derive(pw, salt),
              let box = try? AES.GCM.seal(plain, using: SymmetricKey(data: key)) else {
            call.reject("crypto")
            return
        }
        let out = Self.magic + salt + Data(box.nonce) + box.ciphertext + box.tag
        call.resolve(["data": out.base64EncodedString()])
    }

    @objc func open(_ call: CAPPluginCall) {
        guard let pw = call.getString("password"),
              let b64 = call.getString("data"),
              let raw = Data(base64Encoded: b64),
              raw.count >= 50,
              raw.prefix(6) == Self.magic else {
            call.reject("format")
            return
        }
        let salt = raw.subdata(in: 6..<22)
        guard let key = Self.derive(pw, salt),
              let box = try? AES.GCM.SealedBox(combined: raw.subdata(in: 22..<raw.count)),
              let plain = try? AES.GCM.open(box, using: SymmetricKey(data: key)) else {
            call.reject("password")
            return
        }
        call.resolve(["data": plain.base64EncodedString()])
    }
}

class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(FristenNative())
    }
}
