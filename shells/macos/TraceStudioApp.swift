import AppKit
import Foundation
import ImageIO
import UniformTypeIdentifiers
import WebKit

// MARK: - Custom Offline Scheme Handler (app://trace/...)
final class TraceSchemeHandler: NSObject, WKURLSchemeHandler {
    private let webRoot: URL

    init(webRoot: URL) {
        self.webRoot = webRoot.standardizedFileURL
        super.init()
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL))
            return
        }
        var rel = url.path
        while rel.hasPrefix("/") { rel.removeFirst() }
        if rel.isEmpty { rel = "index.html" }

        let target = webRoot.appendingPathComponent(rel).standardizedFileURL
        let rootPrefix = webRoot.path.hasSuffix("/") ? webRoot.path : (webRoot.path + "/")
        guard target.path.hasPrefix(rootPrefix),
              let data = try? Data(contentsOf: target)
        else {
            urlSchemeTask.didFailWithError(URLError(.fileDoesNotExist))
            return
        }

        let headers: [String: String] = [
            "Content-Type": Self.mimeType(for: target.pathExtension.lowercased()),
            "Content-Length": "\(data.count)",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-cache",
        ]
        if let resp = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers) {
            urlSchemeTask.didReceive(resp)
            urlSchemeTask.didReceive(data)
            urlSchemeTask.didFinish()
        } else {
            urlSchemeTask.didFailWithError(URLError(.cannotParseResponse))
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

    private static func mimeType(for ext: String) -> String {
        switch ext {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "application/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json", "map": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "webp": return "image/webp"
        default: return "application/octet-stream"
        }
    }
}

// MARK: - Universal Image Pasteboard & Drag Extractor (WeChat / QQ / Browsers / Finder / Photos)
enum PasteboardImageExtractor {
    private static let supportedFileExts: Set<String> = [
        "png", "jpg", "jpeg", "webp", "gif", "bmp", "tif", "tiff",
        "heic", "heif", "ico", "icns", "svg", "tga", "avif", "jp2"
    ]
    private static let webNativeMimes: [String: String] = [
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "webp": "image/webp",
        "gif": "image/gif",
        "bmp": "image/bmp",
        "svg": "image/svg+xml",
    ]
    private static let rawPasteTypes: [(NSPasteboard.PasteboardType, String, String)] = [
        (NSPasteboard.PasteboardType("public.svg-image"), "image/svg+xml", "svg"),
        (.png, "image/png", "png"),
        (NSPasteboard.PasteboardType("public.jpeg"), "image/jpeg", "jpg"),
        (NSPasteboard.PasteboardType("org.webmproject.webp"), "image/webp", "webp"),
        (NSPasteboard.PasteboardType("com.compuserve.gif"), "image/gif", "gif"),
        (NSPasteboard.PasteboardType("public.heic"), "image/heic", "heic"),
        (.tiff, "image/tiff", "tiff"),
    ]
    private static let maxRemoteBytes = 40 * 1024 * 1024

    private static let legacyFilesPromiseType = NSPasteboard.PasteboardType("NSFilesPromisePboardType")
    private static let appleFilesPromiseType = NSPasteboard.PasteboardType("Apple files promise pasteboard type")
    private static let promisedFileURLType = NSPasteboard.PasteboardType("com.apple.pasteboard.promised-file-url")
    private static let promisedContentType = NSPasteboard.PasteboardType("com.apple.pasteboard.promised-file-content-type")

    static var allDraggedTypes: [NSPasteboard.PasteboardType] {
        var types: [NSPasteboard.PasteboardType] = [
            .fileURL,
            .png,
            .tiff,
            .html,
            .rtfd,
            .URL,
            .string,
            legacyFilesPromiseType,
            appleFilesPromiseType,
            promisedFileURLType,
            promisedContentType,
            NSPasteboard.PasteboardType("public.jpeg"),
            NSPasteboard.PasteboardType("public.image"),
            NSPasteboard.PasteboardType("org.webmproject.webp"),
            NSPasteboard.PasteboardType("com.compuserve.gif"),
            NSPasteboard.PasteboardType("public.heic"),
            NSPasteboard.PasteboardType("public.svg-image"),
            NSPasteboard.PasteboardType("NSFilenamesPboardType"),
            NSPasteboard.PasteboardType("public.url"),
            NSPasteboard.PasteboardType("com.apple.pasteboard.promised-file-name"),
            NSPasteboard.PasteboardType("com.apple.traditional-mac-promise"),
        ]
        for t in NSImage.imageTypes {
            types.append(NSPasteboard.PasteboardType(t))
        }
        for t in NSFilePromiseReceiver.readableDraggedTypes {
            types.append(NSPasteboard.PasteboardType(t))
        }
        return Array(Set(types))
    }

    /// 快速判断剪贴板/拖拽源是否可能包含图片（拖拽悬停阶段宽松放行，避免误拒微信/QQ 延迟或无后缀缓存文件）
    static func mayContainImage(_ pb: NSPasteboard, forDrag: Bool) -> Bool {
        let pbTypes = Set(pb.types ?? [])
        if forDrag {
            let dragHints: [NSPasteboard.PasteboardType] = [
                .fileURL, .png, .tiff, .html, .rtfd, .URL,
                legacyFilesPromiseType, appleFilesPromiseType, promisedFileURLType, promisedContentType,
                NSPasteboard.PasteboardType("NSFilenamesPboardType"),
                NSPasteboard.PasteboardType("public.url"),
                NSPasteboard.PasteboardType("public.image"),
                NSPasteboard.PasteboardType("public.jpeg"),
                NSPasteboard.PasteboardType("org.webmproject.webp"),
                NSPasteboard.PasteboardType("com.compuserve.gif"),
                NSPasteboard.PasteboardType("public.heic"),
                NSPasteboard.PasteboardType("public.svg-image"),
            ]
            if dragHints.contains(where: { pbTypes.contains($0) }) { return true }
            for t in pbTypes {
                if let ut = UTType(t.rawValue), (ut.conforms(to: .image) || ut.conforms(to: .fileURL) || ut.conforms(to: .svg)) {
                    return true
                }
            }
            if let promises = pb.readObjects(forClasses: [NSFilePromiseReceiver.self], options: nil), !promises.isEmpty {
                return true
            }
            return NSImage.canInit(with: pb)
        }
        if !readImageFileURLs(from: pb).isEmpty { return true }
        for (type, _, _) in rawPasteTypes {
            if pb.data(forType: type) != nil { return true }
        }
        if pbTypes.contains(.rtfd), !extractRTFDImages(from: pb.data(forType: .rtfd)).isEmpty {
            return true
        }
        for t in pbTypes {
            if let ut = UTType(t.rawValue), ut.conforms(to: .image), pb.data(forType: t) != nil {
                return true
            }
        }
        if let html = pb.string(forType: .html), !extractImgSources(fromHTML: html).isEmpty { return true }
        if let remote = extractDirectURLCandidates(from: pb), !remote.isEmpty { return true }
        return false
    }

    static func encodeFileURL(_ url: URL) -> [String: Any]? {
        let resolvedURL = (url as NSURL).filePathURL ?? url
        guard resolvedURL.isFileURL,
              let raw = try? Data(contentsOf: resolvedURL),
              !raw.isEmpty
        else { return nil }
        let ext = resolvedURL.pathExtension.lowercased()
        let name = resolvedURL.lastPathComponent.isEmpty ? "导入图片.png" : resolvedURL.lastPathComponent
        return normalizeImagePayload(data: raw, suggestedName: name, extHint: ext)
    }

    static func encodeFileURLs(_ urls: [URL]) -> [[String: Any]] {
        var result: [[String: Any]] = []
        var seen = Set<String>()
        for u in urls {
            let resolved = (u as NSURL).filePathURL ?? u
            let key = resolved.standardizedFileURL.path
            if seen.contains(key) { continue }
            seen.insert(key)
            if let item = encodeFileURL(u) {
                result.append(item)
            }
        }
        return result
    }

    struct NonFileSnapshot {
        let rawCandidates: [(Data, String, String)]
        let rtfdData: Data?
        let htmlStr: String?
        let directURLs: [String]
    }

    /// 必须在主线程同步调用：拖拽 pasteboard 在 performDragOperation 返回后可能失效
    static func snapshotNonFileSources(from pb: NSPasteboard) -> NonFileSnapshot {
        var rawCandidates: [(Data, String, String)] = []
        for item in pb.pasteboardItems ?? [] {
            var matched = false
            for (type, _, ext) in rawPasteTypes {
                if let d = item.data(forType: type), !d.isEmpty {
                    rawCandidates.append((d, "粘贴图片.\(ext)", ext))
                    matched = true
                    break
                }
            }
            if !matched {
                for t in item.types {
                    if let ut = UTType(t.rawValue), ut.conforms(to: .image),
                       let d = item.data(forType: t), !d.isEmpty {
                        let ext = ut.preferredFilenameExtension ?? "png"
                        rawCandidates.append((d, "粘贴图片.\(ext)", ext))
                        break
                    }
                }
            }
        }
        if rawCandidates.isEmpty {
            for (type, _, ext) in rawPasteTypes {
                if let d = pb.data(forType: type), !d.isEmpty {
                    rawCandidates.append((d, "粘贴图片.\(ext)", ext))
                    break
                }
            }
        }
        if rawCandidates.isEmpty, let nsImg = NSImage(pasteboard: pb), let tiff = nsImg.tiffRepresentation {
            rawCandidates.append((tiff, "粘贴图片.tiff", "tiff"))
        }
        return NonFileSnapshot(
            rawCandidates: rawCandidates,
            rtfdData: pb.data(forType: .rtfd),
            htmlStr: pb.string(forType: .html),
            directURLs: extractDirectURLCandidates(from: pb) ?? []
        )
    }

    /// 异步提取所有可用图片（支持微信/QQ/浏览器/Finder/截图）
    static func extractImages(
        from pb: NSPasteboard,
        onFetchingRemote: (() -> Void)? = nil,
        completion: @escaping ([[String: Any]]) -> Void
    ) {
        // 先在主线程同步快照文件 URL 与非文件数据，避免异步时 drag pasteboard 已过期
        let fileURLs = readImageFileURLs(from: pb)
        let snap = snapshotNonFileSources(from: pb)
        extractImages(fileURLs: fileURLs, snapshot: snap, onFetchingRemote: onFetchingRemote, completion: completion)
    }

    static func extractImages(
        fileURLs: [URL],
        snapshot: NonFileSnapshot,
        onFetchingRemote: (() -> Void)? = nil,
        completion: @escaping ([[String: Any]]) -> Void
    ) {
        DispatchQueue.global(qos: .userInitiated).async {
            if !fileURLs.isEmpty {
                let encoded = encodeFileURLs(fileURLs)
                if !encoded.isEmpty {
                    DispatchQueue.main.async { completion(encoded) }
                    return
                }
            }
            extractFromSnapshotOnWorker(snapshot: snapshot, onFetchingRemote: onFetchingRemote, completion: completion)
        }
    }

