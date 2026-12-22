import { PDFParse } from "pdf-parse";

export async function extractPdfText(buffer) {
  const parser = new PDFParse({
    data: buffer,
  });

  try {
    const result = await parser.getText();

    return {
      totalPages: result.pages.length,

      pages: result.pages.map((page) => ({
        pageNumber: page.num,
        text: page.text || "",
      })),
    };
  } finally {
    await parser.destroy();
  }
}
