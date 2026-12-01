import CoreGraphics
import Foundation
import ImageIO
import PDFKit

func fail(_ message: String) -> Never {
    fputs("\(message)\n", stderr)
    exit(EXIT_FAILURE)
}

let args = CommandLine.arguments
guard args.count == 5,
      let pageNumber = Int(args[2]),
      let width = Int(args[4]), width > 0 else {
    fail("用法：swift tools/render_pdf.swift <pdf> <page从1开始> <out.png> <宽度px>")
}

let input = URL(fileURLWithPath: args[1])
guard let document = PDFDocument(url: input) else {
    fail("无法打开 PDF：\(args[1])")
}
guard pageNumber >= 1, pageNumber <= document.pageCount,
      let page = document.page(at: pageNumber - 1), let pageRef = page.pageRef else {
    fail("页码 \(pageNumber) 超出范围（共 \(document.pageCount) 页）：\(args[1])")
}

let box: CGPDFBox = .mediaBox
let bounds = pageRef.getBoxRect(box)
let swapsDimensions = pageRef.rotationAngle % 180 != 0
let pageWidth = swapsDimensions ? bounds.height : bounds.width
let pageHeight = swapsDimensions ? bounds.width : bounds.height
let scaledHeight = (CGFloat(width) * pageHeight / pageWidth).rounded()
guard pageWidth > 0, pageHeight > 0, scaledHeight.isFinite,
      let pixelHeight = Int(exactly: scaledHeight) else {
    fail("PDF 页面尺寸无效：\(args[1]) 第 \(pageNumber) 页")
}

let height = max(1, pixelHeight)
let canvas = CGRect(x: 0, y: 0, width: width, height: height)
guard let context = CGContext(
    data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
    space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
) else {
    fail("无法创建 \(width) × \(height) 的画布")
}

context.setFillColor(red: 1, green: 1, blue: 1, alpha: 1)
context.fill(canvas)
let scale = min(canvas.width / pageWidth, canvas.height / pageHeight)
context.translateBy(x: (canvas.width - pageWidth * scale) / 2, y: (canvas.height - pageHeight * scale) / 2)
context.scaleBy(x: scale, y: scale)
let pageRect = CGRect(x: 0, y: 0, width: pageWidth, height: pageHeight)
context.concatenate(pageRef.getDrawingTransform(box, rect: pageRect, rotate: 0, preserveAspectRatio: true))
context.drawPDFPage(pageRef)

let output = URL(fileURLWithPath: args[3])
guard let image = context.makeImage(),
      let destination = CGImageDestinationCreateWithURL(output as CFURL, "public.png" as CFString, 1, nil) else {
    fail("无法创建 PNG：\(args[3])")
}
CGImageDestinationAddImage(destination, image, nil)
guard CGImageDestinationFinalize(destination) else {
    fail("无法写入 PNG：\(args[3])")
}