    private static func extractFromSnapshotOnWorker(
        snapshot: NonFileSnapshot,
        onFetchingRemote: (() -> Void)?,
        completion: @escaping ([[String: Any]]) -> Void
    ) {
        let rawCandidates = snapshot.rawCandidates
        let rtfdData = snapshot.rtfdData
        let htmlStr = snapshot.htmlStr
        let directURLs = snapshot.directURLs

        do {
            // 2a. 若有 HTML 中的 file:// 路径（macOS 微信/QQ 复制图片常见格式），先读原图保留最高画质
            var htmlImgSrcs: [String] = []
            if let htmlStr {
                htmlImgSrcs = extractImgSources(fromHTML: htmlStr)
                let htmlFiles = htmlImgSrcs.compactMap { src -> URL? in
                    guard src.lowercased().hasPrefix("file://") else { return nil }
                    if let u = URL(string: src), FileManager.default.fileExists(atPath: u.path) { return u }
                    let stripped = String(src.dropFirst("file://".count))
                    let decoded = stripped.removingPercentEncoding ?? stripped
                    return URL(fileURLWithPath: decoded)
                }
                let fromHtmlFiles = encodeFileURLs(htmlFiles)
                if !fromHtmlFiles.isEmpty {
                    DispatchQueue.main.async { completion(fromHtmlFiles) }
                    return
                }
            }

            // 2b. 若有原始编码图片数据（PNG/JPEG/WebP/GIF/SVG/HEIC/TIFF）
            if !rawCandidates.isEmpty {
                var out: [[String: Any]] = []
                let stamp = Self.timestampTag()
                for (idx, (data, _, ext)) in rawCandidates.enumerated() {
                    let suffix = rawCandidates.count > 1 ? "_\(idx + 1)" : ""
                    if let payload = normalizeImagePayload(data: data, suggestedName: "导入图片_\(stamp)\(suffix).\(ext)", extHint: ext) {
                        out.append(payload)
                    }
                }
                if !out.isEmpty {
                    DispatchQueue.main.async { completion(out) }
                    return
                }
            }

            // 2b2. RTFD 内嵌附件图片（微信/备忘录/富文本常见）
            let rtfdImgs = extractRTFDImages(from: rtfdData)
            if !rtfdImgs.isEmpty {
                DispatchQueue.main.async { completion(rtfdImgs) }
                return
            }

            // 2c. HTML 里的 data:image/... URI
            var dataItems: [[String: Any]] = []
            for (idx, src) in htmlImgSrcs.enumerated() where src.lowercased().hasPrefix("data:image/") {
                if let item = decodeDataURI(src, index: idx) {
                    dataItems.append(item)
                }
            }
            if !dataItems.isEmpty {
                DispatchQueue.main.async { completion(dataItems) }
                return
            }

            // 2d. 远程 http/https 图片链接（从 Chrome / Safari / Edge / 微信内置浏览器拖拽或复制）
            var remoteURLs: [URL] = []
            var seen = Set<String>()
            for src in htmlImgSrcs + directURLs {
                if src.lowercased().hasPrefix("data:image/") {
                    if let item = decodeDataURI(src, index: dataItems.count) {
                        dataItems.append(item)
                    }
                    continue
                }
                guard let u = URL(string: src),
                      let scheme = u.scheme?.lowercased(),
                      scheme == "http" || scheme == "https"
                else { continue }
                if seen.insert(u.absoluteString).inserted {
                    remoteURLs.append(u)
                }
            }
            if !dataItems.isEmpty {
                DispatchQueue.main.async { completion(dataItems) }
                return
            }
            guard !remoteURLs.isEmpty else {
                DispatchQueue.main.async { completion([]) }
                return
            }

            DispatchQueue.main.async { onFetchingRemote?() }
            fetchRemoteImages(remoteURLs.prefix(12).map { $0 }) { downloaded in
                DispatchQueue.main.async { completion(downloaded) }
            }
        }
    }

    static func normalizeImagePayload(data: Data, suggestedName: String, extHint: String) -> [String: Any]? {
        let lowerExt = extHint.lowercased()
        let detected = detectExtByMagic(data) ?? lowerExt

        // SVG 直接按文本 MIME 传递
        if detected == "svg" || lowerExt == "svg" {
            let base = suggestedName.hasSuffix(".svg") ? suggestedName : replaceExt(suggestedName, "svg")
            return [
                "name": base,
                "mime": "image/svg+xml",
                "size": data.count,
                "base64": data.base64EncodedString(),
            ]
        }

        // 浏览器原生支持的常见格式直接透传原始字节（零重编码、零画质损失）
        if let mime = webNativeMimes[detected] {
            let finalExt = detected == "jpeg" ? "jpg" : detected
            let name = suggestedName.contains(".") ? suggestedName : "\(suggestedName).\(finalExt)"
            return [
                "name": name,
                "mime": mime,
                "size": data.count,
                "base64": data.base64EncodedString(),
            ]
        }

        // TIFF / HEIC / HEIF / ICNS / PDF 等：用 CGImage 保持真实像素尺寸无损转 PNG
        if let pngData = convertToFullResPNG(data) {
            return [
                "name": replaceExt(suggestedName, "png"),
                "mime": "image/png",
                "size": pngData.count,
                "base64": pngData.base64EncodedString(),
            ]
        }
        return nil
    }

    private static func convertToFullResPNG(_ data: Data) -> Data? {
        if let src = CGImageSourceCreateWithData(data as CFData, nil),
           let cg = CGImageSourceCreateImageAtIndex(src, 0, nil) {
            let rep = NSBitmapImageRep(cgImage: cg)
            if let png = rep.representation(using: .png, properties: [:]) {
                return png
            }
        }
        guard let img = NSImage(data: data) else { return nil }
        var rect = CGRect(origin: .zero, size: img.size)
        if let cg = img.cgImage(forProposedRect: &rect, context: nil, hints: nil) {
            let rep = NSBitmapImageRep(cgImage: cg)
            return rep.representation(using: .png, properties: [:])
        }
        guard let tiff = img.tiffRepresentation,
              let rep = NSBitmapImageRep(data: tiff) else { return nil }
        return rep.representation(using: .png, properties: [:])
    }

