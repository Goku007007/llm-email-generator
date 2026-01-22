/**
 * LAYER 5: SMTP VERIFICATION
 * 
 * Verifies email addresses by connecting to the mail server
 * and checking if it accepts the recipient.
 * 
 * Features:
 * - Exponential backoff for greylisting
 * - Multiple retry attempts
 * - Timeout handling
 * - Rate limiting
 */

import net from 'net';

// Configuration
const SMTP_PORT = 25;
const SMTP_TIMEOUT = 15000; // 15 seconds
const MAX_RETRIES = 3;
const INITIAL_RETRY_DELAY = 5000; // 5 seconds

// Rate limiting - track recent connections
const recentConnections = new Map();
const CONNECTION_COOLDOWN = 2000; // 2 seconds between connections to same server

/**
 * Verify an email address via SMTP
 * @param {string} email - Email to verify
 * @param {string} mailServer - Mail server hostname
 * @param {Object} options - Verification options
 * @returns {Object} - Verification result
 */
export async function verifySMTP(email, mailServer, options = {}) {
    const { retries = MAX_RETRIES, timeout = SMTP_TIMEOUT } = options;

    let lastError = null;
    let retryDelay = INITIAL_RETRY_DELAY;

    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            // Rate limiting
            await enforceRateLimit(mailServer);

            const result = await doSMTPCheck(email, mailServer, timeout);

            // If valid or definitively invalid, return
            if (result.valid === true || result.valid === false) {
                return {
                    ...result,
                    attempts: attempt,
                };
            }

            // If greylisting detected, wait and retry
            if (result.greylisting || result.tempFailure) {
                console.log(`Greylisting detected for ${email}, waiting ${retryDelay}ms before retry...`);
                await sleep(retryDelay);
                retryDelay *= 2; // Exponential backoff
                continue;
            }

            // Unknown result
            return {
                ...result,
                attempts: attempt,
            };

        } catch (err) {
            lastError = err;
            console.error(`SMTP check attempt ${attempt} failed:`, err.message);

            if (attempt < retries) {
                await sleep(retryDelay);
                retryDelay *= 2;
            }
        }
    }

    // All retries exhausted
    return {
        valid: 'unknown',
        error: lastError?.message || 'Max retries exceeded',
        attempts: retries,
    };
}

/**
 * Perform the actual SMTP check
 */
function doSMTPCheck(email, mailServer, timeout) {
    return new Promise((resolve, reject) => {
        const socket = new net.Socket();
        let stage = 0;
        let fullResponse = '';
        let resolved = false;

        const timeoutId = setTimeout(() => {
            if (!resolved) {
                resolved = true;
                socket.destroy();
                reject(new Error('SMTP connection timeout'));
            }
        }, timeout);

        const finish = (result) => {
            if (!resolved) {
                resolved = true;
                clearTimeout(timeoutId);
                socket.destroy();
                resolve(result);
            }
        };

        const fail = (error) => {
            if (!resolved) {
                resolved = true;
                clearTimeout(timeoutId);
                socket.destroy();
                reject(error);
            }
        };

        socket.connect(SMTP_PORT, mailServer, () => {
            // Connection established, waiting for greeting
        });

        socket.on('data', (data) => {
            const response = data.toString();
            fullResponse += response;

            const code = parseInt(response.slice(0, 3), 10);
            const isMultiline = response[3] === '-';

            // Wait for complete response on multiline
            if (isMultiline) return;

            switch (stage) {
                case 0: // Waiting for greeting (220)
                    if (code === 220) {
                        stage = 1;
                        socket.write('EHLO email-verifier.local\r\n');
                    } else {
                        fail(new Error(`Unexpected greeting: ${response}`));
                    }
                    break;

                case 1: // EHLO response
                    if (code === 250) {
                        stage = 2;
                        socket.write('MAIL FROM:<verify@email-verifier.local>\r\n');
                    } else if (code === 500 || code === 502) {
                        // EHLO not supported, try HELO
                        socket.write('HELO email-verifier.local\r\n');
                    } else {
                        fail(new Error(`EHLO failed: ${response}`));
                    }
                    break;

                case 2: // MAIL FROM response
                    if (code === 250) {
                        stage = 3;
                        socket.write(`RCPT TO:<${email}>\r\n`);
                    } else {
                        fail(new Error(`MAIL FROM rejected: ${response}`));
                    }
                    break;

                case 3: // RCPT TO response - THE CRITICAL PART
                    socket.write('QUIT\r\n');

                    if (code === 250 || code === 251) {
                        // Email accepted
                        finish({
                            valid: true,
                            code,
                            response: response.trim(),
                            method: 'smtp-verified',
                        });
                    } else if (code === 550 || code === 551 || code === 552 || code === 553 || code === 554) {
                        // Email rejected - user doesn't exist
                        finish({
                            valid: false,
                            code,
                            response: response.trim(),
                            reason: parseRejectionReason(response),
                            method: 'smtp-rejected',
                        });
                    } else if (code >= 400 && code < 500) {
                        // Temporary failure - likely greylisting
                        finish({
                            valid: 'unknown',
                            code,
                            response: response.trim(),
                            greylisting: true,
                            tempFailure: true,
                            reason: 'Temporary rejection (possibly greylisting)',
                        });
                    } else {
                        finish({
                            valid: 'unknown',
                            code,
                            response: response.trim(),
                            reason: 'Unexpected response code',
                        });
                    }
                    break;
            }
        });

        socket.on('error', (err) => {
            if (err.code === 'ECONNREFUSED') {
                fail(new Error('SMTP connection refused'));
            } else if (err.code === 'ETIMEDOUT' || err.code === 'EHOSTUNREACH') {
                fail(new Error('SMTP host unreachable'));
            } else {
                fail(err);
            }
        });

        socket.on('close', () => {
            if (!resolved) {
                finish({
                    valid: 'unknown',
                    reason: 'Connection closed unexpectedly',
                });
            }
        });
    });
}

/**
 * Parse rejection reason from SMTP response
 */
function parseRejectionReason(response) {
    const lower = response.toLowerCase();

    if (lower.includes('user') && (lower.includes('unknown') || lower.includes('not found'))) {
        return 'User does not exist';
    }
    if (lower.includes('mailbox') && lower.includes('not found')) {
        return 'Mailbox not found';
    }
    if (lower.includes('rejected') || lower.includes('denied')) {
        return 'Recipient rejected';
    }
    if (lower.includes('disabled')) {
        return 'Account disabled';
    }

    return 'Email rejected';
}

/**
 * Enforce rate limiting between connections
 */
async function enforceRateLimit(mailServer) {
    const lastConnection = recentConnections.get(mailServer);
    const now = Date.now();

    if (lastConnection) {
        const elapsed = now - lastConnection;
        if (elapsed < CONNECTION_COOLDOWN) {
            await sleep(CONNECTION_COOLDOWN - elapsed);
        }
    }

    recentConnections.set(mailServer, Date.now());
}

/**
 * Sleep helper
 */
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Batch verify multiple emails (with rate limiting)
 */
export async function batchVerifySMTP(emails, mailServer, options = {}) {
    const results = [];

    for (const email of emails) {
        const result = await verifySMTP(email, mailServer, options);
        results.push({ email, ...result });

        // Extra delay between batch verifications
        await sleep(1000);
    }

    return results;
}

export default { verifySMTP, batchVerifySMTP };
