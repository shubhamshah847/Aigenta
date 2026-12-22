import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";

export const detectPdfImages = async (buffer) => {
    const pdf = await getDocument({
        data: new Uint8Array(buffer)
    }).promise;

    const pagesWithImages = [];

    try {
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
            const page = await pdf.getPage(pageNumber);

            const operatorList = await page.getOperatorList();

            const imageOperations = [
                OPS.paintImageXObject,
                OPS.paintInlineImageXObject,
                OPS.paintImageMaskXObject,
                OPS.paintJpegXObject,
                OPS.paintImageXObjectRepeat
            ].filter((operation) => operation !== undefined);

            const hasImages = operatorList.fnArray.some((operation) =>
                imageOperations.includes(operation)
            );

            if (hasImages) {
                pagesWithImages.push(pageNumber);
            }

            page.cleanup();
        }

        return pagesWithImages;

    } finally {
        await pdf.destroy();
    }
};
