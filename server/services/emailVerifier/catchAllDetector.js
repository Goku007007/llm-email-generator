/**
 * LAYER 3: CATCH-ALL DETECTION
 * 
 * Detects if a domain is configured as "catch-all" (accepts all emails).
 * This is critical because catch-all domains will return "valid" for ANY email,
 * so we can't rely on SMTP verification for accuracy.
 */

import net from 'net';

// Timeout for SMTP connections (ms)
const SMTP_TIMEOUT = 10000;

/**
 * Detect if a domain has catch-all enabled
 * 
 * Strategy: Test with a definitely-fake email address.
 * If it accepts the email, it's catch-all.
 */
export async function detectCatchAll(domain, mailServer) {
    // Generate a definitely-fake email
    const randomString = `nonexistent_test_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const fakeEmail = `${randomString}@${domain}`;

    try {
        const result = await smtpCheck(fakeEmail, mailServer);

        if (result.accepted) {
            return {
                isCatchAll: true,
                confidence: 'high',
                note: 'Domain accepts all emails - individual verification not possible',
            };
        }

        return {
            isCatchAll: false,
            confidence: 'high',
            note: 'Domain rejects unknown emails - can verify individuals',
        };
    } catch (err) {
        // If we can't connect, assume not catch-all but low confidence
        return {
            isCatchAll: false,
            confidence: 'low',
            error: err.message,
            note: 'Could not determine catch-all status',
        };
    }
}

/**
 * Simple SMTP check for catch-all detection
 */
async function smtpCheck(email, mailServer) {
    return new Promise((resolve, reject) => {
        const socket = new net.Socket();
        let stage = 0;
        let response = '';

        const timeout = setTimeout(() => {
            socket.destroy();
            reject(new Error('Connection timeout'));
        }, SMTP_TIMEOUT);

        socket.connect(25, mailServer, () => {
            // Connected, wait for greeting
        });

        socket.on('data', (data) => {
            response = data.toString();
            const code = parseInt(response.slice(0, 3), 10);

            switch (stage) {
                case 0: // Greeting
                    if (code === 220) {
                        stage = 1;
                        socket.write(`EHLO verify.local\r\n`);
                    } else {
                        socket.destroy();
                        reject(new Error(`Unexpected greeting: ${code}`));
                    }
                    break;

                case 1: // EHLO response
                    if (code === 250) {
                        stage = 2;
                        socket.write(`MAIL FROM:<test@verify.local>\r\n`);
                    } else {
                        socket.destroy();
                        reject(new Error(`EHLO rejected: ${code}`));
                    }
                    break;

                case 2: // MAIL FROM response
                    if (code === 250) {
                        stage = 3;
                        socket.write(`RCPT TO:<${email}>\r\n`);
                    } else {
                        socket.destroy();
                        reject(new Error(`MAIL FROM rejected: ${code}`));
                    }
                    break;

                case 3: // RCPT TO response - this is what we care about
                    clearTimeout(timeout);
                    socket.write(`QUIT\r\n`);
                    socket.destroy();

                    if (code === 250 || code === 251) {
                        resolve({ accepted: true, code, response });
                    } else if (code >= 500 && code < 600) {
                        resolve({ accepted: false, code, response });
                    } else if (code >= 400 && code < 500) {
                        // Temporary failure - might be greylisting
                        resolve({ accepted: 'unknown', code, response, maybeGreylisting: true });
                    } else {
                        resolve({ accepted: 'unknown', code, response });
                    }
                    break;
            }
        });

        socket.on('error', (err) => {
            clearTimeout(timeout);
            reject(err);
        });

        socket.on('close', () => {
            clearTimeout(timeout);
        });
    });
}

export default { detectCatchAll };
