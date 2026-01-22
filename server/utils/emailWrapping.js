/**
 * Mobile-Optimized Email Formatter
 * 
 * Converts plain text emails into responsive HTML that displays
 * perfectly on both desktop and mobile devices.
 * 
 * Key Features:
 * - No manual line breaks - lets email clients wrap naturally
 * - Responsive design with max-width constraint
 * - Inline styles for maximum email client compatibility
 * - System fonts for native appearance
 */

/**
 * Format plain text email into mobile-responsive HTML
 * 
 * @param {string} emailBody - Plain text email body with paragraphs separated by blank lines
 * @returns {string} Mobile-optimized HTML email
 */
export function formatPlainMobileEmail(emailBody) {
    // Step 1: Split by blank lines to identify paragraphs
    const paragraphs = emailBody
        .split(/\n\s*\n/)                 // Split on blank lines
        .map(p => {
            // Preserve single line breaks within paragraphs, but collapse multiple spaces
            return p.split('\n')          // Split on single line breaks
                .map(line => line.replace(/\s+/g, ' ').trim())  // Collapse spaces in each line
                .join('<br>')              // Join with <br> tags
                .trim();
        })
        .filter(Boolean);

    // Step 2: Wrap each paragraph in <p> tag with inline styles
    const paragraphsHTML = paragraphs
        .map(p => `<p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.5; color: #333;">${p}</p>`)
        .join('\n');

    // Step 3: Container with max-width but no centering (left-aligned, Gmail standard)
    const htmlContent = `
<div style="max-width: 600px; margin: 0; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
${paragraphsHTML}
</div>`.trim();

    return htmlContent;
}

export default { formatPlainMobileEmail };
