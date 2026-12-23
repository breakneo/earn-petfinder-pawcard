import Foundation
import CoreImage

let args = Array(CommandLine.arguments.dropFirst())
if args.isEmpty {
    fputs("Usage: swift verify_qr_coreimage.swift <image1.png> [image2.png ...]\n", stderr)
    exit(2)
}

guard let detector = CIDetector(
    ofType: CIDetectorTypeQRCode,
    context: nil,
    options: [CIDetectorAccuracy: CIDetectorAccuracyHigh]
) else {
    fputs("Failed to initialize CoreImage CIDetectorTypeQRCode\n", stderr)
    exit(3)
}

var results: [[String: Any]] = []
for path in args {
    let url = URL(fileURLWithPath: path)
    guard let image = CIImage(contentsOf: url) else {
        results.append(["file": url.lastPathComponent, "ok": false, "error": "cannot_load_image"])
        continue
    }
    let width = Int(image.extent.width)
    let height = Int(image.extent.height)
    let features = detector.features(in: image).compactMap { ($0 as? CIQRCodeFeature)?.messageString }
    results.append([
        "file": url.lastPathComponent,
        "width": width,
        "height": height,
        "ok": !features.isEmpty,
        "decoded": features
    ])
}

if let jsonData = try? JSONSerialization.data(withJSONObject: results, options: [.prettyPrinted]),
   let jsonStr = String(data: jsonData, encoding: .utf8) {
    print(jsonStr)
}