    static func readImageFileURLs(from pb: NSPasteboard) -> [URL] {
        var rawURLs: [URL] = []
        if let objs = pb.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] {
            rawURLs.append(contentsOf: objs)
        }
        if let items = pb.pasteboardItems {
            for item in items {
                if let s = item.string(forType: .fileURL), let u = URL(string: s), !rawURLs.contains(u) {
                    rawURLs.append(u)
                }
            }
        }
        if rawURLs.isEmpty,
           let paths = pb.propertyList(forType: NSPasteboard.PasteboardType("NSFilenamesPboardType")) as? [String] {
            rawURLs.append(contentsOf: paths.map { URL(fileURLWithPath: $0) })
        }
        var resolved: [URL] = []
        var seenPaths = Set<String>()
        for u in rawURLs {
            let pathURL = (u as NSURL).filePathURL ?? u
            let stdPath = pathURL.standardizedFileURL.path
            guard !seenPaths.contains(stdPath) else { continue }
            var isDir: ObjCBool = false
            guard FileManager.default.fileExists(atPath: stdPath, isDirectory: &isDir), !isDir.boolValue else {
                continue
            }
            seenPaths.insert(stdPath)
            let ext = pathURL.pathExtension.lowercased()
            if supportedFileExts.contains(ext) { resolved.append(pathURL); continue }
            if let ut = (try? pathURL.resourceValues(forKeys: [.contentTypeKey]))?.contentType,
               (ut.conforms(to: .image) || ut.conforms(to: .svg)) {
                resolved.append(pathURL); continue
            }
            if let fh = try? FileHandle(forReadingFrom: pathURL) {
                let head = fh.readData(ofLength: 256)
                try? fh.close()
                if detectExtByMagic(head) != nil { resolved.append(pathURL) }
            }
        }
        return resolved
    }

    private static func extractRTFDImages(from data: Data?) -> [[String: Any]] {
        guard let data, !data.isEmpty,
              let attr = NSAttributedString(rtfd: data, documentAttributes: nil)
        else { return [] }
        var out: [[String: Any]] = []
        let stamp = timestampTag()
        attr.enumerateAttribute(.attachment, in: NSRange(location: 0, length: attr.length), options: []) { val, _, _ in
            guard let att = val as? NSTextAttachment,
                  let fw = att.fileWrapper,
                  let raw = fw.regularFileContents, !raw.isEmpty
            else { return }
            let name = fw.preferredFilename ?? fw.filename ?? "附件图片_\(stamp)_\(out.count + 1).png"
            let ext = URL(fileURLWithPath: name).pathExtension.lowercased()
            if let payload = normalizeImagePayload(data: raw, suggestedName: name, extHint: ext) {
                out.append(payload)
            }
        }
        return out
    }

    static func hasLegacyFilesPromise(_ pb: NSPasteboard) -> Bool {
        let types = Set(pb.types ?? [])
        return types.contains(legacyFilesPromiseType) || types.contains(appleFilesPromiseType)
    }

    static func describeTypes(_ pb: NSPasteboard) -> String {
        (pb.types ?? []).map { $0.rawValue }.prefix(4).joined(separator: ", ")
    }

    private static func extractImgSources(fromHTML html: String) -> [String] {
        let pattern = "<img\\b[^>]*?\\bsrc\\s*=\\s*(?:\"([^\"]+)\"|'([^']+)'|([^\\s>]+))"
        guard let re = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) else { return [] }
        let ns = html as NSString
        var out: [String] = []
        for m in re.matches(in: html, range: NSRange(location: 0, length: ns.length)) {
            for g in 1...3 {
                let r = m.range(at: g)
                if r.location != NSNotFound {
                    let raw = ns.substring(with: r)
                        .replacingOccurrences(of: "&amp;", with: "&")
                        .trimmingCharacters(in: .whitespacesAndNewlines)
                    if !raw.isEmpty { out.append(raw) }
                    break
                }
            }
        }
        return out
    }

    private static func extractDirectURLCandidates(from pb: NSPasteboard) -> [String]? {
        var out: [String] = []
        if let u = pb.string(forType: .URL)?.trimmingCharacters(in: .whitespacesAndNewlines), !u.isEmpty {
            out.append(u)
        }
        if let u = pb.string(forType: NSPasteboard.PasteboardType("public.url"))?.trimmingCharacters(in: .whitespacesAndNewlines), !u.isEmpty {
            out.append(u)
        }
        if let s = pb.string(forType: .string)?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty {
            if s.lowercased().hasPrefix("data:image/") {
                out.append(s)
            } else if !s.contains("\n"), let url = URL(string: s), let scheme = url.scheme?.lowercased() {
                if scheme == "file" {
                    let ext = url.pathExtension.lowercased()
                    if supportedFileExts.contains(ext) { out.append(s) }
                } else if scheme == "http" || scheme == "https" {
                    let ext = url.pathExtension.lowercased()
                    if supportedFileExts.contains(ext) || s.contains("image") || s.contains("wx_fmt=") {
                        out.append(s)
                    }
                }
            }
        }
        return out.isEmpty ? nil : out
    }

    private static func decodeDataURI(_ uri: String, index: Int) -> [String: Any]? {
        guard let comma = uri.firstIndex(of: ",") else { return nil }
        let header = String(uri[..<comma]).lowercased()
        let payload = String(uri[uri.index(after: comma)...])
        let stamp = timestampTag()
        if header.contains("image/svg+xml") {
            let data: Data?
            if header.contains(";base64") {
                data = Data(base64Encoded: payload, options: .ignoreUnknownCharacters)
            } else {
                data = payload.removingPercentEncoding?.data(using: .utf8) ?? payload.data(using: .utf8)
            }
            guard let d = data else { return nil }
            return normalizeImagePayload(data: d, suggestedName: "网页图片_\(stamp)_\(index + 1).svg", extHint: "svg")
        }
        guard header.contains(";base64"),
              let d = Data(base64Encoded: payload, options: .ignoreUnknownCharacters)
        else { return nil }
        let ext = header.contains("jpeg") ? "jpg" : header.contains("webp") ? "webp" : header.contains("gif") ? "gif" : "png"
        return normalizeImagePayload(data: d, suggestedName: "网页图片_\(stamp)_\(index + 1).\(ext)", extHint: ext)
    }

    /// 阻断本地回环、私网、链路本地与保留地址，防止拖入/粘贴恶意链接触发 SSRF
    static func isPublicRemoteURL(_ url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https",
              let rawHost = url.host?.lowercased(), !rawHost.isEmpty
        else { return false }
        let host = rawHost.trimmingCharacters(in: CharacterSet(charactersIn: "[]"))
        if host == "localhost" || host.hasSuffix(".localhost") || host.hasSuffix(".local") {
            return false
        }
        var hints = addrinfo()
        hints.ai_family = AF_UNSPEC
        hints.ai_socktype = SOCK_STREAM
        var res: UnsafeMutablePointer<addrinfo>?
        guard getaddrinfo(host, nil, &hints, &res) == 0, let first = res else {
            return false
        }
        defer { freeaddrinfo(first) }
        var cur: UnsafeMutablePointer<addrinfo>? = first
        var sawAny = false
        while let info = cur {
            sawAny = true
            if info.pointee.ai_family == AF_INET, let sa = info.pointee.ai_addr {
                let sin = sa.withMemoryRebound(to: sockaddr_in.self, capacity: 1) { $0.pointee }
                let ip = UInt32(bigEndian: sin.sin_addr.s_addr)
                let a = (ip >> 24) & 0xFF
                let b = (ip >> 16) & 0xFF
                if a == 0 || a == 10 || a == 127 || (a == 169 && b == 254) ||
                   (a == 172 && (16...31).contains(b)) || (a == 192 && b == 168) ||
                   (a == 100 && (64...127).contains(b)) || a >= 224 {
                    return false
                }
            } else if info.pointee.ai_family == AF_INET6, let sa = info.pointee.ai_addr {
                let sin6 = sa.withMemoryRebound(to: sockaddr_in6.self, capacity: 1) { $0.pointee }
                let bytes = withUnsafeBytes(of: sin6.sin6_addr) { Array($0) }
                if bytes.count == 16 {
                    let allZero = bytes.allSatisfy { $0 == 0 }
                    let isLoopback = bytes[0..<15].allSatisfy { $0 == 0 } && bytes[15] == 1
                    let isULA = (bytes[0] & 0xFE) == 0xFC
                    let isLinkLocal = bytes[0] == 0xFE && (bytes[1] & 0xC0) == 0x80
                    let isMulticast = bytes[0] == 0xFF
                    if allZero || isLoopback || isULA || isLinkLocal || isMulticast {
                        return false
                    }
                    // IPv4-mapped IPv6 ::ffff:a.b.c.d
                    if bytes[0..<10].allSatisfy({ $0 == 0 }) && bytes[10] == 0xFF && bytes[11] == 0xFF {
                        let a = bytes[12], b = bytes[13]
                        if a == 0 || a == 10 || a == 127 || (a == 169 && b == 254) ||
                           (a == 172 && (16...31).contains(b)) || (a == 192 && b == 168) ||
                           (a == 100 && (64...127).contains(b)) || a >= 224 {
                            return false
                        }
                    }
                }
            }
            cur = info.pointee.ai_next
        }
        return sawAny
    }

    private final class BoundedFetchDelegate: NSObject, URLSessionDataDelegate, URLSessionTaskDelegate {
        let maxBytes: Int
        private let lock = NSLock()
        private var buffers: [Int: Data] = [:]
        private var handlers: [Int: (Data?, URLResponse?)] = [:]
        private var completions: [Int: (Data?, HTTPURLResponse?) -> Void] = [:]

        init(maxBytes: Int) { self.maxBytes = maxBytes }

        func register(taskId: Int, completion: @escaping (Data?, HTTPURLResponse?) -> Void) {
            lock.lock()
            buffers[taskId] = Data()
            completions[taskId] = completion
            lock.unlock()
        }

        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
            if let u = request.url, PasteboardImageExtractor.isPublicRemoteURL(u) {
                completionHandler(request)
            } else {
                completionHandler(nil)
            }
        }

        func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse, completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
            if response.expectedContentLength > Int64(maxBytes) {
                completionHandler(.cancel)
                return
            }
            lock.lock()
            handlers[dataTask.taskIdentifier] = (nil, response)
            lock.unlock()
            completionHandler(.allow)
        }

        func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
            lock.lock()
            var buf = buffers[dataTask.taskIdentifier] ?? Data()
            if buf.count + data.count > maxBytes {
                buffers.removeValue(forKey: dataTask.taskIdentifier)
                lock.unlock()
                dataTask.cancel()
                return
            }
            buf.append(data)
            buffers[dataTask.taskIdentifier] = buf
            lock.unlock()
        }

        func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
            lock.lock()
            let buf = buffers.removeValue(forKey: task.taskIdentifier)
            let resp = handlers.removeValue(forKey: task.taskIdentifier)?.1 as? HTTPURLResponse
            let cb = completions.removeValue(forKey: task.taskIdentifier)
            lock.unlock()
            cb?(error == nil ? buf : nil, resp)
        }
    }

    static func fetchRemoteImages(_ urls: [URL], completion: @escaping ([[String: Any]]) -> Void) {
        let safeURLs = urls.filter { isPublicRemoteURL($0) }
        guard !safeURLs.isEmpty else {
            completion([])
            return
        }
        let cfg = URLSessionConfiguration.ephemeral
        cfg.timeoutIntervalForRequest = 12
        cfg.timeoutIntervalForResource = 20
        let delegate = BoundedFetchDelegate(maxBytes: maxRemoteBytes)
        let session = URLSession(configuration: cfg, delegate: delegate, delegateQueue: nil)
        let group = DispatchGroup()
        let lock = NSLock()
        var results: [(Int, [String: Any])] = []

        for (idx, url) in safeURLs.enumerated() {
            group.enter()
            var req = URLRequest(url: url)
            req.setValue("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Safari/605.1.15", forHTTPHeaderField: "User-Agent")
            if let host = url.host, let scheme = url.scheme {
                req.setValue("\(scheme)://\(host)/", forHTTPHeaderField: "Referer")
            }
            let task = session.dataTask(with: req)
            delegate.register(taskId: task.taskIdentifier) { data, http in
                defer { group.leave() }
                guard let data, !data.isEmpty, data.count <= maxRemoteBytes,
                      let http, (200...299).contains(http.statusCode)
                else { return }
                let ct = (http.value(forHTTPHeaderField: "Content-Type") ?? "").lowercased()
                let magicExt = detectExtByMagic(data)
                guard ct.hasPrefix("image/") || magicExt != nil else { return }

                var name = url.lastPathComponent
                if name.isEmpty || name == "/" || name.count > 80 {
                    name = "网页图片_\(timestampTag())_\(idx + 1)"
                }
                let ext = magicExt ?? extFromContentType(ct) ?? url.pathExtension.lowercased()
                if let item = normalizeImagePayload(data: data, suggestedName: name, extHint: ext.isEmpty ? "png" : ext) {
                    lock.lock()
                    results.append((idx, item))
                    lock.unlock()
                }
            }
            task.resume()
        }

        group.notify(queue: .global(qos: .userInitiated)) {
            session.finishTasksAndInvalidate()
            let ordered = results.sorted { $0.0 < $1.0 }.map { $0.1 }
            completion(ordered)
        }
    }

    static func detectExtByMagic(_ data: Data) -> String? {
        let b = [UInt8](data.prefix(16))
        if b.count >= 8 && b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47 { return "png" }
        if b.count >= 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF { return "jpg" }
        if b.count >= 12 && b[0] == 0x52 && b[1] == 0x49 && b[2] == 0x46 && b[3] == 0x46 &&
            b[8] == 0x57 && b[9] == 0x45 && b[10] == 0x42 && b[11] == 0x50 { return "webp" }
        if b.count >= 4 && b[0] == 0x47 && b[1] == 0x49 && b[2] == 0x46 && b[3] == 0x38 { return "gif" }
        if b.count >= 2 && b[0] == 0x42 && b[1] == 0x4D { return "bmp" }
        if b.count >= 4 && ((b[0] == 0x49 && b[1] == 0x49 && b[2] == 0x2A && b[3] == 0x00) ||
                            (b[0] == 0x4D && b[1] == 0x4D && b[2] == 0x00 && b[3] == 0x2A)) { return "tif" }
        if b.count >= 12 && b[4] == 0x66 && b[5] == 0x74 && b[6] == 0x79 && b[7] == 0x70 {
            let brand = String(bytes: b[8..<12], encoding: .ascii) ?? ""
            if ["heic", "heix", "hevc", "mif1", "avif"].contains(brand) { return "heic" }
        }
        if let head = String(data: data.prefix(256), encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines),
           (head.hasPrefix("<svg") || (head.hasPrefix("<?xml") && head.contains("<svg"))) {
            return "svg"
        }
        return nil
    }

    private static func extFromContentType(_ ct: String) -> String? {
        if ct.contains("png") { return "png" }
        if ct.contains("jpeg") || ct.contains("jpg") { return "jpg" }
        if ct.contains("webp") { return "webp" }
        if ct.contains("gif") { return "gif" }
        if ct.contains("svg") { return "svg" }
        if ct.contains("bmp") { return "bmp" }
        if ct.contains("tiff") { return "tif" }
        if ct.contains("heic") || ct.contains("avif") { return "heic" }
        return nil
    }

    private static func replaceExt(_ name: String, _ newExt: String) -> String {
        let base = URL(fileURLWithPath: name).deletingPathExtension().lastPathComponent
        return "\(base.isEmpty ? "图片" : base).\(newExt)"
    }

    private static func timestampTag() -> String {
        let f = DateFormatter()
        f.dateFormat = "HHmmss"
        return f.string(from: Date())
    }
}

