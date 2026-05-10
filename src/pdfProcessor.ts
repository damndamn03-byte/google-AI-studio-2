import * as pdfjs from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';

// Use the EXACT version from package.json to avoid version mismatch errors
const PDFJS_VERSION = '5.7.284';
pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/build/pdf.worker.min.mjs`;

export interface ProcessingResult {
  fileName: string;
  scannedPagesCount: number;
  digitalPagesCount: number;
  scannedPdf: Uint8Array | null;
  digitalPdf: Uint8Array | null;
}

/**
 * Heuristic to determine if a page is "scanned".
 * A page is considered scanned if it has very little text content.
 */
async function isPageScanned(pdfPage: any): Promise<boolean> {
  try {
    const textContent = await pdfPage.getTextContent();
    const text = textContent.items.map((item: any) => item.str).join('').trim();
    
    // Threshold: 30 characters. 
    return text.length < 30;
  } catch (err) {
    console.error("Error analyzing page text content:", err);
    return true; 
  }
}

export async function processPdf(file: File): Promise<ProcessingResult> {
  let arrayBuffer: ArrayBuffer;
  try {
    arrayBuffer = await file.arrayBuffer();
  } catch (err) {
    throw new Error(`無法讀取檔案: ${file.name}`);
  }
  
  // 1. Analyze pages using pdfjs-dist
  let pdfJsDoc;
  try {
    // We pass a SLICE (copy) of the buffer to pdfjs to prevent detaching the original buffer
    const loadingTask = pdfjs.getDocument({ 
      data: new Uint8Array(arrayBuffer.slice(0)), 
      useSystemFonts: true,
      disableFontFace: true,
      disableWorker: true, // Run in main thread to avoid fetch/worker issues in AI Studio
    });
    pdfJsDoc = await loadingTask.promise;
  } catch (err) {
    console.error("PDF.js loading error:", err);
    throw new Error(`PDF 解析失敗: ${err instanceof Error ? err.message : String(err)}`);
  }

  const numPages = pdfJsDoc.numPages;
  const digitalPageIndices: number[] = [];
  const scannedPageIndices: number[] = [];
  
  for (let i = 1; i <= numPages; i++) {
    try {
      const page = await pdfJsDoc.getPage(i);
      const scanned = await isPageScanned(page);
      if (!scanned) {
        digitalPageIndices.push(i - 1);
      } else {
        scannedPageIndices.push(i - 1);
      }
    } catch (err) {
      console.warn(`無法分析第 ${i} 頁，預設為掃描頁面`, err);
      scannedPageIndices.push(i - 1);
    }
  }
  
  // 2. Extract pages using pdf-lib
  let scannedPdf: Uint8Array | null = null;
  let digitalPdf: Uint8Array | null = null;
  
  if (digitalPageIndices.length > 0 || scannedPageIndices.length > 0) {
    try {
      const pdfLibDoc = await PDFDocument.load(arrayBuffer.slice(0));
      
      if (digitalPageIndices.length > 0) {
        const newDigitalDoc = await PDFDocument.create();
        const copiedPages = await newDigitalDoc.copyPages(pdfLibDoc, digitalPageIndices);
        copiedPages.forEach((page) => newDigitalDoc.addPage(page));
        digitalPdf = await newDigitalDoc.save();
      }

      if (scannedPageIndices.length > 0) {
        const newScannedDoc = await PDFDocument.create();
        const copiedPages = await newScannedDoc.copyPages(pdfLibDoc, scannedPageIndices);
        copiedPages.forEach((page) => newScannedDoc.addPage(page));
        scannedPdf = await newScannedDoc.save();
      }
    } catch (err) {
      throw new Error(`頁面提取失敗: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  
  return {
    fileName: file.name,
    scannedPagesCount: scannedPageIndices.length,
    digitalPagesCount: digitalPageIndices.length,
    scannedPdf,
    digitalPdf,
  };
}

