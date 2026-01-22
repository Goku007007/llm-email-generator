/**
 * PDF TEXT EXTRACTOR
 * 
 * Extracts text content from PDF files for AI personalization
 * Uses pdf-parse library to read PDF buffers
 */

import pdf from 'pdf-parse';

/**
 * Extract text from a PDF buffer
 * @param {Buffer} pdfBuffer - PDF file buffer
 * @returns {Promise<string|null>} Extracted text or null if failed
 */
export async function extractTextFromPDF(pdfBuffer) {
    try {
        const data = await pdf(pdfBuffer);
        return data.text;
    } catch (error) {
        console.error('PDF extraction error:', error);
        return null;
    }
}

/**
 * Clean and format extracted text for AI consumption
 * @param {string} text - Raw extracted text
 * @returns {string} Cleaned text
 */
export function cleanExtractedText(text) {
    if (!text) return '';

    return text
        // Remove excessive whitespace
        .replace(/\s+/g, ' ')
        // Remove special characters that interfere with AI
        .replace(/[^\w\s.,;:()\-@&]/g, '')
        // Trim
        .trim();
}
