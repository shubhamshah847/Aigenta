
import { processPdf } from
  "../services/rag/pdf/pdfProcessor.js";

export async function uploadDocument(req, res) {
  try {
    const { threadId } = req.body;

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a PDF",
      });
    }

    if (!threadId) {
      return res.status(400).json({
        success: false,
        message: "Thread ID is required",
      });
    }

    const result = await processPdf({
      buffer: req.file.buffer,
      documentName: req.file.originalname,
      userId: req.user._id,
      threadId,
    });

    return res.status(201).json({
      success: true,
      message: "PDF processed successfully",
      data: result,
    });

  } catch (error) {
    console.error("PDF processing error:", error);

    return res.status(500).json({
      success: false,
      message: "PDF processing failed",
    });
  }
}