// MARK: - Universal Drag-and-Drop WKWebView Subclass
final class UniversalDropWebView: WKWebView {
    var onDragStateChange: ((Bool, CGPoint?) -> Void)?
    var onFetchingRemote: (() -> Void)?
    var onDropImages: (([[String: Any]], CGPoint?) -> Void)?
    var onDropEmpty: ((String) -> Void)?

    private func cssPoint(from sender: NSDraggingInfo) -> CGPoint {
        let pt = convert(sender.draggingLocation, from: nil)
        let y = isFlipped ? pt.y : (bounds.height - pt.y)
        return CGPoint(x: pt.x, y: y)
    }

    private let promiseQueue: OperationQueue = {
        let q = OperationQueue()
        q.qualityOfService = .userInitiated
        return q
    }()

    func ensureDragTypesRegistered() {
        registerForDraggedTypes(PasteboardImageExtractor.allDraggedTypes)
    }

    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        ensureDragTypesRegistered()
    }

    override init(frame: CGRect, configuration: WKWebViewConfiguration) {
        super.init(frame: frame, configuration: configuration)
        ensureDragTypesRegistered()
    }

    required init?(coder: NSCoder) {
        super.init(coder: coder)
        ensureDragTypesRegistered()
    }

    private var lastDragUpdateTime: TimeInterval = 0

    override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation {
        if PasteboardImageExtractor.mayContainImage(sender.draggingPasteboard, forDrag: true) {
            lastDragUpdateTime = ProcessInfo.processInfo.systemUptime
            onDragStateChange?(true, cssPoint(from: sender))
            return .copy
        }
        return super.draggingEntered(sender)
    }

    override func draggingUpdated(_ sender: NSDraggingInfo) -> NSDragOperation {
        if PasteboardImageExtractor.mayContainImage(sender.draggingPasteboard, forDrag: true) {
            let now = ProcessInfo.processInfo.systemUptime
            if now - lastDragUpdateTime >= 0.05 {
                lastDragUpdateTime = now
                onDragStateChange?(true, cssPoint(from: sender))
            }
            return .copy
        }
        return super.draggingUpdated(sender)
    }

    override func draggingExited(_ sender: NSDraggingInfo?) {
        onDragStateChange?(false, nil)
        super.draggingExited(sender)
    }

    override func draggingEnded(_ sender: NSDraggingInfo) {
        onDragStateChange?(false, nil)
        super.draggingEnded(sender)
    }

    override func prepareForDragOperation(_ sender: NSDraggingInfo) -> Bool {
        if PasteboardImageExtractor.mayContainImage(sender.draggingPasteboard, forDrag: true) {
            return true
        }
        return super.prepareForDragOperation(sender)
    }

    override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
        let pb = sender.draggingPasteboard
        let dropPt = cssPoint(from: sender)
        let typeSummary = PasteboardImageExtractor.describeTypes(pb)
        onDragStateChange?(false, nil)

        // 先在主线程同步快照回退数据，确保异步 promise 失败时 drag pasteboard 不会失效
        let fallbackFiles = PasteboardImageExtractor.readImageFileURLs(from: pb)
        let fallbackSnap = PasteboardImageExtractor.snapshotNonFileSources(from: pb)

        // 1. 现代 NSFilePromiseReceiver（照片 App、Safari、Mail、新版微信）
        if let promises = pb.readObjects(forClasses: [NSFilePromiseReceiver.self], options: nil) as? [NSFilePromiseReceiver],
           !promises.isEmpty {
            let destDir = FileManager.default.temporaryDirectory
                .appendingPathComponent("tracestudio_drop_\(UUID().uuidString)", isDirectory: true)
            try? FileManager.default.createDirectory(at: destDir, withIntermediateDirectories: true)

            let group = DispatchGroup()
            let lock = NSLock()
            var received: [[String: Any]] = []
            for receiver in promises {
                group.enter()
                receiver.receivePromisedFiles(atDestination: destDir, options: [:], operationQueue: promiseQueue) { fileURL, err in
                    defer { group.leave() }
                    if err == nil, let item = PasteboardImageExtractor.encodeFileURL(fileURL) {
                        lock.lock()
                        received.append(item)
                        lock.unlock()
                    }
                }
            }
            group.notify(queue: .main) { [weak self] in
                try? FileManager.default.removeItem(at: destDir)
                if !received.isEmpty {
                    self?.onDropImages?(received, dropPt)
                } else {
                    self?.tryFallbackExtract(files: fallbackFiles, snapshot: fallbackSnap, dropPoint: dropPt, typeSummary: typeSummary)
                }
            }
            return true
        }

        // 2. 旧式 NSFilesPromisePboardType（微信 4.x macOS / QQ / Qt 6 聊天窗拖图最常见！）
        if PasteboardImageExtractor.hasLegacyFilesPromise(pb) {
            let destDir = FileManager.default.temporaryDirectory
                .appendingPathComponent("tracestudio_promise_\(UUID().uuidString)", isDirectory: true)
            try? FileManager.default.createDirectory(at: destDir, withIntermediateDirectories: true)
            let rawNames = sender.namesOfPromisedFilesDropped(atDestination: destDir) ?? []
            let safeNames = rawNames
                .map { URL(fileURLWithPath: $0).lastPathComponent }
                .filter { !$0.isEmpty && $0 != "." && $0 != ".." }
            if !safeNames.isEmpty {
                DispatchQueue.global(qos: .userInitiated).async { [weak self] in
                    let expectedURLs = safeNames.map { destDir.appendingPathComponent($0) }
                    var ready: [[String: Any]] = []
                    var lastTotalSize: Int64 = -1
                    var stablePolls = 0
                    for attempt in 0..<36 {
                        let actualFiles = (try? FileManager.default.contentsOfDirectory(at: destDir, includingPropertiesForKeys: [.fileSizeKey])) ?? expectedURLs
                        let candidates = actualFiles.isEmpty ? expectedURLs : actualFiles
                        let totalSize: Int64 = candidates.reduce(0) { acc, f in
                            let sz = (try? FileManager.default.attributesOfItem(atPath: f.path)[.size] as? NSNumber)?.int64Value ?? 0
                            return acc + sz
                        }
                        if totalSize > 0 && totalSize == lastTotalSize {
                            stablePolls += 1
                        } else {
                            stablePolls = 0
                        }
                        if totalSize > 0 && (stablePolls >= 2 || attempt >= 32) {
                            ready = PasteboardImageExtractor.encodeFileURLs(candidates)
                            if !ready.isEmpty { break }
                        }
                        lastTotalSize = totalSize
                        Thread.sleep(forTimeInterval: 0.08)
                    }
                    try? FileManager.default.removeItem(at: destDir)
                    DispatchQueue.main.async {
                        if !ready.isEmpty {
                            self?.onDropImages?(ready, dropPt)
                        } else {
                            self?.tryFallbackExtract(files: fallbackFiles, snapshot: fallbackSnap, dropPoint: dropPt, typeSummary: typeSummary)
                        }
                    }
                }
                return true
            }
            try? FileManager.default.removeItem(at: destDir)
        }

        // 3. 通用提取：本地文件（含 file:///.file/id= 与无后缀缓存）/ 原始位图 / RTFD / HTML <img> / 网络图
        guard PasteboardImageExtractor.mayContainImage(pb, forDrag: true) else {
            return super.performDragOperation(sender)
        }
        tryFallbackExtract(files: fallbackFiles, snapshot: fallbackSnap, dropPoint: dropPt, typeSummary: typeSummary)
        return true
    }

    private func tryFallbackExtract(files: [URL], snapshot: PasteboardImageExtractor.NonFileSnapshot, dropPoint: CGPoint, typeSummary: String) {
        PasteboardImageExtractor.extractImages(
            fileURLs: files,
            snapshot: snapshot,
            onFetchingRemote: { [weak self] in self?.onFetchingRemote?() },
            completion: { [weak self] items in
                if !items.isEmpty {
                    self?.onDropImages?(items, dropPoint)
                } else if !typeSummary.isEmpty {
                    self?.onDropEmpty?(typeSummary)
                }
            }
        )
    }
}

// MARK: - Cancellable Native VTracer 1.0 Runner
final class VTracerRunner {
    private let binaryURL: URL
    private let vectorFreeURL: URL
    var hasVectorFree: Bool { FileManager.default.isExecutableFile(atPath: vectorFreeURL.path) }
    private let queue = DispatchQueue(label: "com.tracestudio.vtracer", qos: .userInitiated, attributes: .concurrent)
    private let lock = NSLock()
    private var activePreviewProcess: Process?
    private var activePreviewToken: UUID?
    private var runningProcesses: [UUID: Process] = [:]

    init(binaryURL: URL) {
        self.binaryURL = binaryURL
        self.vectorFreeURL = binaryURL.deletingLastPathComponent().appendingPathComponent("vectorfree-cli")
    }

    func terminateAll() {
        lock.lock()
        let procs = Array(runningProcesses.values)
        runningProcesses.removeAll()
        activePreviewProcess = nil
        activePreviewToken = nil
        lock.unlock()
        for p in procs where p.isRunning {
            p.terminate()
        }
    }

