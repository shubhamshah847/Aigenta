
import Document from "../../../models/Document.js";
import DocumentPage from "../../../models/DocumentPage.js";

import { extractPdfText } from "./pdfParser.js";
import { analyzePdfPages } from "./pageAnalyzer.js";

export async function processPdf({ buffer, documentName, userId,threadId}) {
  let document;

  try {
    document = await Document.create({
      userId,
      threadId,
      documentName,
      processingStatus: "processing",
    });

    // Step 1: Extract text page by page.
    const extracted = await extractPdfText(buffer);

    // Step 2: Analyze each page.
    const analysis = await analyzePdfPages(buffer);

    // Step 3: Combine extraction and analysis.
    const pages = analysis.map((page) => {
      const extractedPage = extracted.pages.find(
        (item) => item.pageNumber === page.pageNumber
      );

      return {
        documentId: document._id,
        userId,
        threadId,

        pageNumber: page.pageNumber,

        extractedText: extractedPage?.text || "",

        contentType: page.contentType,

        analysis: page.analysis,

        imageRefs: [],

        extractionStatus: "completed",
      };
    });

    // Step 4: Save page records.
    await DocumentPage.insertMany(pages);

    // Step 5: Calculate document statistics.
    const contentSummary = {
      totalTextPages: pages.filter(
        (p) => p.analysis.hasText
      ).length,

      imagePages: pages.filter(
        (p) => p.analysis.hasImages
      ).length,

      tablePages: pages.filter(
        (p) => p.analysis.hasPotentialTable
      ).length,

      scannedPages: pages.filter(
        (p) => p.analysis.isScannedCandidate
      ).length,
    };

    // Step 6: Update document status.
    await Document.findByIdAndUpdate(document._id, {
      totalPages: extracted.totalPages,
      contentSummary,
      processingStatus: "completed",
    });

    return {
      documentId: document._id,
      documentName,
      totalPages: extracted.totalPages,
      contentSummary,
      pages,
    };

  } catch (error) {
    if (document) {
      await Document.findByIdAndUpdate(document._id, {
        processingStatus: "failed",
        processingError: error.message,
      }).catch(() => {});
    }

    throw error;
  }
}