    func run(
        imageData: Data,
        options: [String: Any],
        cancelPrevious: Bool,
        completion: @escaping (Result<(svg: String, elapsedMs: Int), Error>) -> Void
    ) {
        let token = UUID()
        if cancelPrevious {
            lock.lock()
            let prev = activePreviewProcess
            activePreviewToken = token
            activePreviewProcess = nil
            lock.unlock()
            if let prev, prev.isRunning {
                prev.terminate()
            }
        }

        queue.async { [weak self] in
            guard let self else { return }
            let useVf = (options["engine"] as? String) == "vectorfree" && self.hasVectorFree
            let execURL = useVf ? self.vectorFreeURL : self.binaryURL
            guard FileManager.default.isExecutableFile(atPath: execURL.path) else {
                completion(.failure(NSError(domain: "TraceStudio", code: 1, userInfo: [
                    NSLocalizedDescriptionKey: "未找到内置描摹引擎可执行文件"
                ])))
                return
            }

            let ext = PasteboardImageExtractor.detectExtByMagic(imageData) ?? "png"
            let tmpRoot = FileManager.default.temporaryDirectory
            let stem = "tracestudio2_\(token.uuidString)"
            let sessionDir = tmpRoot.appendingPathComponent(stem, isDirectory: true)
            try? FileManager.default.createDirectory(at: sessionDir, withIntermediateDirectories: true)
            let inURL = sessionDir.appendingPathComponent("input.\(ext)")
            let outURL = sessionDir.appendingPathComponent("output.svg")
            defer {
                try? FileManager.default.removeItem(at: sessionDir)
            }

            do {
                try imageData.write(to: inURL, options: .atomic)
            } catch {
                completion(.failure(error))
                return
            }

            let args = useVf
                ? Self.buildVectorFreeArgs(input: inURL.path, outDir: sessionDir.path, options: options)
                : Self.buildCLIArgs(input: inURL.path, output: outURL.path, options: options)
            let proc = Process()
            proc.executableURL = execURL
            proc.currentDirectoryURL = sessionDir
            proc.arguments = args
            let errPipe = Pipe()
            proc.standardError = errPipe
            proc.standardOutput = FileHandle.nullDevice

            // 异步排空 stderr，防止子进程输出超过 64KB 管道缓冲区时死锁
            let errLock = NSLock()
            var errBuf = Data()
            errPipe.fileHandleForReading.readabilityHandler = { fh in
                let chunk = fh.availableData
                guard !chunk.isEmpty else { return }
                errLock.lock()
                if errBuf.count < 65_536 {
                    errBuf.append(chunk.prefix(65_536 - errBuf.count))
                }
                errLock.unlock()
            }

            if cancelPrevious {
                self.lock.lock()
                if self.activePreviewToken != token {
                    self.lock.unlock()
                    errPipe.fileHandleForReading.readabilityHandler = nil
                    completion(.failure(NSError(domain: "TraceStudio", code: -999, userInfo: [
                        NSLocalizedDescriptionKey: "cancelled"
                    ])))
                    return
                }
                self.activePreviewProcess = proc
                self.runningProcesses[token] = proc
                self.lock.unlock()
            } else {
                self.lock.lock()
                self.runningProcesses[token] = proc
                self.lock.unlock()
            }

            var timedOut = false
            let timeoutItem = DispatchWorkItem {
                if proc.isRunning {
                    timedOut = true
                    proc.terminate()
                }
            }
            let started = DispatchTime.now().uptimeNanoseconds
            do {
                try proc.run()
            } catch {
                errPipe.fileHandleForReading.readabilityHandler = nil
                self.lock.lock()
                self.runningProcesses.removeValue(forKey: token)
                if self.activePreviewProcess === proc { self.activePreviewProcess = nil }
                self.lock.unlock()
                completion(.failure(error))
                return
            }
            DispatchQueue.global(qos: .utility).asyncAfter(deadline: .now() + 120, execute: timeoutItem)
            proc.waitUntilExit()
            timeoutItem.cancel()
            errPipe.fileHandleForReading.readabilityHandler = nil
            let tailErr = errPipe.fileHandleForReading.readDataToEndOfFile()
            errLock.lock()
            if !tailErr.isEmpty && errBuf.count < 65_536 {
                errBuf.append(tailErr.prefix(65_536 - errBuf.count))
            }
            let finalErrData = errBuf
            errLock.unlock()
            let elapsedMs = Int((DispatchTime.now().uptimeNanoseconds - started) / 1_000_000)

            self.lock.lock()
            self.runningProcesses.removeValue(forKey: token)
            let superseded = cancelPrevious && (self.activePreviewToken != token)
            if self.activePreviewProcess === proc {
                self.activePreviewProcess = nil
            }
            self.lock.unlock()

            if timedOut {
                completion(.failure(NSError(domain: "TraceStudio", code: -1001, userInfo: [
                    NSLocalizedDescriptionKey: "描摹超时（超过 120 秒），请先缩小图像尺寸或调高碎斑过滤"
                ])))
                return
            }
            if cancelPrevious && (superseded || proc.terminationReason == .uncaughtSignal) {
                completion(.failure(NSError(domain: "TraceStudio", code: -999, userInfo: [
                    NSLocalizedDescriptionKey: "cancelled"
                ])))
                return
            }

            guard proc.terminationStatus == 0 else {
                let errStr = String(data: finalErrData, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "vtracer 执行失败"
                completion(.failure(NSError(domain: "TraceStudio", code: Int(proc.terminationStatus), userInfo: [
                    NSLocalizedDescriptionKey: errStr.isEmpty ? "vtracer 退出码 \(proc.terminationStatus)" : errStr
                ])))
                return
            }

            do {
                let targetURL: URL
                if useVf {
                    let items = (try? FileManager.default.contentsOfDirectory(at: sessionDir, includingPropertiesForKeys: nil)) ?? []
                    guard let found = items.first(where: { $0.pathExtension.lowercased() == "svg" }) else {
                        throw NSError(domain: "TraceStudio", code: 3, userInfo: [NSLocalizedDescriptionKey: "VectorFree 未输出 SVG 文件"])
                    }
                    targetURL = found
                } else {
                    targetURL = outURL
                }
                let svg = try String(contentsOf: targetURL, encoding: .utf8)
                completion(.success((svg: svg, elapsedMs: max(1, elapsedMs))))
            } catch {
                completion(.failure(error))
            }
        }
    }

    private static func buildVectorFreeArgs(input: String, outDir: String, options: [String: Any]) -> [String] {
        let q = (options["quality"] as? String)
        let quality = (q == "low" || q == "high") ? q! : "medium"
        var args = [input, "-o", outDir, "-f", "svg", "-t", "blended", "-q", quality]
        if let pal = options["palette"] as? [String], pal.count >= 2 {
            args += ["-p", pal.map { $0.lowercased() }.joined(separator: ",")]
        } else if (options["blackWhite"] as? Bool) == true {
            args += ["-p", "#000000,#ffffff"]
        } else {
            let c = max(2, min(32, lround((options["colors"] as? NSNumber)?.doubleValue ?? 6)))
            args += ["-c", "\(c)"]
        }
        let smoothing = max(0.0, min(4.0, (options["smoothing"] as? NSNumber)?.doubleValue ?? 1.0))
        let corner = max(60, min(175, lround((options["corner"] as? NSNumber)?.doubleValue ?? 110)))
        let minArea = max(0, min(128, lround((options["minArea"] as? NSNumber)?.doubleValue ?? 2)))
        let tol = max(0.1, min(4.0, (options["tolerance"] as? NSNumber)?.doubleValue ?? 0.5))
        args += ["--smoothing", String(format: "%.1f", smoothing)]
        args += ["--corner", "\(corner)"]
        args += ["--min-area", "\(minArea)"]
        args += ["--tolerance", String(format: "%.1f", tol)]
        if (options["cleanLines"] as? Bool) ?? true { args.append("--clean-lines") }
        return args
    }

    private static func buildCLIArgs(input: String, output: String, options: [String: Any]) -> [String] {
        var args = [input, output]

        func finNum(_ key: String) -> Double? {
            guard let n = options[key] as? NSNumber else { return nil }
            let v = n.doubleValue
            return v.isFinite ? v : nil
        }

        if let s = options["clustering"] as? String, ["color-cluster", "bw", "watershed"].contains(s) {
            args += ["--clustering", s]
        }
        if let s = options["hierarchical"] as? String, ["stacked", "cutout"].contains(s) {
            args += ["--hierarchical", s]
        }
        if let s = options["mode"] as? String, ["pixel", "polygon", "spline"].contains(s) {
            args += ["--mode", s]
        }
        if let v = finNum("filterSpeckle") {
            args += ["--filter-speckle", "\(max(0, min(128, lround(v))))"]
        }
        if let v = finNum("colorPrecision") {
            args += ["--color-precision", "\(max(1, min(8, lround(v))))"]
        }
        if let v = finNum("gradientStep") {
            args += ["--gradient-step", "\(max(0, min(255, lround(v))))"]
        }
        if let v = finNum("simplify"), v > 0.01 {
            args += ["--simplify", String(format: "%.2f", v)]
        }
        if let v = finNum("pathPrecision") {
            args += ["--path-precision", "\(max(0, min(6, lround(v))))"]
        }
        if let v = finNum("optimize") {
            args += ["--optimize", "\(max(0, min(2, lround(v))))"]
        }
        if let v = finNum("watershedDetail") {
            args += ["--watershed-detail", "\(max(4, lround(v)))"]
        }
        if let b = options["adaptive"] as? Bool, b {
            args.append("--adaptive")
            if let v = finNum("adaptiveWindow") {
                args += ["--adaptive-window", "\(max(0, lround(v)))"]
            }
            if let v = finNum("adaptiveT") {
                args += ["--adaptive-t", String(format: "%.1f", v)]
            }
        } else if let v = finNum("threshold") {
            args += ["--threshold", "\(max(0, min(255, lround(v))))"]
        }

        var usedPalette = false
        if let pal = options["palette"] as? [String], !pal.isEmpty {
            let safe = pal.filter { $0.range(of: "^#[0-9a-fA-F]{6}$", options: .regularExpression) != nil }
            if !safe.isEmpty {
                args += ["--palette", safe.joined(separator: ",")]
                usedPalette = true
            }
        }
        if !usedPalette, let mc = finNum("maxColors"), mc >= 2 {
            args += ["--max-colors", "\(min(64, max(2, lround(mc))))"]
        }

        return args
    }
}

// MARK: - App Delegate
final class TraceStudioAppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    private var window: NSWindow!
    private var webView: UniversalDropWebView!
    private var runner: VTracerRunner!
    private var isWebReady = false
    private var pendingOpenURLs: [URL] = []

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)

        guard let resURL = Bundle.main.resourceURL else {
            fatalError("Missing bundle resources")
        }
        let webRoot = resURL.appendingPathComponent("web", isDirectory: true)
        let vtracerBin = resURL.appendingPathComponent("bin/vtracer")
        runner = VTracerRunner(binaryURL: vtracerBin)

        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(TraceSchemeHandler(webRoot: webRoot), forURLScheme: "app")
        config.userContentController.add(self, name: "traceStudio")
        let enableDevTools = CommandLine.arguments.contains("--devtools")
        config.preferences.setValue(enableDevTools, forKey: "developerExtrasEnabled")

        let contentRect = NSRect(x: 0, y: 0, width: 1380, height: 860)
        window = NSWindow(
            contentRect: contentRect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        window.title = "描摹工作台 TraceStudio2"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.minSize = NSSize(width: 980, height: 640)
        window.backgroundColor = NSColor(srgbRed: 0.969, green: 0.973, blue: 0.980, alpha: 1.0)
        window.delegate = self
        window.setFrameAutosaveName("TraceStudio2MainWindow")
        if window.frame.width < 980 || window.frame.height < 640 {
            window.setContentSize(contentRect.size)
            window.center()
        } else if !UserDefaults.standard.dictionaryRepresentation().keys.contains("NSWindow Frame TraceStudio2MainWindow") {
            window.center()
        }

        webView = UniversalDropWebView(frame: window.contentView!.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.navigationDelegate = self
        webView.setValue(false, forKey: "drawsBackground")
        webView.onDragStateChange = { [weak self] active, pt in
            var detail: [String: Any] = ["active": active]
            if let pt {
                detail["point"] = ["x": Double(pt.x), "y": Double(pt.y)]
            }
            self?.emitEvent("nativeDragState", detail: detail)
        }
        webView.onFetchingRemote = { [weak self] in
            self?.emitEvent("hostToast", detail: ["title": "正在拉取图片…", "sub": "正在从微信 / 浏览器链接下载原图"])
        }
        webView.onDropImages = { [weak self] files, pt in
            var detail: [String: Any] = ["files": files]
            if let pt {
                detail["dropPoint"] = ["x": Double(pt.x), "y": Double(pt.y)]
            }
            self?.emitEvent("openFilesFromHost", detail: detail)
        }
        webView.onDropEmpty = { [weak self] types in
            self?.emitEvent("hostToast", detail: [
                "title": "未能直接读取该拖入图片",
                "sub": "可右键复制后 ⌘V 粘贴（格式：\(types)）",
                "error": true,
            ])
        }
        window.contentView?.addSubview(webView)

        buildMainMenu()
        positionTrafficLights()

        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        if let url = URL(string: "app://trace/index.html") {
            webView.load(URLRequest(url: url))
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        runner?.terminateAll()
    }

    func application(_ application: NSApplication, open urls: [URL]) {
        if isWebReady {
            sendOpenedFiles(urls)
        } else {
            pendingOpenURLs.append(contentsOf: urls)
        }
    }

    func windowDidResize(_ notification: Notification) {
        positionTrafficLights()
    }

    func windowDidEndLiveResize(_ notification: Notification) {
        positionTrafficLights()
    }

    private func positionTrafficLights() {
        let types: [NSWindow.ButtonType] = [.closeButton, .miniaturizeButton, .zoomButton]
        let buttons = types.compactMap { window?.standardWindowButton($0) }
        guard let first = buttons.first, let superview = first.superview else { return }
        let titleHeight: CGFloat = 46
        let btnH = first.frame.height
        let targetY = superview.bounds.height - (titleHeight + btnH) / 2.0
        for (idx, btn) in buttons.enumerated() {
            var f = btn.frame
            f.origin.x = 14 + CGFloat(idx) * 20
            if superview.isFlipped {
                f.origin.y = (titleHeight - btnH) / 2.0
            } else {
                f.origin.y = targetY
            }
            btn.setFrameOrigin(f.origin)
        }
    }

    // MARK: - WKNavigationDelegate
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        self.webView.ensureDragTypesRegistered()
        positionTrafficLights()
    }

    private func flushPendingOpenURLs() {
        guard isWebReady, !pendingOpenURLs.isEmpty else { return }
        let urls = pendingOpenURLs
        pendingOpenURLs.removeAll()
        sendOpenedFiles(urls)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        // 防止拖入外部图片/链接时 WKWebView 意外跳转离开工作台
        if let scheme = navigationAction.request.url?.scheme?.lowercased(), scheme == "app" || scheme == "about" {
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
        }
    }

    // MARK: - Native Menu Bar
    private func buildMainMenu() {
        let mainMenu = NSMenu()

        let appItem = NSMenuItem()
        mainMenu.addItem(appItem)
        let appMenu = NSMenu(title: "描摹工作台")
        appMenu.addItem(withTitle: "关于 描摹工作台 TraceStudio2", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "切换深浅主题", action: #selector(menuToggleTheme), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "隐藏 描摹工作台", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthers = appMenu.addItem(withTitle: "隐藏其他", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "退出 描摹工作台", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu

        let fileItem = NSMenuItem()
        mainMenu.addItem(fileItem)
        let fileMenu = NSMenu(title: "文件")
        fileMenu.addItem(withTitle: "打开图片…", action: #selector(menuOpen), keyEquivalent: "o")
        fileMenu.addItem(.separator())
        let copySvg = fileMenu.addItem(withTitle: "复制 SVG / 拼图", action: #selector(menuCopySvg), keyEquivalent: "c")
        copySvg.keyEquivalentModifierMask = [.command, .shift]
        let expItem = fileMenu.addItem(withTitle: "导出文件…", action: #selector(menuExport), keyEquivalent: "s")
        expItem.keyEquivalentModifierMask = [.command]
        let expAlt = fileMenu.addItem(withTitle: "另存导出…", action: #selector(menuExport), keyEquivalent: "e")
        expAlt.keyEquivalentModifierMask = [.command, .shift]
        fileMenu.addItem(.separator())
        fileMenu.addItem(withTitle: "关闭窗口", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        fileItem.submenu = fileMenu

        let editItem = NSMenuItem()
        mainMenu.addItem(editItem)
        let editMenu = NSMenu(title: "编辑")
        editMenu.addItem(withTitle: "上一步（撤销）", action: #selector(menuUndo), keyEquivalent: "z")
        let redoItem = editMenu.addItem(withTitle: "下一步（重做）", action: #selector(menuRedo), keyEquivalent: "z")
        redoItem.keyEquivalentModifierMask = [.command, .shift]
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "剪切", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "拷贝", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "粘贴图片 / 文本", action: #selector(menuPaste), keyEquivalent: "v")
        editMenu.addItem(withTitle: "全选", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = editMenu

        let viewItem = NSMenuItem()
        mainMenu.addItem(viewItem)
        let viewMenu = NSMenu(title: "视图")
        viewMenu.addItem(withTitle: "描摹工作台", action: #selector(menuSwitchTrace), keyEquivalent: "1")
        viewMenu.addItem(withTitle: "自由拼图工作台", action: #selector(menuSwitchCollage), keyEquivalent: "2")
        viewMenu.addItem(withTitle: "防伪制作工作台", action: #selector(menuSwitchSecurity), keyEquivalent: "3")
        viewMenu.addItem(.separator())
        let vSplit = viewMenu.addItem(withTitle: "1 卷帘对比", action: #selector(menuSetView(_:)), keyEquivalent: "")
        vSplit.representedObject = "split"
        let vSide = viewMenu.addItem(withTitle: "2 并排对照（默认）", action: #selector(menuSetView(_:)), keyEquivalent: "")
        vSide.representedObject = "side"
        let vVec = viewMenu.addItem(withTitle: "3 纯矢量", action: #selector(menuSetView(_:)), keyEquivalent: "")
        vVec.representedObject = "vector"
        let vOrig = viewMenu.addItem(withTitle: "4 原图", action: #selector(menuSetView(_:)), keyEquivalent: "")
        vOrig.representedObject = "original"
        let vWire = viewMenu.addItem(withTitle: "5 线框", action: #selector(menuSetView(_:)), keyEquivalent: "")
        vWire.representedObject = "wireframe"
        let vNodes = viewMenu.addItem(withTitle: "6 节点", action: #selector(menuSetView(_:)), keyEquivalent: "")
        vNodes.representedObject = "nodes"
        viewMenu.addItem(.separator())
        viewMenu.addItem(withTitle: "重新描摹 (F5)", action: #selector(menuRunTrace), keyEquivalent: "")
        viewMenu.addItem(withTitle: "开关移除背景 (W)", action: #selector(menuToggleBg), keyEquivalent: "")
        viewMenu.addItem(.separator())
        viewMenu.addItem(withTitle: "适应画布", action: #selector(menuZoomFit), keyEquivalent: "0")
        viewMenu.addItem(withTitle: "放大", action: #selector(menuZoomIn), keyEquivalent: "=")
        viewMenu.addItem(withTitle: "缩小", action: #selector(menuZoomOut), keyEquivalent: "-")
        viewMenu.addItem(.separator())
        let fsItem = viewMenu.addItem(withTitle: "进入全屏", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        fsItem.keyEquivalentModifierMask = [.command, .control]
        viewItem.submenu = viewMenu

        let winItem = NSMenuItem()
        mainMenu.addItem(winItem)
        let winMenu = NSMenu(title: "窗口")
        winMenu.addItem(withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        winMenu.addItem(withTitle: "缩放", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        winItem.submenu = winMenu

        NSApp.mainMenu = mainMenu
    }

    @objc private func menuOpen() { emitEvent("open") }
    @objc private func menuCopySvg() { emitEvent("copySvg") }
    @objc private func menuExport() { emitEvent("export") }
    @objc private func menuUndo() {
        webView?.evaluateJavaScript("Boolean(document.activeElement && document.activeElement.closest('input, textarea'))") { [weak self] val, _ in
            guard let self else { return }
            if (val as? Bool) == true {
                NSApp.sendAction(Selector(("undo:")), to: self.webView, from: nil)
            } else {
                self.emitEvent("undo")
            }
        }
    }
    @objc private func menuRedo() {
        webView?.evaluateJavaScript("Boolean(document.activeElement && document.activeElement.closest('input, textarea'))") { [weak self] val, _ in
            guard let self else { return }
            if (val as? Bool) == true {
                NSApp.sendAction(Selector(("redo:")), to: self.webView, from: nil)
            } else {
                self.emitEvent("redo")
            }
        }
    }
    @objc private func menuSetView(_ sender: NSMenuItem) {
        if let v = sender.representedObject as? String {
            emitEvent("setView", detail: ["view": v])
        }
    }
    @objc private func menuRunTrace() { emitEvent("runTrace") }
    @objc private func menuToggleBg() { emitEvent("toggleBg") }
    @objc private func menuSwitchTrace() { emitEvent("switchWorkspace", detail: ["workspace": "trace"]) }
    @objc private func menuSwitchCollage() { emitEvent("switchWorkspace", detail: ["workspace": "collage"]) }
    @objc private func menuSwitchSecurity() { emitEvent("switchWorkspace", detail: ["workspace": "security"]) }
    @objc private func menuZoomFit() { emitEvent("zoomFit") }
    @objc private func menuZoomIn() { emitEvent("zoomIn") }
    @objc private func menuZoomOut() { emitEvent("zoomOut") }
    @objc private func menuToggleTheme() { emitEvent("toggleTheme") }

    @objc private func menuPaste() {
        let pb = NSPasteboard.general
        // 先检查是否正在输入框里粘贴纯文本
        webView?.evaluateJavaScript("Boolean(document.activeElement && document.activeElement.closest('input, textarea'))") { [weak self] val, _ in
            guard let self else { return }
            let inTextInput = (val as? Bool) ?? false
            let hasImage = PasteboardImageExtractor.mayContainImage(pb, forDrag: false)

            if inTextInput && !hasImage {
                NSApp.sendAction(#selector(NSText.paste(_:)), to: self.webView, from: nil)
                return
            }
            if hasImage {
                PasteboardImageExtractor.extractImages(
                    from: pb,
                    onFetchingRemote: { [weak self] in
                        self?.emitEvent("hostToast", detail: ["title": "正在拉取图片…", "sub": "正在从剪贴板链接下载原图"])
                    },
                    completion: { [weak self] files in
                        guard let self else { return }
                        if !files.isEmpty {
                            self.emitEvent("openFilesFromHost", detail: ["files": files])
                        } else if inTextInput {
                            NSApp.sendAction(#selector(NSText.paste(_:)), to: self.webView, from: nil)
                        } else {
                            self.emitEvent("hostToast", detail: ["title": "剪贴板图片读取失败", "sub": "请尝试直接拖入图片或保存后导入", "error": true])
                        }
                    }
                )
            } else {
                NSApp.sendAction(#selector(NSText.paste(_:)), to: self.webView, from: nil)
            }
        }
    }

    // MARK: - JS Bridge
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any],
              let action = body["action"] as? String
        else { return }
        let id = (body["id"] as? NSNumber)?.intValue ?? 0
        let data = body["data"] as? [String: Any] ?? [:]

        switch action {
        case "hostReady":
            isWebReady = true
            flushPendingOpenURLs()
            resolveJS(id: id, ok: true, payload: ["ok": true])
        case "fetchRemoteImage":
            guard let raw = data["url"] as? String, let u = URL(string: raw) else {
                resolveJS(id: id, ok: true, payload: NSNull())
                return
            }
            PasteboardImageExtractor.fetchRemoteImages([u]) { [weak self] items in
                DispatchQueue.main.async {
                    if let first = items.first {
                        self?.resolveJS(id: id, ok: true, payload: first)
                    } else {
                        self?.resolveJS(id: id, ok: true, payload: NSNull())
                    }
                }
            }
        case "startWindowDrag":
            if let evt = NSApp.currentEvent {
                window.performDrag(with: evt)
            }
        case "toggleWindowZoom":
            window.zoom(nil)
        case "getInfo":
            #if arch(arm64)
            let arch = "arm64"
            #else
            let arch = "x86_64"
            #endif
            resolveJS(id: id, ok: true, payload: [
                "platform": "macos",
                "engine": self.runner.hasVectorFree ? "VectorFree 0.5.0" : "亚像素 / VTracer 1.0",
                "hasVectorFree": self.runner.hasVectorFree,
                "arch": arch,
                "version": Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.1.0",
            ])
        case "syncTheme":
            let theme = (data["theme"] as? String) == "dark" ? "dark" : "light"
            if theme == "dark" {
                window.appearance = NSAppearance(named: .darkAqua)
                window.backgroundColor = NSColor(srgbRed: 0.078, green: 0.082, blue: 0.094, alpha: 1.0)
            } else {
                window.appearance = NSAppearance(named: .aqua)
                window.backgroundColor = NSColor(srgbRed: 0.969, green: 0.973, blue: 0.980, alpha: 1.0)
            }
            resolveJS(id: id, ok: true, payload: ["ok": true])
        case "readClipboardImages":
            PasteboardImageExtractor.extractImages(from: .general) { [weak self] files in
                self?.resolveJS(id: id, ok: true, payload: ["files": files])
            }
        case "trace":
            guard let b64 = data["pngBase64"] as? String,
                  let imgData = Data(base64Encoded: b64)
            else {
                resolveJS(id: id, ok: false, payload: "无效的图片数据")
                return
            }
            let opts = data["options"] as? [String: Any] ?? [:]
            let cancelPrev = (data["cancelPrevious"] as? Bool) ?? true
            runner.run(imageData: imgData, options: opts, cancelPrevious: cancelPrev) { [weak self] result in
                DispatchQueue.main.async {
                    switch result {
                    case .success(let out):
                        self?.resolveJS(id: id, ok: true, payload: [
                            "svg": out.svg,
                            "elapsedMs": out.elapsedMs,
                        ])
                    case .failure(let err):
                        self?.resolveJS(id: id, ok: false, payload: err.localizedDescription)
                    }
                }
            }
        case "copySvg":
            let svg = data["svg"] as? String ?? ""
            let pb = NSPasteboard.general
            pb.clearContents()
            pb.setString(svg, forType: .string)
            if let utf8 = svg.data(using: .utf8) {
                pb.setData(utf8, forType: NSPasteboard.PasteboardType("public.svg-image"))
            }
            resolveJS(id: id, ok: true, payload: ["ok": true])
        case "copyImage":
            guard let b64 = data["base64"] as? String,
                  let raw = Data(base64Encoded: b64)
            else {
                resolveJS(id: id, ok: false, payload: "无效的图片数据")
                return
            }
            let pb = NSPasteboard.general
            pb.clearContents()
            pb.setData(raw, forType: .png)
            resolveJS(id: id, ok: true, payload: ["ok": true])
        case "openFiles":
            let allowSvg = (data["allowSvg"] as? Bool) ?? false
            let panel = NSOpenPanel()
            panel.canChooseFiles = true
            panel.canChooseDirectories = false
            panel.allowsMultipleSelection = true
            var types: [UTType] = [.png, .jpeg, .webP, .gif, .bmp, .tiff, .ico, .heic]
            if allowSvg { types.append(.svg) }
            panel.allowedContentTypes = types
            panel.beginSheetModal(for: window) { [weak self] resp in
                guard resp == .OK else {
                    self?.resolveJS(id: id, ok: true, payload: ["files": []])
                    return
                }
                let encoded = PasteboardImageExtractor.encodeFileURLs(panel.urls)
                self?.resolveJS(id: id, ok: true, payload: ["files": encoded])
            }
        case "saveFile":
            let defaultName = data["defaultName"] as? String ?? "trace.svg"
            let content = data["content"] as? String ?? ""
            let ext = (data["ext"] as? String ?? "svg").lowercased()
            let isBase64 = (data["isBase64"] as? Bool) ?? false

            let panel = NSSavePanel()
            panel.nameFieldStringValue = defaultName
            if ext == "png" {
                panel.allowedContentTypes = [.png]
            } else if ext == "jpg" || ext == "jpeg" {
                panel.allowedContentTypes = [.jpeg]
            } else {
                panel.allowedContentTypes = [.svg]
            }
            panel.beginSheetModal(for: window) { [weak self] resp in
                guard resp == .OK, let dest = panel.url else {
                    self?.resolveJS(id: id, ok: true, payload: ["saved": false])
                    return
                }
                do {
                    if isBase64 {
                        guard let raw = Data(base64Encoded: content) else {
                            throw NSError(domain: "TraceStudio", code: 2, userInfo: [NSLocalizedDescriptionKey: "图片编码数据无效"])
                        }
                        try raw.write(to: dest, options: .atomic)
                    } else {
                        try content.write(to: dest, atomically: true, encoding: .utf8)
                    }
                    self?.resolveJS(id: id, ok: true, payload: ["saved": true, "path": dest.path])
                } catch {
                    self?.resolveJS(id: id, ok: false, payload: error.localizedDescription)
                }
            }
        case "saveMultiFile":
            let baseName = data["baseName"] as? String ?? "collage"
            let defaultExt = (data["defaultExt"] as? String ?? "jpg").lowercased()
            let rawChoices = data["choices"] as? [[String: Any]] ?? []
            var choices: [(ext: String, label: String, isBase64: Bool, content: String)] = []
            for item in rawChoices {
                guard let ce = (item["ext"] as? String)?.lowercased(), !ce.isEmpty else { continue }
                let cl = (item["label"] as? String) ?? ce.uppercased()
                let cb = (item["isBase64"] as? Bool) ?? false
                let cc = (item["content"] as? String) ?? ""
                choices.append((ce, cl, cb, cc))
            }
            guard !choices.isEmpty else {
                resolveJS(id: id, ok: false, payload: "没有可导出的格式")
                return
            }
            let defIdx = choices.firstIndex(where: { $0.ext == defaultExt }) ?? 0
            let panel = NSSavePanel()
            panel.title = "导出拼图"
            let accessory = SaveFormatAccessory(panel: panel, exts: choices.map(\.ext), labels: choices.map(\.label), selectedIndex: defIdx)
            panel.nameFieldStringValue = "\(baseName).\(choices[defIdx].ext)"
            panel.allowedContentTypes = [SaveFormatAccessory.utType(for: choices[defIdx].ext)]
            panel.accessoryView = accessory.container
            panel.beginSheetModal(for: window) { [weak self] resp in
                let idx = max(0, min(choices.count - 1, accessory.selectedIndex))
                guard resp == .OK, var dest = panel.url else {
                    self?.resolveJS(id: id, ok: true, payload: ["saved": false])
                    return
                }
                let chosen = choices[idx]
                let curExt = dest.pathExtension.lowercased()
                let normCur = curExt == "jpeg" ? "jpg" : curExt
                if normCur != chosen.ext {
                    dest = dest.deletingPathExtension().appendingPathExtension(chosen.ext)
                }
                do {
                    if chosen.isBase64 {
                        guard let raw = Data(base64Encoded: chosen.content) else {
                            throw NSError(domain: "TraceStudio", code: 2, userInfo: [NSLocalizedDescriptionKey: "图片编码数据无效"])
                        }
                        try raw.write(to: dest, options: .atomic)
                    } else {
                        try chosen.content.write(to: dest, atomically: true, encoding: .utf8)
                    }
                    self?.resolveJS(id: id, ok: true, payload: ["saved": true, "path": dest.path, "ext": chosen.ext])
                } catch {
                    self?.resolveJS(id: id, ok: false, payload: error.localizedDescription)
                }
            }
        case "saveVectorPdf":
            let defaultName = data["defaultName"] as? String ?? "trace.pdf"
            let widthPt = CGFloat((data["widthPt"] as? NSNumber)?.doubleValue ?? 240)
            let heightPt = CGFloat((data["heightPt"] as? NSNumber)?.doubleValue ?? 240)
            let vbW = CGFloat((data["viewBoxW"] as? NSNumber)?.doubleValue ?? Double(widthPt))
            let vbH = CGFloat((data["viewBoxH"] as? NSNumber)?.doubleValue ?? Double(heightPt))
            let paths = data["paths"] as? [[String: Any]] ?? []

            let panel = NSSavePanel()
            panel.nameFieldStringValue = defaultName
            panel.allowedContentTypes = [.pdf]
            panel.beginSheetModal(for: window) { [weak self] resp in
                guard resp == .OK, let dest = panel.url else {
                    self?.resolveJS(id: id, ok: true, payload: ["saved": false])
                    return
                }
                do {
                    try Self.writeVectorPDF(to: dest, widthPt: widthPt, heightPt: heightPt, vbW: vbW, vbH: vbH, paths: paths)
                    self?.resolveJS(id: id, ok: true, payload: ["saved": true, "path": dest.path])
                } catch {
                    self?.resolveJS(id: id, ok: false, payload: error.localizedDescription)
                }
            }
        case "saveBatch":
            let items = data["items"] as? [[String: Any]] ?? []
            let panel = NSOpenPanel()
            panel.canChooseFiles = false
            panel.canChooseDirectories = true
            panel.canCreateDirectories = true
            panel.prompt = "导出到此文件夹"
            panel.beginSheetModal(for: window) { [weak self] resp in
                guard resp == .OK, let dir = panel.url else {
                    self?.resolveJS(id: id, ok: true, payload: ["saved": false, "count": 0])
                    return
                }
                var written = 0
                do {
                    for it in items {
                        guard let name = it["filename"] as? String,
                              let content = it["content"] as? String else { continue }
                        let safeName = URL(fileURLWithPath: name).lastPathComponent
                        let outURL = dir.appendingPathComponent(safeName)
                        try content.write(to: outURL, atomically: true, encoding: .utf8)
                        written += 1
                    }
                    self?.resolveJS(id: id, ok: true, payload: ["saved": true, "count": written, "dir": dir.path])
                } catch {
                    self?.resolveJS(id: id, ok: false, payload: error.localizedDescription)
                }
            }
        default:
            resolveJS(id: id, ok: false, payload: "未知指令: \(action)")
        }
    }

    /// 使用 CoreGraphics CGPDFContext 直接输出 100% 真矢量 PDF（三次贝塞尔、复合孔洞、1:1 物理尺寸、原子写入）
    private static func writeVectorPDF(to url: URL, widthPt: CGFloat, heightPt: CGFloat, vbW: CGFloat, vbH: CGFloat, paths: [[String: Any]]) throws {
        let safeW = widthPt.isFinite ? max(1, widthPt) : 240
        let safeH = heightPt.isFinite ? max(1, heightPt) : 240
        let safeVbW = (vbW.isFinite && vbW > 1e-6) ? vbW : safeW
        let safeVbH = (vbH.isFinite && vbH > 1e-6) ? vbH : safeH
        let appVer = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.1.0"

        let tmpURL = url.deletingLastPathComponent().appendingPathComponent(".tracestudio_pdf_\(UUID().uuidString).tmp")
        defer { try? FileManager.default.removeItem(at: tmpURL) }

        var mediaBox = CGRect(x: 0, y: 0, width: safeW, height: safeH)
        let info: [CFString: Any] = [
            kCGPDFContextCreator: "TraceStudio2 \(appVer)",
            kCGPDFContextTitle: url.deletingPathExtension().lastPathComponent,
        ]
        guard let consumer = CGDataConsumer(url: tmpURL as CFURL),
              let ctx = CGContext(consumer: consumer, mediaBox: &mediaBox, info as CFDictionary)
        else {
            throw NSError(domain: "TraceStudio", code: 10, userInfo: [NSLocalizedDescriptionKey: "无法创建 PDF 文件"])
        }
        let srgb = CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB()
        func finiteCoord(_ dict: [String: Any], _ key: String) -> CGFloat? {
            guard let n = dict[key] as? NSNumber else { return nil }
            let d = n.doubleValue
            return d.isFinite ? CGFloat(d) : nil
        }

        ctx.beginPDFPage(nil)
        ctx.saveGState()
        ctx.translateBy(x: 0, y: safeH)
        ctx.scaleBy(x: safeW / safeVbW, y: -safeH / safeVbH)

        for item in paths {
            guard let segs = item["segs"] as? [[String: Any]], !segs.isEmpty else { continue }
            let fillRaw = (item["fill"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            let strokeRaw = (item["stroke"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            let hasFill = !fillRaw.isEmpty && fillRaw.lowercased() != "none"
            let hasStroke = !strokeRaw.isEmpty && strokeRaw.lowercased() != "none"
            guard hasFill || hasStroke else { continue }

            let cgPath = CGMutablePath()
            var hasCurrent = false
            var hasDraw = false
            for s in segs {
                guard let t = s["t"] as? String else { continue }
                switch t {
                case "M":
                    if let x = finiteCoord(s, "x"), let y = finiteCoord(s, "y") {
                        cgPath.move(to: CGPoint(x: x, y: y))
                        hasCurrent = true
                    }
                case "L":
                    if hasCurrent, let x = finiteCoord(s, "x"), let y = finiteCoord(s, "y") {
                        cgPath.addLine(to: CGPoint(x: x, y: y))
                        hasDraw = true
                    }
                case "C":
                    if hasCurrent,
                       let x1 = finiteCoord(s, "x1"), let y1 = finiteCoord(s, "y1"),
                       let x2 = finiteCoord(s, "x2"), let y2 = finiteCoord(s, "y2"),
                       let x = finiteCoord(s, "x"), let y = finiteCoord(s, "y") {
                        cgPath.addCurve(to: CGPoint(x: x, y: y), control1: CGPoint(x: x1, y: y1), control2: CGPoint(x: x2, y: y2))
                        hasDraw = true
                    }
                case "Z":
                    if hasCurrent {
                        cgPath.closeSubpath()
                        hasCurrent = false
                    }
                default:
                    break
                }
            }
            guard hasDraw && !cgPath.isEmpty else { continue }

            if hasFill {
                let (r, g, b) = parseHexRGB(fillRaw)
                if let col = CGColor(colorSpace: srgb, components: [r, g, b, 1.0]) {
                    ctx.setFillColor(col)
                    ctx.addPath(cgPath)
                    let evenOdd = ((item["fillRule"] as? String)?.lowercased() == "evenodd")
                    ctx.fillPath(using: evenOdd ? .evenOdd : .winding)
                }
            }
            if hasStroke {
                let (r, g, b) = parseHexRGB(strokeRaw)
                let sw = finiteCoord(item, "strokeWidth") ?? 0.15
                if sw > 0, let col = CGColor(colorSpace: srgb, components: [r, g, b, 1.0]) {
                    ctx.setStrokeColor(col)
                    ctx.setLineWidth(sw)
                    let capStr = (item["lineCap"] as? String)?.lowercased() ?? "round"
                    ctx.setLineCap(capStr == "butt" ? .butt : (capStr == "square" ? .square : .round))
                    let joinStr = (item["lineJoin"] as? String)?.lowercased() ?? "round"
                    ctx.setLineJoin(joinStr == "miter" ? .miter : (joinStr == "bevel" ? .bevel : .round))
                    ctx.addPath(cgPath)
                    ctx.strokePath()
                }
            }
        }
        ctx.restoreGState()
        ctx.endPDFPage()
        ctx.closePDF()

        if FileManager.default.fileExists(atPath: url.path) {
            _ = try FileManager.default.replaceItemAt(url, withItemAt: tmpURL)
        } else {
            try FileManager.default.moveItem(at: tmpURL, to: url)
        }
    }

    private static func parseHexRGB(_ hex: String) -> (CGFloat, CGFloat, CGFloat) {
        let raw = hex.trimmingCharacters(in: .whitespacesAndNewlines).trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        let clean = raw.count == 3 ? raw.map { "\($0)\($0)" }.joined() : raw
        guard clean.count == 6, let v = UInt32(clean, radix: 16) else { return (0, 0, 0) }
        return (CGFloat((v >> 16) & 0xFF) / 255.0, CGFloat((v >> 8) & 0xFF) / 255.0, CGFloat(v & 0xFF) / 255.0)
    }

    private func sendOpenedFiles(_ urls: [URL]) {
        let encoded = PasteboardImageExtractor.encodeFileURLs(urls)
        guard !encoded.isEmpty else { return }
        emitEvent("openFilesFromHost", detail: ["files": encoded])
    }

    private func resolveJS(id: Int, ok: Bool, payload: Any) {
        guard id > 0 else { return }
        let jsonStr = Self.toJSONLiteral(payload)
        let js = "window.__traceBridgeResolve(\(id), \(ok ? "true" : "false"), \(jsonStr));"
        webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    private func emitEvent(_ name: String, detail: [String: Any] = [:]) {
        let nameLit = Self.toJSONLiteral(name)
        let detailLit = Self.toJSONLiteral(detail)
        let js = "window.__traceBridgeEvent && window.__traceBridgeEvent(\(nameLit), \(detailLit));"
        webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    private static func toJSONLiteral(_ value: Any) -> String {
        if let str = value as? String {
            if let data = try? JSONSerialization.data(withJSONObject: [str]),
               let arr = String(data: data, encoding: .utf8),
               arr.count >= 2 {
                return String(arr.dropFirst().dropLast())
            }
            return "\"\""
        }
        if JSONSerialization.isValidJSONObject(value),
           let data = try? JSONSerialization.data(withJSONObject: value),
           let s = String(data: data, encoding: .utf8) {
            return s
        }
        return "null"
    }
}

final class SaveFormatAccessory: NSObject {
    weak var panel: NSSavePanel?
    let exts: [String]
    let popup: NSPopUpButton
    let container: NSView
    var selectedIndex: Int { popup.indexOfSelectedItem }

    static func utType(for ext: String) -> UTType {
        switch ext.lowercased() {
        case "jpg", "jpeg": return .jpeg
        case "png": return .png
        case "webp": return .webP
        case "svg": return .svg
        default: return UTType(filenameExtension: ext) ?? .data
        }
    }

    init(panel: NSSavePanel, exts: [String], labels: [String], selectedIndex: Int) {
        self.panel = panel
        self.exts = exts
        self.popup = NSPopUpButton(frame: .zero, pullsDown: false)
        self.popup.addItems(withTitles: labels)
        self.popup.selectItem(at: max(0, min(labels.count - 1, selectedIndex)))
        let lbl = NSTextField(labelWithString: "导出格式：")
        lbl.font = .systemFont(ofSize: 13)
        let stack = NSStackView(views: [lbl, popup])
        stack.orientation = .horizontal
        stack.alignment = .centerY
        stack.spacing = 8
        stack.edgeInsets = NSEdgeInsets(top: 10, left: 16, bottom: 10, right: 16)
        stack.frame = NSRect(x: 0, y: 0, width: 340, height: 44)
        self.container = stack
        super.init()
        self.popup.target = self
        self.popup.action = #selector(onChange)
    }

    @objc private func onChange() {
        guard let panel else { return }
        let idx = max(0, min(exts.count - 1, popup.indexOfSelectedItem))
        let ext = exts[idx]
        panel.allowedContentTypes = [Self.utType(for: ext)]
        let cur = panel.nameFieldStringValue
        let stem = (cur as NSString).deletingPathExtension
        if !stem.isEmpty {
            panel.nameFieldStringValue = "\(stem).\(ext)"
        }
    }
}

// MARK: - Entry Point
let app = NSApplication.shared
let delegate = TraceStudioAppDelegate()
app.delegate = delegate
app.run()
